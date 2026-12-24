import { campaign } from './config/index.ts';
import { recall, remember } from './core/storage.ts';
import { type Hero, newHero } from './hero/hero.ts';
import type { RunStats } from './world/world.ts';

/** Até onde chegou a história: recomeça-se na última memória encontrada. */
export interface Progress {
  zone: number;
  recalled: number;
  /** Tudo o que se gastou até aqui, tentativas falhadas incluídas. */
  stats: RunStats;
  hero: Hero;
}

const KEY = 'campanha';
const RECORD = 'recorde.1';

export const noStats = (): RunStats => ({ time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0 });

export function sumStats(a: RunStats, b: RunStats): RunStats {
  const sum = noStats();
  for (const key of Object.keys(sum) as (keyof RunStats)[]) sum[key] = a[key] + b[key];
  return sum;
}

/** O que ficou guardado, se ainda fizer sentido: o mapa pode ter mudado entretanto. */
export function loadProgress(): Progress | null {
  const saved = recall<Progress>(KEY);
  const zone = campaign[saved?.zone ?? -1];
  if (!saved || !zone || (saved.zone === 0 && !saved.recalled && !((saved.hero?.level ?? 1) > 1))) return null;
  const recalled = Math.min(Number(saved.recalled) || 0, zone.memories.length);
  const stats = sumStats(noStats(), { ...noStats(), ...saved.stats });
  // Uma gravação antiga ou estragada não pode impedir ninguém de jogar.
  const hero = { ...newHero(), ...saved.hero };
  return { zone: saved.zone, recalled, stats: Object.values(stats).every(Number.isFinite) ? stats : noStats(), hero: hero.worn?.weapon ? hero : newHero() };
}

export const saveProgress = (progress: Progress | null): void => remember(KEY, progress);

export const bestTime = (): number | null => recall<number>(RECORD);

/** Guarda o tempo se for o melhor, e diz se foi. */
export function setBestTime(time: number): boolean {
  const best = bestTime();
  if (best !== null && best <= time) return false;
  remember(RECORD, time);
  return true;
}
