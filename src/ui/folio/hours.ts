import { realms } from '../../campaign/atlas.ts';
import { FOCUS, type Hour, hourName, type HourMode, legendChance, levelOf, MAX_DEPTH, MODES, modifiersOf, nightsFor, nightsLeft, offersAt, parOf, piecesFor } from '../../campaign/hours.ts';
import data from '../../data/hours.json' with { type: 'json' };
import { bestiary } from '../../config/index.ts';
import type { Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { engrave } from '../engraving.ts';
import { clock } from '../time.ts';
import { deed, type Desk } from './shared.ts';

/** O que se faz em cada género de noite, dito por um sinal. */
const SIGNS: Record<HourMode, string> = {
  wander: '<path d="M4 3h11l5 5v13H4Z" opacity=".5"/><path d="M7 9h8v2H7Zm0 4h10v2H7Zm0 4h7v2H7Z"/>',
  hunt: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13Z"/><circle cx="12" cy="12" r="2.600"/>',
  bells: '<path d="M12 2c5 1 6 5 6.500 10l2.500 5H3l2.500-5C6 7 7 3 12 2Z"/><circle cx="12" cy="20" r="2.200"/>',
  clock: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z"/><path d="M11 7h2v4.500l4 2.300-1 1.700-5-3Z"/>',
  stand: '<path d="M12 2 21 5v7c0 5-4 8-9 10-5-2-9-5-9-10V5Z"/>',
  descent: '<path d="M3 4h5v4.500h4.500V13H17v4.500h4V21H3Z"/>',
};
export const signOfMode = (mode: HourMode): SVGSVGElement => engrave('0 0 24 24', 'sign', SIGNS[mode]);
const grouped = (n: number): string => n.toLocaleString('en-US');
export const titleOf = (look: string): string => realms.find((realm) => realm.look === look)?.title ?? '';

/** As noites por acabar, na nona hora do mapa: a que profundidade, qual delas, e o que há lá dentro. */
export class HoursPage {
  #depth = 0;
  #chosen = 0;
  #turn = -1;

  /** `redraw`: mudou-se alguma coisa, e o mapa tem de se voltar a desenhar. */
  list({ hours, stats }: Progress, redraw: (change: () => void) => void): HTMLElement {
    // Com propostas novas começa-se outra vez pela mais funda a que se pode ir.
    if (this.#turn !== hours.turn) [this.#turn, this.#depth, this.#chosen] = [hours.turn, hours.depth, 0];
    const { now } = hours;
    const step = (label: string, by: number, able: boolean) => {
      const button = el('button', 'step', label);
      button.type = 'button';
      button.dataset.key = `depth${by}`;
      button.disabled = !able;
      button.setAttribute('aria-label', by > 0 ? 'Deeper' : 'Higher');
      button.addEventListener('click', () => redraw(() => (this.#depth += by)));
      return button;
    };
    const rows = (now ? [now] : offersAt(hours, this.#depth)).map((hour, i) => {
      const on = now !== null || i === this.#chosen;
      const button = el('button', `spot new ${on ? 'chosen' : ''}`.trim(), signOfMode(hour.mode), el('span', '', MODES[hour.mode].name), el('small', '', titleOf(hour.look)));
      button.type = 'button';
      button.dataset.key = `hour-offer-${i}`;
      button.addEventListener('click', () => redraw(() => (this.#chosen = i)));
      return button;
    });
    return el(
      'div', 'chapter-page unwritten',
      el('p', 'kind', 'After the end'), el('h3', '', data.name), el('p', 'flavor', data.blurb),
      el('p', 'nights', el('b', '', grouped(nightsLeft(hours, stats.rewinds))), el('span', '', `nights left open${hours.closed ? ` · ${grouped(hours.closed)} closed` : ''}`)),
      now ? el('p', 'why', 'You’re in the middle of one.') : el('div', 'depth', step('−', -1, this.#depth > 1), el('b', '', `Depth ${this.#depth}`), step('+', 1, this.#depth < hours.depth), el('small', '', this.#depth < hours.depth ? '' : hours.depth < MAX_DEPTH ? `Finish one to open Depth ${hours.depth + 1}.` : 'As deep as it goes.')),
      el('div', 'places', ...rows),
    );
  }

  detail(progress: Progress, desk: Desk): HTMLElement {
    const { hours } = progress;
    return nightDetail(hours.now ?? offersAt(hours, this.#depth)[this.#chosen]!, progress, desk, { current: hours.now !== null });
  }
}

interface About {
  /** É a noite em que ele está agora. */
  current?: boolean;
  /** Já se recebeu por ela. */
  paid?: boolean;
  note?: string;
  verb?: string;
  more?: Node[];
}

/** Tudo o que se deve saber de uma noite antes de lá entrar. */
export function nightDetail(hour: Hour, { hours }: Progress, desk: Desk, { current = false, paid = false, note = '', verb = 'Step In', more = [] }: About = {}): HTMLElement {
    const { mode, look, depth, boss, focus } = hour;
    const { name, text } = MODES[mode];
    const twists = modifiersOf(hour.modifiers);
    const waiting = hours.prize.length > 0;
    const par = parOf(hour);
    const best = hours.best[mode];
    const able = waiting || (!hours.now && desk.settled);
    const why = waiting ? 'You haven’t picked your prize yet.' : hours.now ? (current ? '' : 'Finish this night first.') : desk.settled ? '' : 'Not in the middle of a fight.';
    const pieces = piecesFor(hour);
    return el(
      'div', 'detail',
      ...(current ? [] : [deed(waiting ? 'Pick Your Prize' : verb, able, () => (waiting ? desk.prize() : desk.enter(hour)), desk.refuse, 'main')]),
      ...(why ? [el('p', 'why', why)] : []),
      el('h3', '', name), el('p', 'kind', `${titleOf(look)} · Level ${levelOf(depth)} · ${hourName(hour)}`),
      el('p', 'said', text),
      ...more, ...(note ? [el('p', 'why', note)] : []),
      ...(boss ? [el('p', 'perk', `${bestiary[boss]!.name} is waiting at the end.`)] : []),
      ...(hour.found ? [el('p', 'perk', 'You found this one yourself. There’s more in it.')] : []),
      ...(par ? [el('p', 'why', `Under ${clock(par)} for the better prize.`)] : []),
      el('div', 'twists set', ...twists.map(({ name: called, text: does, luck }) => el('div', 'twist', el('b', '', called), el('small', '', does), el('i', '', `+${luck}%`)))),
      ...(paid ? [] : [el(
        'dl', 'worth',
        el('dt', '', 'Prize'), el('dd', '', `${pieces > 1 ? `One of ${pieces === 3 ? 'three' : 'two'}` : 'One piece'}. ${FOCUS[focus].name}.`),
        el('dt', '', 'Legendary'), el('dd', '', hours.dry + 1 >= data.prize.sure ? 'One for sure' : `${Math.round(legendChance(hour) * 100)}% each`),
        el('dt', '', 'Closes'), el('dd', '', `${nightsFor(depth)} nights`),
        ...(best ? [el('dt', '', 'Your best'), el('dd', '', `Depth ${best.depth}, ${clock(best.time)}`)] : []),
      )]),
    );
}
