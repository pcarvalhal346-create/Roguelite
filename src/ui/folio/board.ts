import { evenfall, placeOf } from '../../campaign/atlas.ts';
import { BOARD, isDone, type Note, payOf, redeem, trackOf, unpin, wordsOf } from '../../campaign/notes.ts';
import folk from '../../data/evenfall.json' with { type: 'json' };
import type { Cost } from '../../hero/items.ts';
import type { Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { engrave } from '../engraving.ts';
import { art, type ArtName } from './art.ts';
import { deed, type Desk, materialName } from './shared.ts';

const nameOf = (who: string): string => folk.residents.find(({ model }) => model === who)!.name;
const PAPER = '<path d="M5 2h11l4 4v16H5Z" opacity=".5"/><path d="M8 9h9v1.800H8Zm0 4h9v1.800H8Zm0 4h6v1.800H8Z"/>';
const DONE = '<path d="M4 12.500 9.500 18 20.500 6.500l-2.300-2-8.700 9.300L6.200 10.300Z"/>';
const STRAY = '<path d="M4 8l4 4 4-8 4 8 4-4-2 11H6Z"/>';

/** O que se recebe, sem se dizer o que já se tem. */
const pay = (gain: Cost): HTMLElement =>
  el('ul', 'cost', ...Object.entries(gain).map(([name, n]) => {
    const line = el('li', '', art(name as ArtName), el('b', '', String(n)));
    line.title = materialName(name);
    return line;
  }));

/** O quadro da praça, na décima hora do mapa: três papéis, e o que quem os escreveu diz depois. */
export class BoardPage {
  #chosen = 0;
  /** O que disse o último a quem se ajudou. */
  #said: { who: string; thanks: string } | null = null;

  /** De cada vez que se chega ao mapa, o que se disse já se ouviu. */
  forget(): void {
    this.#said = null;
  }

  list({ board }: Progress, redraw: (change: () => void) => void): HTMLElement {
    this.#chosen = Math.min(this.#chosen, board.notes.length - 1);
    const rows = board.notes.map((note, i) => {
      const done = isDone(note);
      const button = el('button', `spot new ${done ? 'ready' : ''} ${i === this.#chosen ? 'chosen' : ''}`, engrave('0 0 24 24', 'sign', done ? DONE : note.kind === 'stray' ? STRAY : PAPER), el('span', '', nameOf(wordsOf(note).who)), el('small', '', done ? 'Done' : note.need > 1 ? `${note.have} of ${note.need}` : note.kind === 'stray' ? 'A rumor' : 'To do'));
      button.type = 'button';
      button.dataset.key = `note-${i}`;
      button.addEventListener('click', () => redraw(() => {
        this.#chosen = i;
        this.#said = null;
      }));
      return button;
    });
    const said = this.#said;
    return el(
      'div', 'chapter-page unwritten',
      el('p', 'kind', 'After the end'), el('h3', '', BOARD.name), el('p', 'flavor', BOARD.blurb),
      el('div', 'places', ...rows),
      ...(said ? [el('div', 'thanked', el('p', '', said.thanks), el('cite', '', nameOf(said.who)))] : board.done ? [el('p', 'why', `${board.done} taken down so far.`)] : []),
    );
  }

  detail({ board, hours, place }: Progress, desk: Desk, redraw: (change: () => void) => void): HTMLElement {
    const note: Note = board.notes[this.#chosen]!;
    const { who, text, thanks } = wordsOf(note);
    const done = isDone(note);
    const there = note.place ? placeOf(note.place)! : null;
    const here = there?.id === place;
    const main = done
      ? deed('Take It Down', true, () => {
        this.#said = { who, thanks };
        redeem(board, desk.hero, note);
        desk.changed('craft');
      }, desk.refuse, 'main')
      : there ? deed('Go Look', desk.settled && !here, () => desk.travel(there, 0, []), desk.refuse, 'main') : null;
    const why = done || !there ? '' : here ? 'You’re already here.' : desk.settled ? '' : hours.now ? 'Finish this night first.' : 'Not in the middle of a fight.';
    return el(
      'div', 'detail',
      ...(main ? [main] : []), ...(why ? [el('p', 'why', why)] : []),
      el('div', 'pinned', el('p', '', text), el('cite', '', nameOf(who))),
      el('p', 'perk', done ? 'Done.' : `${trackOf(note)}${note.need > 1 ? `: ${note.have} of ${note.need}` : '.'}`),
      ...(there && !board.strays[note.boss!] ? [el('p', 'why', 'It’s carrying something legendary.')] : []),
      el('p', 'kind', 'For your trouble'), pay(payOf(note)),
      ...(done || (here && there) ? [] : [el('div', 'deeds', deed('Not This One', true, () => redraw(() => {
        this.#said = null;
        unpin(board, note);
      }), desk.refuse, 'quiet'))]),
    );
  }
}

/** Onde ele está pendurado. */
export const BOARD_PLACE = `${evenfall.id}-board`;
