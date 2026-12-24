import { ALL_BIRDS, detours } from './campaign/atlas.ts';
import { type HourMode, MODES, nightsLeft } from './campaign/hours.ts';
import { kept } from './campaign/promises.ts';
import { ALL_GIFTS } from './combat/gifts.ts';
import folk from './data/evenfall.json' with { type: 'json' };
import data from './data/journal.json' with { type: 'json' };
import { arrived } from './hero/guests.ts';
import { ALL_LEGENDS } from './hero/items.ts';
import { built, TOTAL_STAGES } from './hero/works.ts';
import { chaptersDone, isOver, type Progress } from './progress.ts';

/** Os feitos: o que Lucius já fez que vale a pena contar. Uns dão-lhe um nome, outros uma cor para a capa. Nenhum o torna mais forte. */
export type Dye = keyof typeof data.dyes;
export const DYES = data.dyes;
type Track = 'road' | 'chapters' | 'over' | 'birds' | 'promises' | 'works' | 'guests' | 'foes' | 'champions' | 'detours' | 'gifts' | 'legends' | 'caves' | 'curios' | 'tales' | 'level' | 'evaded'
  | 'rewinds' | 'nights' | 'empty' | 'depth' | 'sorts' | 'board' | 'strays' | 'years' | 'pages' | 'clean' | 'tellings';

export interface Honor {
  id: string;
  name: string;
  text: string;
  track: Track;
  /** Quanto é preciso; 0 é tudo o que houver. */
  need: number;
  title?: string;
  dye?: Dye;
}
export const HONORS = data.honors as readonly Honor[];
export const honorOf = (id: string | null): Honor | undefined => HONORS.find((honor) => honor.id === id);

const sum = (counts: Record<string, number | undefined>): number => Object.values(counts).reduce<number>((total, n) => total + (n ?? 0), 0);
const PEOPLE = folk.residents.map(({ model }) => model);
const LEGENDS = [...new Set(ALL_LEGENDS.map(({ name }) => name))];

/** Quanto já se fez de cada coisa, e quanto há para fazer quando se quer tudo. */
const MEASURES: Record<Track, (progress: Progress) => number | readonly [have: number, all: number]> = {
  // Quem já a está a contar outra vez já lá esteve.
  road: ({ story, telling }) => (telling || story > 0 ? 1 : 0),
  chapters: ({ story, telling }) => (telling ? 8 : chaptersDone(story)),
  over: (progress) => (progress.telling || isOver(progress) ? 1 : 0),
  birds: ({ birds }) => [birds.length, ALL_BIRDS.length],
  promises: (progress) => kept(progress, PEOPLE),
  works: ({ hero }) => [built(hero), TOTAL_STAGES],
  guests: ({ hero }) => arrived(hero).length,
  foes: ({ memoir }) => sum(memoir.foes),
  champions: ({ memoir }) => memoir.champions.length,
  detours: ({ cleared, memoir }) => [detours.filter(({ id, boss }) => cleared[id] || memoir.foes[boss!]).length, detours.length],
  gifts: ({ memoir }) => [memoir.gifts.length, ALL_GIFTS.length],
  legends: ({ memoir }) => [LEGENDS.filter((name) => memoir.legends.includes(name)).length, LEGENDS.length],
  caves: ({ memoir }) => memoir.caves.length,
  curios: ({ memoir }) => memoir.curios.length,
  tales: ({ memoir }) => sum(memoir.tales),
  level: ({ hero }) => hero.level,
  evaded: ({ stats }) => stats.evaded,
  rewinds: ({ stats }) => stats.rewinds,
  nights: ({ hours }) => hours.closed,
  empty: ({ hours, stats }) => (hours.closed > 0 && nightsLeft(hours, stats.rewinds) === 0 ? 1 : 0),
  depth: ({ hours }) => Math.max(0, ...Object.values(hours.best).map(({ depth }) => depth)),
  sorts: ({ hours }) => [(Object.keys(MODES) as HourMode[]).filter((mode) => hours.best[mode]).length, Object.keys(MODES).length],
  board: ({ board }) => board.done,
  strays: ({ board }) => Object.keys(board.strays).length,
  years: ({ hero }) => hero.years.lived,
  pages: ({ calendar }) => calendar.total,
  clean: ({ calendar }) => calendar.clean,
  tellings: ({ told }) => told,
};

/** Quanto falta para um feito: o que já se fez, até ao que é preciso. */
export function towards(progress: Progress, { track, need }: Honor): [have: number, need: number] {
  const measured = MEASURES[track](progress);
  const [have, all] = typeof measured === 'number' ? [measured, 1] : measured;
  const goal = need || all;
  return [Math.min(have, goal), goal];
}

/** Aponta o que se fez entretanto, e devolve só o que é novo. O que está apontado nunca se tira. */
export function earned(progress: Progress): Honor[] {
  const fresh = HONORS.filter((honor) => {
    if (progress.honors.includes(honor.id)) return false;
    const [have, need] = towards(progress, honor);
    return have >= need;
  });
  progress.honors.push(...fresh.map(({ id }) => id));
  return fresh;
}

/** `Lucius, the Storyteller`: como lhe chamam, se ele quiser. */
export const calledBy = ({ title, honors }: Pick<Progress, 'title' | 'honors'>): string => {
  const chosen = title && honors.includes(title) ? honorOf(title)?.title : undefined;
  return chosen ? `Lucius, ${chosen}` : 'Lucius';
};
/** A cor da capa que escolheu, se já a ganhou. */
export const dyeOf = ({ dye, honors }: Pick<Progress, 'dye' | 'honors'>): Dye | null => (dye && HONORS.some((honor) => honor.dye === dye && honors.includes(honor.id)) ? dye : null);
