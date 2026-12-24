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

/** Metros entre as superfícies de duas cápsulas. Negativo = tocam-se. */
export function gapBetween(one: Capsule, other: Capsule): number {
  const side = (p: Vec2, a: Vec2, b: Vec2) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  const cross = side(one.a, other.a, other.b) * side(one.b, other.a, other.b) < 0 && side(other.a, one.a, one.b) * side(other.b, one.a, one.b) < 0;
  if (cross) return -one.radius - other.radius;
  const bare = { a: one.a, b: one.b, radius: 0 };
  return Math.min(distanceToCapsule(one.a, other), distanceToCapsule(one.b, other), distanceToCapsule(other.a, bare) - other.radius, distanceToCapsule(other.b, bare) - other.radius) - one.radius;
}

/** Passam as duas perto o bastante para valer a pena fazer contas? */
const meets = (from: Vec2, to: Vec2, { a, b }: Capsule, reach: number): boolean =>
  Math.min(from.x, to.x) <= Math.max(a.x, b.x) + reach && Math.max(from.x, to.x) >= Math.min(a.x, b.x) - reach &&
  Math.min(from.z, to.z) <= Math.max(a.z, b.z) + reach && Math.max(from.z, to.z) >= Math.min(a.z, b.z) - reach;

/** Que parte de um segmento, de 0 a 1, passa a menos de `reach` do eixo de uma cápsula. */
function chordInside(from: Vec2, to: Vec2, { a, b }: Capsule, reach: number): [low: number, high: number] | null {
  if (reach <= 0) return null;
  const d = sub(to, from);
  const span = dot(d, d);
  let [low, high] = [Infinity, -Infinity];
  const take = (t0: number, t1: number) => {
    if (t0 > t1) return;
    low = Math.min(low, t0);
    high = Math.max(high, t1);
  };
  for (const centre of [a, b]) {
    const off = sub(from, centre);
    const half = dot(d, off);
    const root = half * half - span * (dot(off, off) - reach * reach);
    if (root >= 0) take((-half - Math.sqrt(root)) / span, (-half + Math.sqrt(root)) / span);
  }
  const long = distance(a, b);
  if (long > 1e-6) {
    const along = scale(sub(b, a), 1 / long);
    const off = sub(from, a);
    let [t0, t1] = [-Infinity, Infinity];
    // Entre as duas pontas, e perto do eixo.
    for (const [at, speed, least, most] of [[dot(off, along), dot(d, along), 0, long], [off.x * along.z - off.z * along.x, d.x * along.z - d.z * along.x, -reach, reach]] as const) {
      if (Math.abs(speed) < 1e-9) {
        if (at < least || at > most) [t0, t1] = [1, 0];
        continue;
      }
      const [enter, leave] = [(least - at) / speed, (most - at) / speed];
      t0 = Math.max(t0, Math.min(enter, leave));
      t1 = Math.min(t1, Math.max(enter, leave));
    }
    take(t0, t1);
  }
  return high < 0 || low > 1 || low > high ? null : [low, high];
}

/** Quantas voltas se dão, no máximo, para tirar alguém de um sítio apertado. */
const WEDGE = 8;
/** Folga para as contas de vírgula flutuante: encostado a uma parede, o ponto de partida toca-lhe sempre. */
const SLACK = 0.004;

/** Para que lado está virada uma arca, em radianos: de frente para a câmara. */
export const CHEST_YAW = 0.65;

/** O corpo de uma arca, deitado ao longo da tampa. */
export function chestBody(at: Vec2): Capsule {
  const along = scale(vec(Math.cos(CHEST_YAW), -Math.sin(CHEST_YAW)), 0.36);
  return { a: sub(at, along), b: add(at, along), radius: 0.52 };
}

function placeAtDistance(pos: Vec2, from: Vec2, wanted: number): void {
  const d = sub(pos, from);
  const len = length(d);
  const dir = len > 1e-6 ? scale(d, 1 / len) : vec(1, 0);
  pos.x = from.x + dir.x * wanted;
  pos.z = from.z + dir.z * wanted;
}

/** Lado de uma casa do índice, e a que distância de um ponto ele ainda responde por tudo, em metros. */
const HOUSE = 4;
const REACH = 3;
/** Só se faz o índice à terceira pergunta: ao desenhar um mapa há muitos terrenos que só respondem a uma. */
const ONCE = 2;
const NONE: readonly Capsule[] = [];

/** Que cápsulas há à volta de cada ponto. Os mapas têm centenas, e quase nenhuma está perto de quem pergunta. */
class Nearby {
  readonly all: readonly Capsule[];
  #houses: Map<number, Capsule[]> | null = null;
  #asked = 0;

  constructor(all: readonly Capsule[]) {
    this.all = all;
  }

  #index(): Map<number, Capsule[]> {
    const houses = new Map<number, Capsule[]>();
    for (const body of this.all) {
      const { a, b, radius } = body;
      const pad = radius + REACH;
      for (let x = Math.floor((Math.min(a.x, b.x) - pad) / HOUSE); x <= Math.floor((Math.max(a.x, b.x) + pad) / HOUSE); x++) {
        for (let z = Math.floor((Math.min(a.z, b.z) - pad) / HOUSE); z <= Math.floor((Math.max(a.z, b.z) + pad) / HOUSE); z++) {
          const key = x * 65536 + z;
          const house = houses.get(key);
          if (house) house.push(body);
          else houses.set(key, [body]);
        }
      }
    }
    return houses;
  }

  /** As que podem estar a menos de `reach` deste ponto, pela ordem de sempre. */
  around(pos: Vec2, reach: number): readonly Capsule[] {
    if (reach > REACH || (!this.#houses && this.#asked++ < ONCE)) return this.all;
    return (this.#houses ??= this.#index()).get(Math.floor(pos.x / HOUSE) * 65536 + Math.floor(pos.z / HOUSE)) ?? NONE;
  }
}

/** Geometria sólida de uma zona: chão onde se pode andar e obstáculos. */
export class Terrain {
  readonly ground: readonly Capsule[];
  readonly obstacles: readonly Capsule[];
  /** Coisas baixas: contornam-se a pé, mas os tiros passam-lhes por cima. */
  #low: Nearby;
  readonly #tall: Nearby;
  readonly #floor: Nearby;

  constructor(ground: readonly Capsule[], obstacles: readonly Capsule[], low: readonly Capsule[] = []) {
    this.ground = ground;
    this.obstacles = obstacles;
    this.#floor = new Nearby(ground);
    this.#tall = new Nearby(obstacles);
    this.#low = new Nearby(low);
  }

  /** Tudo o que se contorna a pé. */
  get bodies(): readonly Capsule[] {
    return [...this.obstacles, ...this.#low.all];
  }

  /** Já lá não está: pode-se passar. */
  remove(body: Capsule): void {
    this.#low = new Nearby(this.#low.all.filter((other) => other !== body));
  }

  /** Corrige a posição de um círculo para ficar no chão e fora dos obstáculos. */
  resolve(pos: Vec2, radius: number): void {
    // Entre dois obstáculos, ou entre um e a borda, cada volta empurra-o mais um pouco para fora da cunha.
    for (let i = 0; i < WEDGE; i++) {
      const pushed = [this.#pushOut(pos, radius, this.#tall), this.#pushOut(pos, radius, this.#low)].some(Boolean);
      this.#keepOnGround(pos, radius);
      if (!pushed) return;
    }
  }

  #pushOut(pos: Vec2, radius: number, bodies: Nearby): boolean {
    let pushed = false;
    for (const o of bodies.around(pos, radius)) {
      if (distanceToCapsule(pos, o) >= radius) continue;
      placeAtDistance(pos, closestOnSegment(pos, o.a, o.b), o.radius + radius);
      pushed = true;
    }
    return pushed;
  }

  #keepOnGround(pos: Vec2, radius: number): void {
    for (const g of this.#floor.around(pos, 0)) if (distanceToCapsule(pos, g) <= -radius) return;
    let bestGap = Infinity;
    let best: Capsule | undefined;
    for (const g of this.ground) {
      const gap = distanceToCapsule(pos, g) + radius;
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
    for (const o of this.#tall.around(pos, radius)) if (distanceToCapsule(pos, o) < radius) return o;
    return undefined;
  }

  /** Um círculo cabe aqui: em cima do chão e fora dos obstáculos? */
  isFree(pos: Vec2, radius: number): boolean {
    return this.#floor.around(pos, 0).some((g) => distanceToCapsule(pos, g) <= -radius) && !this.hitObstacle(pos, radius) && !this.#low.around(pos, radius).some((o) => distanceToCapsule(pos, o) < radius);
  }

  /** Um projétil consegue ir a direito de um ponto ao outro? O vazio não o trava. */
  isLineClear(from: Vec2, to: Vec2, radius: number): boolean {
    const steps = Math.max(1, Math.ceil(distance(from, to) / 0.35));
    for (let i = 0; i <= steps; i++) {
      if (this.hitObstacle(lerpVec(from, to, i / steps), radius)) return false;
    }
    return true;
  }

  /**
   * Um círculo consegue ir a direito de um ponto ao outro? Contas exatas, e não amostras: numa reentrância da borda
   * passa-se de um pedaço de chão para outro por uma nesga, e o que aqui parecesse caber era onde `move` não deixava passar.
   */
  isPathFree(from: Vec2, to: Vec2, radius: number): boolean {
    const far = distance(from, to);
    if (far < 1e-6) return this.isFree(to, radius - SLACK);
    // Num passo curto, tudo o que interessa está à volta do meio dele.
    const middle = lerpVec(from, to, 0.5);
    const reach = far / 2 + radius;
    const own = { a: from, b: to, radius: radius - SLACK };
    const clear = (o: Capsule) => !meets(from, to, o, o.radius + radius) || gapBetween(own, o) >= 0;
    if (!this.#tall.around(middle, reach).every(clear) || !this.#low.around(middle, reach).every(clear)) return false;
    // O chão tem de cobrir o caminho inteiro, sem falhas pelo meio.
    const parts: [low: number, high: number][] = [];
    for (const g of this.#floor.around(middle, reach)) {
      const part = meets(from, to, g, g.radius) && chordInside(from, to, g, g.radius - own.radius);
      if (!part) continue;
      if (part[0] <= 0 && part[1] >= 1) return true;
      parts.push(part);
    }
    parts.sort((p, q) => p[0] - q[0]);
    let covered = 0;
    for (const [low, high] of parts) {
      if (low > covered) return false;
      covered = Math.max(covered, high);
      if (covered >= 1) return true;
    }
    return false;
  }
}
