import data from '../data/notes.json' with { type: 'json' };
import { bestiary } from '../config/index.ts';
import { createRandom } from '../core/random.ts';
import { earn, gainXp, type Hero, xpToNext } from '../hero/hero.ts';
import type { Cost } from '../hero/items.ts';
import type { World } from '../world/world.ts';
import { guardians, placeOf, story } from './atlas.ts';

/**
 * O quadro da praça, depois do fim: três papéis, e aparece outro sempre que se tira um. O primeiro é sempre um boato —
 * alguém viu um guardião à solta num sítio da história, e é lá que ele está.
 */
export type NoteKind = keyof typeof data.kinds;
const NOTES = data.notes as readonly { who: string; kind: NoteKind; text: string; thanks: string }[];

export interface Note {
  /** Qual dos papéis, ou qual dos boatos. */
  id: number;
  kind: NoteKind;
  need: number;
  have: number;
  /** Onde anda quem se viu, e quem é. */
  place?: string;
  boss?: string;
}

export interface Board {
  notes: Note[];
  /** Quantos papéis já saíram do quadro: é daqui que se sorteiam os seguintes. */
  turn: number;
  done: number;
  /** Os últimos que lá estiveram, para não se repetirem logo. */
  recent: number[];
  /** Quantas vezes já se deitou a descansar cada guardião à solta. */
  strays: Record<string, number>;
}

export const newBoard = (): Board => ({ notes: [], turn: 0, done: 0, recent: [], strays: {} });

/** Onde pode andar um guardião à solta: nos mapas abertos da história. */
const ROAMS = story.filter(({ boss, cave, kind, id }) => kind === 'story' && !boss && (cave !== undefined || /-\d+$/.test(id)));

function rumor(board: Board, random: () => number): Note {
  const { boss } = guardians[Math.floor(random() * guardians.length)]!;
  return { id: Math.floor(random() * data.rumors.length), kind: 'stray', need: 1, have: 0, boss, place: ROAMS[(board.turn * 7 + Math.floor(random() * 5)) % ROAMS.length]!.id };
}

function errand(board: Board, random: () => number): Note {
  const kinds = board.notes.map(({ kind }) => kind);
  const free = NOTES.map((note, id) => ({ ...note, id })).filter(({ id, kind }) => !board.recent.includes(id) && !kinds.includes(kind));
  const { id, kind } = free[Math.floor(random() * free.length)]!;
  const [low, high] = data.kinds[kind].need as [number, number];
  return { id, kind, need: low + Math.floor(random() * (high - low + 1)), have: 0 };
}

/** Põe papéis no quadro até estar cheio. */
export function pin(board: Board): Board {
  while (board.notes.length < data.open) {
    const random = createRandom(board.turn * 7919 + 17);
    const wild = !board.notes.some(({ kind }) => kind === 'stray');
    const note = wild ? rumor(board, random) : errand(board, random);
    board.turn++;
    if (wild) board.notes.unshift(note);
    else {
      board.notes.push(note);
      board.recent = [note.id, ...board.recent].slice(0, data.recent);
    }
  }
  return board;
}

export const isDone = ({ have, need }: Note): boolean => have >= need;

const lowered = (name: string): string => name.replace(/^(The|An?) /, (article) => article.toLowerCase());

/** O papel tal como lá está escrito: quem o pôs, o que diz, e o que diz depois. */
export function wordsOf(note: Note): { who: string; text: string; thanks: string } {
  const { who, text, thanks } = note.kind === 'stray' ? data.rumors[note.id]! : NOTES[note.id]!;
  const names: Record<string, string> = { foe: note.boss ? bestiary[note.boss]!.name : '', place: note.place ? placeOf(note.place)!.name : '' };
  // No meio de uma frase os nomes perdem a maiúscula do artigo.
  const said = text.replace(/\{(\w+)\}/g, (_, key: string, at: number) => (at === 0 || /[.!?] $/.test(text.slice(0, at)) ? names[key]! : lowered(names[key]!)));
  return { who, text: said, thanks };
}
export const trackOf = ({ kind, boss, place }: Note): string => (kind === 'stray' ? `${bestiary[boss!]!.name}, at ${lowered(placeOf(place!)!.name)}` : data.kinds[kind].track);

/** O que se recebe por ele. */
export function payOf({ kind }: Note): Cost {
  const { worth } = data.kinds[kind];
  const { dust, spare, materials } = data.pay;
  return { spare: Math.round(spare * worth) + 1, dust: dust * worth, metal: materials * worth, cloth: materials * worth, glass: materials * worth };
}

/** Tira do quadro um papel já feito, e recebe. Vem outro para o lugar dele. */
export function redeem(board: Board, hero: Hero, note: Note): { gain: Cost; levels: number; years: number } | null {
  if (!isDone(note) || !board.notes.includes(note)) return null;
  const gain = payOf(note);
  const { lived } = hero.years;
  earn(hero, gain, hero.tier);
  const levels = gainXp(hero, Math.round(xpToNext(hero.level) * data.pay.lesson * data.kinds[note.kind].worth));
  board.done++;
  board.notes = board.notes.filter((one) => one !== note);
  pin(board);
  return { gain, levels, years: hero.years.lived - lived };
}

/** Este não. Os papéis não se ofendem. */
export function unpin(board: Board, note: Note): void {
  board.notes = board.notes.filter((one) => one !== note);
  pin(board);
}

/** Conta mais um para quem estiver à espera disto. Devolve os que ficaram feitos agora. */
export function tally(board: Board, kind: NoteKind, by = 1): Note[] {
  return board.notes.filter((note) => {
    if (note.kind !== kind || isDone(note)) return false;
    note.have = Math.min(note.need, note.have + by);
    return isDone(note);
  });
}

/** Quem anda à solta neste sítio, se alguém o viu lá e ele ainda lá estiver. */
export interface Loose {
  boss: string;
  level: number;
  /** A sorte de ele largar a peça lendária. */
  chance: number;
}
export function looseAt(board: Board, place: string, depth: number): Loose | null {
  const note = board.notes.find((one) => one.kind === 'stray' && one.place === place && !isDone(one));
  if (!note) return null;
  return { boss: note.boss!, level: Math.round(data.stray.level[0]! + data.stray.level[1]! * depth), chance: board.strays[note.boss!] ? data.stray.again : data.stray.sure };
}

/** Vai contando o que se faz nos mapas, seja onde for. `onDone`: há um papel para ir buscar. */
export function watchBoard(board: Board, world: World, onDone: (note: Note) => void): void {
  const { events, zone } = world;
  const count = (kind: NoteKind) => tally(board, kind).forEach(onDone);
  events.on('enemyDied', ({ enemy: { spawn, spent, gone, config } }) => {
    if (spent || gone) return;
    if (spawn.stray) {
      board.strays[spawn.type] = (board.strays[spawn.type] ?? 0) + 1;
      return count('stray');
    }
    count('foes');
    if (spawn.champion || config.boss) count('names');
    else if (spawn.elite) count('elders');
  });
  events.on('gathered', () => count('nodes'));
  events.on('chestOpened', () => count('chests'));
  events.on('perfectDodge', () => count('skips'));
  events.on('taleEnded', ({ worth }) => worth >= 0 && count('tales'));
  events.on('zoneCompleted', () => zone.hollow && count('caves'));
}

const whole = (value: unknown, least: number, most = Infinity): number => Math.max(least, Math.min(most, Math.floor(Number(value)) || least));

/** Um papel guardado só serve se ainda houver o que ele diz. O que faltar volta a encher-se. */
export function restoredBoard(saved: Partial<Board> | undefined): Board {
  const fresh = newBoard();
  if (!saved || typeof saved !== 'object') return fresh;
  const known = (note: Partial<Note> | null): note is Note =>
    !!note && (note.kind === 'stray'
      ? data.rumors[note.id!] !== undefined && guardians.some(({ boss }) => boss === note.boss) && ROAMS.some(({ id }) => id === note.place)
      : note.kind! in data.kinds && NOTES[note.id!]?.kind === note.kind);
  const notes = (Array.isArray(saved.notes) ? saved.notes : []).filter(known).slice(0, data.open).map((note) => {
    const need = whole(note.need, 1, 99);
    return { ...note, need, have: whole(note.have, 0, need) };
  });
  return {
    notes, turn: whole(saved.turn, 0), done: whole(saved.done, 0), recent: (Array.isArray(saved.recent) ? saved.recent : []).filter((id) => NOTES[id]).slice(0, data.recent),
    strays: Object.fromEntries(Object.entries(saved.strays ?? {}).filter(([boss, n]) => bestiary[boss]?.boss && Number(n) > 0).map(([boss, n]) => [boss, whole(n, 1)])),
  };
}

export const BOARD = { name: data.name, blurb: data.blurb };
