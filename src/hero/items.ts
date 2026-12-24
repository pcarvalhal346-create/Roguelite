import data from '../data/items.json' with { type: 'json' };
import { addMods, type Form, type Mods, type Perk, type Stat } from './stats.ts';

export type Slot = keyof typeof data.slots;
export type Family = keyof typeof data.families;
export type Material = keyof typeof data.materials;

export const SLOTS = Object.keys(data.slots) as Slot[];
export const FORMS = Object.keys(data.forms) as Form[];
export const FAMILIES = Object.keys(data.families) as Family[];
export const MATERIALS = Object.keys(data.materials) as Material[];
export const RARITIES = data.rarities;
export const TOP_TIER = data.tiers.length;
export const MAX_UPGRADE = data.upgrade.max;
const LEGENDARY = RARITIES.length - 1;

export interface Affix {
  stat: Stat;
  /** Sorte da peça, de 0 a 1. */
  roll: number;
}

/** Uma peça de equipamento. Guarda-se isto; os números calculam-se. */
export interface Item {
  id: number;
  slot: Slot;
  /** A forma, se for uma arma; a família, se não for. */
  kind: Form | Family;
  /** De 1 a 8. */
  tier: number;
  /** De 0 (comum) a 4 (lendária). */
  rarity: number;
  /** Quantas vezes foi melhorada. */
  plus: number;
  affixes: Affix[];
  /** Sendo lendária, qual delas é: a regra que traz. As mais antigas não o dizem, e são a primeira do seu lugar. */
  legend?: Perk;
  /** Está rachada: dá mais do que devia, e tira outra coisa. Só vem das horas por escrever. */
  crack?: Affix;
  /** O atributo que já foi reescrito, e quantas vezes: nos outros já não se mexe. */
  rewritten?: { index: number; times: number };
}

export interface Legend {
  form?: Form;
  name: string;
  perk: Perk;
  flavor: string;
  /** Só aparece nas horas por escrever. */
  deep?: boolean;
}

/** Todas as lendárias deste lugar que cabem nesta forma. A primeira é a que os guardiões têm. */
export const legendsFor = (slot: Slot, kind?: Form | Family): Legend[] =>
  (data.legends[slot] as Legend[]).filter(({ form }) => !form || kind === undefined || form === kind);

export const ALL_LEGENDS = SLOTS.flatMap((slot) => legendsFor(slot).map((legend) => ({ ...legend, slot })));

export const legendOf = ({ slot, kind, rarity, legend }: Item): Legend | null => {
  if (rarity !== LEGENDARY) return null;
  const all = legendsFor(slot, kind);
  return all.find(({ perk }) => perk === legend) ?? all[0] ?? null;
};

/** O que um conjunto dá a partir de cada número de peças: números, ou uma regra. */
export interface SetStep {
  pieces: number;
  mods?: Mods;
  perk?: Perk;
}
export const SETS = data.sets as Record<Family, SetStep[]>;

/** A mesma peça, sem a racha. */
export const whole = ({ crack: _, ...item }: Item): Item => item;

/** Quanto vale um atributo num tier, com a sorte dada. */
function valueOf(stat: Stat, tier: number, share: number): number {
  const [low, high] = (data.values as unknown as Record<string, [number, number]>)[stat]!;
  const value = (low + ((high - low) * (tier - 1)) / (TOP_TIER - 1)) * share;
  // Os pequenos precisam de casas decimais; os outros leem-se melhor inteiros.
  return high < 6 ? Math.round(value * 10) / 10 : Math.max(1, Math.round(value));
}

/** O que uma racha tira. Não depende do tier: dói sempre o mesmo. */
export function flawOf({ crack }: Item): Mods | null {
  if (!crack) return null;
  const [low, high] = (data.crack.flaws as unknown as Record<string, [number, number]>)[crack.stat] ?? [0, 0];
  return { [crack.stat]: -Math.round(low + (high - low) * crack.roll) };
}

/** Quanto vale um atributo nesta peça. */
export const affixValue = ({ tier, plus, crack }: Item, { stat, roll }: Affix): number =>
  valueOf(stat, tier, (0.6 + 0.4 * roll) * (1 + plus * data.upgrade.worth) * (crack ? data.crack.worth : 1));

/** O que a peça dá, separado para o ecrã: o que é dela e o que lhe calhou. */
export function modsOf(item: Item): { own: Mods; extra: Mods } {
  const wild = item.crack ? data.crack.worth : 1;
  const worth = RARITIES[item.rarity]!.worth * (1 + item.plus * data.upgrade.worth) * wild;
  const own: Mods = {};
  if (item.slot !== 'weapon') {
    const shares = (data.slots[item.slot] as unknown as Record<string, Record<string, number>>)[item.kind]!;
    for (const [stat, share] of Object.entries(shares)) own[stat as Stat] = valueOf(stat as Stat, item.tier, share * worth);
  }
  const extra: Mods = {};
  for (const affix of item.affixes) addMods(extra, { [affix.stat]: affixValue(item, affix) });
  return { own, extra: addMods(extra, flawOf(item) ?? {}) };
}

/** Quanto a arma multiplica todo o dano. */
export const powerOf = ({ tier, rarity, plus, crack }: Item): number =>
  (crack ? data.crack.power : 1) * data.weaponGrowth ** (tier - 1) * (1 + (RARITIES[rarity]!.worth - 1) * 0.45) * (1 + plus * data.upgrade.worth * 0.8);

export const perkOf = (item: Item): Perk | null => legendOf(item)?.perk ?? null;
export const flavorOf = (item: Item): string => legendOf(item)?.flavor ?? '';

export function nameOf(item: Item): string {
  if (item.crack) return `Cracked ${nameOf(whole(item))}`;
  const legend = legendOf(item);
  if (legend) return legend.name;
  const metal = data.tiers[item.tier - 1]!;
  if (item.slot === 'weapon') return `${metal} ${data.forms[item.kind as Form].name}`;
  return `${data.families[item.kind as Family].name}’s ${metal} ${data.slots[item.slot].name}`;
}

/** Um número só, para comparar peças de relance. */
export function ratingOf(item: Item): number {
  const spread = 0.12 * item.affixes.reduce((sum, { roll }) => sum + 0.6 + 0.4 * roll, 0);
  const worth = RARITIES[item.rarity]!.worth + spread + (perkOf(item) ? 0.2 : 0);
  return Math.round(100 * data.weaponGrowth ** (item.tier - 1) * worth * (1 + item.plus * data.upgrade.worth) * (item.crack ? data.crack.power : 1));
}

/** Sorteia a raridade. `luck` é uma percentagem que só mexe no que não é comum. */
export function rollRarity(random: () => number, luck = 0, atLeast = 0): number {
  const weights = RARITIES.map(({ weight }, i) => (i < atLeast ? 0 : i === 0 ? weight : weight * (1 + luck / 100)));
  let left = random() * weights.reduce((a, b) => a + b);
  return Math.max(atLeast, weights.findIndex((weight) => (left -= weight) < 0));
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

export interface Order {
  id: number;
  tier: number;
  rarity: number;
  slot?: Slot;
  kind?: Form | Family;
  /** Sendo lendária: esta, ou uma das que só há no fundo. */
  legend?: Perk;
  deep?: boolean;
  cracked?: boolean;
}

export function makeItem({ id, tier, rarity, slot, kind, legend, deep, cracked }: Order, random: () => number): Item {
  const where = slot ?? pick(SLOTS, random);
  const what = kind ?? pick<Form | Family>(where === 'weapon' ? FORMS : FAMILIES, random);
  const pool = [...(data.affixes[where] as Stat[])];
  const affixes = Array.from({ length: RARITIES[rarity]!.affixes + (cracked ? 1 : 0) }, (): Affix => {
    const [stat] = pool.splice(Math.floor(random() * pool.length), 1);
    return { stat: stat!, roll: random() };
  });
  const item: Item = { id, slot: where, kind: what, tier, rarity, plus: 0, affixes };
  if (rarity === LEGENDARY) item.legend = legend ?? pick(legendsFor(where, what).filter((each) => deep || !each.deep), random).perk;
  if (cracked) item.crack = { stat: pick(Object.keys(data.crack.flaws) as Stat[], random), roll: random() };
  return item;
}

/** A sorte de uma peça vir rachada, a cada profundidade. */
export const crackChance = (depth: number): number => data.crack.chance[0]! + data.crack.chance[1]! * depth;

/** Tudo o que se pode gastar. `spare` são os Segundos de Sobra, que só há depois do fim. */
export type Good = Material | 'dust' | 'spare';
export type Cost = Partial<Record<Good, number>>;

const costOf = (slot: Slot): Partial<Record<Material, number>> => data.slots[slot].cost;
const scaled = (cost: Partial<Record<Material, number>>, by: number): Cost =>
  Object.fromEntries(Object.entries(cost).map(([name, n]) => [name, Math.max(1, Math.ceil(n * by))]));

/** Fazer uma peça de raiz. A afinação gasta pó e garante pelo menos uma raridade. */
export const craftCost = (slot: Slot, tier: number, tuned: number): Cost => ({ ...costOf(slot), dust: [4, 14, 60][tuned]! * tier });
/** Mais um grau na mesma peça. */
export const upgradeCost = ({ slot, tier, plus, rarity }: Item): Cost => ({ ...scaled(costOf(slot), 0.35 * (plus + 1)), dust: Math.round((5 + 4 * plus) * tier * (1 + rarity * 0.3)) });
/** Passar a peça ao tier seguinte sem perder o que tem. Paga-se em material do tier novo. */
export const reforgeCost = ({ slot, tier, rarity }: Item): Cost => ({ ...scaled(costOf(slot), 0.8), dust: Math.round(12 * (tier + 1) * (1 + rarity * 0.5)) });
/** O que se recupera ao desfazer. */
export function salvageOf({ slot, tier, rarity, plus }: Item): Cost {
  return { ...scaled(costOf(slot), 0.25), dust: Math.round((3 + 2 * plus) * tier * [1, 2, 4.5, 11, 30][rarity]!) };
}

const { rework } = data;
/** Reescrever um atributo. Cada vez na mesma peça custa mais, até um limite. */
export function rewriteCost({ tier, rewritten }: Item): Cost {
  const [first, each, most] = rework.rewrite as [number, number, number];
  return { spare: Math.min(most, first + each * (rewritten?.times ?? 0)), dust: rework.dust * tier };
}
/** Fechar uma racha: fica o que ela trouxe a mais, e vai-se o que tirava. */
export const mendCost = ({ slot }: Item): Cost => ({ spare: rework.mend, ...scaled(costOf(slot), 0.5) });
/** Voltar a fazer uma lendária que já se teve nas mãos. */
export const recallCost = (slot: Slot, tier: number): Cost => ({ spare: rework.recall, ...craftCost(slot, tier, 2) });

/** O que podia lá estar em vez deste: outro atributo que a peça ainda não tenha, ou o mesmo com outra sorte. */
export function rewriting({ slot, affixes }: Item, index: number, random: () => number): Affix {
  const taken = affixes.filter((_, i) => i !== index).map(({ stat }) => stat);
  const pool = (data.affixes[slot] as Stat[]).filter((stat) => !taken.includes(stat));
  return { stat: pick(pool, random), roll: rework.least + (1 - rework.least) * random() };
}
