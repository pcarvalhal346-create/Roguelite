import type { ResidentConfig } from '../config/index.ts';
import type { World } from '../world/world.ts';
import { workOf } from '../hero/works.ts';
import { el, replay } from './dom.ts';
import { engrave } from './engraving.ts';
import type { FolioPage } from './folio/folio.ts';
import type { Projector } from './world-labels.ts';

/** Altura a que fica a fala, por cima da cabeça, e o sinal de quem tem alguma coisa a dizer. */
const ABOVE = 2.35;
const SIGN = 2.55;
/** Folga até à borda do ecrã. */
const EDGE = 10;
const labelFor = (opens: FolioPage, model: string): string => (opens === 'workshop' ? 'Open the Workshop' : opens === 'stall' ? 'See What She’s Got' : `Rebuild ${workOf(model)!.name.replace(/^The/, 'the')}`);

/** O que se pode fazer com esta pessoa, além de a ouvir. */
export interface Errand {
  label: string;
  /** É ela que está à espera de Lucius, e não ele que tem de ir a algum lado. */
  calls: boolean;
}

/** O que se ouve de quem voltou a Evenfall, ao pé dele. Cada visita ouve-se mais um bocado. */
export class Talk {
  readonly root = el('div', 'talk');
  onOpen: (page: FolioPage, who: string) => void = () => {};
  /** O que cada pessoa quer agora de Lucius. */
  errandOf: (model: string) => Errand | null = () => null;
  onErrand: (model: string) => void = () => {};
  /** Nesta casa já não há nada para fazer. */
  isWhole: (model: string) => boolean = () => false;
  readonly #projector: Projector;
  readonly #heard = new Map<string, number>();
  readonly #place = el('div', 'said-by');
  readonly #signs = new Map<ResidentConfig, HTMLElement>();
  #with: ResidentConfig | null = null;
  #width = 0;
  #height = 0;

  constructor(projector: Projector) {
    this.#projector = projector;
    this.#place.setAttribute('aria-live', 'polite');
    this.root.append(this.#place);
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !this.#with || !this.root.closest('.playing')) return;
      const { opens, model } = this.#with;
      if (e.code === 'KeyF' && opens) this.onOpen(opens, model);
      else if (e.code === 'KeyG' && this.#errand(this.#with)) this.onErrand(model);
      else return;
      e.preventDefault();
    });
  }

  attach({ events, zone }: World): void {
    for (const sign of this.#signs.values()) sign.remove();
    this.#signs.clear();
    for (const resident of zone.haven?.residents ?? []) {
      const sign = el('div', 'calling', engrave('0 0 24 24', '', '<path d="M2 5 13 9 21 4 17 13 22 16 12 17 7 22 8 14Z"/>'));
      this.#signs.set(resident, sign);
      this.root.append(sign);
    }
    this.#say(null);
    events.on('greeted', ({ resident }) => this.#say(resident));
  }

  /** O que se podia fazer aqui mudou. */
  refresh(): void {
    if (this.#with) this.#say(this.#with, false);
  }

  update(): void {
    for (const [resident, sign] of this.#signs) {
      const calling = resident !== this.#with && this.#errand(resident)?.calls === true;
      sign.classList.toggle('on', calling);
      if (!calling) continue;
      const { x, y } = this.#projector.worldToScreen(resident.at, SIGN);
      sign.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    if (!this.#with) return;
    const { x, y } = this.#projector.worldToScreen(this.#with.at, ABOVE);
    // Nunca sai do ecrã: num telemóvel deitado a cabeça fica quase no topo.
    const { clientWidth: wide } = this.root.offsetParent ?? document.body;
    const side = Math.min(wide / 2, this.#width / 2 + EDGE);
    this.#place.style.transform = `translate(${Math.max(side, Math.min(wide - side, x)).toFixed(1)}px, ${Math.max(this.#height + EDGE, y).toFixed(1)}px)`;
  }

  /** Só quem é da rua tem promessas. */
  #errand({ model, guest }: ResidentConfig): Errand | null {
    return guest ? null : this.errandOf(model);
  }

  #act(key: string, label: string, run: () => void, kind = ''): HTMLButtonElement {
    const act = el('button', `act ${kind}`.trim(), el('kbd', '', key), label);
    act.type = 'button';
    act.tabIndex = -1;
    act.addEventListener('click', run);
    return act;
  }

  #say(resident: ResidentConfig | null, fresh = true): void {
    this.#with = resident;
    this.#place.classList.toggle('on', resident !== null);
    if (!resident) return;
    const { model, name, trade, lines, opens, guest = model } = resident;
    const at = this.#heard.get(guest) ?? 0;
    if (fresh) this.#heard.set(guest, at + 1);
    const errand = this.#errand(resident);
    this.#place.replaceChildren(el(
      'div', 'bubble', el('p', 'who', name, el('small', '', trade)), el('p', 'said', lines[at % lines.length]!),
      ...(errand ? [this.#act('G', errand.label, () => this.onErrand(model), 'errand')] : []),
      ...(opens && !(opens === 'town' && this.isWhole(model)) ? [this.#act('F', labelFor(opens, model), () => this.onOpen(opens, model))] : []),
    ));
    const bubble = this.#place.firstElementChild as HTMLElement;
    [this.#width, this.#height] = [bubble.offsetWidth, bubble.offsetHeight];
    if (fresh) replay(this.#place, 'fresh');
    this.update();
  }
}
