import type { AttackConfig } from '../config/index.ts';
import { angleDelta, angleOf, distance, scale, add, sub, type Vec2 } from '../core/math.ts';
import { closestOnSegment } from '../world/collision.ts';

/** O círculo toca no cone de alcance `reach` e abertura `angleDeg`? */
export function circleInCone(
  origin: Vec2,
  facing: Vec2,
  reach: number,
  angleDeg: number,
  target: Vec2,
  targetRadius: number,
): boolean {
  const dist = distance(origin, target);
  if (dist > reach + targetRadius) return false;
  if (dist <= targetRadius) return true;
  // Alarga o cone pelo ângulo que o corpo do alvo ocupa a esta distância.
  const bodyAngle = Math.asin(Math.min(1, targetRadius / dist));
  const off = Math.abs(angleDelta(angleOf(facing), angleOf(sub(target, origin))));
  return off <= (angleDeg * Math.PI) / 360 + bodyAngle;
}

/** O alvo está na área que a telegrafia mostra? Usado pelo golpe e pelos testes. */
export function isThreatened(
  attack: AttackConfig,
  origin: Vec2,
  facing: Vec2,
  target: Vec2,
  targetRadius: number,
): boolean {
  if (attack.kind === 'cone') {
    return circleInCone(origin, facing, attack.reach, attack.angle, target, targetRadius);
  }
  if (attack.kind === 'blink' || attack.kind === 'chimes') return false;
  const end = add(origin, scale(facing, attack.reach));
  return distance(target, closestOnSegment(target, origin, end)) <= attack.width / 2 + targetRadius;
}
