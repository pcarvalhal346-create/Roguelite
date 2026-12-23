import type { World } from '../world/world.ts';
import { Dial, showDodge, showRewind } from './dial.ts';
import { el, replay } from './dom.ts';

class Bar {
  readonly root: HTMLElement;
  readonly #fill = el('i', 'fill');
  readonly #lag = el('i', 'lag');
  readonly #value = el('b');
  #shown = -1;

  constructor(kind: string, label: string) {
    this.root = el('div', `bar ${kind}`, this.#lag, this.#fill, this.#value);
    this.root.setAttribute('role', 'meter');
    this.root.setAttribute('aria-label', label);
  }

  set(value: number, max: number): void {
    const shown = Math.ceil(value);
    if (shown === this.#shown) return;
    this.#shown = shown;
    const scale = `scaleX(${value / max})`;
    this.#fill.style.transform = scale;
    this.#lag.style.transform = scale;
    this.#value.textContent = String(shown);
    this.root.setAttribute('aria-valuenow', String(shown));
    this.root.setAttribute('aria-valuemax', String(max));
  }
}

/** Vida, mana, esquiva, Rewind e objetivo. */
export class Hud {
  readonly root: HTMLElement;
  readonly #health = new Bar('health', 'Vida');
  readonly #mana = new Bar('mana', 'Mana');
  readonly #dodge = new Dial('dodge', el('span', 'hand'), el('span', 'key', 'Espaço'));
  readonly #rewind = new Dial('rewind', el('span', 'hand'), el('span', 'key', 'E'));
  readonly #goal = el('p');
  readonly #pips = el('div', 'pips');
  readonly #vignette = el('div', 'vignette');

  constructor() {
    this.root = el(
      'div',
      'hud',
      this.#vignette,
      el('div', 'objective', this.#goal, this.#pips),
      el('div', 'vitals', this.#health.root, el('div', 'dials', this.#dodge.root, this.#rewind.root), this.#mana.root),
    );
  }

  attach(world: World): void {
    this.#pips.replaceChildren(...Array.from({ length: world.enemyTotal }, () => el('i')));
    this.#vignette.classList.remove('hit');
    world.events.on('playerHurt', () => replay(this.#vignette, 'hit'));
    world.events.on('manaDenied', () => replay(this.#mana.root, 'denied'));
  }

  update(world: World): void {
    const { player } = world;
    this.#health.set(player.health, player.config.maxHealth);
    this.#mana.set(player.mana, player.config.maxMana);

    showDodge(this.#dodge, world);
    showRewind(this.#rewind, world);
    this.#vignette.classList.toggle('low', player.alive && player.health <= player.config.maxHealth * 0.3);

    const fallen = world.enemyTotal - world.enemiesLeft;
    [...this.#pips.children].forEach((pip, i) => pip.classList.toggle('out', i < fallen));
    const goal = world.cleared ? 'A Fratura abriu-se. Atravessa-a.' : 'Derrota os guardas e chega à Fratura';
    if (this.#goal.textContent !== goal) this.#goal.textContent = goal;
  }
}
