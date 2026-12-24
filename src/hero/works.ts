import data from '../data/evenfall.json' with { type: 'json' };
import { affords, type Hero, pay } from './hero.ts';
import { type Cost, type Material, MATERIALS, TOP_TIER } from './items.ts';
import type { Mods } from './stats.ts';

/** O que há por fazer na casa de cada habitante: três degraus, e cada um dá a Lucius um pouco do mesmo. */
export interface Work {
  name: string;
  /** O material de que leva mais. */
  main: Material;
  mods: Mods;
  stages: { name: string; line: string }[];
}

export const STAGES = 3;
const PEOPLE = data.residents.map(({ model }) => model);
export const workOf = (who: string): Work | null => (data.residents.find(({ model }) => model === who)?.work as unknown as Work | undefined) ?? null;
export const stageOf = (hero: Pick<Hero, 'works'>, who: string): number => hero.works[who] ?? 0;

/** Quanto leva cada degrau: do material principal, e de cada um dos outros. */
const AMOUNTS = [[80, 30], [100, 40], [120, 50]] as const;
const DUST = 150;

/** O próximo degrau pede o metal do capítulo em que a casa voltou, e depois os dois seguintes. */
export const tierFor = (who: string, stage: number): number => Math.min(TOP_TIER - STAGES + 1 + stage, PEOPLE.indexOf(who) + 1 + stage);

export function workCost(who: string, stage: number): Cost {
  const [main, other] = AMOUNTS[stage]!;
  return { ...Object.fromEntries(MATERIALS.map((name) => [name, name === workOf(who)!.main ? main : other])), dust: DUST * tierFor(who, stage) };
}

export const canBuild = (hero: Hero, who: string): boolean =>
  stageOf(hero, who) < STAGES && affords(hero, workCost(who, stageOf(hero, who)), tierFor(who, stageOf(hero, who)));

/** Paga e sobe um degrau. Quem o vê acontecer é a cidade. */
export function build(hero: Hero, who: string): boolean {
  const stage = stageOf(hero, who);
  if (!canBuild(hero, who) || !pay(hero, workCost(who, stage), tierFor(who, stage))) return false;
  hero.works[who] = stage + 1;
  // Uma cidade inteira ensina alguma coisa a quem a levantou.
  if (whole(hero)) hero.gifts++;
  return true;
}

export const built = (hero: Pick<Hero, 'works'>): number => PEOPLE.reduce((sum, who) => sum + stageOf(hero, who), 0);
export const TOTAL_STAGES = PEOPLE.length * STAGES;
export const whole = (hero: Pick<Hero, 'works'>): boolean => built(hero) === TOTAL_STAGES;
