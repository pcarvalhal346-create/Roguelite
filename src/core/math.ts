/** Vetor no plano do chão. A simulação é 2D (XZ); a altura só existe no desenho. */
export interface Vec2 {
  x: number;
  z: number;
}

export const vec = (x = 0, z = 0): Vec2 => ({ x, z });
export const copy = (out: Vec2, from: Vec2): Vec2 => ((out.x = from.x), (out.z = from.z), out);
export const add = (a: Vec2, b: Vec2): Vec2 => vec(a.x + b.x, a.z + b.z);
export const sub = (a: Vec2, b: Vec2): Vec2 => vec(a.x - b.x, a.z - b.z);
export const scale = (a: Vec2, s: number): Vec2 => vec(a.x * s, a.z * s);
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.z - a.z * b.x;
export const length = (a: Vec2): number => Math.hypot(a.x, a.z);
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
export const lerpVec = (a: Vec2, b: Vec2, t: number): Vec2 =>
  vec(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);

/** Direção unitária; devolve `fallback` se o vetor for nulo. */
export function normalize(a: Vec2, fallback: Vec2 = vec(0, 1)): Vec2 {
  const len = length(a);
  return len > 1e-6 ? vec(a.x / len, a.z / len) : copy(vec(), fallback);
}

/** Ângulo 0 aponta para +Z, a frente dos modelos, e coincide com `rotation.y` do Three.js. */
export const angleOf = (dir: Vec2): number => Math.atan2(dir.x, dir.z);
export const fromAngle = (angle: number): Vec2 => vec(Math.sin(angle), Math.cos(angle));

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Fração a percorrer num passo `dt` para uma aproximação exponencial independente dos fps. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Diferença de ângulos no intervalo [-π, π]. */
export function angleDelta(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d < -Math.PI) return d + Math.PI * 2;
  return d;
}

export const lerpAngle = (a: number, b: number, t: number): number => a + angleDelta(a, b) * t;

/** Roda de `from` para `to` sem passar de `maxStep`. */
export const turnTowards = (from: number, to: number, maxStep: number): number =>
  from + clamp(angleDelta(from, to), -maxStep, maxStep);
