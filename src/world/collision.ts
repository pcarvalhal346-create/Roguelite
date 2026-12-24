import type { Capsule } from '../config/index.ts';
import { add, clamp, distance, dot, length, lerpVec, scale, sub, type Vec2, vec } from '../core/math.ts';

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const ab = sub(b, a);
  const lenSq = dot(ab, ab);
  if (lenSq < 1e-9) return vec(a.x, a.z);
  return add(a, scale(ab, clamp(dot(sub(p, a), ab) / lenSq, 0, 1)));
}

/** Distância de um ponto à superfície da cápsula. Negativa = dentro. */
export function distanceToCapsule(p: Vec2, { a, b, radius }: Capsule): number {
  // Faz-se milhares de vezes por passo: contas à mão, sem criar vetores.
  const [abx, abz, apx, apz] = [b.x - a.x, b.z - a.z, p.x - a.x, p.z - a.z];
  const lenSq = abx * abx + abz * abz;
  const t = lenSq < 1e-9 ? 0 : Math.max(0, Math.min(1, (apx * abx + apz * abz) / lenSq));
  const [dx, dz] = [apx - abx * t, apz - abz * t];
  return Math.sqrt(dx * dx + dz * dz) - radius;
}

/** Distância à borda da união de cápsulas. Negativa = dentro. */
export function distanceToUnion(p: Vec2, capsules: readonly Capsule[]): number {
  let best = Infinity;
  for (const c of capsules) best = Math.min(best, distanceToCapsule(p, c));
  return best;
}

function placeAtDistance(pos: Vec2, from: Vec2, wanted: number): void {
  const d = sub(pos, from);
  const len = length(d);
  const dir = len > 1e-6 ? scale(d, 1 / len) : vec(1, 0);
  pos.x = from.x + dir.x * wanted;
  pos.z = from.z + dir.z * wanted;
}

/** Geometria sólida de uma zona: chão onde se pode andar e obstáculos. */
export class Terrain {
  readonly ground: readonly Capsule[];
  readonly obstacles: readonly Capsule[];

  constructor(ground: readonly Capsule[], obstacles: readonly Capsule[]) {
    this.ground = ground;
    this.obstacles = obstacles;
  }

  /** Corrige a posição de um círculo para ficar no chão e fora dos obstáculos. */
  resolve(pos: Vec2, radius: number): void {
    // Duas voltas chegam para os cantos entre um obstáculo e a borda.
    for (let i = 0; i < 2; i++) {
      for (const o of this.obstacles) {
        if (distanceToCapsule(pos, o) < radius) placeAtDistance(pos, closestOnSegment(pos, o.a, o.b), o.radius + radius);
      }
      this.#keepOnGround(pos, radius);
    }
  }

  #keepOnGround(pos: Vec2, radius: number): void {
    let bestGap = Infinity;
    let best: Capsule | undefined;
    for (const g of this.ground) {
      const gap = distanceToCapsule(pos, g) + radius;
      if (gap <= 0) return;
      if (gap < bestGap) [bestGap, best] = [gap, g];
    }
    if (best) placeAtDistance(pos, closestOnSegment(pos, best.a, best.b), best.radius - radius);
  }

  /**
   * Move um círculo e desliza pelo que encontrar.
   * Devolve a fração do movimento feita na direção pedida (1 = livre, 0 = bloqueado).
   */
  move(pos: Vec2, delta: Vec2, radius: number): number {
    const wanted = length(delta);
    if (wanted < 1e-9) return 1;
    const start = vec(pos.x, pos.z);
    const steps = Math.ceil(wanted / (radius * 0.5));
    for (let i = 0; i < steps; i++) {
      pos.x += delta.x / steps;
      pos.z += delta.z / steps;
      this.resolve(pos, radius);
    }
    return clamp(dot(sub(pos, start), delta) / (wanted * wanted), 0, 1);
  }

  /** Obstáculo tocado por um círculo, se houver. Ignora a borda: os projéteis voam sobre o vazio. */
  hitObstacle(pos: Vec2, radius: number): Capsule | undefined {
    return this.obstacles.find((o) => distanceToCapsule(pos, o) < radius);
  }

  /** Um círculo cabe aqui: em cima do chão e fora dos obstáculos? */
  isFree(pos: Vec2, radius: number): boolean {
    return distanceToUnion(pos, this.ground) <= -radius && !this.hitObstacle(pos, radius);
  }

  /** Um projétil consegue ir a direito de um ponto ao outro? O vazio não o trava. */
  isLineClear(from: Vec2, to: Vec2, radius: number): boolean {
    const steps = Math.max(1, Math.ceil(distance(from, to) / 0.35));
    for (let i = 0; i <= steps; i++) {
      if (this.hitObstacle(lerpVec(from, to, i / steps), radius)) return false;
    }
    return true;
  }

  /** Um círculo consegue ir a direito de um ponto ao outro? */
  isPathFree(from: Vec2, to: Vec2, radius: number): boolean {
    // Encostado a uma parede o ponto de partida toca-lhe sempre; a folga evita falsos bloqueios.
    const tolerance = 0.05;
    const steps = Math.max(1, Math.ceil(distance(from, to) / 0.35));
    for (let i = 1; i <= steps; i++) {
      if (!this.isFree(lerpVec(from, to, i / steps), radius - tolerance)) return false;
    }
    return true;
  }
}
