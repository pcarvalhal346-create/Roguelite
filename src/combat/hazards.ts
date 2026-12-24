import type { BlinkAttack, ChimesAttack } from '../config/index.ts';
import { copy, distance, type Vec2, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import { crush } from '../world/roadside.ts';
import type { World } from '../world/world.ts';

/** Círculo no chão que rebenta quando o pavio acaba. */
export interface Hazard {
  /** `null` quando é a própria zona que ataca. */
  owner: Enemy | null;
  at: Vec2;
  radius: number;
  damage: number;
  /** Tempo que falta, e o que tinha ao aparecer. */
  left: number;
  fuse: number;
  /** Quem o fez cai aqui com ele. */
  leap: boolean;
  /** Já rendeu uma esquiva perfeita? */
  outplayed: boolean;
  done: boolean;
  /** Uma placa que alguém pisou: também apanha os inimigos. */
  trap?: boolean;
}

type Blast = Pick<BlinkAttack | ChimesAttack, 'radius' | 'damage' | 'fuse'> & { kind?: string };

export function placeHazard(world: World, owner: Enemy | null, { kind, radius, damage, fuse }: Blast, at: Vec2, delay = 0): Hazard {
  const hazard: Hazard = {
    owner, at: copy(vec(), at), radius, damage, left: fuse + delay, fuse: fuse + delay, leap: kind === 'blink', outplayed: false, done: false,
  };
  world.hazards.push(hazard);
  world.events.emit('hazardPlaced', { hazard });
  return hazard;
}

/** Lucius está dentro do círculo? */
export const hazardReaches = ({ at, radius }: Hazard, { player }: World): boolean =>
  distance(at, player.pos) < radius + player.config.radius * 0.5;

export function stepHazards(world: World, dt: number): void {
  for (const hazard of world.hazards) {
    const { owner } = hazard;
    if (owner && !owner.alive && !owner.spent) hazard.done = true;
    if (hazard.done) continue;
    hazard.left -= dt * Math.min(world.paceAt(hazard.at), hazard.leap ? owner!.pace : 1);
    if (hazard.left > 0) continue;
    hazard.done = true;
    const landed = hazardReaches(hazard, world) && world.hurtPlayer(hazard.damage, owner);
    if (hazard.trap) crush(world, hazard);
    else if (!landed) world.stats.evaded++;
    world.events.emit('hazardStruck', { hazard });
  }
  world.hazards = world.hazards.filter((h) => !h.done);
}
