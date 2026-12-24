import { chapters, evenfall, placeOf, story } from '../../campaign/atlas.ts';
import { asideOf, saidOf, tallerThan, TELLING } from '../../campaign/telling.ts';
import { isOver, loadOther, type Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { deed, type Desk } from './shared.ts';

export const TELLING_PLACE = `${evenfall.id}-telling`;
const NUMBERS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const tellingName = (telling: number): string => `The ${NUMBERS[telling - 1] ?? `${telling}th`} telling`;

/** Contar outra vez, ao meio-dia do mapa: o que muda, o que fica, e a outra história que estiver guardada. */
export class TellingPage {
  #sure = false;

  forget(): void {
    this.#sure = false;
  }

  /** O que Tick já disse, capítulo a capítulo, a quem a está a contar. */
  list(progress: Progress, spots: HTMLElement): HTMLElement {
    const { telling } = progress;
    const reached = story[Math.min(progress.story, story.length - 1)]!.chapter;
    return el(
      'div', 'chapter-page unwritten',
      el('p', 'kind', telling ? tellingName(telling) : 'After the end'), el('h3', '', TELLING.name), el('p', 'flavor', TELLING.blurb), spots,
      telling && !isOver(progress)
        ? el('ol', 'steps asides', ...chapters.slice(1, reached + 2).map(({ title }, i) => el('li', i + 1 < reached ? 'done' : i + 1 === reached ? 'next' : '', el('b', '', i + 1 <= reached ? title : '…'), ...(i + 1 <= reached ? [el('p', '', `“${saidOf(asideOf(telling, i + 1)!)}”`)] : []))))
        : el('ul', 'terms', ...TELLING.terms.map((term) => el('li', '', term))),
    );
  }

  detail(progress: Progress, desk: Desk, redraw: (change: () => void) => void): HTMLElement {
    const { telling, place, hours } = progress;
    const other = loadOther(progress);
    const over = isOver(progress);
    const home = place === evenfall.id;
    const next = telling + 1;
    // A história contada só tem um lugar: a de agora, se já for uma, ou a que lá estiver.
    const replaces = telling > 0 || other !== null;
    const nodes: Node[] = [];
    if (over) {
      const ready = home && desk.settled && !hours.now;
      nodes.push(
        deed(replaces && this.#sure ? 'Yes, From the Top' : 'Start Telling', ready, () => {
          if (replaces && !this.#sure) return redraw(() => (this.#sure = true));
          desk.tell();
        }, desk.refuse, 'main'),
        ...(ready ? [] : [el('p', 'why', home ? 'Not right now.' : 'You have to be in Evenfall for this.')]),
        ...(replaces && this.#sure ? [el('p', 'why warn', telling ? 'This one ends here. The new one takes its place.' : `You’ve already started one. It got to ${placeOf(other!.place)!.name}. The new one takes its place.`)] : []),
        el('h3', '', tellingName(next)), el('p', 'kind', `Levels ${tallerThan(1, next)} to ${tallerThan(40, next)}`), el('p', 'said', telling ? 'Everybody’s taller again.' : TELLING.apart),
      );
    } else nodes.push(el('h3', '', 'You’re Telling It Now'), el('p', 'said', 'Your first Evenfall is right where you left it.'));
    if (other) {
      const { name, title } = chapters[(story[other.story] ?? story.at(-1)!).chapter]!;
      nodes.push(
        el('p', 'kind', other.telling ? tellingName(other.telling) : 'How it happened'), el('p', 'said', `${isOver(other) ? 'Finished' : `${name}, ${title}`}. ${placeOf(other.place)!.name}.`),
        deed(other.telling ? 'Pick It Up Again' : 'Go Back to It', desk.settled, () => desk.swap(), desk.refuse),
      );
    }
    return el('div', 'detail', ...nodes);
  }
}
