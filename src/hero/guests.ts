import type { ErrandConfig, PartingConfig } from '../config/types.ts';
import data from '../data/errands.json' with { type: 'json' };
import type { Hero } from './hero.ts';
import type { Mods } from './stats.ts';

/** O que ficou decidido por alguém que Lucius encontrou num mapa. */
export interface Guest {
  /** Veio para Evenfall, ou descansou ali. */
  home: boolean;
  /** Em que desenho de que mapa foi: lá continua a ser ele quem lá está. */
  at: string;
}

type Stranger = Pick<ErrandConfig, 'who' | 'model' | 'parting' | 'comes'> & { id: string };

/** Toda a gente que pode mudar alguma coisa em Evenfall, pela ordem da história. */
export const STRANGERS: readonly Stranger[] = (Object.values(data) as unknown as Stranger[][]).flat().filter(({ id }) => id !== undefined);

/** Quem é essa pessoa, quando já está em casa. */
export const settledAs = ({ parting, comes }: Pick<Stranger, 'parting' | 'comes'>): Pick<PartingConfig, 'name' | 'trade' | 'lines'> => (parting ?? comes)!;

/** Quem veio, do mais antigo para o mais recente. */
export const arrived = ({ guests }: Pick<Hero, 'guests'>): Stranger[] =>
  Object.entries(guests).filter(([, { home }]) => home).flatMap(([id]) => STRANGERS.find((one) => one.id === id) ?? []);

/** A companhia de cada pessoa vale-lhe alguma coisa, para sempre. */
export const companyOf = (hero: Pick<Hero, 'guests'>): Mods[] => arrived(hero).flatMap(({ parting }) => parting?.mods ?? []);

/** Nell chegou a horas, mais ou menos: a mãe dela já a tem à mesa. */
export const nellIsHome = ({ guests }: Pick<Hero, 'guests'>): boolean => guests.supper?.home === true;
