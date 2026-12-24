import { dateOf, dayId, isWeek, weekId } from '../core/dates.ts';
import data from '../data/calendar.json' with { type: 'json' };
import { seedOf } from './atlas.ts';
import { type Hour, hourFrom, parOf } from './hours.ts';

/**
 * O calendário: uma noite por dia e outra por semana, feitas só da data — quem jogar no mesmo dia encontra a mesma.
 * Não há servidor nem tabelas: os carimbos são de quem joga e ficam no computador dele. Falhar um dia não custa nada.
 */
export type Stamp = 'done' | 'clean' | 'quick';
export const STAMPS = data.stamps as unknown as readonly [Stamp, string][];

export interface SignedPage {
  /** O melhor tempo, e os carimbos que já lá estão. */
  time: number;
  stamps: Stamp[];
}
export interface Calendar {
  /** Quantas folhas já assinou, mesmo as que já se arrancaram. */
  total: number;
  /** Quantas ficaram com os três carimbos. */
  clean: number;
  pages: Record<string, SignedPage>;
}
export const newCalendar = (): Calendar => ({ total: 0, clean: 0, pages: {} });

/** As duas folhas que hoje se podem assinar. */
export const pagesOn = (date: Date): [day: string, week: string] => [dayId(date), weekId(date)];

/** A noite desta folha: a mesma para toda a gente. */
export function pageHour(id: string): Hour {
  const weekly = isWeek(id);
  const depth = weekly ? data.week.depth : data.days[dateOf(id)!.getDay()]!;
  return { ...hourFrom(seedOf(`page ${id}`), depth, { more: weekly ? data.week.twists : 0 }), page: id };
}

/** Em quanto tempo se tem de acabar para levar o carimbo do relógio. */
export const pagePar = (hour: Pick<Hour, 'mode'>): number => parOf(hour) ?? (data.pars as Record<string, number>)[hour.mode]!;

export const stampsFor = (hour: Pick<Hour, 'mode' | 'falls' | 'time'>): Stamp[] => ['done', ...(hour.falls === 0 ? ['clean' as const] : []), ...(hour.time <= pagePar(hour) ? ['quick' as const] : [])];

/** Assina a folha. Os carimbos juntam-se: não é preciso ganhá-los todos na mesma noite. Devolve os que são novos. */
export function sign(calendar: Calendar, hour: Hour): Stamp[] {
  const id = hour.page!;
  const old = calendar.pages[id];
  const fresh = stampsFor(hour).filter((stamp) => !old?.stamps.includes(stamp));
  const page: SignedPage = { time: Math.min(old?.time ?? Infinity, hour.time), stamps: STAMPS.map(([stamp]) => stamp).filter((stamp) => old?.stamps.includes(stamp) || fresh.includes(stamp)) };
  if (!old) calendar.total++;
  if (fresh.length && page.stamps.length === STAMPS.length) calendar.clean++;
  // As folhas de há muito tempo arrancam-se; o que se contou fica contado.
  calendar.pages = Object.fromEntries([...Object.entries(calendar.pages).filter(([other]) => other !== id), [id, page] as const].slice(-data.keep));
  return fresh;
}

const whole = (value: unknown): number => Math.max(0, Math.floor(Number(value)) || 0);
export function restoredCalendar(saved: Partial<Calendar> | undefined): Calendar {
  const pages: Record<string, SignedPage> = Object.fromEntries(Object.entries(saved?.pages ?? {}).flatMap(([id, page]): [string, SignedPage][] => {
    const stamps = STAMPS.map(([stamp]) => stamp).filter((stamp) => Array.isArray(page?.stamps) && page.stamps.includes(stamp));
    return dateOf(id) && stamps.length && page.time >= 0 ? [[id, { time: page.time, stamps }]] : [];
  }).slice(-data.keep));
  const clean = Object.values(pages).filter(({ stamps }) => stamps.length === STAMPS.length).length;
  return { total: Math.max(whole(saved?.total), Object.keys(pages).length), clean: Math.max(whole(saved?.clean), clean), pages };
}

export const CALENDAR = { name: data.name, blurb: data.blurb, text: data.text };
