import data from '../data/hero.json' with { type: 'json' };
import type { Trade } from '../world/harvest.ts';
import { type Arts, newArts, shaped } from './arts.ts';
import { companyOf, type Guest } from './guests.ts';
import { workOf } from './works.ts';
import oaths from '../data/promises.json' with { type: 'json' };
import hours from '../data/hours.json' with { type: 'json' };
import {
  type Affix, type Cost, craftCost, FAMILIES, type Family, type Good, type Item, makeItem, MATERIALS, MAX_UPGRADE, mendCost, modsOf, RARITIES, recallCost, rewriteCost, rewriting, type Order, perkOf, powerOf, ratingOf, reforgeCost,
  rollRarity, salvageOf, SETS, type SetStep, type Slot, TOP_TIER, upgradeCost,
} from './items.ts';
import { addMods, type Form, type Mods, type Outfit, outfit, type Perk } from './stats.ts';
import { nodeOf, priceOf, reachable, spentOn } from './weave.ts';
import { LIFETIME, newYears, yearMods, type Years, yearShare } from './years.ts';

/** Quem é Lucius agora. É isto que se guarda. */
export interface Hero {
  level: number;
  xp: number;
  /** Pontos dados pela história, além dos do nível. */
  gifts: number;
  weave: string[];
  /** As habilidades que aprendeu, e as três que leva; ver `arts.ts`. */
  arts: Arts;
  worn: Partial<Record<Slot, Item>>;
  bag: Item[];
  /** Quanto há de cada material, por tier: `metal3`. */
  stock: Record<string, number>;
  dust: number;
  /** Até que tier a história já deixa fabricar. */
  tier: number;
  nextId: number;
  /** O que lhe deram os habitantes de Evenfall: não se veste, anda sempre com ele. */
  heirlooms: string[];
  /** Até onde se reconstruiu cada casa de Evenfall; ver `works.ts`. */
  works: Record<string, number>;
  /** O que se decidiu por quem se encontrou nos mapas, pelo nome; ver `guests.ts`. */
  guests: Record<string, Guest>;
  /** O que já se comprou a Nell em Evenfall, desde que ela mudou o que tem à venda. */
  stall: { seed: number; sold: number[] };
  /** O que for pior do que o que traz vestido, e de raridade abaixo desta, desfaz-se ao apanhar. */
  sift: number;
  /** O que lhe emprestaram nos patamares de uma hora por escrever. Fica lá quando ela acaba. */
  borrowed: string[];
  /** Segundos de sobra: só se ganham nas horas por escrever, e gastam-se na forja. */
  spare: number;
  /** O que viveu depois do último nível. */
  years: Years;
  /** Quantas vezes fez cada trabalho de recolha: quem pratica trabalha mais depressa. */
  trades: Partial<Record<Trade, number>>;
}

export const MAX_LEVEL = data.maxLevel;
/** Cabe na mala; o resto desfaz-se em pó ao apanhar. */
export const BAG_SIZE = 40;

export function newHero(): Hero {
  const hero: Hero = { level: 1, xp: 0, gifts: 0, weave: [], arts: newArts(), worn: {}, bag: [], stock: {}, dust: 0, tier: 1, nextId: 1, heirlooms: [], works: {}, guests: {}, stall: { seed: 0, sold: [] }, sift: 1, borrowed: [], spare: 0, years: newYears(), trades: {} };
  hero.worn.weapon = { id: hero.nextId++, slot: 'weapon', kind: data.startingGear as Form, tier: 1, rarity: 0, plus: 0, affixes: [] };
  return hero;
}

/** Tier do que se encontra numa zona deste nível. */
export const tierAt = (level: number): number => Math.min(TOP_TIER, 1 + Math.floor((level - 1) / data.levelsPerTier));

/** Quanto o nível da zona multiplica a vida e o dano dos inimigos. */
export const threatAt = (level: number): { health: number; damage: number } => ({
  health: data.threat.health ** (level - 1),
  damage: data.threat.damage ** (level - 1) * (1 + data.threat.rise * Math.min(1, (level - 1) / data.threat.by)),
});

const growth = (level: number) => 1 + data.xp.growth * (level - 1);

/** Experiência para passar do nível dado ao seguinte. */
export function xpToNext(level: number): number {
  const { first, last, curve } = data.xp;
  const kills = first + (last - first) * ((level - 1) / (MAX_LEVEL - 2)) ** curve;
  return Math.round(kills * 10 * growth(level));
}

/** Quanto vale um inimigo. Abaixo do nível de Lucius rende cada vez menos: não compensa ficar para trás a moer. Acima, rende mais: quem se atrasa apanha a história. */
export function xpFor(worth: number, zoneLevel: number, heroLevel: number, rank: 'elite' | 'champion' | null = null): number {
  return Math.max(1, Math.round(worth * growth(zoneLevel) * (rank ? data[rank].xp : 1) * freshness(zoneLevel, heroLevel)));
}

/** Que parte ainda se aprende num sítio deste nível. Vale para tudo o que lá se faz: senão, quem explora tudo adianta-se à história e já nada lhe faz frente. */
export function freshness(zoneLevel: number, heroLevel: number): number {
  const ahead = heroLevel - zoneLevel;
  const { behind, grace, stale } = data.xp;
  return ahead < 0 ? 1 - behind * Math.max(-5, ahead) : Math.max(0.1, Math.min(1, 1 - stale * (ahead - grace)));
}

/** Devolve quantos níveis subiu. */
export function gainXp(hero: Hero, amount: number): number {
  const before = hero.level;
  hero.xp += amount;
  while (hero.level < MAX_LEVEL && hero.xp >= xpToNext(hero.level)) hero.xp -= xpToNext(hero.level++);
  // Depois do último nível contam-se os anos.
  if (hero.level === MAX_LEVEL) while (hero.years.lived < LIFETIME && hero.xp >= yearCost(hero)) {
    hero.xp -= yearCost(hero);
    hero.years.lived++;
  }
  if (hero.level === MAX_LEVEL && hero.years.lived >= LIFETIME) hero.xp = 0;
  return hero.level - before;
}

/** Quanto falta viver para mais um ano. */
export const yearCost = ({ years }: Pick<Hero, 'years'>): number => Math.round(xpToNext(MAX_LEVEL) * yearShare(years.lived));
/** Quanto pede o próximo nível, ou o próximo ano. */
export const nextCost = (hero: Hero): number => (hero.level < MAX_LEVEL ? xpToNext(hero.level) : yearCost(hero));

export const pointsLeft = (hero: Hero): number => hero.level - 1 + hero.gifts - spentOn(hero.weave);

export function canTake(hero: Hero, id: string): boolean {
  const node = nodeOf(id);
  return node !== undefined && reachable(node, new Set(hero.weave)) && pointsLeft(hero) >= priceOf(node);
}

export function take(hero: Hero, id: string): boolean {
  if (!canTake(hero, id)) return false;
  hero.weave.push(id);
  return true;
}

/** Desfaz a grelha toda. Custa pó, para a escolha contar sem ser para sempre. */
export const unweaveCost = (hero: Hero): Cost => ({ dust: hero.weave.length * hero.level });

export function unweave(hero: Hero): boolean {
  if (!pay(hero, unweaveCost(hero))) return false;
  hero.weave = [];
  return true;
}

/** O pó e os Segundos de Sobra não têm tier. */
const has = (hero: Hero, name: string, tier: number): number => (name === 'dust' || name === 'spare' ? hero[name] : (hero.stock[`${name}${tier}`] ?? 0));

export const amount = (hero: Hero, good: Good, tier: number): number => has(hero, good, tier);

/** O que se paga de facto: o material que falta cobre-se com pó, que assim nunca fica parado. */
export function billFor(hero: Hero, cost: Cost, tier = 1): Cost {
  const bill = { ...cost };
  for (const name of MATERIALS) {
    const short = (cost[name] ?? 0) - has(hero, name, tier);
    if (short <= 0) continue;
    bill[name] = cost[name]! - short;
    bill.dust = (bill.dust ?? 0) + short * data.barter * tier;
  }
  return bill;
}

export const affords = (hero: Hero, cost: Cost, tier = 1): boolean => Object.entries(billFor(hero, cost, tier)).every(([name, n]) => has(hero, name, tier) >= n);

export function earn(hero: Hero, gain: Cost, tier = 1, times = 1): void {
  for (const [name, n] of Object.entries(gain)) {
    if (name === 'dust' || name === 'spare') hero[name] += n * times;
    else hero.stock[`${name}${tier}`] = has(hero, name, tier) + n * times;
  }
}

export function pay(hero: Hero, cost: Cost, tier = 1): boolean {
  if (!affords(hero, cost, tier)) return false;
  earn(hero, billFor(hero, cost, tier), tier, -1);
  return true;
}

/** O que se trouxe de uma descida e ainda se pode perder. */
export interface Haul {
  /** Identificadores das peças. */
  items: number[];
  stock: Record<string, number>;
  dust: number;
}

export const newHaul = (): Haul => ({ items: [], stock: {}, dust: 0 });

/** Junta ao saque da descida o que se acabou de encontrar. */
export function pocket(haul: Haul, items: readonly Item[], gain: Cost, tier: number): void {
  haul.items.push(...items.map(({ id }) => id));
  for (const [name, n] of Object.entries(gain)) {
    if (name === 'dust') haul.dust += n;
    else haul.stock[`${name}${tier}`] = (haul.stock[`${name}${tier}`] ?? 0) + n;
  }
}

/** Caiu lá em baixo: metade do que trazia fica. O que já vestiu é dele. Devolve quantas peças perdeu. */
export function forfeit(hero: Hero, haul: Haul, random: () => number): number {
  const loose = hero.bag.filter(({ id }) => haul.items.includes(id));
  // As melhores também se perdem: é isso que torna a descida uma escolha.
  const lost = new Set(loose.map((item) => ({ item, by: random() })).sort((a, b) => a.by - b.by).slice(0, Math.floor(loose.length / 2)).map(({ item }) => item.id));
  hero.bag = hero.bag.filter(({ id }) => !lost.has(id));
  for (const [name, n] of Object.entries(haul.stock)) hero.stock[name] = Math.max(0, (hero.stock[name] ?? 0) - Math.floor(n / 2));
  hero.dust = Math.max(0, hero.dust - Math.floor(haul.dust / 2));
  Object.assign(haul, newHaul());
  return lost.size;
}

/** Guarda na mala. Se não couber, desfaz-se: nada fica pelo caminho. Devolve se coube. */
export function stow(hero: Hero, item: Item): boolean {
  if (hero.bag.length < BAG_SIZE) {
    hero.bag.push(item);
    return true;
  }
  earn(hero, salvageOf(item), item.tier);
  return false;
}

/** Pior do que o que ele já veste, e tão comum que não vale o lugar na mala? */
export function scrap(hero: Hero, item: Item): boolean {
  const worn = hero.worn[item.slot];
  return worn !== undefined && item.rarity < hero.sift && ratingOf(item) <= ratingOf(worn);
}

/** Melhor do que a que ele tem vestida, ou o lugar está vazio. */
export function better(hero: Hero, item: Item): boolean {
  const worn = hero.worn[item.slot];
  return !worn || ratingOf(item) > ratingOf(worn);
}

/** Melhor sem ter de pensar. Largar uma lendária, desfazer um conjunto ou vestir uma peça rachada é uma escolha: faz-se no caderno, com calma. */
export function plainlyBetter(hero: Hero, item: Item): boolean {
  if (item.crack || !better(hero, item)) return false;
  const worn = hero.worn[item.slot];
  if (!worn) return true;
  if (worn.rarity > item.rarity && worn.rarity === RARITIES.length - 1) return false;
  const after = { ...hero, worn: { ...hero.worn, [item.slot]: item } };
  return setSteps(after).length >= setSteps(hero).length;
}

function takeOut(hero: Hero, id: number): Item | null {
  const at = hero.bag.findIndex((item) => item.id === id);
  return at < 0 ? null : hero.bag.splice(at, 1)[0]!;
}

export function equip(hero: Hero, id: number): boolean {
  const item = takeOut(hero, id);
  if (!item) return false;
  const old = hero.worn[item.slot];
  hero.worn[item.slot] = item;
  if (old) hero.bag.push(old);
  return true;
}

/** A arma nunca se tira: troca-se. */
export function unequip(hero: Hero, slot: Slot): boolean {
  const item = hero.worn[slot];
  if (!item || slot === 'weapon' || hero.bag.length >= BAG_SIZE) return false;
  delete hero.worn[slot];
  hero.bag.push(item);
  return true;
}

export function salvage(hero: Hero, id: number): Cost | null {
  const item = takeOut(hero, id);
  if (!item) return null;
  const gain = salvageOf(item);
  earn(hero, gain, item.tier);
  return gain;
}

/** `tuned`: 0 deixa a raridade à sorte, 1 garante incomum, 2 garante rara. */
export function craft(hero: Hero, order: Required<Pick<Order, 'slot' | 'kind' | 'tier'>>, tuned: number, random: () => number): Item | null {
  if (order.tier > hero.tier || hero.bag.length >= BAG_SIZE || !pay(hero, craftCost(order.slot, order.tier, tuned), order.tier)) return null;
  const item = makeItem({ ...order, id: hero.nextId++, rarity: rollRarity(random, luckOf(hero), tuned) }, random);
  hero.bag.push(item);
  return item;
}

/** Encontra a peça, vestida ou na mala. */
export const itemOf = (hero: Hero, id: number): Item | null => [...Object.values(hero.worn), ...hero.bag].find((item) => item.id === id) ?? null;

export function upgrade(hero: Hero, id: number): boolean {
  const item = itemOf(hero, id);
  if (!item || item.plus >= MAX_UPGRADE || !pay(hero, upgradeCost(item), item.tier)) return false;
  item.plus++;
  return true;
}

export function reforge(hero: Hero, id: number): boolean {
  const item = itemOf(hero, id);
  if (!item || item.tier >= hero.tier || !pay(hero, reforgeCost(item), item.tier + 1)) return false;
  item.tier++;
  item.plus = 0;
  return true;
}

/** Paga para ver o que podia estar no lugar deste atributo. O que lá está só sai se ele quiser: ver `rewrite`. */
export function draft(hero: Hero, id: number, index: number, random: () => number): Affix | null {
  const item = itemOf(hero, id);
  if (!item?.affixes[index] || (item.rewritten && item.rewritten.index !== index) || !pay(hero, rewriteCost(item), item.tier)) return null;
  item.rewritten = { index, times: (item.rewritten?.times ?? 0) + 1 };
  return rewriting(item, index, random);
}

export function rewrite(hero: Hero, id: number, affix: Affix): void {
  const item = itemOf(hero, id);
  if (item?.rewritten) item.affixes[item.rewritten.index] = affix;
}

export function mend(hero: Hero, id: number): boolean {
  const item = itemOf(hero, id);
  if (!item?.crack || !pay(hero, mendCost(item), item.tier)) return false;
  delete item.crack;
  return true;
}

/** Volta a fazer, de memória, uma lendária que já lhe passou pelas mãos. */
export function recall(hero: Hero, order: Required<Pick<Order, 'slot' | 'kind' | 'tier' | 'legend'>>, random: () => number): Item | null {
  if (order.tier > hero.tier || hero.bag.length >= BAG_SIZE || !pay(hero, recallCost(order.slot, order.tier), order.tier)) return null;
  const item = makeItem({ ...order, id: hero.nextId++, rarity: RARITIES.length - 1 }, random);
  hero.bag.push(item);
  return item;
}

/** Quantas peças de cada família traz vestidas. A arma não tem família. */
export function familyCount(hero: Hero): Record<Family, number> {
  const count = Object.fromEntries(FAMILIES.map((family) => [family, 0])) as Record<Family, number>;
  for (const { slot, kind } of Object.values(hero.worn)) if (slot !== 'weapon') count[kind as Family]++;
  return count;
}

/** Os degraus de conjunto que já tem. */
export function setSteps(hero: Hero): SetStep[] {
  const count = familyCount(hero);
  return FAMILIES.flatMap((family) => SETS[family].filter(({ pieces }) => count[family] >= pieces));
}

/** Tudo somado: nível, grelha, equipamento e conjuntos. */
export function modsFor(hero: Hero): Mods {
  const mods = addMods({}, data.perLevel, hero.level - 1);
  for (const id of hero.weave) addMods(mods, nodeOf(id)?.mods ?? {});
  for (const who of hero.heirlooms) addMods(mods, (oaths as Record<string, { heirloom: { mods: Mods } }>)[who]?.heirloom.mods ?? {});
  for (const kind of companyOf(hero)) addMods(mods, kind);
  for (const [who, stage] of Object.entries(hero.works)) addMods(mods, workOf(who)?.mods ?? {}, stage);
  for (const item of Object.values(hero.worn)) {
    const { own, extra } = modsOf(item);
    addMods(addMods(mods, own), extra);
  }
  for (const { mods: more } of setSteps(hero)) if (more) addMods(mods, more);
  addMods(mods, yearMods(hero.years));
  for (const { id, mods: more } of hours.borrowed) if (hero.borrowed.includes(id)) addMods(mods, more as Mods);
  return mods;
}

export const luckOf = (hero: Hero): number => modsFor(hero).luck ?? 0;

export function perksOf(hero: Hero): Perk[] {
  const perks = [...hero.weave.map((id) => nodeOf(id)?.perk), ...Object.values(hero.worn).map(perkOf), ...setSteps(hero).map(({ perk }) => perk)];
  return perks.filter((perk) => perk !== undefined && perk !== null);
}

/** O Lucius que entra na partida. */
export function outfitOf(hero: Hero, base: Pick<Outfit, 'player' | 'abilities'>): Outfit {
  const weapon = hero.worn.weapon!;
  return outfit({ ...base, abilities: shaped(base.abilities, hero.arts) }, modsFor(hero), { form: weapon.kind as Form, power: powerOf(weapon) }, perksOf(hero));
}
