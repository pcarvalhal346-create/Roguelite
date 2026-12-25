import type { Place } from '../../campaign/atlas.ts';
import type { Hour } from '../../campaign/hours.ts';
import type { SkillId } from '../../config/index.ts';
import type { Progress } from '../../progress.ts';
import { affords, amount, billFor, familyCount, type Hero } from '../../hero/hero.ts';
import { type Cost, type Family, flavorOf, flawOf, type Good, type Item, type Material, modsOf, perkOf, powerOf, SETS } from '../../hero/items.ts';
import { addMods, type Form, type Mods, PERKS, type Stat, STATS } from '../../hero/stats.ts';
import data from '../../data/items.json' with { type: 'json' };
import { el } from '../dom.ts';
import { art } from './art.ts';

/** O que cada separador do Folio pode pedir a quem o abriu. */
export interface Desk {
  hero: Hero;
  progress: Progress;
  /** Pode-se partir daqui? A meio de um combate, ou de uma descida, não. */
  settled: boolean;
  /** Ninguém o está a atacar. */
  calm: boolean;
  travel(place: Place, floor: number, paradoxes: string[]): void;
  /** Entra numa noite por acabar, ou escolhe o que ela deixou. */
  enter(hour: Hour): void;
  prize(): void;
  /** Pede-se a Lucius que conte tudo outra vez; ou passa-se para a outra história guardada. */
  tell(): void;
  swap(): void;
  /** Subiu-se um degrau na casa de alguém: fecha-se o caderno para o ver. */
  works(who: string): void;
  /** Algo mudou: refaz Lucius, guarda, e volta a desenhar. */
  changed(sound: FolioSound): void;
  refuse(): void;
  /** A janela mudou de sítio, ou do que mostra. */
  look(): void;
}

export type FolioSound = 'page' | 'node' | 'equip' | 'craft' | 'denied' | 'select';

/** O que se vê pela janela redonda de uma página: uma habilidade, ou alguém. */
export interface Shown {
  id?: SkillId;
  form?: string | null;
  foe?: string;
}

export interface Tab {
  readonly root: HTMLElement;
  /** O que esta página mostra a mexer-se, se mostrar alguma coisa. */
  readonly showing?: Shown | null;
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

const total = (item: Item): Mods => {
  const { own, extra } = modsOf(item);
  return addMods(addMods({}, own), extra);
};

/** Tudo o que uma peça faz, já comparado com a que está vestida. Sendo a própria, não se compara. */
export function itemLines(item: Item, worn: Item | undefined): HTMLElement[] {
  const versus = worn === item ? undefined : worn;
  const { own: base, extra: more } = modsOf(item);
  // O que vem repetido soma-se: comparado aos bocados, parecia sempre pior.
  const own = Object.fromEntries((Object.entries(base) as [Stat, number][]).map(([stat, value]) => [stat, value + (more[stat] ?? 0)])) as Mods;
  const extra = Object.fromEntries(Object.entries(more).filter(([stat]) => !(stat in base))) as Mods;
  const against = worn === item ? undefined : versus ? total(versus) : {};
  const lines: HTMLElement[] = [];
  if (item.slot === 'weapon') {
    const might = Math.round(powerOf(item) * 100);
    const line = el('li', 'might', el('b', '', String(might)), ' Might');
    const change = versus ? might - Math.round(powerOf(versus) * 100) : 0;
    if (change) line.append(el('i', change > 0 ? 'better' : 'worse', `${change > 0 ? '+' : '−'}${Math.abs(change)}`));
    lines.push(line, el('li', 'form', data.forms[item.kind as Form].text));
  }
  const flaw = flawOf(item);
  const added = Object.fromEntries(Object.entries(extra).filter(([stat]) => !(flaw && stat in flaw))) as Mods;
  lines.push(...statLines(own, against), ...statLines(added, against).map((line) => (line.classList.add('extra'), line)), ...statLines(flaw ?? {}).map((line) => (line.classList.add('flaw'), line)));
  // O que se perde ao trocar também conta.
  if (versus) {
    const mine = total(item);
    const lost = Object.fromEntries(Object.entries(total(versus)).filter(([stat]) => !(stat in mine)));
    for (const line of statLines(lost)) {
      line.classList.add('lost');
      lines.push(line);
    }
  }
  const perk = perkOf(item);
  return [
    el('ul', 'lines', ...lines),
    ...(perk ? [el('p', 'perk', PERKS[perk])] : []),
    ...(flavorOf(item) ? [el('p', 'flavor', flavorOf(item))] : []),
  ];
}

/** O conjunto a que a peça pertence: quantas já há, e o que cada degrau dá. `more`: quantas haveria com ela vestida. */
export function setLines(hero: Hero, item: Item): HTMLElement[] {
  if (item.slot === 'weapon') return [];
  const family = item.kind as Family;
  const count = familyCount(hero);
  const worn = hero.worn[item.slot];
  const wearing = worn?.id === item.id;
  const have = count[family];
  const would = have + (wearing || worn?.kind === family ? 0 : 1);
  const steps = SETS[family].map(({ pieces, mods, perk }) => {
    const text = perk ? PERKS[perk] : (Object.entries(mods!) as [Stat, number][]).map(([stat, value]) => `+${value}${STATS[stat].unit} ${STATS[stat].name}`).join(', ');
    return el('li', have >= pieces ? 'on' : would >= pieces ? 'next' : '', el('b', '', String(pieces)), el('span', '', text));
  });
  return [el('div', 'set', el('h4', '', `${data.families[family].name}’s Set`, el('small', '', `${have} worn`)), el('ul', '', ...steps))];
}

export const materialName = (name: string): string => (name === 'dust' ? 'Time Dust' : name === 'spare' ? 'Spare Seconds' : data.materials[name as Material].name);

/** O que custa e o que há. O que falta fica a vermelho, a não ser que o pó chegue para o cobrir. */
export function costList(hero: Hero, cost: Cost, tier: number): HTMLElement {
  const bill = billFor(hero, cost, tier);
  const covered = bill.dust !== cost.dust && affords(hero, cost, tier);
  const asked = covered ? { ...cost, dust: bill.dust! } : cost;
  return el('ul', 'cost', ...Object.entries(asked).map(([name, need]) => {
    const have = amount(hero, name as Good, tier);
    const line = el('li', have >= need ? '' : covered ? 'lent' : 'short', art(name as Good), el('b', '', String(need)), el('small', '', `of ${have}`));
    line.title = materialName(name);
    return line;
  }), ...(covered ? [el('li', 'cover', `${bill.dust! - (cost.dust ?? 0)} Time Dust covers what’s missing.`)] : []));
}

/** Botão de ação do Folio. Apagado continua a poder ser focado, para se ler porquê. */
export function deed(label: string, able: boolean, run: () => void, refuse: () => void, kind = ''): HTMLButtonElement {
  const button = el('button', `deed ${kind}`.trim(), el('span', '', label));
  button.type = 'button';
  button.setAttribute('aria-disabled', String(!able));
  button.addEventListener('click', () => (able ? run() : refuse()));
  return button;
}
