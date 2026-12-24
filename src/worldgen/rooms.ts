import type { Capsule } from '../config/types.ts';
import { add, angleOf, fromAngle, lerpVec, scale, sub, type Vec2, vec } from '../core/math.ts';
import { distanceToCapsule } from '../world/collision.ts';

export type Random = () => number;

/** `den`, `cave`, `meet` e `tale` só existem nos mapas abertos. */
export type Kind = 'start' | 'fight' | 'ambush' | 'bell' | 'rest' | 'last' | 'side' | 'den' | 'cave' | 'meet' | 'tale';

/** Uma passagem para outra sala. `leap`: de onde e para onde se salta, se for um vão. */
export interface Door {
  to: number;
  leap?: readonly [Vec2, Vec2];
}

export interface Room {
  kind: Kind;
  shape: Capsule;
  centre: Vec2;
  /** Por onde se segue, em radianos. */
  heading: number;
  group: number;
  /** Corredores que aqui chegam. */
  doors: Capsule[];
  links: Door[];
  /** Quão longe da chegada, de 0 a 1. */
  deep: number;
}

export interface Plan {
  rooms: Room[];
  corridors: Capsule[];
  /** O caminho principal, pelo meio das salas. */
  road: Vec2[];
  /** Os outros caminhos, só nos mapas abertos. */
  paths: Vec2[][];
  /** Recantos encostados às clareiras: sem eles viam-se círculos. */
  nooks: Capsule[];
}

/** Para cima no ecrã. */
export const UPWARDS = angleOf(vec(-1, -1));
/** Metros de vazio entre duas salas que não se tocam. */
export const APART = 4.2;
export const CORRIDOR = { length: [5, 9], radius: [2.9, 3.5] } as const;
/** Um vão: a pé não se passa, e o Time Skip (que chega aos 7 m quando não tem chão à frente) passa. */
export const GAP = 5.2;
/** Quanto um corredor entra pelas salas que liga: assim a passagem nunca aperta. */
export const INTO = 2.5;

export const between = (random: Random, [low, high]: readonly [number, number]): number => low + random() * (high - low);
export const pick = <T>(random: Random, from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
export const toward = (from: Vec2, angle: number, by: number): Vec2 => add(from, scale(fromAngle(angle), by));

export const SIZES: Record<Kind, readonly [number, number]> = {
  start: [5.4, 6.2], fight: [7, 8.8], ambush: [7.2, 8.6], bell: [8, 9.2], rest: [5.2, 6.2], last: [9, 10], side: [5.6, 7.2],
  den: [8, 9], cave: [6.8, 7.8], meet: [5.4, 6.2], tale: [8, 9.5],
};

/** Do centro da forma à borda, nesta direção. */
export function edgeAlong(shape: Capsule, angle: number): number {
  let far = 0;
  while (distanceToCapsule(toward(vec(), angle, far + 0.25), shape) < 0) far += 0.25;
  return far;
}
export const edgeOf = ({ shape, centre }: Pick<Room, 'shape' | 'centre'>, angle: number): number => edgeAlong({ a: sub(shape.a, centre), b: sub(shape.b, centre), radius: shape.radius }, angle);

/** Metros de vazio entre duas cápsulas. Negativo: tocam-se. */
export function gapBetween(a: Capsule, b: Capsule): number {
  let best = Infinity;
  for (let i = 0; i <= 6; i++) best = Math.min(best, distanceToCapsule(lerpVec(a.a, a.b, i / 6), b) - a.radius, distanceToCapsule(lerpVec(b.a, b.b, i / 6), a) - b.radius);
  return best;
}
