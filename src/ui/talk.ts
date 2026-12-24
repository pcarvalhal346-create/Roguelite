import type { ResidentConfig } from '../config/index.ts';
import type { World } from '../world/world.ts';
import { el, replay } from './dom.ts';
import type { FolioPage } from './folio/folio.ts';
import type { Projector } from './world-labels.ts';

/** Altura a que fica a fala, por cima da cabeça. */
const ABOVE = 2.35;
/** Folga até à borda do ecrã. */
const EDGE = 10;
const OPENS = { workshop: 'Open the Workshop' } as const;

/** O que se ouve de quem voltou a Evenfall, ao pé dele. Cada visita ouve-se mais um bocado. */
export class Talk {
  readonly root = el('div', 'talk');
  onOpen: (page: FolioPage) => void = () => {};
  readonly #projector: Projector;
  readonly #heard = new Map<string, number>();
  #with: ResidentConfig | null = null;
  #width = 0;
  #height = 0;

  constructor(projector: Projector) {
    this.#projector = projector;
    this.root.setAttribute('aria-live', 'polite');
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyF' || e.repeat || !this.#with?.opens || !this.root.closest('.playing')) return;
      e.preventDefault();
      this.onOpen(this.#with.opens);
    });
  }

  attach({ events }: World): void {
    this.#say(null);
    events.on('greeted', ({ resident }) => this.#say(resident));
  }

  update(): void {
    if (!this.#with) return;
    const { x, y } = this.#projector.worldToScreen(this.#with.at, ABOVE);
    // Nunca sai do ecrã: num telemóvel deitado a cabeça fica quase no topo.
    const { clientWidth: wide } = this.root.offsetParent ?? document.body;
    const side = Math.min(wide / 2, this.#width / 2 + EDGE);
    this.root.style.transform = `translate(${Math.max(side, Math.min(wide - side, x)).toFixed(1)}px, ${Math.max(this.#height + EDGE, y).toFixed(1)}px)`;
  }

  #say(resident: ResidentConfig | null): void {
    this.#with = resident;
    this.root.classList.toggle('on', resident !== null);
    if (!resident) return;
    const { model, name, trade, lines, opens } = resident;
    const at = this.#heard.get(model) ?? 0;
    this.#heard.set(model, at + 1);
    const act = opens && el('button', 'act', el('kbd', '', 'F'), OPENS[opens]);
    if (act) {
      act.type = 'button';
      act.tabIndex = -1;
      act.addEventListener('click', () => this.onOpen(opens));
    }
    this.root.replaceChildren(el('div', 'bubble', el('p', 'who', name, el('small', '', trade)), el('p', 'said', lines[at % lines.length]!), ...(act ? [act] : [])));
    const bubble = this.root.firstElementChild as HTMLElement;
    [this.#width, this.#height] = [bubble.offsetWidth, bubble.offsetHeight];
    replay(this.root, 'fresh');
    this.update();
  }
}
