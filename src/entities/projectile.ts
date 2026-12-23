import type { ProjectileConfig } from '../config/index.ts';
import { add, copy, scale, type Vec2, vec } from '../core/math.ts';

export class Projectile {
  readonly id: number;
  readonly config: ProjectileConfig;
  readonly manaOnHit: number;
  readonly dir: Vec2;
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  remaining: number;
  alive = true;
  /** De um inimigo: acerta em Lucius e não nos guardas. */
  readonly hostile: boolean;

  constructor(id: number, config: ProjectileConfig, manaOnHit: number, origin: Vec2, dir: Vec2, hostile = false) {
    this.id = id;
    this.hostile = hostile;
    this.config = config;
    this.manaOnHit = manaOnHit;
    this.dir = copy(vec(), dir);
    this.pos = copy(vec(), origin);
    this.prevPos = copy(vec(), origin);
    this.remaining = config.range;
  }

  advance(dt: number): void {
    copy(this.prevPos, this.pos);
    const travel = this.config.speed * dt;
    copy(this.pos, add(this.pos, scale(this.dir, travel)));
    this.remaining -= travel;
  }
}
