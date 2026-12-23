import { STEP } from '../core/loop.ts';
import { copy, distance, scale, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import { arrowFrom, Projectile } from '../entities/projectile.ts';
import type { World } from '../world/world.ts';
import { hazardReaches } from './hazards.ts';
import { isThreatened } from './shapes.ts';

/** Se uma investida perder mais do que isto do avanço num passo, bateu em algo. */
export const CRASH_PROGRESS = 0.65;

/** Golpes que acertam em Lucius em menos de `horizon` segundos se ele não sair de onde está. */
export function imminentBlows(world: World, horizon: number): { outplayed: boolean }[] {
  const blows: { outplayed: boolean }[] = [];
  for (const enemy of world.enemies) {
    if (enemy.attack && timeToHit(world, enemy, horizon) < horizon) blows.push(enemy.attack);
  }
  for (const p of world.projectiles) {
    if (p.blow && !p.blow.touched && flightTime(world, p, horizon) < horizon) blows.push(p.blow);
  }
  for (const hazard of world.hazards) {
    if (hazard.left < horizon && hazardReaches(hazard, world) && world.paceAt(hazard.at) > 0) blows.push(hazard);
  }
  return blows;
}

/** Segundos até o golpe deste inimigo chegar a Lucius; `Infinity` se não chega dentro de `horizon`. */
export function timeToHit(world: World, enemy: Enemy, horizon: number): number {
  const { attack, pos, config: body } = enemy;
  const { player } = world;
  if (!attack || attack.phase === 'recover' || attack.touched || enemy.pace === 0) return Infinity;
  const { config, dir } = attack;
  // Estes põem círculos no chão, e são os círculos que acertam.
  if (config.kind === 'blink' || config.kind === 'chimes') return Infinity;
  const wait = attack.phase === 'windup' ? (config.windup - attack.time) / enemy.pace : 0;
  if (wait >= horizon) return Infinity;
  if (wait > 0 && !isThreatened(config, pos, dir, player.pos, player.config.radius)) return Infinity;
  if (config.kind === 'cone') return wait;
  if (config.kind === 'shot') {
    return wait + flightTime(world, arrowFrom(enemy, -1), horizon - wait);
  }

  // Percorre já o caminho que a investida vai fazer: um pilar pelo meio salva Lucius sem mérito da esquiva.
  const at = copy(vec(), pos);
  const stride = scale(dir, config.speed * STEP);
  const steps = Math.min(horizon - wait, (config.reach - attack.travelled) / config.speed) / STEP;
  for (let i = 1; i <= Math.ceil(steps); i++) {
    const progress = world.terrain.move(at, stride, body.radius);
    if (distance(at, player.pos) < config.width / 2 + player.config.radius) return wait + i * STEP;
    if (progress < CRASH_PROGRESS) break;
  }
  return Infinity;
}

/** Segundos até a flecha chegar a Lucius; `Infinity` se não chega dentro de `horizon`. */
export function flightTime(world: World, arrow: Projectile, horizon: number): number {
  const { player, terrain } = world;
  const ghost = new Projectile(-1, arrow.config, 0, arrow.pos, arrow.dir, arrow.blow);
  ghost.remaining = arrow.remaining;
  for (let t = STEP; t - STEP < horizon && ghost.remaining > 0; t += STEP) {
    ghost.advance(STEP);
    if (ghost.touches(player.pos, player.config.radius)) return t;
    if (ghost.blockedBy(terrain) || world.paceAt(ghost.pos) === 0) break;
  }
  return Infinity;
}
