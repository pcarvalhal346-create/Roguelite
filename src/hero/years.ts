import data from '../data/years.json' with { type: 'json' };
import { addMods, type Mods } from './stats.ts';

/**
 * Depois do nível 40 Lucius já não cresce: vive. Cada ano que passa põe-se numa de seis virtudes, e muda-se de ideias
 * quando se quiser. O primeiro ano numa virtude vale mais do que o décimo: compensa ser mais do que uma coisa.
 */
export type Virtue = keyof typeof data.virtues;
export const VIRTUES = data.virtues as Record<Virtue, { name: string; text: string; mods: Mods }>;
export const ALL_VIRTUES = Object.keys(VIRTUES) as Virtue[];
/** Quantos anos cabem em cada virtude, e em todas. */
export const MOST = data.most;
export const LIFETIME = MOST * ALL_VIRTUES.length;

export interface Years {
  /** Os que já viveu depois do nível 40. */
  lived: number;
  spent: Partial<Record<Virtue, number>>;
}

export const newYears = (): Years => ({ lived: 0, spent: {} });
export const yearsLeft = ({ lived, spent }: Years): number => lived - Object.values(spent).reduce((a, b) => a + b, 0);

/** Que parte da experiência do último nível custa o próximo ano. */
export const yearShare = (lived: number): number => Math.min(data.cost.most, data.cost.first + data.cost.each * lived);

/** Quantas vezes o primeiro ano valem todos juntos. */
const worth = (years: number): number => (1 - data.fade ** years) / (1 - data.fade);

/** O que dão tantos anos numa virtude. */
export const virtueMods = (virtue: Virtue, years: number): Mods =>
  Object.fromEntries(Object.entries(VIRTUES[virtue].mods).map(([stat, first]) => [stat, Math.round(first * worth(years) * 100) / 100]));

export function yearMods({ spent }: Years): Mods {
  const mods: Mods = {};
  for (const virtue of ALL_VIRTUES) if (spent[virtue]) addMods(mods, virtueMods(virtue, spent[virtue]));
  return mods;
}

/** Põe, ou tira, anos numa virtude. Não custa nada: cada noite pode pedir outro Lucius. */
export function live(years: Years, virtue: Virtue, by: number): boolean {
  const now = years.spent[virtue] ?? 0;
  const next = Math.max(0, Math.min(MOST, now + Math.min(by, yearsLeft(years))));
  if (next === now) return false;
  years.spent[virtue] = next;
  return true;
}

/** Uma gravação de antes disto não tem anos nenhuns, e nenhuma pode ter gasto mais do que viveu. */
export function restoredYears(saved: Partial<Years> | undefined): Years {
  const years: Years = { lived: Math.max(0, Math.min(LIFETIME, Math.floor(Number(saved?.lived)) || 0)), spent: {} };
  for (const virtue of ALL_VIRTUES) {
    const wanted = Math.floor(Number(saved?.spent?.[virtue])) || 0;
    if (wanted > 0) live(years, virtue, wanted);
  }
  return years;
}
