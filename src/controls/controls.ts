import { distance, type Vec2, vec } from '../core/math.ts';
import type { PlayerIntent } from '../entities/player.ts';
import type { World } from '../world/world.ts';

/** O que os controlos precisam da câmara: saber onde o cursor aponta no mundo. */
export interface GroundPicker {
  screenToGround(x: number, y: number, height?: number): Vec2;
}

const LEFT = 0;
const RIGHT = 2;
/** Altura a que os projéteis voam: mirar no peito do inimigo tem de acertar no inimigo. */
const AIM_HEIGHT = 1.05;
/** Com o cursor a esta distância do corpo, a mira cola-se ao inimigo. */
const AIM_ASSIST = 0.45;
/** Um clique dado pouco antes de o ataque estar pronto ainda conta. */
const ATTACK_BUFFER = 0.18;

/** Traduz rato e teclado em intenções. É o único sítio que sabe que botão faz o quê. */
export class Controls {
  onPause: () => void = () => {};
  onFocusLost: () => void = () => {};
  /** Só bloqueia o comportamento normal das teclas enquanto se joga. */
  enabled = false;
  readonly #cursor = vec();
  #moveHeld = false;
  /** Onde foi o último clique direito por ler. O cursor pode já ter saído de lá. */
  #moveClick: Vec2 | null = null;
  #attackHeld = false;
  #attackBuffer = 0;
  #dodge = false;

  constructor(surface: HTMLElement) {
    surface.addEventListener('mousedown', (e) => {
      this.#track(e);
      if (!this.enabled) return;
      if (e.button === RIGHT) {
        this.#moveHeld = true;
        this.#moveClick = vec(e.clientX, e.clientY);
      }
      if (e.button === LEFT) {
        this.#attackHeld = true;
        this.#attackBuffer = ATTACK_BUFFER;
      }
    });
    window.addEventListener('mousemove', (e) => this.#track(e));
    window.addEventListener('mouseup', (e) => {
      if (e.button === RIGHT) this.#moveHeld = false;
      if (e.button === LEFT) this.#attackHeld = false;
    });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !e.repeat) this.onPause();
      if (e.code !== 'Space' || !this.enabled) return;
      e.preventDefault();
      if (!e.repeat) this.#dodge = true;
    });
    window.addEventListener('blur', () => {
      this.release();
      this.onFocusLost();
    });
  }

  release(): void {
    this.#moveHeld = this.#attackHeld = this.#dodge = false;
    this.#moveClick = null;
    this.#attackBuffer = 0;
  }

  /** Ponto do chão de um clique novo de movimento, enquanto não for lido. */
  clickedGround(picker: GroundPicker): Vec2 | null {
    return this.#moveClick && picker.screenToGround(this.#moveClick.x, this.#moveClick.z);
  }

  aim(picker: GroundPicker, world: World): Vec2 {
    const point = picker.screenToGround(this.#cursor.x, this.#cursor.z, AIM_HEIGHT);
    let best = point;
    let bestDistance = Infinity;
    for (const enemy of world.enemies) {
      const d = distance(point, enemy.pos) - enemy.config.radius;
      if (enemy.alive && d < AIM_ASSIST && d < bestDistance) [best, bestDistance] = [enemy.pos, d];
    }
    return best;
  }

  /** Lê e consome os toques: cada clique ou tecla chega à simulação uma única vez. */
  read(picker: GroundPicker, world: World, dt: number): PlayerIntent {
    const dragged = this.#moveHeld ? picker.screenToGround(this.#cursor.x, this.#cursor.z) : null;
    const intent: PlayerIntent = {
      moveTo: this.clickedGround(picker) ?? dragged,
      steering: this.#moveHeld,
      heading: null,
      attack: this.#attackHeld || this.#attackBuffer > 0,
      dodge: this.#dodge,
      dodgeDir: null,
      rewind: false,
      aim: this.aim(picker, world),
    };
    this.#attackBuffer = Math.max(0, this.#attackBuffer - dt);
    this.#moveClick = null;
    this.#dodge = false;
    return intent;
  }

  #track(e: MouseEvent): void {
    this.#cursor.x = e.clientX;
    this.#cursor.z = e.clientY;
  }
}
