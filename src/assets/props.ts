import {
  BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry,
  TorusGeometry,
} from 'three';
import type { ObstacleConfig } from '../config/index.ts';
import { PALETTE } from '../rendering/palette.ts';
import { merge, part } from './parts.ts';

type Random = () => number;
const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;

/** Obstáculos: o tamanho vem dos dados, para o que se vê coincidir com o que trava. */
export const OBSTACLE_MODELS: Record<string, (o: ObstacleConfig, random: Random) => BufferGeometry> = {
  pillar({ radius: r, height: h }, random) {
    const lean = (random() - 0.5) * 0.06;
    return merge([
      part(new CylinderGeometry(r * 1.05, r * 1.15, 0.24, 8), PALETTE.stoneDark, { at: [0, 0.12, 0] }),
      part(new CylinderGeometry(r * 0.8, r * 0.9, h, 8), PALETTE.stone[0], { at: [0, 0.2 + h / 2, 0], rotate: [lean, 0, lean] }),
      part(new CylinderGeometry(r * 0.94, r * 0.94, 0.09, 8), PALETTE.gold, { at: [0, 0.2 + h * 0.62, 0], rotate: [lean, 0, lean] }),
      // Topo partido em cunha.
      part(new CylinderGeometry(r * 0.45, r * 0.8, h * 0.24, 5), PALETTE.stone[1], { at: [r * 0.2, 0.2 + h * 1.1, r * 0.1], rotate: [0.12, random() * 6, -0.16] }),
      part(new DodecahedronGeometry(r * 0.36), PALETTE.stone[2], { at: [r * 1.05, 0.16, r * 0.4], rotate: [random(), random(), 0] }),
    ]);
  },

  rubble({ radius: r, height: h }, random) {
    const stones = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      const d = i === 0 ? 0 : r * 0.62;
      const size = i === 0 ? h * 0.72 : r * (0.32 + random() * 0.14);
      return part(new DodecahedronGeometry(size), pick(PALETTE.stone, random), {
        at: [Math.cos(a) * d, size * 0.55, Math.sin(a) * d],
        rotate: [random() * 3, random() * 3, 0],
        scale: [1, 0.8, 1],
      });
    });
    return merge(stones);
  },

  wall({ a, b = a, radius: r, height: h }, random) {
    const span = Math.hypot(b.x - a.x, b.z - a.z) + r * 1.6;
    const count = Math.max(2, Math.round(span / 0.6));
    const bricks: BufferGeometry[] = [];
    for (let i = 0; i < count; i++) {
      const tall = h * (0.55 + 0.45 * Math.sin(((i + 0.7) / count) * Math.PI)) + random() * 0.15;
      bricks.push(
        part(new BoxGeometry(span / count - 0.04, tall, r * 1.7), pick(PALETTE.stone, random), {
          at: [-span / 2 + (i + 0.5) * (span / count), tall / 2, 0],
          rotate: [0, (random() - 0.5) * 0.08, 0],
        }),
      );
    }
    return merge(bricks);
  },
};

export const RUIN_MODELS: Record<string, () => BufferGeometry> = {
  /** Meia casa, cortada como se o resto nunca tivesse sido construído. */
  house: () =>
    merge([
      part(new BoxGeometry(3.4, 0.5, 3), PALETTE.stoneDark, { at: [0, 0.1, 0] }),
      part(new BoxGeometry(3, 2, 0.25), PALETTE.plaster, { at: [0, 1.3, -1.3] }),
      part(new BoxGeometry(0.25, 2, 2.4), PALETTE.plaster, { at: [-1.4, 1.3, -0.2] }),
      part(new BoxGeometry(0.25, 1.1, 1), PALETTE.plaster, { at: [1.4, 0.9, -0.9] }),
      part(new BoxGeometry(0.18, 2.3, 0.32), PALETTE.bark, { at: [-1.4, 1.35, 1] }),
      part(new BoxGeometry(0.18, 2.3, 0.32), PALETTE.bark, { at: [1.4, 1.35, -1.35] }),
      part(new BoxGeometry(3.1, 0.2, 0.32), PALETTE.bark, { at: [0, 2.35, -1.3] }),
      part(new BoxGeometry(2.3, 0.16, 2.9), PALETTE.roof, { at: [-0.95, 2.95, -0.2], rotate: [0, 0, 0.68] }),
      part(new BoxGeometry(1.2, 0.16, 1.5), PALETTE.roof, { at: [0.55, 3.25, -0.85], rotate: [0, 0, -0.68] }),
      part(new BoxGeometry(0.6, 0.75, 0.06), PALETTE.gold, { at: [0.3, 1.5, -1.16] }),
      part(new DodecahedronGeometry(1.4), PALETTE.rock[1], { at: [-0.2, -0.9, -0.2], scale: [1.1, 0.8, 0.9] }),
      part(new BoxGeometry(0.4, 0.4, 0.3), PALETTE.plaster, { at: [2.3, 1.9, -0.4], rotate: [0.4, 0.3, 0.7] }),
      part(new BoxGeometry(0.5, 0.1, 0.6), PALETTE.roof, { at: [2, 3.1, 0.5], rotate: [0.3, 0.8, 0.4] }),
      part(new BoxGeometry(0.3, 0.3, 0.3), PALETTE.stone[0], { at: [1.6, 1.1, 1.3], rotate: [0.7, 0.2, 0.3] }),
    ]),

  chimney: () =>
    merge([
      part(new BoxGeometry(0.9, 1.7, 0.9), PALETTE.stone[1], { at: [0, 0.6, 0] }),
      part(new BoxGeometry(1.1, 0.22, 1.1), PALETTE.stoneDark, { at: [0, 1.5, 0] }),
      part(new BoxGeometry(1.8, 0.16, 1.7), PALETTE.roof, { at: [-0.3, -0.35, 0], rotate: [0, 0, 0.5] }),
      part(new BoxGeometry(0.35, 0.35, 0.35), PALETTE.stone[0], { at: [0.8, 2, 0.3], rotate: [0.5, 0.4, 0] }),
      part(new BoxGeometry(0.24, 0.24, 0.24), PALETTE.stone[2], { at: [0.3, 2.5, -0.2], rotate: [0.2, 0.9, 0.5] }),
    ]),

  arch: () =>
    merge([
      part(new CylinderGeometry(0.34, 0.42, 2.6, 7), PALETTE.stone[0], { at: [-1.3, 1.3, 0] }),
      part(new CylinderGeometry(0.34, 0.42, 1.7, 7), PALETTE.stone[1], { at: [1.3, 0.85, 0] }),
      part(new TorusGeometry(1.3, 0.3, 5, 9, Math.PI * 0.62), PALETTE.stone[2], { at: [0, 2.6, 0], rotate: [0, 0, Math.PI * 0.38] }),
      part(new BoxGeometry(3.8, 0.5, 1.6), PALETTE.stoneDark, { at: [0, -0.2, 0] }),
      part(new DodecahedronGeometry(1.1), PALETTE.rock[0], { at: [0.2, -0.9, 0], scale: [1.4, 0.7, 0.8] }),
    ]),

  steps: () =>
    merge([
      ...[0, 1, 2, 3].map((i) =>
        part(new BoxGeometry(2, 0.34, 0.62), PALETTE.stone[i % 3]!, { at: [0, 0.17 + i * 0.32, -i * 0.58] }),
      ),
      part(new BoxGeometry(2.1, 0.5, 2.6), PALETTE.stoneDark, { at: [0, -0.2, -0.9] }),
      part(new DodecahedronGeometry(1), PALETTE.rock[2], { at: [0, -0.8, -0.9], scale: [1.1, 0.7, 1.2] }),
    ]),
};

export function treeGeometry(random: Random, golden: boolean): BufferGeometry {
  const leaves = golden ? PALETTE.leavesGold : PALETTE.leaves;
  const height = 1.5 + random() * 0.9;
  const tiers = [0, 1, 2].map((i) =>
    part(new ConeGeometry(1.05 - i * 0.27, 1.25, 7), leaves[(i + Math.floor(random() * 3)) % leaves.length]!, {
      at: [(random() - 0.5) * 0.12, height + i * 0.72, (random() - 0.5) * 0.12],
      rotate: [0, random() * 6, 0],
    }),
  );
  return merge([part(new CylinderGeometry(0.12, 0.2, height, 5), PALETTE.bark, { at: [0, height / 2, 0] }), ...tiers]);
}

export function bushGeometry(random: Random): BufferGeometry {
  return merge(
    [0, 1, 2].map((i) =>
      part(new IcosahedronGeometry(0.34 + random() * 0.2, 0), pick(PALETTE.leaves, random), {
        at: [(i - 1) * 0.36, 0.26, (random() - 0.5) * 0.4],
        rotate: [random() * 3, random() * 3, 0],
        scale: [1, 0.85, 1],
      }),
    ),
  );
}

export const lampGeometry = (): BufferGeometry =>
  merge([
    part(new CylinderGeometry(0.18, 0.24, 0.2, 6), PALETTE.stoneDark, { at: [0, 0.1, 0] }),
    part(new CylinderGeometry(0.05, 0.07, 2.3, 5), 0x3b3654, { at: [0, 1.25, 0] }),
    part(new BoxGeometry(0.4, 0.06, 0.4), 0x3b3654, { at: [0, 2.38, 0] }),
    part(new ConeGeometry(0.32, 0.24, 4), 0x3b3654, { at: [0, 2.9, 0], rotate: [0, Math.PI / 4, 0] }),
  ]);

/** Mostrador partido da antiga torre. Os ponteiros são malhas à parte, para poderem andar. */
export function clockFaceGeometry(radius: number): BufferGeometry {
  const parts = [
    part(new TorusGeometry(radius, radius * 0.045, 5, 40, Math.PI * 1.5), PALETTE.gold, { rotate: [0, 0, -0.35] }),
    part(new TorusGeometry(radius * 0.78, radius * 0.018, 4, 36, Math.PI * 1.34), PALETTE.gold, { rotate: [0, 0, -0.1] }),
  ];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    // As horas do pedaço que falta ficaram a flutuar, soltas.
    const lost = i >= 9 && i <= 10;
    const d = radius * (lost ? 1.14 : 0.89);
    parts.push(
      part(new BoxGeometry(radius * 0.05, radius * (i % 3 === 0 ? 0.2 : 0.12), radius * 0.05), PALETTE.stone[2], {
        at: [Math.cos(a) * d, Math.sin(a) * d, lost ? 0.7 : 0],
        rotate: [lost ? 0.5 : 0, 0, a - Math.PI / 2 + (lost ? 0.4 : 0)],
      }),
    );
  }
  return merge(parts);
}

export const clockHandGeometry = (length: number, width: number): BufferGeometry =>
  merge([
    part(new BoxGeometry(width, length, width), 0xfff2cf, { at: [0, length * 0.42, 0] }),
    part(new ConeGeometry(width * 1.4, width * 3, 4), 0xfff2cf, { at: [0, length * 0.95, 0] }),
  ]);
