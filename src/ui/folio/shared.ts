import type { Place } from '../../campaign/atlas.ts';
import type { Progress } from '../../progress.ts';
import { amount, type Hero } from '../../hero/hero.ts';
import { type Cost, type Material } from '../../hero/items.ts';
import { type Mods, type Stat, STATS } from '../../hero/stats.ts';
import data from '../../data/items.json' with { type: 'json' };
import { el } from '../dom.ts';
import { art } from './art.ts';

/** O que cada separador do Folio pode pedir a quem o abriu. */
export interface Desk {
  hero: Hero;
  progress: Progress;
  /** Pode-se partir daqui? A meio de um combate, ou de uma descida, não. */
  settled: boolean;
  travel(place: Place, floor: number, paradoxes: string[]): void;
  /** Subiu-se um degrau na casa de alguém: fecha-se o caderno para o ver. */
  works(who: string): void;
  /** Algo mudou: refaz Lucius, guarda, e volta a desenhar. */
  changed(sound: FolioSound): void;
  refuse(): void;
}

export type FolioSound = 'page' | 'node' | 'equip' | 'craft' | 'denied' | 'select';

export interface Tab {
  readonly root: HTMLElement;
  render(desk: Desk): void;
  /** Teclas próprias do separador. Devolve se a usou. */
  key?(code: string): boolean;
}

const sign = (n: number) => (n > 0 ? '+' : '−');
const tidy = (n: number) => String(Math.round(Math.abs(n) * 10) / 10);

/** `+12% Damage`. Com `against`, mostra também a diferença para o que está vestido. */
export function statLine(stat: Stat, value: number, against?: number): HTMLElement {
  const { name, unit } = STATS[stat];
  const line = el('li', '', el('b', '', `${sign(value)}${tidy(value)}${unit}`), ` ${name}`);
  if (against !== undefined && Math.abs(value - against) > 0.04) {
    const change = value - against;
    line.append(el('i', change > 0 ? 'better' : 'worse', `${sign(change)}${tidy(change)}`));
  }
  return line;
}

export const statLines = (mods: Mods, against?: Mods): HTMLElement[] =>
  (Object.entries(mods) as [Stat, number][]).map(([stat, value]) => statLine(stat, value, against && (against[stat] ?? 0)));

export const materialName = (name: string): string => (name === 'dust' ? 'Time Dust' : data.materials[name as Material].name);

/** O que custa e o que há. O que falta fica a vermelho. */
export function costList(hero: Hero, cost: Cost, tier: number): HTMLElement {
  return el('ul', 'cost', ...Object.entries(cost).map(([name, need]) => {
    const have = amount(hero, name as Material | 'dust', tier);
    const line = el('li', have >= need ? '' : 'short', art(name as Material | 'dust'), el('b', '', String(need)), el('small', '', `of ${have}`));
    line.title = materialName(name);
    return line;
  }));
}

/** Botão de ação do Folio. Apagado continua a poder ser focado, para se ler porquê. */
export function deed(label: string, able: boolean, run: () => void, refuse: () => void, kind = ''): HTMLButtonElement {
  const button = el('button', `deed ${kind}`.trim(), el('span', '', label));
  button.type = 'button';
  button.setAttribute('aria-disabled', String(!able));
  button.addEventListener('click', () => (able ? run() : refuse()));
  return button;
}
