import { type Hero, yearCost } from '../../hero/hero.ts';
import type { Mods, Stat } from '../../hero/stats.ts';
import { ALL_VIRTUES, LIFETIME, live, MOST, type Virtue, virtueMods, VIRTUES, yearsLeft } from '../../hero/years.ts';
import { el } from '../dom.ts';
import { engrave, ticks } from '../engraving.ts';
import { deed, type Desk, statLines } from './shared.ts';

/** O sinal de cada virtude, no meio do mostrador dela. */
const SIGNS: Record<Virtue, string> = {
  nerve: '<path d="M2-13-8 2h6l-3 11L8-3H1Z"/>',
  backbone: '<path d="M0-13 10-9v8C10 7 6 11 0 14-6 11-10 7-10-1v-8Z"/><path d="M0-8v17" stroke="#17122f" stroke-width="2.500"/>',
  footwork: '<path d="M-7-12h8v11l9 5v5H-9V0Z"/><path d="M-13-8h4M-14-3h5" stroke="currentColor" stroke-width="2"/>',
  study: '<path d="M-1-8C-4-11-9-11-13-10V9c4-1 9-1 12 2ZM1-8C4-11 9-11 13-10V9C9 8 4 8 1 11Z"/>',
  patience: '<path d="M-8-13H8v3C8-5 2-3 2 0s6 5 6 10v3H-8v-3C-8 5-2 3-2 0s-6-5-6-10Z"/>',
  curiosity: '<path d="M0-12a7 7 0 0 1 3.500 13L6 13H-6l2.500-12A7 7 0 0 1 0-12Z"/>',
};

const less = (after: Mods, before: Mods): Mods =>
  Object.fromEntries((Object.entries(after) as [Stat, number][]).map(([stat, value]) => [stat, value - (before[stat] ?? 0)]));

/** Seis mostradores, um por virtude, e vinte anos à volta de cada um. */
export class YearsPage {
  #chosen: Virtue = 'nerve';

  board({ years }: Hero, redraw: () => void): HTMLElement {
    return el('div', 'virtues', ...ALL_VIRTUES.map((virtue) => {
      const spent = years.spent[virtue] ?? 0;
      const lit = `<circle r="35" class="lived" pathLength="${MOST}" stroke-dasharray="${spent} ${MOST}" transform="rotate(-90)"/>`;
      const button = el(
        'button', `virtue ${virtue === this.#chosen ? 'chosen' : ''} ${spent ? 'begun' : ''}`.trim(),
        engrave('-46 -46 92 92', 'years-dial', `<circle r="42" fill="url(#enamel)" stroke="url(#brass)" stroke-width="2.500"/><circle r="35" class="track"/>${lit}<path d="${ticks(MOST, 31, 39)}" stroke="#0f0c22" stroke-width="1.600"/><g class="sign">${SIGNS[virtue]}</g>`),
        el('b', '', VIRTUES[virtue].name), el('small', '', `${spent} of ${MOST}`),
      );
      button.type = 'button';
      button.dataset.key = `virtue-${virtue}`;
      button.setAttribute('aria-pressed', String(virtue === this.#chosen));
      button.addEventListener('click', () => {
        this.#chosen = virtue;
        redraw();
      });
      return button;
    }));
  }

  about({ hero, changed, refuse }: Desk): HTMLElement[] {
    const { years } = hero;
    const left = yearsLeft(years);
    const spent = years.spent[this.#chosen] ?? 0;
    const { name, text } = VIRTUES[this.#chosen];
    const now = virtueMods(this.#chosen, spent);
    const move = (label: string, by: number, able: boolean, kind = '') => deed(label, able, () => {
      if (live(years, this.#chosen, by)) changed('node');
    }, refuse, kind);
    const open = left > 0 && spent < MOST;
    return [
      el('p', 'points', el('b', '', String(left)), left === 1 ? ' year to spend' : ' years to spend'),
      el(
        'div', 'about',
        el('p', 'kind', `${spent} of ${MOST} years`), el('h3', '', name), el('p', 'perk', text),
        move('Give It a Year', 1, open, 'main'),
        el('ul', 'lines', ...(spent ? statLines(now) : [el('li', 'form', 'Nothing yet.')])),
        ...(spent < MOST ? [el('p', 'kind', 'One more year'), el('ul', 'lines next', ...statLines(less(virtueMods(this.#chosen, spent + 1), now)))] : []),
        el('div', 'deeds', ...(left > 1 && open ? [move(`Give It ${Math.min(5, left, MOST - spent)}`, 5, true)] : []), ...(spent ? [move('Take One Back', -1, true, 'quiet'), move('Take Them All Back', -MOST, true, 'quiet')] : [])),
        el('p', 'why', years.lived >= LIFETIME ? 'That’s a whole life.' : left || spent ? 'Move them whenever you like. It’s your life.' : `Keep going. ${Math.max(0, yearCost(hero) - hero.xp).toLocaleString('en-US')} more experience and you’ve lived another year.`),
      ),
    ];
  }
}
