import { SLOT_ROLES, type TouchControls, type TouchRole } from '../controls/touch.ts';
import { STICK_RADIUS } from '../controls/stick.ts';
import type { World } from '../world/world.ts';
import { Dial, showDodge, showGrasp, showRewind, showRide, showSkill } from './dial.ts';
import { el } from './dom.ts';
import { stickBase } from './engraving.ts';
import { icon } from './icons.ts';
import type { Projector } from './world-labels.ts';

/** Altura do peito, de onde sai o tiro. */
const CHEST = 1.05;
/** Comprimento da linha de mira à mão, em metros. */
const AIM_LINE = 6;
/** Até onde o botão de ataque acompanha o dedo, em píxeis. */
const NUDGE = 22;

/** Manípulo e botões no ecrã. Só desenha: quem lê os dedos é `TouchControls`. */
export class TouchPad {
  readonly root: HTMLElement;
  readonly #projector: Projector;
  readonly #zone = control(el('div', 'stick-zone'), 'stick', 'Move');
  readonly #knob = el('i');
  readonly #stick = el('div', 'stick', stickBase(), this.#knob);
  readonly #attack = new Dial('attack');
  readonly #dodge = new Dial('dodge');
  readonly #rewind = new Dial('rewind');
  readonly #grasp = new Dial('grasp');
  readonly #ride = new Dial('ride');
  readonly #skills = SLOT_ROLES.map((role) => new Dial('debt', `skill ${role}`));
  readonly #line = el('div', 'aim-line');
  readonly #mark = el('div', 'target-mark');

  constructor(projector: Projector) {
    this.#projector = projector;
    this.#stick.style.setProperty('--radius', `${STICK_RADIUS}px`);
    this.root = el(
      'div',
      'pad',
      this.#line,
      this.#mark,
      this.#zone,
      this.#stick,
      control(this.#attack.root, 'attack', 'Attack'),
      control(this.#dodge.root, 'dodge', 'Time Skip'),
      control(this.#rewind.root, 'rewind', 'Rewind'),
      control(this.#grasp.root, 'grasp', 'The Cold Hand'),
      control(this.#ride.root, 'ride', 'Tock'),
      ...this.#skills.map((dial, slot) => control(dial.root, SLOT_ROLES[slot]!, 'Skill')),
      control(el('div', 'pause-button', icon('pause')), 'pause', 'Pause'),
    );
  }

  update(world: World, touch: TouchControls): void {
    const { player } = world;
    this.#attack.set(1 - player.attackCooldown / player.bolt.cooldown, true);
    showDodge(this.#dodge, world);
    showRewind(this.#rewind, world);
    showGrasp(this.#grasp, world);
    showRide(this.#ride, world);
    this.#attack.root.classList.toggle('held', touch.held('attack') !== null);
    this.#dodge.root.classList.toggle('held', touch.held('dodge') !== null);
    this.#rewind.root.classList.toggle('held', touch.held('rewind') !== null);
    this.#grasp.root.classList.toggle('held', touch.held('grasp') !== null);
    this.#ride.root.classList.toggle('held', touch.held('ride') !== null);
    this.#skills.forEach((dial, slot) => {
      showSkill(dial, world, slot);
      dial.root.classList.toggle('held', touch.held(SLOT_ROLES[slot]!) !== null);
    });
    this.#showStick(touch);
    this.#showAim(world, touch);
  }

  #showStick(touch: TouchControls): void {
    const finger = touch.held('stick');
    this.#stick.classList.toggle('held', finger !== null);
    // Sem dedo, volta ao sítio de descanso que está no CSS.
    this.#stick.style.translate = finger ? `${finger.base.x}px ${finger.base.y}px` : '';
    this.#knob.style.translate = finger ? offset(finger, STICK_RADIUS) : '';
  }

  #showAim(world: World, touch: TouchControls): void {
    const { player } = world;
    const attack = touch.held('attack');
    this.#attack.root.classList.toggle('aiming', touch.aiming);
    this.#attack.root.style.setProperty('--nudge', attack && touch.aiming ? offset(attack, NUDGE) : '0 0');

    const { target } = touch;
    this.#mark.classList.toggle('on', target !== null);
    if (target) {
      const { x, y } = this.#projector.worldToScreen(this.#projector.positionOf(target), target.config.height + 0.25);
      this.#mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    this.#line.classList.toggle('on', touch.aiming);
    if (!touch.aiming || !touch.aimPoint) return;
    const reach = Math.hypot(touch.aimPoint.x - player.pos.x, touch.aimPoint.z - player.pos.z) || 1;
    const share = AIM_LINE / reach;
    const from = this.#projector.worldToScreen(player.pos, CHEST);
    const to = this.#projector.worldToScreen(
      { x: player.pos.x + (touch.aimPoint.x - player.pos.x) * share, z: player.pos.z + (touch.aimPoint.z - player.pos.z) * share },
      CHEST,
    );
    this.#line.style.width = `${Math.hypot(to.x - from.x, to.y - from.y).toFixed(1)}px`;
    this.#line.style.transform =
      `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px) rotate(${Math.atan2(to.y - from.y, to.x - from.x).toFixed(3)}rad)`;
  }
}

function control(node: HTMLElement, role: TouchRole, label: string): HTMLElement {
  node.dataset.touch = role;
  node.setAttribute('role', 'button');
  node.setAttribute('aria-label', label);
  return node;
}

/** Desvio do dedo em relação à base, preso a um círculo. */
function offset({ base, at }: { base: { x: number; y: number }; at: { x: number; y: number } }, max: number): string {
  const [dx, dy] = [at.x - base.x, at.y - base.y];
  const fit = Math.min(1, max / (Math.hypot(dx, dy) || 1));
  return `${(dx * fit).toFixed(1)}px ${(dy * fit).toFixed(1)}px`;
}
