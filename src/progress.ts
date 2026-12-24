import { ALL_BIRDS, episodesOf, evenfall, type Place, placeOf, story, visit } from './campaign/atlas.ts';
import { recall, remember } from './core/storage.ts';
import { restoredArts } from './hero/arts.ts';
import { type Haul, type Hero, newHaul, newHero } from './hero/hero.ts';
import { type Memoir, newMemoir, restoredMemoir } from './memoir.ts';
import { fits } from './world/chart.ts';
import type { RunStats, Trail } from './world/world.ts';

/** Uma descida a uma masmorra: o que se escolheu à entrada e o que ainda se pode perder. */
export interface Run {
  paradoxes: string[];
  haul: Haul;
}

/** Até onde chegou a história, e onde está Lucius agora. */
export interface Progress {
  place: string;
  floor: number;
  /** Memórias encontradas na zona, e a última sala que ficou em paz. */
  recalled: number;
  trail: Trail | null;
  /** Lucius desceu a uma gruta: como ficou o mapa lá em cima. */
  above: Trail | null;
  /** Quantas paragens da história já ficaram para trás. */
  story: number;
  /** Andares vencidos em cada masmorra; nos outros sítios, quantas vezes se chegou ao fim. */
  cleared: Record<string, number>;
  birds: string[];
  /** Até onde se ouviu cada habitante; ver `src/campaign/promises.ts`. */
  promises: Record<string, number>;
  run: Run | null;
  /** O diário. */
  memoir: Memoir;
  /** Tudo o que se gastou até aqui, tentativas falhadas incluídas. */
  stats: RunStats;
  hero: Hero;
}

const KEY = 'campanha';
const RECORD = 'recorde.1';
/** As gravações antigas só sabiam o número da zona. */
const FIRST_ZONES = ['fratura', 'bosque', 'adro'];

export const noStats = (): RunStats => ({ time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0 });

export const newProgress = (): Progress => ({
  place: story[0]!.id, floor: 0, recalled: 0, trail: null, above: null, story: 0, cleared: {}, birds: [], promises: {}, run: null, memoir: newMemoir(), stats: noStats(), hero: newHero(),
});

export function sumStats(a: RunStats, b: RunStats): RunStats {
  const sum = noStats();
  for (const key of Object.keys(sum) as (keyof RunStats)[]) sum[key] = a[key] + b[key];
  return sum;
}

const count = (value: unknown, most = Infinity): number => Math.max(0, Math.min(most, Math.floor(Number(value)) || 0));

/** Põe uma gravação em ordem. O mapa pode ter mudado entretanto, e uma gravação estragada não pode impedir ninguém de jogar. */
export function restored(saved: Partial<Progress> & { zone?: number }): Progress | null {
  const fresh = newProgress();
  const old = saved.zone !== undefined ? FIRST_ZONES[saved.zone] : undefined;
  const reached = old ? story.findIndex(({ id }) => id === old) : count(saved.story, story.length);
  const place = placeOf(old ?? saved.place ?? '') ?? story[Math.min(reached, story.length - 1)]!;
  const hero = { ...fresh.hero, ...saved.hero };
  // Quem já tinha vencido guardiões antes de haver lições recebe-as agora.
  hero.arts = restoredArts(saved.hero?.arts, Object.keys(saved.cleared ?? {}).filter((id) => placeOf(id)?.boss).length);
  const stats = sumStats(fresh.stats, { ...fresh.stats, ...saved.stats });
  const floor = place.kind === 'dungeon' ? count(saved.floor, 99) : 0;
  const memories = place.zone(place.kind === 'haven' ? chaptersDone(reached) : floor).memories.length;
  // Um rasto só serve no mapa onde foi feito.
  const usable = (trail: Trail | null | undefined, below: boolean): Trail | null =>
    trail && Array.isArray(trail.groups) && Number.isFinite(trail.at?.x) && fits(trail, visit(place, place.kind === 'haven' ? chaptersDone(reached) : floor, count(saved.cleared?.[place.id]), 1, reached, below, hero.guests).zone) ? trail : null;
  const above = place.cave ? usable(saved.above, false) : null;
  const trail = saved.above && !above ? null : usable(saved.trail, above !== null);
  const progress: Progress = {
    place: place.id, floor, recalled: count(saved.recalled, memories), trail, above, story: reached,
    cleared: Object.fromEntries(Object.entries(saved.cleared ?? {}).filter(([id, n]) => placeOf(id) && count(n) > 0)),
    birds: ALL_BIRDS.filter((id) => saved.birds?.includes(id)),
    promises: Object.fromEntries(Object.entries(saved.promises ?? {}).flatMap(([who, n]) => (episodesOf(who).length && count(n) > 0 ? [[who, count(n, episodesOf(who).length * 3)]] : []))),
    run: place.kind === 'dungeon' ? { paradoxes: saved.run?.paradoxes ?? [], haul: { ...newHaul(), ...saved.run?.haul } } : null,
    memoir: restoredMemoir(saved.memoir),
    stats: Object.values(stats).every(Number.isFinite) ? stats : fresh.stats,
    hero: hero.worn?.weapon ? hero : fresh.hero,
  };
  const untouched = progress.story === 0 && !progress.recalled && !progress.trail && progress.hero.level === 1;
  return untouched ? null : progress;
}

export function loadProgress(): Progress | null {
  const saved = recall<Partial<Progress>>(KEY);
  return saved && typeof saved === 'object' ? restored(saved) : null;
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

/** Quantos capítulos já acabaram, com a história neste ponto. */
export function chaptersDone(reached: number): number {
  const now = story[reached];
  return now ? Math.max(0, now.chapter - 1) : story.at(-1)!.chapter;
}

/** Já se pode ir a este sítio? Onde alguém pediu que se fosse, só depois de o ouvir: ver `standingOf`. */
export const isOpen = (place: Place, { story: reached }: Pick<Progress, 'story'>): boolean => reached >= place.opens;

/** Um sítio acabou. Devolve o que isso muda na história. */
export function complete(progress: Progress, place: Place): { advanced: boolean; chapter: boolean; first: boolean } {
  const { cleared, hero } = progress;
  const before = cleared[place.id] ?? 0;
  cleared[place.id] = place.kind === 'dungeon' ? Math.max(before, progress.floor + 1) : before + 1;
  const now = story[progress.story];
  const advanced = now?.id === place.id && (place.kind !== 'dungeon' || cleared[place.id]! >= place.floors);
  const done = chaptersDone(progress.story);
  if (advanced) progress.story++;
  // De um guardião aprende-se sempre alguma coisa, mas só da primeira vez.
  if (before === 0 && place.boss) hero.arts.lessons++;
  hero.tier = Math.max(hero.tier, story[progress.story]?.chapter ?? hero.tier);
  return { advanced, chapter: chaptersDone(progress.story) > done, first: before === 0 };
}

/** O que vem a seguir na história, ou Evenfall se já não houver nada. */
export const nextPlace = (progress: Progress): Place => story[progress.story] ?? evenfall;
