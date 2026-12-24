import type { HandConfig } from '../config/index.ts';
import { copy, distance, length } from '../core/math.ts';
import type { World } from './world.ts';

/** Até onde Lucius alguma vez chegou. */
export const LOOP = 3;
/** Mais depressa do que isto está a andar, não está com ela. */
const STANDING = 0.6;

/**
 * O fim. Os últimos três segundos recomeçam sozinhos, como sempre recomeçaram. Só quem dá a mão a
 * Wren, fica quieto e não volta atrás é que vê passar o quarto.
 */
export class LastSeconds {
  readonly config: HandConfig;
  /** Segundos já passados nesta volta, e de mão dada. */
  loop = 0;
  held = 0;
  /** Quantas vezes já recomeçou. */
  turns = 0;

  constructor(config: HandConfig) {
    this.config = config;
  }

  get holding(): boolean {
    return this.held > 0;
  }

  step(world: World, dt: number): void {
    const { player, events, zone } = world;
    if (world.phase !== 'playing' || !player.alive) return;
    const { at, radius, seconds } = this.config;
    const beside = distance(player.pos, at) < radius && length(player.velocity) < STANDING && !player.dodging && !player.rewinding;
    if (!beside) {
      if (this.held > 0) this.#again(world);
      else if ((this.loop += dt) >= LOOP) {
        copy(player.prevPos, copy(player.pos, zone.playerStart));
        this.#again(world);
      }
      return;
    }
    const before = Math.floor(this.held);
    this.held += dt;
    const count = Math.floor(this.held);
    if (count > before) events.emit('counted', { seconds: count });
    if (count >= seconds) world.complete();
  }

  /** Voltou atrás, ou largou-a: outra vez três segundos. */
  #again({ events }: World): void {
    this.loop = this.held = 0;
    this.turns++;
    events.emit('looped', { turns: this.turns });
  }
}
