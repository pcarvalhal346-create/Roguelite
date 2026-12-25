import { type Trade, TRADES } from './world/harvest.ts';
import { ALL_BIRDS, episodesOf, evenfall, places, type Place, placeOf, promises, type Site, story, unwritten, visit } from './campaign/atlas.ts';
import { type Calendar, newCalendar, restoredCalendar } from './campaign/calendar.ts';
import { type Board, looseAt, newBoard, pin, restoredBoard } from './campaign/notes.ts';
import { floorsOf, type Hours, hourZone, newHours, restoredHours } from './campaign/hours.ts';
import { retold } from './campaign/telling.ts';
import { recall, remember } from './core/storage.ts';
import { restoredArts } from './hero/arts.ts';
import { restoredYears } from './hero/years.ts';
import { type Haul, type Hero, newHaul, newHero } from './hero/hero.ts';
import { type Dye, dyeOf, earned, honorOf, HONORS } from './honors.ts';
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
  /** Os mapas do capítulo por onde já andou, tal como os deixou: pode-se voltar atrás a pé. */
  road: Record<string, Trail>;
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
  calendar: Calendar;
  /** 0 é a vida dele. A partir daí, é a quantidade de vezes que já a começou a contar; ver `campaign/telling.ts`. */
  telling: number;
  /** Quantas vezes montou Tock. */
  rides: number;
  /** Quantas vezes a contou até ao fim. */
  told: number;
  /** O que já se tinha gasto quando se começou a contar. */
  before: RunStats;
  /** Os feitos, e o nome e a cor da capa que escolheu entre os que lhe deram; ver `honors.ts`. */
  honors: string[];
  title: string | null;
  dye: Dye | null;
}

const KEY = 'campanha';
/** A história que se conta outra vez guarda-se à parte: a primeira nunca se perde. */
const TOLD = 'contada';
/** Em qual das duas se jogou por último. */
const LAST = 'ultima';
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
  version: VERSION, place: story[0]!.id, floor: 0, recalled: 0, trail: null, above: null, road: {}, story: 0, cleared: {}, birds: [], promises: {}, run: null, memoir: newMemoir(), stats: noStats(), hero: newHero(), hours: newHours(), board: newBoard(),
  calendar: newCalendar(), telling: 0, rides: 0, told: 0, before: noStats(), honors: [], title: null, dye: null,
});

export function sumStats(a: RunStats, b: RunStats, sign = 1): RunStats {
  const sum = noStats();
  for (const key of Object.keys(sum) as (keyof RunStats)[]) sum[key] = a[key] + b[key] * sign;
  return sum;
}
/** O que se gastou nesta história, sem contar com as outras. */
export const spentHere = ({ stats, before }: Pick<Progress, 'stats' | 'before'>): RunStats => sumStats(stats, before, -1);

/** Em Evenfall e no campo à volta, o andar é quantos capítulos já se acabaram: o que voltou à cidade vê-se dos dois lados. */
const floorAt = ({ kind }: Place, reached: number, floor: number): number => (kind === 'haven' || kind === 'field' ? chaptersDone(reached) : floor);
/** Quantas vezes já se lá foi. O campo torna a crescer sempre que se acaba um sítio qualquer. */
export const visitsTo = (place: Place, cleared: Progress['cleared']): number => (place.kind === 'field' ? Object.values(cleared).reduce((sum, n) => sum + n, 0) : cleared[place.id] ?? 0);

/** O sítio onde se está, ou se vai estar, tal como é hoje e nesta história. Numa noite por acabar, ver `hourZone`. */
export function siteOf({ floor, story: reached, cleared, hero, board, hours, telling, trail, above }: Pick<Progress, 'floor' | 'story' | 'cleared' | 'hero' | 'board' | 'hours' | 'telling'> & Partial<Pick<Progress, 'trail' | 'above'>>, place: Place, below: boolean): Site {
  const times = (above ?? trail)?.times ?? visitsTo(place, cleared);
  const site = visit(place, floorAt(place, reached, floor), times, hero.level, reached, below, hero.guests, looseAt(board, place.id, hours.depth));
  return retold(site, place, telling, times);
}

/** Como ficou este sítio da última vez que se saiu dele a pé, se ainda for o mesmo mapa. */
export function keptAt(progress: Progress, place: Place | null): Trail | null {
  const trail = place && progress.road[place.id];
  return trail && fits(trail, siteOf({ ...progress, floor: 0, trail, above: null }, place, false).zone) ? trail : null;
}

/** De que sítios se guarda como ficaram. */
export const staysPut = (place: Place | undefined): boolean => place?.kind === 'story' || place?.kind === 'field';
/** Quantos mapas se guardam: chegam para um capítulo inteiro. */
const KEPT = 14;
/** Guarda um mapa tal como está. Os mais antigos caem no fim da lista. */
export function keepMap(progress: Progress, place: Place, trail: Trail): void {
  const { [place.id]: _, ...others } = progress.road;
  progress.road = Object.fromEntries([...Object.entries(others), [place.id, trail]].slice(-KEPT));
}

/** Começa a contar tudo outra vez, com o mesmo Lucius, a mesma cidade e o mesmo diário. Só a estrada volta ao princípio. */
export function newTelling(from: Progress): Progress {
  const { hero, birds, promises: kept, memoir, stats, hours, board, calendar, telling, rides, told, honors, title, dye, cleared } = structuredClone(from);
  const asked = Object.fromEntries(Object.entries(cleared).filter(([id]) => promises.some((place) => place.id === id)));
  return { ...newProgress(), hero: { ...hero, borrowed: [] }, birds, promises: kept, memoir, stats, before: { ...stats }, hours: { ...hours, now: null, prize: [] }, board, calendar, telling: telling + 1, rides, told, honors, title, dye, cleared: asked };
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
  hero.trades = Object.fromEntries((Object.keys(TRADES) as Trade[]).map((trade) => [trade, count(saved.hero?.trades?.[trade])]));
  const stats = sumStats(fresh.stats, { ...fresh.stats, ...saved.stats });
  const floor = place.kind === 'dungeon' || inside ? count(saved.floor, inside ? floorsOf(hours.now!) - 1 : 99) : 0;
  const memories = inside ? 0 : place.zone(floorAt(place, reached, floor)).memories.length;
  // Um rasto só serve no mapa onde foi feito.
  const telling = count(saved.telling);
  const cleared = Object.fromEntries(Object.entries(saved.cleared ?? {}).filter(([id, n]) => placeOf(id) && count(n) > 0).map(([id, n]) => [id, count(n)]));
  const mapOf = (below: boolean) => (inside ? hourZone(hours.now!, floor) : siteOf({ floor, story: reached, cleared, hero, board, hours, telling, trail: saved.trail ?? null, above: saved.above ?? null }, place, below).zone);
  const usable = (trail: Trail | null | undefined, below: boolean): Trail | null =>
    trail && Array.isArray(trail.groups) && Number.isFinite(trail.at?.x) && fits(trail, mapOf(below)) ? trail : null;
  const above = place.cave ? usable(saved.above, false) : null;
  const trail = saved.above && !above ? null : usable(saved.trail, above !== null);
  const progress: Progress = {
    version: saved.version!, place: place.id, floor, recalled: count(saved.recalled, memories), trail, above, story: reached,
    // Se o mapa entretanto mudou, `keptAt` dá por isso quando lá se quiser voltar.
    road: Object.fromEntries(Object.entries(saved.road ?? {}).filter(([id, kept]) => staysPut(placeOf(id)) && Array.isArray(kept?.groups) && Number.isFinite(kept.at?.x) && kept.chart)),
    cleared,
    birds: ALL_BIRDS.filter((id) => saved.birds?.includes(id)),
    promises: Object.fromEntries(Object.entries(saved.promises ?? {}).flatMap(([who, n]) => (episodesOf(who).length && count(n) > 0 ? [[who, count(n, episodesOf(who).length * 3)]] : []))),
    run: place.kind === 'dungeon' ? { paradoxes: saved.run?.paradoxes ?? [], haul: { ...newHaul(), ...saved.run?.haul } } : null,
    memoir: restoredMemoir(saved.memoir),
    stats: Object.values(stats).every(Number.isFinite) ? stats : fresh.stats,
    hero: hero.worn?.weapon ? hero : fresh.hero,
    hours, board, calendar: restoredCalendar(saved.calendar), telling, rides: count(saved.rides), told: Math.min(telling, count(saved.told)), before: sumStats(fresh.stats, { ...fresh.stats, ...saved.before }),
    honors: HONORS.map(({ id }) => id).filter((id) => saved.honors?.includes(id)), title: null, dye: null,
  };
  // Quem já jogava antes de haver feitos fica com os que já tinha merecido.
  earned(progress);
  if (honorOf(saved.title ?? null)?.title && progress.honors.includes(saved.title!)) progress.title = saved.title!;
  progress.dye = dyeOf({ dye: saved.dye ?? null, honors: progress.honors });
  const untouched = progress.story === 0 && !progress.recalled && !progress.trail && progress.hero.level === 1;
  return untouched ? null : progress;
}

function load(key: string): Progress | null {
  const saved = recall<Saved>(key);
  if (!saved || typeof saved !== 'object') return null;
  if (key === KEY && (saved.version ?? 0) < VERSION) remember(BEFORE, saved);
  return restored(saved);
}

/** As histórias que estão guardadas, a última em que se jogou primeiro. */
export function loadAll(): Progress[] {
  const saves = [load(KEY), load(TOLD)].filter((save) => save !== null);
  return recall<string>(LAST) === TOLD ? saves.reverse() : saves;
}
/** Está guardada outra história além desta? A vida dele, para quem a está a contar; e ao contrário. */
export const loadOther = ({ telling }: Pick<Progress, 'telling'>): Progress | null => load(telling ? KEY : TOLD);

export function saveProgress(progress: Progress): void {
  const key = progress.telling ? TOLD : KEY;
  remember(key, progress);
  remember(LAST, key);
}

/**
 * As duas histórias num ficheiro que se leva para outro lado. Um browser pode apagar o que guarda sem perguntar,
 * e são vinte horas de jogo.
 */
export function copyOfSaves(): { name: string; text: string } | null {
  const [latest] = loadAll();
  if (!latest) return null;
  const saves = Object.fromEntries([KEY, TOLD, LAST, RECORD].map((key) => [key, recall(key)]).filter(([, value]) => value !== null));
  return { name: `count-to-four-level-${latest.hero.level}.json`, text: JSON.stringify({ game: 'lucius', saves }) };
}

/** Põe um desses ficheiros no lugar do que cá está. Devolve `false`, sem mexer em nada, se não for um deles. */
export function loadCopy(text: string): boolean {
  try {
    const { game, saves } = JSON.parse(text) as { game?: unknown; saves?: Record<string, Saved> };
    if (game !== 'lucius' || !saves) return false;
    const stories = [KEY, TOLD].map((key) => [key, saves[key] ? restored(saves[key]) : null] as const);
    if (stories.every(([, story]) => !story)) return false;
    for (const [key, story] of stories) remember(key, story);
    remember(LAST, (saves[LAST] as unknown) === TOLD && stories[1]![1] ? TOLD : KEY);
    const record = Number(saves[RECORD]);
    if (record > 0 && record < (bestTime() ?? Infinity)) remember(RECORD, record);
    return true;
  } catch {
    return false;
  }
}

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

/** Quantos têm alguma coisa para ensinar. Quem conta a história outra vez já a aprendeu. */
const TEACHERS = places.filter(({ boss }) => boss).length;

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
  if (before === 0 && place.boss) hero.arts.lessons = Math.min(TEACHERS, hero.arts.lessons + 1);
  hero.tier = Math.max(hero.tier, story[progress.story]?.chapter ?? hero.tier);
  return { advanced, chapter: chaptersDone(progress.story) > done, first: before === 0 };
}

/** A história já chegou ao fim? */
export const isOver = ({ story: reached }: Pick<Progress, 'story'>): boolean => reached >= story.length;

/** O que vem a seguir na história, ou Evenfall se já não houver nada. */
export const nextPlace = (progress: Progress): Place => story[progress.story] ?? evenfall;
