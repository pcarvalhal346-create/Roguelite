import { add, fromAngle, normalize, scale, type Vec2 } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
import { groundDirection, type GroundPicker, type Point, stickHeading, trailBase } from './stick.ts';
import { assistTarget, chooseTarget, escapeDirection, leadShot, skillPoint } from './targeting.ts';

/** O que cada parte do ecrã faz. A interface marca os elementos com `data-touch`. */
export type TouchRole = 'stick' | 'attack' | 'dodge' | 'rewind' | 'grasp' | 'ride' | 'pause' | (typeof SLOT_ROLES)[number];

/** Os três lugares das habilidades, por ordem. */
export const SLOT_ROLES = ['first', 'second', 'third'] as const;

interface Finger {
  role: TouchRole;
  /** Onde pousou. No manípulo, é a base e vai atrás do dedo. */
  base: Point;
  at: Point;
}

/** Arrastar o botão de ataque para lá disto passa a mirar à mão; voltar ao centro devolve a mira automática. */
const AIM_START = 28;
const AIM_STOP = 14;

/** Dedos no ecrã. Cada um fica preso ao controlo onde pousou até levantar. */
export class TouchControls {
  onPause: () => void = () => {};
  onAttack: () => void = () => {};
  enabled = false;
  target: Enemy | null = null;
  /** A mirar à mão: o dedo saiu do centro do botão de ataque. */
  aiming = false;
  /** Para onde vai o próximo tiro, no mundo. */
  aimPoint: Vec2 | null = null;
  readonly #fingers = new Map<number, Finger>();
  #dodge = false;
  #rewind = false;
  #grasp = false;
  #ride = false;
  #slot = -1;

  constructor(pad: EventTarget) {
    pad.addEventListener('pointerdown', (e) => this.#press(e as PointerEvent));
    // Sem isto o telemóvel ainda pode deslocar a página à volta, abrir a lupa ou inventar cliques de rato.
    pad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('pointermove', (e) => this.#move(e));
    // O sistema pode ficar com o toque a meio: qualquer um destes solta o dedo.
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      window.addEventListener(type, (e) => this.#fingers.delete((e as PointerEvent).pointerId));
    }
  }

  held(role: TouchRole): Readonly<Finger> | null {
    for (const finger of this.#fingers.values()) if (finger.role === role) return finger;
    return null;
  }

  release(): void {
    this.#fingers.clear();
    this.#dodge = this.#rewind = this.#grasp = this.#ride = this.aiming = false;
    this.target = this.aimPoint = null;
    this.#slot = -1;
  }

  heading(picker: GroundPicker): Vec2 | null {
    const stick = this.held('stick');
    return stick && stickHeading(picker, stick.base, stick.at);
  }

  /** Escolhe o alvo e o ponto a mirar neste passo, e consome os toques curtos. */
  read(picker: GroundPicker, world: World) {
    const heading = this.heading(picker);
    const forward = heading && normalize(heading);
    const taps = { dodge: this.#dodge, rewind: this.#rewind, grasp: this.#grasp, ride: this.#ride };
    const id = world.player.slots[this.#slot];
    const skill = id ? { id, at: skillPoint(world, id, forward) } : null;
    this.#dodge = this.#rewind = this.#grasp = this.#ride = false;
    this.#slot = -1;

    const byHand = this.#aimDirection(picker);
    this.target = byHand ? assistTarget(world, byHand) : chooseTarget(world, forward, this.target);
    const { pos, facing, bolt } = world.player;
    this.aimPoint = this.target
      ? leadShot(world, this.target)
      : add(pos, scale(byHand ?? forward ?? fromAngle(facing), bolt.projectile.range));
    return { ...taps, skill, heading, dodgeDir: forward ?? escapeDirection(world) };
  }

  #aimDirection(picker: GroundPicker): Vec2 | null {
    const attack = this.held('attack');
    const [dx, dy] = attack ? [attack.at.x - attack.base.x, attack.at.y - attack.base.y] : [0, 0];
    this.aiming = Math.hypot(dx, dy) > (this.aiming ? AIM_STOP : AIM_START);
    return this.aiming ? groundDirection(picker, dx, dy) : null;
  }

  #press(e: PointerEvent): void {
    if (!this.enabled) return;
    // O primeiro dedo de todos: se ainda houver outros na lista, o sistema perdeu-os sem avisar.
    if (e.isPrimary) this.#fingers.clear();
    const role = (e.target as Element).closest<HTMLElement>('[data-touch]')?.dataset.touch as TouchRole | undefined;
    if (!role || this.held(role)) return;
    this.#fingers.set(e.pointerId, { role, base: { x: e.clientX, y: e.clientY }, at: { x: e.clientX, y: e.clientY } });
    if (role === 'dodge') this.#dodge = true;
    if (role === 'rewind') this.#rewind = true;
    if (role === 'grasp') this.#grasp = true;
    if (role === 'ride') this.#ride = true;
    const slot = SLOT_ROLES.findIndex((each) => each === role);
    if (slot >= 0) this.#slot = slot;
    if (role === 'attack') this.onAttack();
    if (role === 'pause') this.onPause();
  }

  #move(e: PointerEvent): void {
    const finger = this.#fingers.get(e.pointerId);
    if (!finger) return;
    finger.at = { x: e.clientX, y: e.clientY };
    if (finger.role === 'stick') trailBase(finger.base, finger.at);
  }
}
