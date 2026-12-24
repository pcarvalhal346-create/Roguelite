import { ALL_BIRDS, episodesOf, evenfall, type Place, placeOf, story, unwritten, visit } from './campaign/atlas.ts';
import { type Board, looseAt, newBoard, pin, restoredBoard } from './campaign/notes.ts';
import { floorsOf, type Hours, hourZone, newHours, restoredHours } from './campaign/hours.ts';
import { recall, remember } from './core/storage.ts';
import { restoredArts } from './hero/arts.ts';
import { restoredYears } from './hero/years.ts';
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
  /** De que versão do jogo é esta gravação; ver `STEPS`. */
  version: number;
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
  /** O que há para fazer depois do fim. */
  hours: Hours;
  /** O quadro da praça: o que há para fazer depois do fim. */
  board: Board;
}

const KEY = 'campanha';
const RECORD = 'recorde.1';
/** A última gravação tal como estava antes de ser convertida: se alguma coisa correr mal, não se perdeu. */
const BEFORE = 'campanha.antes';
/** As gravações antigas só sabiam o número da zona. */
const FIRST_ZONES = ['fratura', 'bosque', 'adro'];

/** Uma gravação de qualquer versão: não se confia em nada do que lá vem. */
type Saved = Partial<Progress> & { zone?: number };
/**
 * O que é preciso fazer a uma gravação para passar de cada versão à seguinte. Acrescenta-se sempre no fim, e nunca
 * se muda o que já lá está: quem não joga há meio ano passa por todos.
 */
const STEPS: readonly ((saved: Saved) => Saved)[] = [
  // 0 → 1: em vez do número da zona, o nome do sítio.
  ({ zone, ...saved }) => {
    const place = zone === undefined ? undefined : FIRST_ZONES[zone];
    return place ? { ...saved, place, story: story.findIndex(({ id }) => id === place) } : saved;
  },
  // 1 → 2: os guardiões já vencidos passaram a ensinar qualquer coisa.
  (saved) => {
    const beaten = Object.keys(saved.cleared ?? {}).filter((id) => placeOf(id)?.boss).length;
    return saved.hero && !saved.hero.arts ? { ...saved, hero: { ...saved.hero, arts: restoredArts(undefined, beaten) } } : saved;
  },
  // 2 → 3: as horas por escrever, e quantas vezes se voltou atrás.
  (saved) => saved,
];
export const VERSION = STEPS.length;

/** Traz uma gravação antiga até à versão de hoje. Uma mais nova do que o jogo fica como está. */
export function migrated(saved: Saved): Saved {
  const from = Math.max(0, Math.floor(Number(saved.version)) || 0);
  return { ...STEPS.slice(from).reduce((now, step) => step(now), saved), version: Math.max(from, VERSION) };
}

export const noStats = (): RunStats => ({ time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0, rewinds: 0 });

export const newProgress = (): Progress => ({
  version: VERSION, place: story[0]!.id, floor: 0, recalled: 0, trail: null, above: null, story: 0, cleared: {}, birds: [], promises: {}, run: null, memoir: newMemoir(), stats: noStats(), hero: newHero(), hours: newHours(), board: newBoard(),
});

export function sumStats(a: RunStats, b: RunStats): RunStats {
  const sum = noStats();
  for (const key of Object.keys(sum) as (keyof RunStats)[]) sum[key] = a[key] + b[key];
  return sum;
}

const count = (value: unknown, most = Infinity): number => Math.max(0, Math.min(most, Math.floor(Number(value)) || 0));

/** Põe uma gravação em ordem. O mapa pode ter mudado entretanto, e uma gravação estragada não pode impedir ninguém de jogar. */
export function restored(raw: Saved): Progress | null {
  const saved = migrated(raw);
  const fresh = newProgress();
  const reached = count(saved.story, story.length);
  const hours = restoredHours(saved.hours);
  const board = restoredBoard(saved.board);
  if (hours.told) pin(board);
  const named = placeOf(saved.place ?? '');
  // Uma hora de que não ficou nada não se retoma: volta-se a casa.
  const place = named === unwritten && !hours.now ? evenfall : named ?? story[Math.min(reached, story.length - 1)]!;
  const inside = place === unwritten;
  if (!inside) hours.now = null;
  const hero = { ...fresh.hero, ...saved.hero };
  hero.arts = restoredArts(saved.hero?.arts, 0);
  hero.years = restoredYears(saved.hero?.years);
  hero.spare = Math.max(0, Math.floor(Number(hero.spare)) || 0);
  if (!inside || !Array.isArray(hero.borrowed)) hero.borrowed = [];
  const stats = sumStats(fresh.stats, { ...fresh.stats, ...saved.stats });
  const floor = place.kind === 'dungeon' || inside ? count(saved.floor, inside ? floorsOf(hours.now!) - 1 : 99) : 0;
  const memories = inside ? 0 : place.zone(place.kind === 'haven' ? chaptersDone(reached) : floor).memories.length;
  // Um rasto só serve no mapa onde foi feito.
  const mapOf = (below: boolean) => (inside ? hourZone(hours.now!, floor) : visit(place, place.kind === 'haven' ? chaptersDone(reached) : floor, count(saved.cleared?.[place.id]), 1, reached, below, hero.guests, looseAt(board, place.id, hours.depth)).zone);
  const usable = (trail: Trail | null | undefined, below: boolean): Trail | null =>
    trail && Array.isArray(trail.groups) && Number.isFinite(trail.at?.x) && fits(trail, mapOf(below)) ? trail : null;
  const above = place.cave ? usable(saved.above, false) : null;
  const trail = saved.above && !above ? null : usable(saved.trail, above !== null);
  const progress: Progress = {
    version: saved.version!, place: place.id, floor, recalled: count(saved.recalled, memories), trail, above, story: reached,
    cleared: Object.fromEntries(Object.entries(saved.cleared ?? {}).filter(([id, n]) => placeOf(id) && count(n) > 0)),
    birds: ALL_BIRDS.filter((id) => saved.birds?.includes(id)),
    promises: Object.fromEntries(Object.entries(saved.promises ?? {}).flatMap(([who, n]) => (episodesOf(who).length && count(n) > 0 ? [[who, count(n, episodesOf(who).length * 3)]] : []))),
    run: place.kind === 'dungeon' ? { paradoxes: saved.run?.paradoxes ?? [], haul: { ...newHaul(), ...saved.run?.haul } } : null,
    memoir: restoredMemoir(saved.memoir),
    stats: Object.values(stats).every(Number.isFinite) ? stats : fresh.stats,
    hero: hero.worn?.weapon ? hero : fresh.hero,
    hours, board,
  };
  const untouched = progress.story === 0 && !progress.recalled && !progress.trail && progress.hero.level === 1;
  return untouched ? null : progress;
}

export function loadProgress(): Progress | null {
  const saved = recall<Saved>(KEY);
  if (!saved || typeof saved !== 'object') return null;
  if ((saved.version ?? 0) < VERSION) remember(BEFORE, saved);
  return restored(saved);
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

/** A história já chegou ao fim? */
export const isOver = ({ story: reached }: Pick<Progress, 'story'>): boolean => reached >= story.length;

/** O que vem a seguir na história, ou Evenfall se já não houver nada. */
export const nextPlace = (progress: Progress): Place => story[progress.story] ?? evenfall;
