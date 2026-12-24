import type { Rules, SkillId, ZoneConfig } from '../config/types.ts';
import { dateOf, pageName } from '../core/dates.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/hours.json' with { type: 'json' };
import { earn, gainXp, type Hero, luckOf, xpToNext } from '../hero/hero.ts';
import { crackChance, type Item, makeItem, RARITIES, type Slot } from '../hero/items.ts';
import type { Mods } from '../hero/stats.ts';
import { generate } from '../worldgen/generate.ts';
import { joined } from '../worldgen/passage.ts';
import { HOURS as AIRS, type Recipe } from '../worldgen/recipe.ts';
import type { Sprawl } from '../worldgen/sprawl.ts';
import { crowdOf, guardians, leadOf, paradoxes, type Realm, realms, seedOf } from './atlas.ts';

/**
 * As horas por escrever: o que há para fazer depois do fim. Cada vez que Lucius voltou atrás deixou uma noite a meio,
 * e em cada uma ficou alguém. O número delas é o das tentativas dele mais os Rewinds de quem joga, e desce quando ele as acaba.
 * Todos os números estão em `src/data/hours.json`.
 */
export type HourMode = keyof typeof data.modes;
export type Focus = keyof typeof data.focus;

interface Mode {
  name: string;
  text: string;
  objective: string;
  wide?: boolean;
  below?: boolean;
  boss?: boolean;
  floors?: number;
  recipe: Partial<Recipe> & { rooms: number };
  par?: { room: number; boss: number };
  /** Quanta gente a mais em cada vaga. */
  swell?: number;
  /** O que este género tem sempre, além do que calhar. */
  rules?: Partial<Rules>;
}
export const MODES = data.modes as unknown as Record<HourMode, Mode>;
export const FOCUS = data.focus as unknown as Record<Focus, { name: string; slots: Slot[] }>;
export const MAX_DEPTH = data.depth.most;

/** O que uma hora pode ter de torto. As que já existiam nas masmorras são as mesmas. */
export interface Modifier {
  id: string;
  name: string;
  text: string;
  rules?: Partial<Rules>;
  recipe?: Partial<Recipe>;
  omen?: Recipe['omen'];
  happenings?: Recipe['happenings'];
  /** Só em mapas abertos; e em que modos não faz sentido. */
  wide?: boolean;
  not?: HourMode[];
  luck: number;
}
export const modifiers: readonly Modifier[] = (data.modifiers as unknown as Modifier[]).map((own) => ({ ...paradoxes.find(({ id }) => id === own.id), ...own }));
export const modifiersOf = (ids: readonly string[]): Modifier[] => modifiers.filter(({ id }) => ids.includes(id));

export interface Borrowed { id: string; name: string; mods: Mods }
export const BORROWED = data.borrowed as readonly Borrowed[];

/** Uma noite deixada a meio, tal como se escolhe e se guarda. O mapa sai todo daqui. */
export interface Hour {
  /** Que tentativa foi. */
  attempt: number;
  depth: number;
  mode: HourMode;
  look: string;
  /** De onde vem quem lá está a mais, se vier. */
  guests: string | null;
  modifiers: string[];
  boss: string | null;
  focus: Focus;
  seed: number;
  /** O que já correu mal, e quanto tempo já levou. */
  falls: number;
  time: number;
  rewinds: number;
  /** Deu com ela num mapa, em vez de a escolher: há mais lá dentro. */
  found?: boolean;
  /** Está numa folha do calendário: ver `calendar.ts`. */
  page?: string;
}

/** O que se guarda de uma hora acabada. */
export interface PastHour extends Pick<Hour, 'attempt' | 'depth' | 'mode' | 'look' | 'boss' | 'falls' | 'time'> {
  nights: number;
}

/** Tudo o que se sabe das horas por escrever. */
export interface Hours {
  /** Maren já lhe disse que elas existem? */
  told: boolean;
  /** Até que profundidade já se pode ir. */
  depth: number;
  /** Noites que já acabaram. */
  closed: number;
  /** Quantas já se acabaram ou largaram: é daqui que saem as propostas seguintes. */
  turn: number;
  /** Quantas seguidas sem uma lendária à escolha. */
  dry: number;
  now: Hour | null;
  /** O que ficou por escolher. */
  prize: Item[];
  best: Partial<Record<HourMode, { depth: number; time: number }>>;
  log: PastHour[];
}

export const newHours = (): Hours => ({ told: false, depth: 1, closed: 0, turn: 0, dry: 0, now: null, prize: [], best: {}, log: [] });
const LOG = 12;

/** Quantas noites faltam: as que ele contou, mais uma por cada Rewind de quem joga, menos as que já se acabaram. */
export const nightsLeft = ({ closed }: Hours, rewinds: number): number => Math.max(0, data.tries + rewinds - closed);

const at = (steps: readonly (readonly number[])[], depth: number): number => steps.filter(([from]) => depth >= from!).at(-1)?.[1] ?? 0;
export const levelOf = (depth: number): number => Math.round(data.depth.level[0]! + data.depth.level[1]! * (depth - 1));
export const floorsOf = ({ mode }: Pick<Hour, 'mode'>): number => MODES[mode].floors ?? 1;
/** Quantas noites acabam com esta. */
export const nightsFor = (depth: number): number => data.nights[0]! + data.nights[1]! * (depth - 1);
/** Em quanto tempo se tem de lá chegar para o prémio ser melhor. */
export const parOf = ({ mode }: Pick<Hour, 'mode'>): number | null => {
  const { par, recipe } = MODES[mode];
  return par ? par.room * recipe.rooms + par.boss : null;
};
/** Chegou a tempo? Onde não há relógio, nunca. */
export const inTime = (hour: Hour): boolean => hour.time <= (parOf(hour) ?? -1);

const clashes = (ids: readonly string[], id: string): boolean => data.clash.some((pair) => pair.includes(id) && pair.some((other) => other !== id && ids.includes(other)));

function draw<T>(from: T[], random: () => number): T {
  return from.splice(Math.floor(random() * from.length), 1)[0]!;
}

/** O que se junta ao lugar: tantas quantas a profundidade pede, sem duas que juntas sejam injustas. */
function twistsFor(depth: number, mode: HourMode, random: () => number, more = 0): string[] {
  const chosen: string[] = [];
  const pool = modifiers.filter(({ wide, not }) => (!wide || MODES[mode].wide) && !not?.includes(mode)).map(({ id }) => id);
  while (chosen.length < at(data.depth.twists, depth) + more && pool.length) {
    const id = draw(pool, random);
    if (!clashes(chosen, id)) chosen.push(id);
  }
  return modifiers.map(({ id }) => id).filter((id) => chosen.includes(id));
}

/** Uma hora feita só da semente: a mesma dá sempre a mesma noite. `more`: quantas coisas tortas a mais do que a profundidade pede. */
export function hourFrom(seed: number, depth: number, { mode, look, focus, more = 0 }: Partial<Pick<Hour, 'mode' | 'look' | 'focus'>> & { more?: number } = {}): Hour {
  const random = createRandom(seed);
  const chosen = mode ?? draw(Object.keys(MODES) as HourMode[], random);
  const { below, boss } = MODES[chosen];
  const where = realms.filter((realm) => !below || realm.champions.length);
  const here = where.find((realm) => realm.look === look) ?? draw([...where], random);
  const others = realms.filter((realm) => realm.look !== here.look);
  return {
    attempt: 1 + Math.floor(random() * data.tries), depth, mode: chosen, look: here.look,
    guests: depth >= data.depth.guests ? draw(others, random).look : null,
    modifiers: twistsFor(depth, chosen, random, more), boss: boss ? draw([...guardians], random).boss : null,
    focus: focus ?? draw(Object.keys(FOCUS) as Focus[], random), seed, falls: 0, time: 0, rewinds: 0,
  };
}

/** A que está por trás de uma porta aberta num mapa: não se sabe qual é, e é à profundidade a que já se vai. */
export const doorHour = ({ turn, depth }: Pick<Hours, 'turn' | 'depth'>, place: string): Hour => ({ ...hourFrom(seedOf(`door ${place} ${turn}`), depth), found: true });

/** As que estão ao alcance a esta profundidade: três noites diferentes umas das outras, e três géneros de prémio. */
export function offersAt({ turn }: Pick<Hours, 'turn'>, depth: number): Hour[] {
  const seed = seedOf(`hour ${turn} ${depth}`);
  const random = createRandom(seed);
  const modes = Object.keys(MODES) as HourMode[];
  const looks = realms.map(({ look }) => look);
  const kinds = Object.keys(FOCUS) as Focus[];
  return Array.from({ length: data.offers }, (_, i) => {
    const mode = draw(modes, random);
    const open = looks.filter((look) => !MODES[mode].below || realms.find((realm) => realm.look === look)!.champions.length);
    const look = open[Math.floor(random() * open.length)]!;
    looks.splice(looks.indexOf(look), 1);
    return hourFrom(seed + 1 + i * 131, depth, { mode, look, focus: draw(kinds, random) });
  });
}

const ALL: SkillId[] = ['debt', 'stasis', 'collapse'];
const FORMS: readonly Sprawl[] = ['web', 'hub', 'ring', 'strand'];
const realmOf = (look: string): Realm => realms.find((realm) => realm.look === look) ?? realms[0]!;
const grouped = (n: number): string => n.toLocaleString('en-US');
export const hourName = ({ attempt, page }: Pick<Hour, 'attempt' | 'page'>): string => (page ? pageName(page) : `Try No. ${grouped(attempt)}`);

/** Quem lá está: a gente do sítio e, mais fundo, dois que nunca se tinham visto por ali. */
function foesOf(hour: Hour, random: () => number): Record<string, number> {
  const { foes } = realmOf(hour.look);
  if (!hour.guests) return foes;
  const strangers = Object.keys(realmOf(hour.guests).foes).filter((id) => !(id in foes));
  const share = Object.values(foes).reduce((a, b) => a + b, 0) * 0.22;
  return { ...foes, ...Object.fromEntries([0, 1].flatMap(() => (strangers.length ? [[draw(strangers, random), share]] : []))) };
}

/** O mapa de uma hora, ou um andar dela. */
export function hourZone(hour: Hour, floor = 0): ZoneConfig {
  const { depth, mode, look, seed, modifiers: ids } = hour;
  const { wide, below, objective, recipe, swell = 1 } = MODES[mode];
  const random = createRandom(seed + floor * 17);
  const realm = realmOf(look);
  const foes = foesOf(hour, createRandom(seed));
  const last = floor + 1 >= floorsOf(hour);
  const guardian = last ? guardians.find(({ boss }) => boss === hour.boss) : undefined;
  const twists = modifiersOf(ids);
  const add = (key: 'elites' | 'sides') => twists.reduce((sum, twist) => sum + (twist.recipe?.[key] ?? 0), 0);
  const names = [...(realm.champions.length ? realm.champions : realms.flatMap(({ champions }) => champions))];
  const level = levelOf(depth);
  const crowd = crowdOf(Math.min(level, 40));
  const omen = twists.find((twist) => twist.omen)?.omen;
  const notes = [...data.tried] as [string, string][];
  const drawn = generate({
    ...crowd, weight: (crowd.weight ?? 3) * swell, ...recipe,
    id: `hour-${mode}-${look}-${seed}-${floor}`, chapter: `${realm.title} · Depth ${depth}`, name: floorsOf(hour) > 1 ? `${hourName(hour)} · Floor ${floor + 1}` : hourName(hour), objective, look, level, seed: seed + floor * 1009,
    skills: ALL, story: {}, foes, sides: (recipe.sides ?? 0) + add('sides'), elites: 2 + add('elites'), ambush: 0.35,
    ...(guardian ? { boss: guardian.boss, summons: guardian.summons } : { champion: [leadOf(foes, random), draw(names, random)] as const }),
    ...(omen ? { omen } : {}), ...(below ? { below } : {}), ...(below ? {} : { air: ids.includes('dark') ? 'night' : AIRS[Math.floor(random() * AIRS.length)]! }),
    ...(wide ? { wide: FORMS[Math.floor(random() * FORMS.length)]!, happenings: twists.flatMap((twist) => twist.happenings ?? []) } : {}),
    ...(mode === 'wander' ? { keepsakes: [0, 1, 2].map(() => draw(notes, random)).sort((a, b) => number(a[0]) - number(b[0])) } : {}),
  });
  const par = parOf(hour);
  // De um andar para o outro desce-se; da noite sai-se por onde se entrou, que é por uma Fratura.
  return { night: true, ...(last ? drawn : joined(drawn, { next: { kind: 'stairs', name: 'the next floor' } })), ...(par !== null ? { par: Math.max(0, par - hour.time) } : {}), ...(below ? { below: true, scenery: { ...drawn.scenery, ruins: [] } } : {}) };
}
const number = (name: string): number => Number(name.replace(/\D/g, ''));

/** As regras de uma hora: as dela, os dons que a profundidade dá, e guardiões que também sabem voltar atrás. */
export function hourRules({ depth, mode, modifiers: ids }: Pick<Hour, 'depth' | 'mode' | 'modifiers'>): { rules: Partial<Rules>; luck: number } {
  const twists = modifiersOf(ids);
  const rules: Partial<Rules> = Object.assign({ gifts: at(data.depth.gifts, depth), returns: at(data.depth.returns, depth) }, ...twists.map(({ rules }) => rules ?? {}));
  const crowd = (rules.crowd ?? 0) + (MODES[mode].rules?.crowd ?? 0);
  return {
    rules: { ...rules, ...(crowd ? { crowd } : {}) },
    luck: twists.reduce((sum, { luck }) => sum + luck, 0) + depth * 5,
  };
}

/** O que alguém deixou no patamar: três coisas, para escolher uma. Duram até ao fundo. */
export function lentAt({ seed }: Hour, floor: number, has: readonly string[]): Borrowed[] {
  const random = createRandom(seed + 9001 * (floor + 1));
  const left = BORROWED.filter(({ id }) => !has.includes(id));
  return Array.from({ length: Math.min(3, left.length) }, () => draw(left, random));
}

/** O que se ganhou por acabar uma hora. As peças ficam à espera de que se escolha uma. */
export interface Closing {
  hour: Hour;
  nights: number;
  opened: number;
  /** Chegou antes do sino. */
  early: boolean;
  /** Abriu a profundidade seguinte. */
  deeper: number | null;
  spare: number;
  dust: number;
  levels: number;
  years: number;
  items: Item[];
}

/** Quantas peças ainda estão em cima da mesa. Cada queda tira uma, mas nunca a última. */
export const piecesFor = ({ falls }: Pick<Hour, 'falls'>): number => Math.max(1, data.prize.pieces - falls);

/** A sorte de cada peça ser lendária. */
export const legendChance = (hour: Hour): number => data.prize.legend[0]! + data.prize.legend[1]! * hour.depth + (inTime(hour) ? data.prize.bonus : 0) + (hour.found ? data.prize.found : 0);

function prizesFor(hero: Hero, hours: Hours, hour: Hour): Item[] {
  // Sai da semente: voltar a abrir o jogo não muda o que lá está.
  const random = createRandom(hour.seed * 7 + 3);
  const { slots } = FOCUS[hour.focus];
  const top = RARITIES.length - 1;
  const items: Item[] = [];
  const luck = 1 + luckOf(hero) / 200;
  for (let i = 0, tries = 0; i < piecesFor(hour) && tries < 60; tries++) {
    const slot = slots[(i + tries) % slots.length]!;
    // A primeira é do género que ele usa: assim há sempre uma que serve.
    const usual = hero.worn[slot]?.kind;
    const legendary = (i === 0 && hours.dry + 1 >= data.prize.sure) || random() < legendChance(hour) * luck;
    const item = makeItem({ id: hero.nextId, tier: hero.tier, rarity: legendary ? top : top - 1, slot, ...(i === 0 && usual ? { kind: usual } : {}), deep: true, cracked: random() < crackChance(hour.depth) * 2 }, random);
    if (items.some((other) => (item.rarity === top && other.legend === item.legend) || (other.slot === slot && other.kind === item.kind && other.rarity === item.rarity))) continue;
    hero.nextId++;
    items.push(item);
    i++;
  }
  return items;
}

/** Uma folha já assinada joga-se só pelos carimbos: não há mais nada lá dentro. */
function replayed(hours: Hours, hero: Hero): Closing {
  const hour = hours.now!;
  hours.now = null;
  hero.borrowed = [];
  return { hour, nights: 0, opened: hour.rewinds, early: inTime(hour), deeper: null, spare: 0, dust: 0, levels: 0, years: 0, items: [] };
}

/** A noite acabou, e foi até ao fim. `paid`: já se recebeu por ela. */
export function closeHour(hours: Hours, hero: Hero, paid = false): Closing {
  if (paid) return replayed(hours, hero);
  const hour = hours.now!;
  const { depth, mode, attempt, look, boss, falls, time } = hour;
  const early = inTime(hour);
  const nights = nightsFor(depth);
  const [base, step, bonus] = data.spare as [number, number, number];
  const spare = Math.round(base + step * depth + (early ? bonus : 0));
  const dust = data.prize.dust[0]! + data.prize.dust[1]! * depth;
  const items = prizesFor(hero, hours, hour);
  const deeper = depth === hours.depth && depth < MAX_DEPTH ? depth + 1 : null;
  const best = hours.best[mode];
  if (!best || depth > best.depth || (depth === best.depth && time < best.time)) hours.best[mode] = { depth, time };
  Object.assign(hours, {
    closed: hours.closed + nights, turn: hours.turn + 1, now: null, prize: items, depth: deeper ?? hours.depth,
    dry: items.some(({ rarity }) => rarity === RARITIES.length - 1) ? 0 : hours.dry + 1,
    log: [{ attempt, depth, mode, look, boss, falls, time, nights }, ...hours.log].slice(0, LOG),
  });
  hero.borrowed = [];
  hero.spare += spare;
  earn(hero, { dust, metal: data.prize.materials, cloth: data.prize.materials, glass: data.prize.materials }, hero.tier);
  const { lived } = hero.years;
  const levels = gainXp(hero, Math.round(xpToNext(hero.level) * data.prize.xp));
  return { hour, nights, opened: hour.rewinds, early, deeper, spare, dust, levels, years: hero.years.lived - lived, items };
}

/** Largou-a a meio: essa noite já não se apanha, e aparecem outras. */
export function dropHour(hours: Hours, hero: Hero): void {
  hours.now = null;
  hours.turn++;
  hero.borrowed = [];
}

const whole = (value: unknown, least: number, most = Infinity): number => Math.max(least, Math.min(most, Math.floor(Number(value)) || least));

/** Uma hora guardada só serve se tudo o que ela diz ainda existir. */
export function restoredHour(saved: Partial<Hour> | null | undefined): Hour | null {
  if (!saved || !(saved.mode! in MODES) || !Number.isFinite(saved.seed)) return null;
  const again = hourFrom(saved.seed!, whole(saved.depth, 1, MAX_DEPTH), { mode: saved.mode!, ...(saved.look ? { look: saved.look } : {}), ...(saved.focus! in FOCUS ? { focus: saved.focus! } : {}) });
  return {
    ...again, attempt: whole(saved.attempt, 1), falls: whole(saved.falls, 0), time: Math.max(0, Number(saved.time) || 0), rewinds: whole(saved.rewinds, 0),
    guests: realms.some(({ look }) => look === saved.guests) ? saved.guests! : again.guests,
    modifiers: modifiers.map(({ id }) => id).filter((id) => saved.modifiers?.includes(id)),
    boss: again.boss && guardians.some(({ boss }) => boss === saved.boss) ? saved.boss! : again.boss,
    ...(saved.found === true ? { found: true } : {}), ...(dateOf(saved.page) ? { page: saved.page! } : {}),
  };
}

/** Põe em ordem o que se guardou das horas. Quem não tinha nada começa do princípio. */
export function restoredHours(saved: Partial<Hours> | undefined): Hours {
  const fresh = newHours();
  if (!saved || typeof saved !== 'object') return fresh;
  return {
    told: saved.told === true, depth: whole(saved.depth, 1, MAX_DEPTH), closed: whole(saved.closed, 0), turn: whole(saved.turn, 0), dry: whole(saved.dry, 0),
    now: restoredHour(saved.now), prize: Array.isArray(saved.prize) ? saved.prize.filter((item) => item && Number.isFinite(item.tier)) : [],
    best: Object.fromEntries(Object.entries(saved.best ?? {}).filter(([mode, best]) => mode in MODES && Number.isFinite(best?.time))), log: Array.isArray(saved.log) ? saved.log.filter(({ mode }) => mode in MODES).slice(0, LOG) : [],
  };
}
