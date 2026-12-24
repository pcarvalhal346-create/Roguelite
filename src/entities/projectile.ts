import type { ProjectileConfig, ShotAttack } from '../config/index.ts';
import { add, copy, distance, fromAngle, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Terrain } from '../world/collision.ts';
import type { ActiveAttack, Enemy } from './enemy.ts';

export class Projectile {
  readonly id: number;
  readonly config: ProjectileConfig;
  readonly manaOnHit: number;
  readonly dir: Vec2;
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  remaining: number;
  alive = true;
  /** Quantos inimigos ainda pode atravessar, e por quais já passou. */
  pierce = 0;
  readonly passed = new Set<Enemy>();
  /** Um estilhaço de estilhaço já não se parte. */
  splits = true;
  /** Um ponteiro de Lucius: atravessa tudo e todos, e volta para ele, ou anda à volta dele. */
  hand: { back: boolean; orbit: { angle: number; radius: number; speed: number; left: number } | null } | null = null;
  /** Quem a disparou, se foi um inimigo. */
  owner: Enemy | null = null;
  /** O golpe de onde veio, se for de um inimigo: a flecha é a continuação do disparo. */
  readonly blow: ActiveAttack | null;

  constructor(
    id: number,
    config: ProjectileConfig,
    manaOnHit: number,
    origin: Vec2,
    dir: Vec2,
    blow: ActiveAttack | null = null,
  ) {
    this.id = id;
    this.blow = blow;
    this.config = config;
    this.manaOnHit = manaOnHit;
    this.dir = copy(vec(), dir);
    this.pos = copy(vec(), origin);
    this.prevPos = copy(vec(), origin);
    this.remaining = config.range;
  }

  /** De um inimigo: acerta em Lucius e não nos guardas. */
  get hostile(): boolean {
    return this.blow !== null;
  }

  advance(dt: number): void {
    copy(this.prevPos, this.pos);
    const travel = Math.min(this.config.speed * dt, this.remaining);
    copy(this.pos, add(this.pos, scale(this.dir, travel)));
    this.remaining -= travel;
  }

  /** Um ponteiro vai, chega ao fim e volta, sem parar em nada. Devolve se já acabou. */
  wheel(centre: Vec2, dt: number): boolean {
    const { config } = this;
    const hand = this.hand!;
    const { orbit } = hand;
    copy(this.prevPos, this.pos);
    if (orbit) {
      const before = Math.floor(orbit.angle / Math.PI);
      orbit.angle += (orbit.speed / orbit.radius) * dt;
      // Abre-se depressa até à volta certa. A cada meia volta pode cortar outra vez os mesmos.
      if (Math.floor(orbit.angle / Math.PI) !== before) this.passed.clear();
      const reach = Math.min(orbit.radius, distance(centre, this.pos) + 9 * dt);
      copy(this.pos, add(centre, scale(fromAngle(orbit.angle), reach)));
      copy(this.dir, fromAngle(orbit.angle + Math.PI / 2));
      return (orbit.left -= dt) <= 0;
    }
    if (!hand.back) {
      const travel = Math.min(config.speed * dt, this.remaining);
      copy(this.pos, add(this.pos, scale(this.dir, travel)));
      if ((this.remaining -= travel) > 0) return false;
      hand.back = true;
      this.passed.clear();
      return false;
    }
    copy(this.dir, normalize(sub(centre, this.pos), this.dir));
    copy(this.pos, add(this.pos, scale(this.dir, Math.min(distance(centre, this.pos), config.speed * 1.15 * dt))));
    return distance(centre, this.pos) < 0.5;
  }

  touches(body: Vec2, radius: number): boolean {
    return distance(this.pos, body) < this.config.radius + radius;
  }

  /** Só o miolo bate no cenário: raspar num pilar não trava o projétil. */
  blockedBy(terrain: Terrain): boolean {
    return terrain.hitObstacle(this.pos, this.config.radius * 0.5) !== undefined;
  }
}

/** A flecha que o disparo em curso deste inimigo lança. Tem as medidas da linha mostrada no chão. */
export function arrowFrom(enemy: Enemy, id: number, blow = enemy.attack!, dir = blow.dir): Projectile {
  const { speed, reach, width, damage } = blow.config as ShotAttack;
  const bow = enemy.config.radius;
  const config = { speed, range: reach - bow, radius: width / 2, damage, knockback: 0 };
  const arrow = new Projectile(id, config, 0, add(enemy.pos, scale(dir, bow)), dir, blow);
  arrow.owner = enemy;
  return arrow;
}
