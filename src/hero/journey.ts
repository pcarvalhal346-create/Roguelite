import type { Vec2 } from '../core/math.ts';
import data from '../data/hero.json' with { type: 'json' };
import type { World } from '../world/world.ts';
import type { Form } from './stats.ts';
import { earn, gainXp, type Hero, luckOf, modsFor, stow, tierAt, xpFor, xpToNext } from './hero.ts';
import { type Cost, type Family, type Item, makeItem, type Material, MATERIALS, RARITIES, rollRarity, type Slot } from './items.ts';

/** O que se acabou de ganhar, e onde. */
export interface Find {
  at: Vec2;
  tier: number;
  items: Item[];
  gain: Cost;
}

const { loot } = data;
const LEGENDARY = RARITIES.length - 1;

/** O que muda no que se encontra, conforme o sítio. */
export interface Spoils {
  /** Sorte a mais, em percentagem: os paradoxos pagam-se bem. */
  luck?: number;
  /** A peça lendária que o guardião deste sítio tem, e a sorte de a largar. */
  legend?: { slot: Slot; kind?: Form | Family; chance: number };
}

/** Junta uma partida a quem a joga: experiência, saque e recolha. Não sabe o que é um ecrã. */
export class Journey {
  readonly hero: Hero;
  onFind: (find: Find) => void = () => {};
  onLevel: (levels: number) => void = () => {};
  readonly #random: () => number;
  readonly #spoils: Spoils;

  constructor(hero: Hero, random: () => number = Math.random, spoils: Spoils = {}) {
    this.hero = hero;
    this.#spoils = spoils;
    this.#random = random;
  }

  attach(world: World): void {
    const level = world.zone.level ?? 1;
    const tier = tierAt(level);
    world.events.on('enemyDied', ({ enemy: { config, pos } }) => {
      this.learn(xpFor(config.worth ?? 10, level, this.hero.level, config.champion ? 'champion' : config.elite ? 'elite' : null));
      // Os de elite e os guardiões largam sempre melhor; os outros, só com sorte.
      const rich = config.champion ? loot.champion : config.elite ? loot.elite : null;
      if (config.boss) this.#find(pos, tier, { items: loot.boss.items, rarity: loot.boss.rarity, dust: 12 * tier, materials: 8 }, this.#legend(tier));
      else {
        const chance = rich ? rich.item : loot.kill.item * this.#luck;
        const items = this.#random() < chance ? 1 : 0;
        const dust = this.#random() < loot.kill.dust || config.elite ? tier * (config.elite ? 4 : 1) : 0;
        const materials = config.elite ? 3 : this.#random() < loot.kill.material ? 1 : 0;
        this.#find(pos, tier, { items, rarity: rich?.rarity ?? 0, dust, materials });
      }
    });
    world.events.on('gathered', ({ node: { config } }) => {
      const [low, high] = loot.gather as [number, number];
      const amount = (low + this.#random() * (high - low + 1)) * (1 + (modsFor(this.hero).yield ?? 0) / 100);
      const gain: Cost = { [config.kind as Material]: Math.floor(amount) };
      earn(this.hero, gain, tier);
      this.learn(xpFor(2.5, level, this.hero.level));
      this.onFind({ at: config.at, tier, items: [], gain });
    });
    world.events.on('chestOpened', ({ chest }) => {
      const { items, rarity, materials } = loot.chest[chest.worth]!;
      this.#find(chest.at, tier, { items, rarity, dust: 5 * tier * (chest.worth + 1), materials });
    });
    // Uma parte certa por chegar ao fim: a história também ensina.
    world.events.on('zoneCompleted', () => this.learn(xpToNext(level) * data.xp.zone));
  }

  learn(amount: number): void {
    const levels = gainXp(this.hero, Math.max(1, Math.round(amount)));
    if (levels > 0) this.onLevel(levels);
  }

  get #luck(): number {
    return 1 + (luckOf(this.hero) + (this.#spoils.luck ?? 0)) / 100;
  }

  /** Só quem guarda uma peça lendária a pode largar. */
  #legend(tier: number): Item[] {
    const { legend } = this.#spoils;
    if (!legend || this.#random() >= legend.chance) return [];
    const { slot, kind } = legend;
    return [makeItem({ id: this.hero.nextId++, tier, rarity: LEGENDARY, slot, ...(kind ? { kind } : {}) }, this.#random)];
  }

  #find(at: Vec2, tier: number, { items, rarity, dust, materials }: { items: number; rarity: number; dust: number; materials: number }, sure: Item[] = []): void {
    const { hero } = this;
    const luck = luckOf(hero) + (this.#spoils.luck ?? 0);
    const found = [...sure, ...Array.from({ length: items }, () =>
      makeItem({ id: hero.nextId++, tier, rarity: rollRarity(this.#random, luck, rarity), slot: this.#missing() }, this.#random))];
    const gain: Cost = {};
    if (dust > 0) gain.dust = dust;
    for (let i = 0; i < materials; i++) {
      const kind = MATERIALS[Math.floor(this.#random() * MATERIALS.length)]!;
      gain[kind] = (gain[kind] ?? 0) + 1;
    }
    earn(hero, gain, tier);
    for (const item of found) stow(hero, item);
    if (found.length > 0 || Object.keys(gain).length > 0) this.onFind({ at, tier, items: found, gain });
  }

  /** Enquanto faltarem peças, metade do que aparece é para o lugar vazio. */
  #missing(): Slot | undefined {
    const empty = (['coat', 'boots', 'hood', 'ring', 'amulet'] as const).filter((slot) => !this.hero.worn[slot]);
    return empty.length > 0 && this.#random() < 0.5 ? empty[Math.floor(this.#random() * empty.length)] : undefined;
  }
}
