import type { ChestConfig } from '../config/index.ts';
import type { World } from '../world/world.ts';
import { el, replay } from './dom.ts';
import type { Projector } from './world-labels.ts';

/** Altura a que fica o aviso, por cima da tampa. */
const ABOVE = 1.75;

/** O botão que aparece por cima de uma arca quando Lucius lhe chega com a mão. */
export class Prompt {
  readonly root = el('div', 'prompt');
  onOpen: () => void = () => {};
  readonly #projector: Projector;
  readonly #open = el('button', '', el('kbd', '', 'F'), el('span', '', 'Open'));
  readonly #locked = el('p', '', 'Still guarded');
  #chest: ChestConfig | null = null;

  constructor(projector: Projector) {
    this.#projector = projector;
    this.#open.type = 'button';
    this.#open.tabIndex = -1;
    // Ao tocar, e não ao levantar o dedo: abrir uma arca não é carregar num menu.
    this.#open.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onOpen();
    });
    this.root.append(this.#open, this.#locked);
  }

  update(world: World): void {
    const chest = world.chestAtHand;
    if (chest !== this.#chest) {
      this.#chest = chest;
      this.root.classList.toggle('on', chest !== null);
      if (chest) replay(this.root, 'fresh');
    }
    if (!chest) return;
    const free = world.unguarded(chest);
    this.#open.hidden = !free;
    this.#locked.hidden = free;
    const { x, y } = this.#projector.worldToScreen(chest.at, ABOVE);
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
