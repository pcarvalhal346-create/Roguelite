import { evenfall } from '../../campaign/atlas.ts';
import { CALENDAR, pageHour, pagePar, pagesOn, type Stamp, STAMPS } from '../../campaign/calendar.ts';
import { dayId, isWeek, MONTHS, pageName } from '../../core/dates.ts';
import type { Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { clock } from '../time.ts';
import { nightDetail, titleOf, signOfMode } from './hours.ts';
import type { Desk } from './shared.ts';

export const CALENDAR_PLACE = `${evenfall.id}-calendar`;

/** Os três carimbos de uma página, e quais já lá estão. `fresh`: os que acabam de cair. */
export function stampRow(on: readonly Stamp[], par: number, fresh: readonly Stamp[] = []): HTMLElement {
  return el('ul', 'stamps', ...STAMPS.map(([stamp, name]) => el('li', [stamp, on.includes(stamp) && 'on', fresh.includes(stamp) && 'fresh'].filter(Boolean).join(' '), el('i'), el('span', '', name.replace('{time}', clock(par))))));
}

/** O calendário, na décima primeira hora do mapa: a noite de hoje, a desta semana, e o mês com os carimbos. */
export class CalendarPage {
  #weekly = false;

  list({ calendar, hours }: Progress, redraw: (change: () => void) => void): HTMLElement {
    const now = new Date();
    const pages = pagesOn(now);
    const [today, week] = pages;
    const rows = pages.map((id) => {
      const { mode, look } = pageHour(id);
      const button = el('button', `spot new ${isWeek(id) === this.#weekly ? 'chosen' : ''}`.trim(), signOfMode(mode), el('span', '', isWeek(id) ? 'This Week' : 'Tonight'), el('small', '', titleOf(look)));
      button.type = 'button';
      button.dataset.key = `page-${isWeek(id) ? 'week' : 'day'}`;
      button.addEventListener('click', () => redraw(() => (this.#weekly = isWeek(id))));
      return button;
    });
    // O mês em curso, a começar ao domingo, como nos calendários de lá.
    const year = now.getFullYear();
    const month = now.getMonth();
    const blank = new Date(year, month, 1).getDay();
    const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, i) => {
      const id = dayId(new Date(year, month, i + 1));
      const stamps = calendar.pages[id]?.stamps ?? [];
      const cell = el('li', `${id === today ? 'today' : ''} ${stamps.length ? 'signed' : ''}`.trim(), el('span', '', String(i + 1)), ...stamps.map((stamp) => el('i', stamp)));
      if (stamps.length) cell.title = `${pageName(id)}: ${stamps.length} of ${STAMPS.length} stamps`;
      return cell;
    });
    return el(
      'div', 'chapter-page unwritten',
      el('p', 'kind', 'After the end'), el('h3', '', CALENDAR.name), el('p', 'flavor', CALENDAR.blurb),
      el('div', 'places', ...rows),
      el('div', 'month', el('h4', '', MONTHS[month]!, el('small', '', calendar.pages[week] ? 'This week’s page is signed' : '')), el('ol', '', ...'SMTWTFS'.split('').map((day) => el('li', 'day', day)), ...Array.from({ length: blank }, () => el('li', 'blank')), ...days)),
      ...(hours.now ? [el('p', 'why', 'You’re in the middle of a night.')] : []),
    );
  }

  detail(progress: Progress, desk: Desk): HTMLElement {
    const id = pagesOn(new Date())[this.#weekly ? 1 : 0];
    const page = progress.calendar.pages[id];
    const hour = pageHour(id);
    return nightDetail(hour, progress, desk, { more: [stampRow(page?.stamps ?? [], pagePar(hour))], paid: page !== undefined, note: page ? `Signed. Your best time is ${clock(page.time)}.` : CALENDAR.text, verb: page ? 'Do It Again' : 'Step In' });
  }
}
