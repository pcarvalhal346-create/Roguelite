import { distance, type Vec2, vec } from '../core/math.ts';
import { SLOT_KEYS } from '../hero/arts.ts';
import type { PlayerIntent } from '../entities/player.ts';
import type { World } from '../world/world.ts';
import type { GroundPicker } from './stick.ts';
import { TouchControls } from './touch.ts';

const LEFT = 0;
const RIGHT = 2;
/** Altura a que os projéteis voam: mirar no peito do inimigo tem de acertar no inimigo. */
const AIM_HEIGHT = 1.05;
/** Com o cursor a esta distância do corpo, a mira cola-se ao inimigo. */
const AIM_ASSIST = 0.45;
/** Um clique dado pouco antes de o ataque estar pronto ainda conta. */
const ATTACK_BUFFER = 0.18;
/** Pelo lugar da tecla, e não pela letra: num teclado AZERTY ficam no mesmo sítio. */
const SLOTS = SLOT_KEYS.map((key) => `Key${key}`);

/** Traduz rato, teclado e toque em intenções. É o único sítio que sabe que botão faz o quê. */
export class Controls {
  onPause: () => void = () => {};
  onFocusLost: () => void = () => {};
  onDeviceChange: (touch: boolean) => void = () => {};
  readonly touch: TouchControls;
  #enabled = false;
  #usingTouch = false;
  readonly #cursor = vec();
  #moveHeld = false;
  /** Onde foi o último clique direito por ler. O cursor pode já ter saído de lá. */
  #moveClick: Vec2 | null = null;
  #attackHeld = false;
  #attackBuffer = 0;
  #dodge = false;
  #rewind = false;
  #grasp = false;
  #open = false;
  #ride = false;
  /** O lugar da habilidade pedida; o que lá está é Lucius quem sabe. */
  #slot = -1;

  constructor(surface: HTMLElement, pad: EventTarget = new EventTarget()) {
    this.touch = new TouchControls(pad);
    this.touch.onPause = () => this.onPause();
    this.touch.onAttack = () => (this.#attackBuffer = ATTACK_BUFFER);
    // Num portátil com ecrã tátil manda o último que se usou, dedo ou rato.
    window.addEventListener('pointerdown', (e) => this.useTouch(e.pointerType !== 'mouse'), { capture: true });
    window.addEventListener('pointermove', (e) => {
      // O browser inventa movimentos de rato parado quando a página muda; esses não contam.
      if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.useTouch(false);
    }, { capture: true });

    surface.addEventListener('mousedown', (e) => {
      this.#track(e);
      if (!this.#enabled || this.#usingTouch) return;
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
      if (!this.#enabled) return;
      // Ctrl+R e Ctrl+W continuam a ser do browser.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyE' && !e.repeat) this.#rewind = true;
      if (e.code === 'KeyT' && !e.repeat) this.#grasp = true;
      if (e.code === 'KeyF' && !e.repeat) this.#open = true;
      if (e.code === 'KeyH' && !e.repeat) this.#ride = true;
      if (!e.repeat && SLOTS.includes(e.code)) this.#slot = SLOTS.indexOf(e.code);
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!e.repeat) this.#dodge = true;
    });
    const away = () => {
      this.release();
      this.onFocusLost();
    };
    window.addEventListener('blur', away);
    window.addEventListener('pagehide', away);
    // Num telemóvel, trocar de aplicação nem sempre avisa com `blur`.
    window.addEventListener('visibilitychange', () => document.hidden && away());
  }

  /** Só ouve o jogador, e só bloqueia o comportamento normal das teclas, enquanto se joga. */
  set enabled(on: boolean) {
    this.#enabled = this.touch.enabled = on;
  }

  useTouch(on: boolean): void {
    if (on === this.#usingTouch) return;
    this.#usingTouch = on;
    this.release();
    this.onDeviceChange(on);
  }

  /** O mesmo que a tecla de abrir, para o botão que aparece junto da arca. */
  open(): void {
    this.#open = this.#enabled;
  }

  release(): void {
    this.touch.release();
    this.#moveHeld = this.#attackHeld = this.#dodge = this.#rewind = this.#grasp = this.#open = this.#ride = false;
    this.#moveClick = null;
    this.#slot = -1;
    this.#attackBuffer = 0;
  }

  /** Ponto do chão de um clique novo de movimento, enquanto não for lido. */
  clickedGround(picker: GroundPicker): Vec2 | null {
    return this.#moveClick && picker.screenToGround(this.#moveClick.x, this.#moveClick.z);
  }

  aim(picker: GroundPicker, world: World): Vec2 {
    if (this.#usingTouch) return this.touch.aimPoint ?? world.player.pos;
    const point = picker.screenToGround(this.#cursor.x, this.#cursor.z, AIM_HEIGHT);
    let best = point;
    let bestDistance = Infinity;
    for (const enemy of world.enemies) {
      const d = distance(point, enemy.pos) - enemy.config.radius;
      if (enemy.solid && d < AIM_ASSIST && d < bestDistance) [best, bestDistance] = [enemy.pos, d];
    }
    return best;
  }

  /** Lê e consome os toques: cada clique ou tecla chega à simulação uma única vez. */
  read(picker: GroundPicker, world: World, dt: number): PlayerIntent {
    const dragged = this.#moveHeld ? picker.screenToGround(this.#cursor.x, this.#cursor.z) : null;
    const touch = this.#usingTouch ? this.touch.read(picker, world) : null;
    const skill = world.player.slots[this.#slot];
    const intent: PlayerIntent = {
      moveTo: this.clickedGround(picker) ?? dragged,
      steering: this.#moveHeld,
      heading: touch?.heading ?? null,
      attack: this.#attackHeld || this.#attackBuffer > 0 || this.touch.held('attack') !== null,
      dodge: this.#dodge || touch?.dodge === true,
      dodgeDir: touch?.dodgeDir ?? null,
      rewind: this.#rewind || touch?.rewind === true,
      grasp: this.#grasp || touch?.grasp === true,
      open: this.#open,
      ride: this.#ride || touch?.ride === true,
      skill: touch?.skill ?? (skill ? { id: skill, at: picker.screenToGround(this.#cursor.x, this.#cursor.z) } : null),
      aim: this.aim(picker, world),
    };
    this.#attackBuffer = Math.max(0, this.#attackBuffer - dt);
    this.#moveClick = null;
    this.#dodge = this.#rewind = this.#grasp = this.#open = this.#ride = false;
    this.#slot = -1;
    return intent;
  }

  #track(e: MouseEvent): void {
    this.#cursor.x = e.clientX;
    this.#cursor.z = e.clientY;
  }
}
