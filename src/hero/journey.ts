import { copy, type Vec2, vec } from '../core/math.ts';
import data from '../data/hero.json' with { type: 'json' };
import favors from '../data/favors.json' with { type: 'json' };
import happenings from '../data/happenings.json' with { type: 'json' };
import { bountyOf, levelOf, paceOf, type Source, SOURCES, type Trade } from '../world/harvest.ts';
import type { World } from '../world/world.ts';
import type { Form } from './stats.ts';
import { earn, familyCount, freshness, gainXp, type Hero, luckOf, modsFor, scrap, stow, tierAt, xpFor, xpToNext } from './hero.ts';
import { type Cost, FAMILIES, type Family, type Item, legendsFor, makeItem, type Material, MATERIALS, RARITIES, rollRarity, salvageOf, type Slot, SLOTS } from './items.ts';

/** O que se acabou de ganhar, e onde. As peças vêm uma a uma, quando se apanham do chão. */
export interface Find {
  at: Vec2;
  tier: number;
  items: Item[];
  gain: Cost;
}

const { loot } = data;
const { thief } = happenings;
/** Quem vem de uma fenda ensina pouco: são muitos, e vêm à pressa. */
const THIN = 0.35;
const LEGENDARY = RARITIES.length - 1;
/** Que parte do que cai é da forma ou da família que ele já usa: sem isto, um conjunto nunca se acabava. */
const LEANING = 0.4;

/** O que muda no que se encontra, conforme o sítio. */
export interface Spoils {
  /** Sorte a mais, em percentagem: os paradoxos pagam-se bem. */
  luck?: number;
  /** A peça lendária que o guardião deste sítio tem, e a sorte de a largar. */
  legend?: { slot: Slot; kind?: Form | Family; chance: number; deep?: boolean };
  /** Aqui também há as lendárias que não há em mais lado nenhum. */
  deep?: boolean;
  /** A sorte de uma peça vir rachada. */
  crack?: number;
}

/** Junta uma partida a quem a joga: experiência, saque e recolha. Não sabe o que é um ecrã. */
export class Journey {
  readonly hero: Hero;
  onFind: (find: Find) => void = () => {};
  onLevel: (levels: number) => void = () => {};
  /** Ficou melhor num ofício. */
  onTrade: (trade: Trade, level: number) => void = () => {};
  /** Depois do último nível, passou mais um ano. */
  onYear: (years: number) => void = () => {};
  readonly #random: () => number;
  readonly #spoils: Spoils;
  #world: World | null = null;

  constructor(hero: Hero, random: () => number = Math.random, spoils: Spoils = {}) {
    this.hero = hero;
    this.#spoils = spoils;
    this.#random = random;
  }

  attach(world: World): void {
    this.#world = world;
    const level = world.zone.level ?? 1;
    const tier = tierAt(level);
    world.events.on('enemyDied', ({ enemy: { config, pos, gifts, gone, spawn } }) => {
      if (gone) return;
      this.learn(xpFor((config.worth ?? 10) * (spawn.thin ? THIN : 1), level, this.hero.level, config.champion ? 'champion' : config.elite ? 'elite' : null));
      if (spawn.thin) return;
      if (config.flees) return this.#find(pos, tier, { ...thief, dust: thief.dust * tier });
      // Os de elite e os guardiões largam sempre melhor; os outros, só com sorte.
      const rich = config.champion ? loot.champion : config.elite ? loot.elite : null;
      // Quanto mais sabe fazer, mais traz.
      if (config.boss) this.#find(pos, tier, { items: loot.boss.items, rarity: loot.boss.rarity, dust: 12 * tier, materials: 8 }, this.#legend(tier));
      else {
        const chance = rich ? rich.item + loot.gift * gifts.size : loot.kill.item * this.#luck;
        const items = this.#random() < chance ? 1 : 0;
        const dust = this.#random() < loot.kill.dust || config.elite ? tier * (config.elite ? 4 : 1) : 0;
        const materials = config.elite ? 3 : this.#random() < loot.kill.material ? 1 : 0;
        this.#find(pos, tier, { items, rarity: rich?.rarity ?? 0, dust, materials });
      }
    });
    // A cada golpe cai-lhe mais um punhado do que roubou.
    world.events.on('enemyHurt', ({ enemy: { config, pos, alive } }) => {
      if (!config.flees || !alive) return;
      const gain = { dust: thief.spill * tier };
      earn(this.hero, gain, tier);
      this.onFind({ at: pos, tier, items: [], gain });
    });
    // O que saiu da fenda paga-se todo junto, quando ela se fecha.
    world.events.on('taleEnded', ({ tale: { kind }, at, worth }) => {
      if (kind !== 'leak' || worth < 0) return;
      const { items, rarity, materials } = loot.chest[worth]!;
      this.#find(at, tier, { items, rarity, dust: 5 * tier * (worth + 1), materials });
    });
    world.knack = (trade) => paceOf(levelOf(this.hero.trades[trade]));
    world.events.on('gathered', ({ node: { config, source } }) => {
      const [low, high] = loot.gather as [number, number];
      const amount = (low + this.#random() * (high - low + 1)) * (1 + (modsFor(this.hero).yield ?? 0) / 100) * (this.#random() < bountyOf(this.#skill(source)) ? 2 : 1);
      const gain: Cost = { [config.kind as Material]: Math.floor(amount) };
      earn(this.hero, gain, tier);
      this.learn(xpFor(2.5, level, this.hero.level));
      this.onFind({ at: copy(vec(), config.at), tier, items: [], gain });
      const { trade } = SOURCES[source];
      const known = this.#skill(source);
      this.hero.trades[trade] = (this.hero.trades[trade] ?? 0) + 1;
      if (this.#skill(source) > known) this.onTrade(trade, known + 1);
    });
    world.events.on('chestOpened', ({ chest }) => {
      const { items, rarity, materials } = loot.chest[chest.worth]!;
      this.#find(chest.at, tier, { items, rarity, dust: 5 * tier * (chest.worth + 1), materials });
    });
    world.events.on('dropTaken', ({ drop: { item, at } }) => {
      const { hero } = this;
      const gain = scrap(hero, item) ? salvageOf(item) : null;
      if (gain) earn(hero, gain, item.tier);
      else stow(hero, item);
      this.onFind({ at, tier: item.tier, items: gain ? [] : [item], gain: gain ?? {} });
    });
    // Quem agradece dá sempre uma peça das boas. Quem vem para Evenfall traz só a companhia; quem descansa deixa o que tinha de melhor.
    world.events.on('errandKept', ({ errand: { id }, at, parting, extra }) => {
      this.learn(xpToNext(level) * data.xp.errand * freshness(level, this.hero.level));
      if (id && parting) this.hero.guests[id] = { home: parting === 'home', at: `${world.zone.id}/${world.zone.seed}` };
      const { dust, materials } = loot.errand;
      const { items, rarity } = parting === 'gone' ? favors.gone : parting === 'home' && world.zone.errand!.parting ? favors.home : loot.errand;
      this.#find(at, tier, { items, rarity, dust: dust * tier, materials });
      // E o que ninguém tinha pedido também se agradece.
      if (extra) this.#find(at, tier, { ...favors.fourth, dust: dust * tier, materials: 0 });
    });
    // Uma parte certa por chegar ao fim: a história também ensina. E nada do que caiu fica para trás.
    world.events.on('zoneCompleted', () => {
      world.collect();
      this.learn(xpToNext(level) * (world.zone.hollow ? data.xp.hollow : data.xp.zone) * freshness(level, this.hero.level));
    });
  }

  /** A prática que tem no ofício que este sítio pede. */
  #skill(source: Source): number {
    return levelOf(this.hero.trades[SOURCES[source].trade]);
  }

  learn(amount: number): void {
    const { lived } = this.hero.years;
    const levels = gainXp(this.hero, Math.max(1, Math.round(amount)));
    if (levels > 0) this.onLevel(levels);
    if (this.hero.years.lived > lived) this.onYear(this.hero.years.lived - lived);
  }

  get #luck(): number {
    return 1 + (luckOf(this.hero) + (this.#spoils.luck ?? 0)) / 100;
  }

  /** Só quem guarda uma peça lendária a pode largar. */
  #legend(tier: number): Item[] {
    const { legend } = this.#spoils;
    if (!legend || this.#random() >= legend.chance) return [];
    const { slot, kind, deep } = legend;
    const all = legendsFor(slot, kind);
    // Quem anda à solta traz o que só há no fundo das noites.
    const { perk } = (deep && all.find((one) => one.deep)) || all[0]!;
    return [makeItem({ id: this.hero.nextId++, tier, rarity: LEGENDARY, slot, ...(kind ? { kind } : {}), legend: perk }, this.#random)];
  }

  #find(at: Vec2, tier: number, { items, rarity, dust, materials }: { items: number; rarity: number; dust: number; materials: number }, sure: Item[] = []): void {
    const { hero } = this;
    const luck = luckOf(hero) + (this.#spoils.luck ?? 0);
    const found = [...sure, ...Array.from({ length: items }, () => {
      const slot = this.#missing() ?? SLOTS[Math.floor(this.#random() * SLOTS.length)]!;
      const kind = this.#usual(slot);
      return makeItem({ id: hero.nextId++, tier, rarity: rollRarity(this.#random, luck, rarity), slot, ...(kind ? { kind } : {}), ...(this.#spoils.deep ? { deep: true } : {}), ...(this.#random() < (this.#spoils.crack ?? 0) ? { cracked: true } : {}) }, this.#random);
    })];
    const gain: Cost = {};
    if (dust > 0) gain.dust = dust;
    for (let i = 0; i < materials; i++) {
      const kind = MATERIALS[Math.floor(this.#random() * MATERIALS.length)]!;
      gain[kind] = (gain[kind] ?? 0) + 1;
    }
    earn(hero, gain, tier);
    if (Object.keys(gain).length > 0) this.onFind({ at, tier, items: [], gain });
    // As peças saltam para o chão: quem as quer apanha-as.
    for (const item of found) this.#world?.drop(item, at);
  }

  /** Às vezes calha do género que ele já escolheu: a mesma arma, ou a família de que tem mais peças. */
  #usual(slot: Slot): Form | Family | undefined {
    if (this.#random() >= LEANING) return undefined;
    if (slot === 'weapon') return this.hero.worn.weapon?.kind;
    const count = familyCount(this.hero);
    const best = Math.max(...Object.values(count));
    return best > 1 ? FAMILIES.find((family) => count[family] === best) : undefined;
  }

  /** Enquanto faltarem peças, metade do que aparece é para o lugar vazio. */
  #missing(): Slot | undefined {
    const empty = (['coat', 'boots', 'hood', 'ring', 'amulet'] as const).filter((slot) => !this.hero.worn[slot]);
    return empty.length > 0 && this.#random() < 0.5 ? empty[Math.floor(this.#random() * empty.length)] : undefined;
  }
}
