import { type Episode, episodesOf, type Place, placeOf } from './atlas.ts';
import { chaptersDone, type Progress } from '../progress.ts';
import { earn, gainXp, type Hero, luckOf, stow, xpToNext } from '../hero/hero.ts';
import { type Cost, type Item, makeItem, MATERIALS, rollRarity } from '../hero/items.ts';

/**
 * O que cada habitante de Evenfall pede a Lucius, em quatro episódios. Guarda-se um só número por pessoa:
 * três passos por episódio — por ouvir, na estrada, e de volta com o que se encontrou.
 */
export type Stage = 'waiting' | 'new' | 'road' | 'found' | 'over';

export interface Standing {
  stage: Stage;
  /** Em que episódio vai, a contar do zero. */
  index: number;
  episode: Episode | null;
  /** Onde se passa este episódio. */
  place: Place | null;
}

const STEPS = 3;
export const promiseId = (who: string, index: number): string => `${who}-${index + 1}`;

export function standingOf(progress: Pick<Progress, 'promises' | 'story'>, who: string): Standing {
  const step = progress.promises[who] ?? 0;
  const index = Math.floor(step / STEPS);
  const episode = episodesOf(who)[index] ?? null;
  if (!episode) return { stage: 'over', index, episode, place: null };
  const phase = step % STEPS;
  const stage = phase === 1 ? 'road' : phase === 2 ? 'found' : chaptersDone(progress.story) >= episode.from ? 'new' : 'waiting';
  return { stage, index, episode, place: placeOf(promiseId(who, index)) ?? null };
}

/** Há alguma coisa a dizer a esta pessoa? */
export const calls = (progress: Pick<Progress, 'promises' | 'story'>, who: string): boolean => ['new', 'found'].includes(standingOf(progress, who).stage);

function step(progress: Progress, who: string, from: Stage): boolean {
  if (standingOf(progress, who).stage !== from) return false;
  progress.promises[who] = (progress.promises[who] ?? 0) + 1;
  return true;
}

/** Ouviu o que lhe pediam. */
export const listen = (progress: Progress, who: string): boolean => step(progress, who, 'new');

/** Encontrou tudo. Só conta se ainda ninguém o esperava. */
export const gathered = (progress: Progress, place: Place): boolean =>
  place.whose !== undefined && standingOf(progress, place.whose).place === place && step(progress, place.whose, 'road');

export interface Thanks {
  items: Item[];
  gain: Cost;
  tier: number;
  levels: number;
  /** A última promessa deixa uma coisa que não se troca nem se gasta. */
  heirloom: boolean;
}

/** Quanto do nível ensina uma promessa cumprida, e quanto material se recebe por ela. */
const LESSON = 0.3;
const THANKS = { material: 6, dust: 25 };

/** Cumpriu a promessa: fica com o que lhe dão. */
export function keep(progress: Progress, who: string, random: () => number): Thanks | null {
  const { index } = standingOf(progress, who);
  if (!step(progress, who, 'found')) return null;
  const { hero } = progress;
  const { tier } = hero;
  const heirloom = index === episodesOf(who).length - 1;
  const gain: Cost = { dust: THANKS.dust * tier };
  for (const name of MATERIALS) gain[name] = THANKS.material;
  earn(hero, gain, tier);
  const items = heirloom ? [] : [makeItem({ id: hero.nextId++, tier, rarity: Math.max(index > 0 ? 2 : 1, rollRarity(random, luckOf(hero))) }, random)];
  for (const item of items) stow(hero, item);
  if (heirloom && !hero.heirlooms.includes(who)) {
    hero.heirlooms.push(who);
    hero.gifts++;
  }
  return { items, gain, tier, levels: gainXp(hero, Math.round(xpToNext(hero.level) * LESSON)), heirloom };
}

/** Quantas promessas já se cumpriram, de quantas. */
export function kept(progress: Pick<Progress, 'promises' | 'story'>, people: readonly string[]): [number, number] {
  return [people.reduce((sum, who) => sum + standingOf(progress, who).index, 0), people.reduce((sum, who) => sum + episodesOf(who).length, 0)];
}

export type { Hero };
