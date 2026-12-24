import { PALETTE } from '../assets/palette.ts';
import type { Hazard } from '../combat/hazards.ts';
import { add, scale, type Vec2 } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { Effects } from './effects.ts';

const { danger: RED, dangerBright: HOT, ember: EMBER } = PALETTE;
const at3 = ({ x, z }: Vec2, y: number) => ({ x, y, z });

/** O que os inimigos fazem ao ar e ao chão. Sempre em laranja e vermelho: é a cor do perigo. */
export class FoeFx {
  readonly #fx: Effects;

  constructor(fx: Effects) {
    this.#fx = fx;
  }

  /** O Eco Errante desfaz-se em folhas e brasa. */
  vanish(at: Vec2): void {
    const { particles } = this.#fx;
    this.#fx.wave(at, 1.5, EMBER, RED, 0.3, { inward: true, force: 0.7 });
    particles.emit({ at: at3(at, 0.9), shape: 'shard', count: 22, color: 0xe0a24c, fade: RED, force: 1.1, size: [0.08, 0.2], grow: 0.5, life: [0.5, 1], radius: 0.5, speed: [0.8, 3], drag: 2.4, gravity: -2.6, swirl: 4 });
    particles.emit({ at: at3(at, 0.8), shape: 'smoke', count: 7, color: 0x4a3a78, force: 0.5, size: [0.7, 1.3], grow: 1.6, life: [0.4, 0.8], radius: 0.4, speed: [0.4, 1.2], gravity: -1.2 });
  }

  /** Cai de garras no chão. */
  land(at: Vec2, radius: number): void {
    const { particles } = this.#fx;
    this.#fx.wave(at, radius * 1.25, HOT, RED, 0.34);
    this.#fx.light(at, 0.8, EMBER, 6, radius * 3.4, 0.35);
    particles.emit({ at: at3(at, 0.15), shape: 'spark', count: 18, color: HOT, fade: RED, force: 1.4, size: [0.09, 0.17], life: [0.2, 0.42], speed: [5, 12], flat: 0.7, drag: 4 });
    particles.emit({ at: at3(at, 0.2), shape: 'shard', count: 12, color: PALETTE.stone[0]!, force: 0.8, size: [0.08, 0.2], life: [0.4, 0.8], speed: [2, 6], gravity: 14 });
    particles.emit({ at: at3(at, 0.2), shape: 'smoke', count: 8, color: 0x6a5a8c, force: 0.45, size: [0.8, 1.4], grow: 1.8, life: [0.45, 0.85], speed: [1.5, 3.5], flat: 0.15, drag: 3 });
  }

  /** Uma badalada: a coluna sobe do círculo e a onda fica dentro dele. */
  toll({ at, radius }: Hazard): void {
    const { particles } = this.#fx;
    this.#fx.pillar(at, radius * 0.72, 5.5, HOT, RED, 0.42, 0.85);
    this.#fx.wave(at, radius * 1.15, HOT, EMBER, 0.32, { force: 0.8 });
    this.#fx.light(at, 1.4, EMBER, 6, radius * 3.2, 0.34);
    particles.emit({ at: at3(at, 0.2), shape: 'spark', count: 20, color: HOT, fade: RED, force: 1.5, size: [0.09, 0.18], life: [0.25, 0.5], radius: radius * 0.6, speed: [4, 11], dir: { x: 0, y: 1, z: 0 }, spread: 0.35, drag: 3 });
    particles.emit({ at: at3(at, 0.2), shape: 'shard', count: 10, color: PALETTE.stone[1]!, force: 0.8, size: [0.08, 0.22], life: [0.5, 0.9], radius: radius * 0.5, speed: [3, 7], gravity: 16 });
  }

  /** O martelo do sineiro no chão. */
  hammer(at: Vec2, dir: Vec2, reach: number): void {
    const { particles } = this.#fx;
    const mark = add(at, scale(dir, reach * 0.62));
    this.#fx.wave(mark, reach * 0.72, HOT, RED, 0.42);
    this.#fx.ripple(mark, 0.4, reach * 1.1, 0.02, 0.4);
    this.#fx.light(mark, 1, EMBER, 8, 9, 0.4);
    particles.emit({ at: at3(mark, 0.2), shape: 'shard', count: 30, color: PALETTE.stone[1]!, force: 0.85, size: [0.12, 0.34], life: [0.6, 1.1], radius: 0.7, speed: [4, 11], gravity: 18 });
    particles.emit({ at: at3(mark, 0.2), shape: 'smoke', count: 14, color: 0x6f6aa6, force: 0.4, size: [1, 1.9], grow: 1.9, life: [0.5, 1], speed: [3, 7], flat: 0.12, drag: 3 });
    particles.emit({ at: at3(mark, 0.3), shape: 'spark', count: 26, color: HOT, fade: RED, force: 1.5, size: [0.1, 0.2], life: [0.25, 0.5], speed: [7, 16], flat: 0.5, drag: 4 });
  }

  /** O Guardião vira o relógio: tudo volta para ele antes de rebentar. */
  turnBack(boss: Vec2, risen: readonly Enemy[], time: number): void {
    const { particles } = this.#fx;
    for (let i = 0; i < 4; i++) {
      this.#fx.during(i * time * 0.22 + 0.01, () => {}, () => this.#fx.wave(boss, 11, EMBER, RED, time * 0.3, { inward: true, force: 0.8 }));
    }
    [2.6, 4.4, 6.8].forEach((radius, i) => this.#fx.sigil(boss, { radius, life: time, height: 0.14 + i * 0.03, rim: RED, core: EMBER, draw: 0.2, fade: 0.2, spin: -(8 - i * 2), pool: i ? 0 : 0.7, force: 0.9 }));
    particles.emit({ at: at3(boss, 2.4), shape: 'spark', count: 90, color: HOT, fade: RED, force: 1.5, size: [0.1, 0.2], life: [0.4, 0.8], gather: [3, 9], flat: 0.5, swirl: -2.2, delay: [0, time * 0.7] });
    this.#fx.light(boss, 3.4, EMBER, 9, 16, time);
    this.#fx.during(time, () => {}, () => {
      this.#fx.pillar(boss, 2.2, 13, HOT, RED, 0.9, 1.1);
      this.#fx.wave(boss, 13, HOT, RED, 0.8);
      this.#fx.ripple(boss, 2, 14, 0.04, 0.8);
    });
    for (const { pos } of risen) this.rise(pos, time);
  }

  /** Um guardião fez o que Lucius faz: voltou ao sítio onde estava. */
  rewound(from: Vec2, to: Vec2, radius: number): void {
    const { particles } = this.#fx;
    this.#fx.streak(to, from, 1.2, { core: HOT, edge: RED, thread: EMBER, width: 1.3, force: 1 }, 0.5);
    this.#fx.wave(from, 3, EMBER, RED, 0.4, { inward: true });
    for (const [i, size] of [1, 0.7, 0.4].entries()) this.#fx.sigil(to, { radius: radius * size, life: 0.9, height: 0.13 + i * 0.03, rim: HOT, core: EMBER, draw: 0.1, fade: 0.5, spin: -(9 - i * 2) });
    this.#fx.ripple(to, 1.2, radius * 2, 0.04, 0.6);
    this.#fx.light(to, 1.8, EMBER, 8, 12, 0.6);
    particles.emit({ at: at3(to, 1.4), shape: 'shard', count: 50, color: HOT, fade: RED, force: 1.4, size: [0.1, 0.24], life: [0.4, 0.9], gather: [1, 6], flat: 0.5, swirl: -3 });
  }

  /** Mais um segundo ao lado dele, sem lhe tocar. Aqui não há perigo: a luz é a de Lucius. */
  second(at: Vec2, count: number, of: number): void {
    const { gold, goldBright, time } = PALETTE;
    this.#fx.sigil(at, { radius: 1.6 + count * 0.7, life: 1.6, rim: goldBright, core: time, draw: 0.3, fade: 0.5, spin: 1.4, pool: 0.5 });
    this.#fx.wave(at, 4 + count * 2, goldBright, gold, 0.9, { force: 0.5 + (0.5 * count) / of });
    this.#fx.light(at, 2, gold, 5 + count * 2, 12, 1);
  }

  /** Um caído volta: a poeira junta-se até fazer corpo. */
  rise(at: Vec2, time: number): void {
    this.#fx.sigil(at, { radius: 1.6, life: time, rim: RED, core: EMBER, draw: 0.4, fade: 0.15, spin: -5, pool: 0.6, force: 0.8 });
    this.#fx.particles.emit({ at: at3(at, 1), shape: 'shard', count: 40, color: EMBER, fade: RED, force: 1.2, size: [0.08, 0.2], life: [0.5, 0.9], gather: [0.6, 3.2], flat: 0.6, swirl: 2.4, delay: [0, time * 0.75] });
  }

  /** Um guardião não se desfaz como os outros: primeiro cala-se, depois rebenta em luz. */
  fall(at: Vec2): void {
    const { particles } = this.#fx;
    const { goldBright: PALE, gold: GOLD, time: BLUE, timeBright: WHITE } = PALETTE;
    this.#fx.flash(at, 2.2, PALE, 5, 0.3);
    this.#fx.pillar(at, 1.5, 16, PALE, GOLD, 1.6, 0.5);
    for (let i = 0; i < 3; i++) this.#fx.during(0.01 + i * 0.28, () => {}, () => this.#fx.wave(at, 9 + i * 4, PALE, i % 2 ? BLUE : GOLD, 0.9, { force: 0.8 }));
    this.#fx.ripple(at, 1.6, 15, 0.05, 1);
    this.#fx.sigil(at, { radius: 6, life: 2.6, rim: GOLD, core: BLUE, draw: 0.15, fade: 0.6, spin: 2, pool: 0.7 });
    this.#fx.light(at, 3, GOLD, 9, 20, 1.6);
    particles.emit({ at: at3(at, 2), shape: 'shard', count: 90, color: GOLD, fade: BLUE, force: 1.6, size: [0.12, 0.34], grow: 0.4, life: [1.2, 2.6], radius: 1.2, speed: [1.5, 8], drag: 1.8, gravity: -1.6, swirl: 1.6 });
    particles.emit({ at: at3(at, 2), shape: 'spark', count: 60, color: WHITE, fade: GOLD, force: 1.8, size: [0.12, 0.26], life: [0.4, 0.9], speed: [8, 24], drag: 3.4 });
  }
}
