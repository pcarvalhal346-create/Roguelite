import { add, angleDelta, angleOf, clamp, copy, distance, fromAngle, length, scale, sub, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/harvest.json' with { type: 'json' };
import type { World } from '../world/world.ts';

export type Species = keyof typeof data.species;
export const SPECIES = data.species as Record<Species, { radius: number; wary: number; stroll: number; flee: number; breath: number; rest: number; roam: number }>;

/** Quanto do cuidado de um bicho conta: parado mal se dá por Lucius, a galope ouve-se de longe. */
const NOISE = { still: 0.3, running: 1, riding: 1.35 } as const;
const RUNNING = 2.4;
/** Por onde experimenta fugir, a começar por ir a direito para longe. */
const TURNS = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4] as const;
const THINK = 0.25;
/** Depois de tosquiado fica à distância de um braço, e já não foge. */
const ARM = 1.15;

/**
 * Um bicho manso: pasta, passeia, e foge de quem corre para ele. Cansa-se, e parado no tempo não foge a ninguém.
 * Não se luta com ele: tosquia-se, e fica onde estava.
 */
export class Grazer {
  readonly species: Species;
  readonly home: Vec2;
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  readonly velocity = vec();
  facing: number;
  state: 'graze' | 'stroll' | 'flee' | 'spent' = 'graze';
  /** Já deu o que tinha a dar, e deixou de ter medo. */
  tame: boolean;
  /** Parado no tempo, de 0 a 1. */
  held = 0;
  #left: number;
  #breath: number;
  #think = 0;
  #heading: number;
  readonly #random: () => number;

  constructor(species: Species, at: Vec2, seed: number, tame = false) {
    this.species = species;
    this.home = copy(vec(), at);
    this.pos = copy(vec(), at);
    this.prevPos = copy(vec(), at);
    this.#random = createRandom(seed);
    this.facing = this.#heading = this.#random() * Math.PI * 2;
    this.#left = 1 + this.#random() * 5;
    this.#breath = SPECIES[species].breath;
    this.tame = tame;
  }

  /** `kept`: Lucius está a trabalhar nele, e ele deixa-se estar. */
  step(dt: number, world: World, kept: boolean): void {
    copy(this.prevPos, this.pos);
    const pace = world.paceAt(this.pos);
    this.held = pace === 0 ? 1 : 0;
    copy(this.velocity, vec());
    if (pace === 0) return;
    const { player, terrain } = world;
    const { radius, wary, stroll, flee, breath, rest, roam } = SPECIES[this.species];
    const gap = distance(this.pos, player.pos);
    if (gap < ARM) terrain.move(this.pos, scale(gap > 0.01 ? scale(sub(this.pos, player.pos), 1 / gap) : fromAngle(this.facing), Math.min(ARM - gap, dt * 2)), radius);
    if (kept) return;

    const time = dt * pace;
    const heard = wary * (player.mount.riding ? NOISE.riding : length(player.velocity) > RUNNING ? NOISE.running : NOISE.still);
    if (this.state === 'flee') {
      this.#breath -= time;
      if (this.#breath <= 0) this.#enter('spent', rest);
      else if (gap > wary * 2) this.#enter('graze', 3);
    } else {
      this.#breath = Math.min(breath, this.#breath + time * 0.5);
      if (this.state === 'spent') { if ((this.#left -= time) <= 0) { this.#breath = breath; this.#enter('graze', 3); } }
      else if (!this.tame && player.alive && gap < heard) { this.#think = 0; this.#enter('flee', 0); }
      else if ((this.#left -= time) <= 0) {
        if (this.state === 'stroll') this.#enter('graze', 3 + this.#random() * 6);
        else {
          // Passeia à volta de onde nasceu.
          const away = distance(this.pos, this.home);
          this.#heading = away > roam * 0.6 ? angleOf(sub(this.home, this.pos)) : this.#random() * Math.PI * 2;
          this.#enter('stroll', 1.5 + this.#random() * 2.5);
        }
      }
    }
    if (this.state !== 'flee' && this.state !== 'stroll') return;
    const running = this.state === 'flee';
    if (running && (this.#think -= time) <= 0) {
      this.#think = THINK;
      this.#heading = this.#wayOut(world, angleOf(sub(this.pos, player.pos)));
    }
    const turn = (running ? 9 : 2.5) * time;
    this.facing += clamp(angleDelta(this.facing, this.#heading), -turn, turn);
    const speed = running ? flee : stroll;
    if (terrain.move(this.pos, scale(fromAngle(this.facing), speed * time), radius) < 0.3 && !running) this.#enter('graze', 2);
    copy(this.velocity, scale(sub(this.pos, this.prevPos), 1 / dt));
  }

  #enter(state: Grazer['state'], left: number): void {
    this.state = state;
    this.#left = left;
  }

  /** Para onde há chão, o mais longe possível de quem vem atrás. */
  #wayOut({ terrain }: World, away: number): number {
    const { radius } = SPECIES[this.species];
    let [best, most] = [away, -Infinity];
    for (const turn of TURNS) {
      const heading = away + turn;
      const room = [1.4, 3, 5].reduce((sum, far) => sum + (terrain.isFree(add(this.pos, scale(fromAngle(heading), far)), radius) ? 1 : 0), 0);
      const worth = room + Math.cos(turn) * 1.3;
      if (worth > most) [best, most] = [heading, worth];
    }
    return best;
  }
}
