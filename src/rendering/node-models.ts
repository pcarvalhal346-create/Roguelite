import { type BufferGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, TorusGeometry } from 'three';
import { bevelBox, part, taperedTube, type Triple } from '../assets/geometry.ts';
import { PALETTE } from '../assets/palette.ts';
import { gear } from '../assets/props.ts';
import type { Source } from '../world/harvest.ts';

/** O que está de pé à espera, e o que lá fica depois. */
export interface Growth {
  whole: () => BufferGeometry[];
  /** Raso: por cima do que sobra passa-se a pé. */
  rest: () => BufferGeometry[];
  /** Cor da matéria: é a do aro, a das lascas e a da luz. */
  hue: number;
}

const rock = (at: Triple, size: Triple, turn: number): BufferGeometry =>
  part(bevelBox(size[0], size[1], size[2], Math.min(...size) * 0.22), PALETTE.rockDark, { at, rotate: [turn * 0.13, turn, turn * -0.1], top: PALETTE.rockLight });
/** Um cristal com a ponta para onde o `lean` disser. */
const shard = (x: number, y: number, z: number, size: number, lean: number, glow = 0.35): BufferGeometry =>
  part(new OctahedronGeometry(size).scale(0.52, 2.1, 0.52), 0x4c9fe8, { at: [x, y, z], rotate: [lean * 0.6, x * 3 + z, -lean], top: PALETTE.timeBright, glow, flat: true });
const [BARK, BARK_LIGHT] = [0x3c3158, 0x8478ac];

/** A copa: ramos de vidro em leque, à volta de cinco novelos escuros. */
const CROWN: readonly (readonly [number, number, number, number])[] = [
  [0, 2.75, 0, 0.5], [0.52, 2.3, 0.18, 0.38], [-0.5, 2.38, 0.14, 0.4], [0.08, 2.24, -0.52, 0.36], [-0.14, 2.14, 0.52, 0.34],
];
const LEAVES = 6;
/** Uma folha de vidro, comprida, virada para fora da copa. */
const leaf = ([x, y, z, r]: readonly [number, number, number, number], i: number, k: number): BufferGeometry => {
  const [turn, up] = [k * 1.047 + i * 0.7, 0.28 + 0.42 * (k % 2)];
  const long = r * (0.95 + 0.25 * ((k * 5 + i) % 3) / 2);
  const g = new OctahedronGeometry(1).scale(long * 0.3, long * 0.72, long * 0.2).translate(0, long * 0.62, 0);
  g.rotateX(Math.PI / 2 - up * 1.4).rotateY(turn);
  return part(g, k % 2 ? 0x3f7fe0 : 0x5a5fd6, { at: [x + Math.sin(turn) * r * 0.55, y + up * r * 0.6, z + Math.cos(turn) * r * 0.55], top: k % 3 ? 0xbdeaff : 0xf2fcff, glow: 0.16, flat: true });
};
const STEMS: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 1.12, 0], [0.34, 0.12, 0.88, 0.5], [-0.32, 0.16, 0.94, -0.45], [0.14, -0.34, 0.8, 0.2], [-0.2, -0.28, 0.7, -0.4], [0.05, 0.38, 0.72, 0.15], [-0.42, -0.05, 0.6, -0.7],
];

export const GROWTHS: Partial<Record<Source, Growth>> = {
  // Um afloramento com um relógio inteiro lá dentro.
  vein: {
    hue: PALETTE.gold,
    whole: () => [
      rock([0, 0.36, -0.12], [1.15, 0.95, 0.85], 0.35), rock([0.52, 0.2, 0.26], [0.7, 0.56, 0.6], 1.2), rock([-0.54, 0.24, 0.2], [0.62, 0.64, 0.58], -0.7), rock([-0.1, 0.86, -0.2], [0.62, 0.5, 0.52], 0.9),
      ...gear(0.46, 0.15, 10, PALETTE.brass, { metal: 1 }).map((g) => g.rotateX(0.42).rotateY(0.3).translate(0.2, 0.74, 0.26)),
      ...gear(0.27, 0.13, 8, PALETTE.goldBright, { metal: 1 }).map((g) => g.rotateX(0.5).rotateY(-0.7).translate(-0.46, 0.62, 0.36)),
      ...gear(0.2, 0.12, 7, PALETTE.gold, { metal: 1 }).map((g) => g.rotateX(0.35).translate(-0.02, 1.12, 0.04)),
      ...([[0.62, 0.44, 0.42, 0.13], [-0.72, 0.42, 0.36, 0.12], [0.34, 0.98, 0.02, 0.12], [-0.34, 0.86, 0.14, 0.1], [0.42, 0.2, 0.62, 0.1]] as const).map(([x, y, z, r]) => part(new IcosahedronGeometry(r, 0), PALETTE.brass, { at: [x, y, z], top: PALETTE.goldBright, metal: 1, flat: true, glow: 0.12 })),
    ],
    rest: () => [rock([0.1, 0.02, 0], [1.05, 0.24, 0.8], 0.35), rock([0.56, 0.02, 0.32], [0.44, 0.2, 0.4], 1.2), rock([-0.5, 0.03, 0.26], [0.4, 0.22, 0.42], -0.7), ...gear(0.2, 0.08, 8, PALETTE.brass, { metal: 1 }).map((g) => g.rotateX(0.2).translate(0.3, 0.13, 0.56))],
  },
  shard: {
    hue: PALETTE.time,
    whole: () => [
      shard(0, 0.82, 0, 0.44, 0.05), shard(0.4, 0.52, 0.12, 0.29, 0.5), shard(-0.38, 0.56, 0.08, 0.32, -0.42), shard(0.12, 0.42, 0.42, 0.24, 0.22), shard(-0.16, 0.44, -0.38, 0.26, -0.2), shard(0.5, 0.3, -0.24, 0.18, 0.75), shard(-0.5, 0.28, 0.36, 0.17, -0.8),
      rock([0, 0.06, 0], [1.2, 0.3, 0.95], 0.2), rock([0.42, 0.05, 0.36], [0.5, 0.24, 0.42], 1.1),
    ],
    rest: () => [rock([0, 0.03, 0], [1.1, 0.24, 0.9], 0.2), shard(0.2, 0.14, 0.1, 0.09, 0.9, 0.2), shard(-0.26, 0.14, -0.08, 0.08, -1, 0.2)],
  },
  // Uma árvore a que o tempo parou: a casca ficou, e a folha passou a vidro.
  tree: {
    hue: PALETTE.time,
    whole: () => [
      part(taperedTube([[0, -0.05, 0], [0.05, 0.5, 0.03], [-0.06, 1.2, 0], [0.04, 1.9, -0.03], [0, 2.6, 0]], (t) => 0.24 * (1 - t * 0.62) + 0.12 * (1 - t) ** 9, { segments: 10, sides: 9 }), BARK, { top: BARK_LIGHT }),
      ...([[[0, 1.4, 0], [0.32, 1.85, 0.1], [0.6, 2.2, 0.2]], [[0, 1.55, 0], [-0.32, 1.95, 0.08], [-0.58, 2.3, 0.16]], [[0, 1.3, 0], [0.06, 1.75, -0.34], [0.1, 2.15, -0.6]], [[0, 1.45, 0], [-0.08, 1.8, 0.34], [-0.16, 2.1, 0.6]]] as Triple[][]).map((points) => part(taperedTube(points, (t) => 0.085 * (1 - t * 0.6), { segments: 5, sides: 6 }), BARK, { top: BARK_LIGHT })),
      ...([[0.34, 0.2], [-0.36, 0.1], [0.05, -0.38], [-0.12, 0.38]] as const).map(([x, z]) => part(taperedTube([[0, 0.22, 0], [x * 0.7, 0.07, z * 0.7], [x * 1.25, -0.03, z * 1.25]], (t) => 0.1 * (1 - t * 0.7), { segments: 4, sides: 6 }), BARK, { top: BARK_LIGHT })),
      ...CROWN.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 1).scale(1, 0.86, 1), 0x31469c, { at: [x, y, z], rotate: [i, i * 2, 0], top: 0x86c2f6, glow: 0.12, flat: true })),
      ...CROWN.flatMap((puff, i) => Array.from({ length: LEAVES }, (_, k) => leaf(puff, i, k))),
      shard(0, 3.3, 0, 0.2, 0.1, 0.5),
      ...([[0.85, 1.9, 0.3], [-0.84, 1.98, 0.2], [0.2, 1.76, -0.86], [-0.3, 1.72, 0.84]] as const).map(([x, y, z]) => shard(x, y, z, 0.12, 0, 0.7)),
    ],
    rest: () => [
      part(new CylinderGeometry(0.24, 0.34, 0.3, 10), BARK, { at: [0, 0.13, 0], top: BARK_LIGHT }),
      part(new CylinderGeometry(0.21, 0.21, 0.03, 12), 0x5aa6e6, { at: [0, 0.29, 0], top: PALETTE.timeBright, glow: 0.4 }),
      ...([0.07, 0.14] as const).map((r) => part(new TorusGeometry(r, 0.008, 4, 16), BARK, { at: [0, 0.31, 0], rotate: [Math.PI / 2, 0, 0] })),
      ...([[0.34, 0.2], [-0.36, 0.1], [0.05, -0.38]] as const).map(([x, z]) => part(taperedTube([[0, 0.16, 0], [x * 0.7, 0.06, z * 0.7], [x * 1.25, -0.03, z * 1.25]], (t) => 0.1 * (1 - t * 0.7), { segments: 4, sides: 6 }), BARK, { top: BARK_LIGHT })),
    ],
  },
  // Dá fio já enrolado, cada pé com o seu novelo.
  bloom: {
    hue: PALETTE.violet,
    whole: () => STEMS.flatMap(([x, z, high, lean], i) => {
      const top: Triple = [x + lean * 0.2, high, z + 0.05];
      return [
        part(taperedTube([[x * 0.45, 0, z * 0.45], [x * 0.85, high * 0.5, z * 0.85], top], (t) => 0.036 * (1 - t * 0.35), { segments: 5, sides: 5 }), 0x3f6f58, { top: 0x7fb07c }),
        part(new IcosahedronGeometry(0.17 + (i % 3) * 0.02, 1).scale(0.86, 1.15, 0.86), PALETTE.violet, { at: top, rotate: [lean * 0.4, i, -lean * 0.4], top: 0xe2d3ff, glow: 0.24 }),
        part(new TorusGeometry(0.155, 0.022, 5, 14), 0xf4eeff, { at: [top[0], top[1] + 0.02, top[2]], rotate: [Math.PI / 2 + 0.35, 0.3 * i, 0], glow: 0.4 }),
        part(taperedTube([[x * 0.5, 0.04, z * 0.5], [x * 1.1 + 0.12 * Math.sin(i * 2), 0.26, z * 1.1 + 0.12 * Math.cos(i * 2)], [x * 1.3 + 0.32 * Math.sin(i * 2), 0.16, z * 1.3 + 0.32 * Math.cos(i * 2)]], (t) => 0.05 * Math.sin(Math.PI * Math.min(1, t + 0.12)) + 0.004, { segments: 5, sides: 5 }), 0x35664f, { top: 0x86b886 }),
      ];
    }),
    rest: () => STEMS.map(([x, z], i) => part(new CylinderGeometry(0.03, 0.04, 0.16 + (i % 3) * 0.05, 5), 0x3f6f58, { at: [x * 0.6, 0.08, z * 0.6], rotate: [z * 0.4, 0, -x * 0.4], top: 0x9ccc96 })),
  },
};
