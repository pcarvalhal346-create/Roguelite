import { type Bone, type Object3D, Quaternion, Vector3 } from 'three';
import { clamp, lerp } from '../core/math.ts';
import type { Triple } from './geometry.ts';

/** Braço e antebraço de Lucius, do ombro ao punho da arma. */
const [UPPER, FORE] = [0.26, 0.262];
const [MOST, LEAST] = [UPPER + FORE - 0.004, 0.1];

/**
 * O caminho de um golpe da direita para a esquerda, para a mão direita. A mão mede-se a partir do peito,
 * nos eixos do corpo: assim o desenho é sempre o mesmo, por muito que o tronco rode.
 */
interface Stroke {
  /** Onde está a mão armada, a passar pela frente e no fim. */
  hand: readonly [Triple, Triple, Triple];
  /** Até onde a ponta roda para cada lado, e a que altura começa e acaba. */
  turn: number;
  high: number;
  low: number;
  /** A outra mão agarra o punho, a esta distância para trás. */
  second?: number;
  /** Quanto o corpo e as pernas se entregam. */
  body: number;
}

const STROKES: Record<string, Stroke> = {
  hand: { hand: [[-0.3, 0.2, -0.04], [0.0, 0.0, 0.45], [0.25, -0.16, 0.2]], turn: 2.15, high: 0.72, low: -0.34, second: 0.13, body: 1 },
  pendulum: { hand: [[-0.32, 0.1, -0.08], [0.0, -0.05, 0.45], [0.27, -0.1, 0.18]], turn: 2.35, high: 0.42, low: -0.16, second: 0.2, body: 1.25 },
  astrolabe: { hand: [[-0.46, 0.12, -0.1], [-0.08, 0.06, 0.48], [0.3, 0.0, 0.3]], turn: 2.2, high: 0.16, low: -0.08, body: 0.9 },
  hands: { hand: [[-0.46, 0.18, -0.06], [-0.12, 0.02, 0.46], [0.16, -0.12, 0.36]], turn: 1.8, high: 0.42, low: -0.28, body: 0.7 },
};
export const strokeOf = (form: string | null): Stroke => STROKES[form ?? ''] ?? STROKES.hand!;

/** `at` vai de -1 (armado à direita) a 1 (acabado à esquerda). */
export function handAt({ hand: [from, through, to] }: Stroke, at: number, out: Vector3): Vector3 {
  const t = (at + 1) / 2;
  const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  const mid = (i: 0 | 1 | 2) => 2 * through[i] - (from[i] + to[i]) / 2;
  return out.set(a * from[0] + b * mid(0) + c * to[0], a * from[1] + b * mid(1) + c * to[1], a * from[2] + b * mid(2) + c * to[2]);
}

/** Para onde aponta a lâmina nesse momento, e o gume, que vai sempre à frente. */
export function bladeAt({ turn, high, low }: Stroke, at: number, side: 1 | -1, tip: Vector3, edge: Vector3): void {
  const [yaw, rise] = [at * turn, lerp(high, low, (at + 1) / 2)];
  tip.set(Math.sin(yaw) * Math.cos(rise), Math.sin(rise), Math.cos(yaw) * Math.cos(rise));
  edge.set(Math.cos(yaw) * side, 0, -Math.sin(yaw) * side);
}

const [LINE, POLE, NORMAL, REST, OUT, SIDE] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [FROM, TO, WANTED] = [new Quaternion(), new Quaternion(), new Quaternion()];

/** Leva a mão a `target` (no mundo), dobrando o cotovelo para o lado de `pole` (nos eixos do peito). `share` é quanto do caminho faz agora. */
export function grasp(arm: Bone, fore: Bone, target: Vector3, pole: Triple, share: number): void {
  LINE.copy(target);
  arm.parent!.worldToLocal(LINE).sub(arm.position);
  const far = clamp(LINE.length(), LEAST, MOST);
  LINE.normalize();
  const flex = Math.acos(clamp((UPPER ** 2 + FORE ** 2 - far ** 2) / (2 * UPPER * FORE), -1, 1)) - Math.PI;
  // Em repouso o braço pende e o antebraço dobra para a frente: é este plano que se roda até ao que se quer.
  REST.set(0, -UPPER - FORE * Math.cos(flex), -FORE * Math.sin(flex)).normalize();
  basis(REST, OUT.set(0, 0, -1), FROM);
  basis(LINE, POLE.set(...pole), TO);
  arm.quaternion.slerp(WANTED.copy(TO).multiply(FROM.invert()), share);
  turnTo(fore, flex, 0, 0, share);
}

/** Rotação que leva os eixos a uma direção e a um lado para onde o cotovelo aponta. */
function basis(line: Vector3, side: Vector3, out: Quaternion): Quaternion {
  NORMAL.crossVectors(line, side).normalize();
  SIDE.crossVectors(NORMAL, line);
  // Quaternião de uma base ortonormal (linha, lado, normal).
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [line.x, line.y, line.z, SIDE.x, SIDE.y, SIDE.z, NORMAL.x, NORMAL.y, NORMAL.z];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
}

const HELPER = new Quaternion();
/** Como `reach`, mas pelo caminho mais curto: um braço que acabou um golpe não pode dar a volta ao contrário. */
export function turnTo(bone: Object3D, x: number, y: number, z: number, share: number): void {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x / 2), Math.sin(x / 2), Math.cos(y / 2), Math.sin(y / 2), Math.cos(z / 2), Math.sin(z / 2)];
  bone.quaternion.slerp(HELPER.set(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz), share);
}
