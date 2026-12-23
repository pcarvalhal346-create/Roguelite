import type { SkinnedMesh } from 'three';
import type { PoseSnapshot } from '../assets/character-model.ts';
import { PALETTE } from '../assets/palette.ts';
import { add, scale, type Vec2 } from '../core/math.ts';
import type { Effects } from './effects.ts';

const { time: BLUE, timeBright: WHITE, violet: VIOLET, gold: GOLD, goldBright: PALE_GOLD } = PALETTE;
/** Altura do peito, de onde sai a magia. */
export const CHEST = 1.05;

const at3 = ({ x, z }: Vec2, y: number) => ({ x, y, z });
const flatDir = ({ x, z }: Vec2, y = 0) => ({ x, y, z });

/**
 * A coreografia da magia de Lucius. Cada gesto tem três tempos: um aviso (a luz junta-se), o golpe
 * (clarão, onda e luz a sério) e o que fica no ar depois.
 */
export class LuciusFx {
  readonly #fx: Effects;
  readonly #body: () => SkinnedMesh;
  readonly #where: () => Vec2;
  #mote = 0;
  #ghostLeft = 0;

  constructor(fx: Effects, body: () => SkinnedMesh, where: () => Vec2) {
    this.#fx = fx;
    this.#body = body;
    this.#where = where;
  }

  /** Poeira de tempo que lhe sobe dos ombros: mais quanto mais mana tem. */
  idle(dt: number, share: number): void {
    this.#mote -= dt * (0.25 + share);
    if (this.#mote > 0) return;
    this.#mote = 0.16;
    const { particles } = this.#fx;
    particles.emit({
      at: at3(this.#where(), 0.9), shape: Math.random() < 0.3 ? 'shard' : 'glow', count: 1, color: Math.random() < 0.55 ? GOLD : BLUE, fade: VIOLET, force: 1.5,
      size: [0.05, 0.1], grow: 0.4, life: [0.9, 1.6], radius: 0.65, speed: [0.05, 0.2], gravity: -0.7, swirl: 1.6,
    });
  }

  cast(dir: Vec2): void {
    const from = add(this.#where(), scale(dir, 0.75));
    const { particles } = this.#fx;
    this.#fx.sigil(from, { radius: 0.62, life: 0.26, height: CHEST, facing: dir, rim: GOLD, core: BLUE, draw: 0.3, fade: 0.55, from: 0.5, to: 1.15, spin: 7, pool: 0.9, force: 1.2 });
    particles.emit({ at: at3(from, CHEST), shape: 'spark', count: 7, color: WHITE, fade: BLUE, force: 1.4, size: [0.08, 0.14], life: [0.14, 0.26], speed: [5, 11], dir: flatDir(dir), spread: 0.55, drag: 5 });
    particles.emit({ at: at3(from, CHEST), shape: 'glow', count: 1, color: BLUE, force: 1.3, size: [0.85, 0.85], grow: 1.4, life: [0.13, 0.13] });
  }

  /** O que o projétil deixa pelo caminho. */
  boltTrail(at: Vec2, dir: Vec2): void {
    const back = flatDir(scale(dir, -1));
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'glow', count: 1, color: BLUE, fade: VIOLET, force: 0.9, size: [0.1, 0.22], grow: 0.2, life: [0.3, 0.55], radius: 0.14, speed: [0.3, 1.4], dir: back, spread: 0.7, drag: 2 });
    if (Math.random() < 0.45) this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 1, color: GOLD, force: 1.6, size: [0.05, 0.09], grow: 0.3, life: [0.35, 0.7], radius: 0.18, speed: [0.4, 1.2], drag: 1.5, gravity: 1.6 });
  }

  boltHit(at: Vec2, dir: Vec2, flesh: boolean): void {
    const back = scale(dir, -1);
    const point = at3(at, CHEST);
    const { particles } = this.#fx;
    const size = flesh ? 1 : 0.65;
    this.#fx.flash(at, CHEST, BLUE, 1.7 * size, 0.17);
    this.#fx.sigil(at, { radius: 1.05 * size, life: 0.34, height: CHEST, facing: dir, rim: flesh ? GOLD : BLUE, core: BLUE, draw: 0.2, fade: 0.7, from: 0.35, to: 1.2, spin: 5, pool: 0.5 });
    particles.emit({ at: point, shape: 'spark', count: 14 * size, color: WHITE, fade: BLUE, force: 2, size: [0.13, 0.26], life: [0.2, 0.42], speed: [7, 18], dir: flatDir(back, 0.45), spread: 1.1, drag: 5 });
    particles.emit({ at: point, shape: 'shard', count: 8 * size, color: flesh ? GOLD : BLUE, fade: VIOLET, force: 1.7, size: [0.09, 0.18], grow: 0.3, life: [0.4, 0.8], speed: [3, 7], dir: flatDir(back, 0.7), spread: 0.9, drag: 2, gravity: 11 });
    particles.emit({ at: point, shape: 'smoke', count: 2, color: BLUE, fade: VIOLET, force: 0.7, size: [0.5, 0.8], grow: 1.9, life: [0.35, 0.55], speed: [0.4, 1.2] });
    if (flesh) this.#fx.light(at, 1.5, BLUE, 5, 5, 0.24);
  }

  boltFade(at: Vec2, dir: Vec2): void {
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'glow', count: 5, color: BLUE, fade: VIOLET, size: [0.08, 0.2], grow: 0.2, life: [0.3, 0.6], speed: [1, 4], dir: flatDir(dir), spread: 0.5, drag: 3 });
  }

  dodge(from: Vec2, dir: Vec2): void {
    const { particles } = this.#fx;
    this.#ghostLeft = 0;
    this.#fx.streak(from, this.#where, 0.95, { core: BLUE, edge: VIOLET, thread: GOLD, width: 0.95, force: 0.8 }, 0.42);
    this.#fx.sigil(from, { radius: 1.25, life: 0.55, rim: VIOLET, core: BLUE, draw: 0.15, fade: 0.7, spin: 4, pool: 0.6 });
    this.#fx.wave(from, 1.9, BLUE, VIOLET, 0.32, { force: 0.6 });
    particles.emit({ at: at3(from, 0.7), shape: 'shard', count: 9, color: BLUE, fade: VIOLET, force: 1.4, size: [0.07, 0.15], grow: 0.4, life: [0.35, 0.7], radius: 0.5, speed: [2, 6], dir: flatDir(dir, 0.15), spread: 0.6, drag: 4 });
    particles.emit({ at: at3(from, 0.25), shape: 'smoke', count: 3, color: VIOLET, force: 0.5, size: [0.6, 0.9], grow: 2, life: [0.35, 0.55], radius: 0.3, speed: [0.6, 1.6], flat: 0.2 });
  }

  /** Enquanto esquiva, deixa-se para trás. */
  dodging(dt: number): void {
    if ((this.#ghostLeft -= dt) > 0) return;
    this.#ghostLeft = 0.05;
    this.#fx.ghost(this.#body(), BLUE);
  }

  /** Um golpe passou por ele sem lhe tocar. */
  evade(): void {
    const at = this.#where();
    this.#fx.sigil(at, { radius: 1.5, life: 0.45, height: CHEST, rim: GOLD, core: VIOLET, draw: 0.2, fade: 0.7, spin: 6, pool: 0.2 });
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 14, color: PALE_GOLD, fade: GOLD, force: 1.5, size: [0.08, 0.13], life: [0.25, 0.5], speed: [4, 8], flat: 0.4, drag: 3.5 });
  }

  /** O instante parte-se: o mundo fica suspenso à volta do sítio onde o golpe ia acertar. */
  perfectDodge(from: Vec2): void {
    const { particles } = this.#fx;
    const point = at3(from, CHEST);
    this.#fx.flash(from, CHEST, WHITE, 3, 0.2);
    this.#fx.light(from, 2.4, GOLD, 9, 11, 0.55);
    this.#fx.ripple(from, 0.6, 9, 0.03, 0.75);
    this.#fx.wave(from, 7.5, WHITE, BLUE, 0.7, { force: 0.55 });
    this.#fx.sigil(from, { radius: 3.3, life: 1.15, rim: GOLD, core: BLUE, draw: 0.22, fade: 0.5, from: 0.55, spin: -5, pool: 0.5 });
    this.#fx.sigil(from, { radius: 1.6, life: 0.8, height: 1.5, rim: WHITE, core: GOLD, draw: 0.3, fade: 0.7, from: 0.3, to: 1.5, spin: 8, pool: 0, force: 0.6 });
    // Vidro que salta depressa e fica pendurado no ar.
    particles.emit({ at: point, shape: 'shard', count: 34, color: WHITE, fade: BLUE, force: 1.5, size: [0.09, 0.26], grow: 0.5, life: [0.7, 1.25], speed: [9, 24], drag: 7, flat: 0.65, swirl: -0.5 });
    particles.emit({ at: point, shape: 'spark', count: 22, color: PALE_GOLD, fade: GOLD, force: 1.7, size: [0.1, 0.18], life: [0.3, 0.6], speed: [9, 19], drag: 5, flat: 0.45 });
    particles.emit({ at: point, shape: 'glow', count: 16, color: GOLD, fade: VIOLET, force: 1.3, size: [0.07, 0.16], grow: 0.3, life: [0.9, 1.6], radius: 2.6, speed: [0.1, 0.5], gravity: -0.4 });
    this.#fx.ghost(this.#body(), GOLD, { life: 0.8, opacity: 1 });
  }

  /** `poses` são o caminho desfeito, do mais recente para o mais antigo. */
  rewind(from: Vec2, to: Vec2, poses: PoseSnapshot[]): void {
    const { particles } = this.#fx;
    const body = this.#body();
    poses.forEach((pose, i) => {
      this.#fx.ghost(body, i % 2 ? VIOLET : BLUE, { pose, delay: i * 0.028, life: 0.45, opacity: 0.8 });
      // A anca é o primeiro osso: diz por onde ele passou.
      const step = { x: pose[12]!, y: 0.9, z: pose[14]! };
      particles.emit({ at: step, shape: 'shard', count: 4, color: BLUE, fade: GOLD, force: 1.4, size: [0.06, 0.13], life: [0.25, 0.5], gather: [0.5, 1.6], swirl: -3, delay: [i * 0.028, i * 0.028 + 0.06] });
    });
    this.#fx.streak(from, to, 1, { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.8, force: 0.7 }, 0.45);
    this.#fx.wave(from, 2.6, VIOLET, BLUE, 0.4, { inward: true });
    this.#fx.sigil(from, { radius: 1.5, life: 0.5, rim: VIOLET, core: BLUE, draw: 0.1, fade: 0.8, to: 0.4, from: 1, spin: -9 });
    // Chegada: tudo se fecha nele, ao contrário dos ponteiros, e só depois rebenta em luz.
    particles.emit({ at: at3(to, 0.9), shape: 'spark', count: 30, color: GOLD, fade: WHITE, force: 1.5, size: [0.09, 0.16], life: [0.22, 0.42], gather: [2.2, 4.5], flat: 0.6, swirl: -2.6 });
    particles.emit({ at: at3(to, 0.2), shape: 'glow', count: 20, color: GOLD, fade: BLUE, force: 1.4, size: [0.08, 0.2], grow: 0.2, life: [0.7, 1.3], radius: 1, speed: [0.2, 0.7], gravity: -3.2, swirl: -3.4, delay: [0.15, 0.45] });
    this.#fx.sigil(to, { radius: 2.7, life: 1.25, rim: GOLD, core: VIOLET, draw: 0.3, fade: 0.5, from: 1.15, to: 1, spin: -4.5, pool: 0.7 });
    this.#fx.wave(to, 3.4, PALE_GOLD, GOLD, 0.5);
    this.#fx.flash(to, CHEST, PALE_GOLD, 2.6, 0.24);
    this.#fx.light(to, 2.2, GOLD, 9, 9, 0.6);
    this.#fx.ripple(to, 0.8, 5, 0.018, 0.55);
  }

  /** Um inimigo desfaz-se: o que dele resta sobe e entra no mostrador. */
  kill(at: Vec2): void {
    const { particles } = this.#fx;
    this.#fx.sigil(at, { radius: 1.9, life: 1.1, rim: VIOLET, core: BLUE, draw: 0.25, fade: 0.5, spin: 2.5, pool: 0.9 });
    this.#fx.wave(at, 2.7, WHITE, VIOLET, 0.42);
    this.#fx.light(at, 1.8, VIOLET, 9, 7, 0.45);
    particles.emit({ at: at3(at, 1), shape: 'shard', count: 20, color: VIOLET, fade: BLUE, force: 1.5, size: [0.08, 0.2], grow: 0.3, life: [0.7, 1.5], radius: 0.6, speed: [0.4, 1.8], gravity: -4.2, swirl: 3 });
    particles.emit({ at: at3(at, 1), shape: 'smoke', count: 5, color: VIOLET, force: 0.6, size: [0.7, 1.2], grow: 1.6, life: [0.6, 1], radius: 0.5, speed: [0.3, 0.9], gravity: -1.4 });
    particles.emit({ at: at3(at, 1.1), shape: 'spark', count: 12, color: WHITE, fade: VIOLET, force: 1.5, size: [0.09, 0.15], life: [0.22, 0.45], speed: [5, 11], drag: 4 });
  }
}
