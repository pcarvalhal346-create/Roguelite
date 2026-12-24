import {
  BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry,
} from 'three';
import { clamp, smoothstep } from '../core/math.ts';
import { CharacterBlueprint } from './character-model.ts';
import { BLUE, feature, GOLD, HEAD, type Iris, lock, portrait } from './face.ts';
import { arcOutline, bevelBox, bevelPrism, ellipse, faceDecal, lathe, part, taperedTube, type Triple } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';

/** Uma personagem descrita pelas peças que a fazem. Cada nome escolhe uma peça das tabelas abaixo. */
export interface Folk {
  /** Tamanho do corpo inteiro, e largura em relação a uma pessoa normal. */
  size: number;
  girth?: number;
  lower: 'legs' | 'robe' | 'stilts';
  upper: 'coat' | 'robe' | 'apron' | 'plates' | 'ribs' | 'smock';
  head: HeadName;
  back?: BackName;
  right?: ToolName;
  left?: ToolName;
  /** Escuro, médio e claro do tecido. */
  cloth: readonly [number, number, number];
  skin: number;
  trim: number;
  glow: number;
  hair?: number;
  /** Camisa por baixo do avental, em escuro e claro, com as mangas arregaçadas. Sem ela, os braços vão nus. */
  shirt?: readonly [number, number];
  /** `heavy` anda devagar e com peso; `quick` aos saltinhos; `calm` como gente. */
  gait?: 'heavy' | 'quick' | 'calm';
}

type Paint = Required<Pick<Folk, 'cloth' | 'skin' | 'trim' | 'glow'>> & { hair: number; girth: number };
type Pieces = (p: Paint) => BufferGeometry[];

const IRON = 0x4a4668;
const WOOD = 0x6b4a4e;
const PAPER = 0xefe4cc;
const PAPER_DARK = 0xc7b79f;
const INK = 0x1a1530;

const eyes = (glow: number, y: number, z: number, gap = 0.055, size = 0.022): BufferGeometry[] =>
  [-1, 1].map((side) => part(new SphereGeometry(size, 8, 6), glow, { at: [side * gap, y, z], glow: 1, scale: [1, 0.7, 0.6] }));

/** Mostrador liso, sem ponteiros a horas: serve de cara a quem já não tem uma. */
const dialFace = (radius: number, y: number, z: number, glow: number): BufferGeometry[] => [
  part(new CylinderGeometry(radius, radius, 0.04, 22), PAPER, { at: [0, y, z], rotate: [Math.PI / 2, 0, 0] }),
  part(new TorusGeometry(radius, radius * 0.11, 6, 24), PALETTE.brass, { at: [0, y, z + 0.02], metal: 1 }),
  ...Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return part(new BoxGeometry(radius * (i % 3 ? 0.12 : 0.24), radius * 0.06, 0.01), INK, { at: [Math.cos(a) * radius * 0.76, y + Math.sin(a) * radius * 0.76, z + 0.025], rotate: [0, 0, a] });
  }),
  part(new BoxGeometry(radius * 0.08, radius * 0.62, 0.012), glow, { at: [0, y + radius * 0.28, z + 0.034], glow: 1 }),
  part(new BoxGeometry(radius * 0.08, radius * 0.42, 0.012), glow, { at: [radius * 0.17, y - radius * 0.06, z + 0.034], rotate: [0, 0, 1.9], glow: 1 }),
];

const leaf = (at: Triple, rotate: Triple, size: number, color: number): BufferGeometry =>
  part(new ConeGeometry(size * 0.42, size, 4), color, { at, rotate, scale: [1, 1, 0.3], flat: true });

const branch = (path: Triple[], radius: number, color: number, top: number): BufferGeometry =>
  part(taperedTube(path, (t) => radius * (1 - t * 0.82), { segments: 9, sides: 6 }), color, { top });

const HEADS = {
  /** Elmo fechado, com crista e uma fenda. */
  helm: ({ cloth, trim, glow }) => [
    part(lathe([[0.15, -0.08], [0.178, 0], [0.19, 0.14], [0.168, 0.27], [0.09, 0.355], [0, 0.375]], 18), trim, { metal: 0.85, top: 0xffffff }),
    part(bevelPrism([[-0.02, -0.12], [0.02, -0.12], [0.03, 0.25], [-0.03, 0.25]], 0.06, 0.012), trim, { at: [0, 0.03, 0.165], metal: 0.9 }),
    ...[-1, 1].map((side) => part(new BoxGeometry(0.1, 0.034, 0.03), glow, { at: [side * 0.082, 0.155, 0.168], rotate: [0, side * 0.42, side * 0.12], glow: 1 })),
    ...[0.06, 0].map((y) => part(new BoxGeometry(0.13, 0.013, 0.02), INK, { at: [0.075, y, 0.17], rotate: [0, 0.42, 0] })),
    ...Array.from({ length: 7 }, (_, i) => {
      const a = 0.5 + i * 0.34;
      return part(new ConeGeometry(0.052, 0.24, 5), i % 2 ? cloth[2] : cloth[1], { at: [0, 0.17 + Math.sin(a) * 0.29, Math.cos(a) * 0.27], rotate: [Math.PI / 2 - a, 0, 0], scale: [0.6, 1, 1] });
    }),
  ],
  /** Uma vela a derreter, com a chama no lugar das ideias. */
  candle: ({ glow }) => [
    part(lathe([[0.13, -0.08], [0.14, 0], [0.125, 0.16], [0.135, 0.3], [0.1, 0.36], [0, 0.35]], 16), PAPER, { top: 0xffffff }),
    ...[0.3, 1.6, 2.9, 4.3, 5.3].map((a, i) => part(new SphereGeometry(0.036, 8, 6), 0xfff6e4, { at: [Math.cos(a) * 0.125, 0.28 - (i % 3) * 0.075, Math.sin(a) * 0.125], scale: [0.9, 2.3, 0.9] })),
    part(new CylinderGeometry(0.01, 0.01, 0.07, 5), INK, { at: [0, 0.39, 0] }),
    part(lathe([[0, 0], [0.05, 0.05], [0.055, 0.1], [0.024, 0.2], [0, 0.27]], 10), glow, { at: [0, 0.4, 0], glow: 1 }),
    ...[-1, 1].map((side) => part(taperedTube([[side * 0.085, 0.11, 0.115], [side * 0.05, 0.09, 0.135], [side * 0.02, 0.11, 0.138]], () => 0.009, { sides: 5 }), INK)),
    part(new SphereGeometry(0.026, 8, 6), INK, { at: [0, 0.02, 0.135], scale: [1, 1.3, 0.5] }),
  ],
  /** Um búzio enrolado, com a boca virada para a frente. */
  shell: ({ trim, cloth, glow }) => [
    ...Array.from({ length: 6 }, (_, i) => {
      const r = 0.185 * 0.76 ** i;
      return part(new SphereGeometry(r, 14, 10), i % 2 ? cloth[2] : trim, { at: [0, 0.1 + i * 0.115 * 0.92 ** i, -0.02 - i * 0.035], scale: [1, 0.74, 1], rotate: [-0.3, 0, 0], top: 0xffffff });
    }),
    part(new SphereGeometry(0.125, 12, 9), 0x0a1822, { at: [0, 0.09, 0.1], scale: [0.95, 0.85, 0.7] }),
    part(new TorusGeometry(0.115, 0.026, 7, 20), trim, { at: [0, 0.09, 0.15], scale: [1.05, 0.9, 1], top: 0xffffff }),
    ...eyes(glow, 0.1, 0.185, 0.045, 0.022),
  ],
  /** Capacete de mergulhador, com a luz acesa lá dentro. */
  diver: ({ trim, glow }) => [
    part(new SphereGeometry(0.225, 18, 14), trim, { at: [0, 0.13, 0], metal: 1, top: PALETTE.goldBright }),
    part(lathe([[0.25, -0.1], [0.26, -0.04], [0.2, 0.02]], 18), trim, { metal: 1 }),
    part(new CylinderGeometry(0.115, 0.115, 0.05, 18), glow, { at: [0, 0.14, 0.195], rotate: [Math.PI / 2, 0, 0], glow: 0.8 }),
    part(new TorusGeometry(0.122, 0.026, 7, 22), IRON, { at: [0, 0.14, 0.215], metal: 0.9 }),
    ...[-1, 0, 1].map((i) => part(new CylinderGeometry(0.008, 0.008, 0.24, 5), IRON, { at: [i * 0.055, 0.14, 0.228] })),
    ...[-1, 1].flatMap((side) => [part(new CylinderGeometry(0.06, 0.06, 0.05, 12), INK, { at: [side * 0.21, 0.15, 0.03], rotate: [0, 0, Math.PI / 2] }), part(new TorusGeometry(0.064, 0.016, 6, 16), IRON, { at: [side * 0.228, 0.15, 0.03], rotate: [0, Math.PI / 2, 0], metal: 0.9 })]),
    part(new CylinderGeometry(0.03, 0.045, 0.08, 8), IRON, { at: [0, 0.37, -0.02], metal: 0.9 }),
  ],
  /** Uma chaminé torta, com brasa lá em cima e duas frestas por olhos. */
  chimney: ({ trim, glow }) => [
    part(taperedTube([[0, -0.06, 0], [0, 0.16, 0], [0.03, 0.36, -0.03], [-0.02, 0.6, -0.03]], (t) => 0.165 - 0.05 * t, { segments: 12, sides: 14 }), IRON, { metal: 0.8, top: trim }),
    ...[0.02, 0.3].map((y) => part(new TorusGeometry(0.165 - y * 0.06, 0.022, 6, 20), trim, { at: [y * 0.08, y, -y * 0.06], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
    part(new CylinderGeometry(0.155, 0.125, 0.07, 14), trim, { at: [-0.02, 0.6, -0.03], metal: 1 }), part(new SphereGeometry(0.11, 10, 8), glow, { at: [-0.02, 0.625, -0.03], scale: [1, 0.5, 1], glow: 1 }),
    ...[-1, 1].map((side) => part(new BoxGeometry(0.08, 0.04, 0.03), glow, { at: [side * 0.065, 0.17, 0.15], rotate: [0, side * 0.4, side * -0.3], glow: 1 })),
  ],
  /** Gelo em bruto, com uma cara que ainda se percebe. */
  frost: ({ skin, trim, glow }) => [
    part(new IcosahedronGeometry(0.17, 0), skin, { at: [0, 0.12, 0], scale: [0.95, 1.1, 0.95], flat: true, top: trim }),
    ...eyes(glow, 0.12, 0.15, 0.056, 0.026),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return part(new ConeGeometry(0.05, 0.24 + (i % 3) * 0.1, 4), i % 2 ? trim : skin, { at: [Math.cos(a) * 0.11, 0.29 + (i % 3) * 0.03, Math.sin(a) * 0.11 - 0.03], rotate: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55], flat: true, top: 0xffffff });
    }),
    part(new TorusGeometry(0.13, 0.05, 8, 20), 0xc2506a, { at: [0, -0.03, 0], rotate: [Math.PI / 2, 0, 0], top: 0xf08a9c }),
  ],
  /** Um bilhete do tamanho de uma cabeça, já picado. */
  ticket: ({ cloth, trim, glow }) => [
    part(bevelPrism([[-0.27, -0.08], [-0.2, -0.05], [-0.13, -0.09], [0.13, -0.09], [0.2, -0.05], [0.27, -0.08], [0.27, 0.1], [0.22, 0.15], [0.27, 0.2], [0.27, 0.38], [0.2, 0.35], [0.13, 0.39], [-0.13, 0.39], [-0.2, 0.35], [-0.27, 0.38], [-0.27, 0.2], [-0.22, 0.15], [-0.27, 0.1]], 0.05, 0.012), cloth[2], { at: [0, 0, 0], top: 0xfff6e0 }),
    part(bevelPrism(arcOutline(0.075, 0.095, 0, Math.PI * 1.999, 20), 0.02, 0.004), trim, { at: [0, 0.16, 0.05], metal: 1 }),
    ...eyes(glow, 0.19, 0.075, 0.1, 0.034),
    ...[-0.02, 0.31].map((y) => part(new BoxGeometry(0.36, 0.014, 0.012), cloth[0], { at: [0, y, 0.062] })),
    part(taperedTube([[-0.08, 0.075, 0.066], [0, 0.045, 0.072], [0.08, 0.075, 0.066]], () => 0.012, { sides: 5 }), INK),
    part(new CylinderGeometry(0.13, 0.13, 0.07, 14), cloth[1], { at: [0.06, 0.43, 0], rotate: [0, 0, -0.18], top: cloth[0] }),
  ],
  /** Capuz fundo, sem cara lá dentro. */
  hood: ({ cloth, glow }) => [
    part(new SphereGeometry(0.2, 16, 12), cloth[1], { at: [0, 0.14, -0.02], scale: [1, 1.18, 1.08], top: cloth[2] }),
    part(new ConeGeometry(0.1, 0.26, 10), cloth[1], { at: [0, 0.34, -0.14], rotate: [-0.9, 0, 0] }),
    part(new SphereGeometry(0.155, 12, 9), 0x07050f, { at: [0, 0.12, 0.075], scale: [0.88, 1.08, 0.9] }),
    ...eyes(glow, 0.14, 0.205),
  ],
  /** Folhas de papel enroladas em bico, com uma linha escrita onde deviam estar os olhos. */
  scroll: ({ glow, trim }) => [
    part(lathe([[0.1, -0.06], [0.15, 0.04], [0.16, 0.2], [0.1, 0.46], [0.03, 0.78], [0.0, 0.8]], 14), PAPER, { top: PAPER_DARK, rotate: [-0.1, 0, 0] }),
    part(lathe([[0.17, 0.02], [0.2, 0.05], [0.165, 0.09]], 14), trim, { metal: 0.9 }),
    ...[0.12, 0.17, 0.22, 0.27].map((y, i) => part(new BoxGeometry(0.17 - i * 0.02, 0.014, 0.02), i === 1 ? glow : INK, { at: [0, y, 0.158 - i * 0.012], ...(i === 1 ? { glow: 1 } : {}) })),
  ],
  /** Lanterna acesa em vez de cabeça. */
  lamp: ({ glow, trim }) => [
    part(new SphereGeometry(0.12, 12, 10), glow, { at: [0, 0.16, 0], glow: 1 }),
    part(new CylinderGeometry(0.17, 0.19, 0.05, 6), trim, { at: [0, 0, 0], metal: 1 }),
    part(new ConeGeometry(0.21, 0.17, 6), trim, { at: [0, 0.4, 0], metal: 1 }),
    part(new TorusGeometry(0.05, 0.014, 5, 12), trim, { at: [0, 0.52, 0], metal: 1 }),
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return part(new CylinderGeometry(0.012, 0.012, 0.34, 4), trim, { at: [Math.cos(a) * 0.165, 0.17, Math.sin(a) * 0.165], metal: 1 });
    }),
  ],
  /** Cartola e máscara de sorriso largo. */
  tophat: ({ cloth, trim, glow }) => [
    part(new SphereGeometry(0.16, 16, 12), PAPER, { at: [0, 0.1, 0.01], scale: [0.95, 1.12, 1] }),
    part(taperedTube([[-0.1, 0.07, 0.13], [-0.05, 0.025, 0.165], [0.05, 0.025, 0.165], [0.1, 0.07, 0.13]], () => 0.012, { sides: 5 }), INK),
    ...eyes(glow, 0.13, 0.155, 0.058, 0.026),
    part(new CylinderGeometry(0.27, 0.27, 0.025, 22), cloth[0], { at: [0, 0.24, -0.01], rotate: [-0.08, 0, 0.06] }),
    part(new CylinderGeometry(0.19, 0.16, 0.38, 20), cloth[0], { at: [0.012, 0.43, -0.025], rotate: [-0.08, 0, 0.06], top: cloth[1] }),
    part(new CylinderGeometry(0.17, 0.168, 0.07, 20), trim, { at: [0, 0.29, -0.012], rotate: [-0.08, 0, 0.06] }),
  ],
  /** Máscara de soldador, com uma fenda em brasa. */
  welder: ({ trim, glow }) => [
    part(lathe([[0.13, -0.06], [0.185, 0.02], [0.2, 0.16], [0.17, 0.3], [0.07, 0.37], [0, 0.38]], 16), IRON, { metal: 0.9, top: trim }),
    part(bevelPrism([[-0.15, -0.1], [0.15, -0.1], [0.19, 0.12], [0.13, 0.27], [-0.13, 0.27], [-0.19, 0.12]], 0.05, 0.015), IRON, { at: [0, 0.03, 0.165], metal: 0.9, top: trim }),
    part(new BoxGeometry(0.22, 0.04, 0.03), glow, { at: [0, 0.17, 0.215], glow: 1 }),
    ...[-1, 1].map((side) => part(new CylinderGeometry(0.035, 0.035, 0.05, 8), trim, { at: [side * 0.2, 0.15, 0.02], rotate: [0, 0, Math.PI / 2], metal: 1 })),
  ],
  /** Coroa de ramos secos sobre uma cara de madeira. */
  wreath: ({ skin, trim, glow }) => [
    part(lathe([[0.05, -0.12], [0.12, -0.04], [0.15, 0.1], [0.13, 0.24], [0.05, 0.3]], 11), skin, { scale: [0.92, 1, 1], flat: true }),
    ...eyes(glow, 0.1, 0.13, 0.06, 0.026),
    part(taperedTube([[-0.05, -0.02, 0.125], [0, -0.04, 0.135], [0.05, -0.02, 0.125]], () => 0.008, { sides: 4 }), INK),
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2;
      const tall = 0.24 + 0.16 * ((i * 7) % 5) / 5;
      return branch([[Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12], [Math.cos(a) * 0.2, 0.32, Math.sin(a) * 0.2], [Math.cos(a + 0.4) * 0.24, 0.3 + tall, Math.sin(a + 0.4) * 0.24]], 0.024, skin, trim);
    }),
    ...[0.6, 2.2, 3.9, 5.2].map((a) => part(new SphereGeometry(0.03, 8, 6), glow, { at: [Math.cos(a) * 0.23, 0.46, Math.sin(a) * 0.23], glow: 0.6 })),
  ],
  /** Máscara branca com dois bicos de guizo. */
  jester: ({ cloth, trim, glow }) => [
    part(new SphereGeometry(0.155, 16, 12), PAPER, { at: [0, 0.1, 0.015], scale: [0.95, 1.12, 1] }),
    ...eyes(glow, 0.12, 0.155, 0.055, 0.024),
    part(new ConeGeometry(0.02, 0.05, 3), glow, { at: [0, 0.03, 0.165], rotate: [Math.PI, 0, 0], glow: 0.4 }),
    part(new SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), cloth[1], { at: [0, 0.13, -0.02] }),
    ...[-1, 1].flatMap((side) => [
      part(taperedTube([[side * 0.08, 0.24, -0.02], [side * 0.26, 0.42, -0.02], [side * 0.4, 0.3, 0], [side * 0.42, 0.16, 0.02]], (t) => 0.085 * (1 - t * 0.8), { segments: 10, sides: 8 }), side > 0 ? cloth[1] : cloth[2]),
      part(new SphereGeometry(0.035, 9, 7), trim, { at: [side * 0.42, 0.13, 0.02], metal: 1 }),
    ]),
  ],
  /** Um sino virado para baixo, com a boca acesa. */
  bell: ({ trim, glow }) => [
    part(lathe([[0.27, -0.06], [0.24, 0.02], [0.17, 0.16], [0.14, 0.32], [0.07, 0.42], [0, 0.43]], 20), trim, { metal: 1 }),
    part(new TorusGeometry(0.262, 0.018, 6, 24), PALETTE.goldBright, { at: [0, -0.05, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    part(new SphereGeometry(0.075, 10, 8), glow, { at: [0, -0.06, 0.02], glow: 1 }),
    ...eyes(glow, 0.12, 0.2, 0.07, 0.028),
  ],
  /** Mostrador inteiro por cara. */
  dial: ({ cloth, glow }) => [
    part(new SphereGeometry(0.17, 14, 10), cloth[0], { at: [0, 0.14, -0.04] }),
    ...dialFace(0.21, 0.15, 0.09, glow),
  ],
  /** Cara lisa, com dois ponteiros onde devia haver um rosto. */
  faceless: ({ cloth, glow }) => [
    part(new SphereGeometry(0.21, 18, 12), cloth[0], { at: [0, 0.16, -0.03], scale: [1, 1.18, 1.05], top: cloth[2] }),
    part(new ConeGeometry(0.1, 0.26, 12), cloth[1], { at: [0, 0.38, -0.14], rotate: [-0.9, 0, 0] }),
    part(new SphereGeometry(0.165, 12, 9), 0x05040c, { at: [0, 0.14, 0.07], scale: [0.9, 1.1, 0.9] }),
    part(new BoxGeometry(0.018, 0.17, 0.018), glow, { at: [0, 0.2, 0.225], glow: 1 }),
    part(new BoxGeometry(0.018, 0.11, 0.018), glow, { at: [0.038, 0.1, 0.225], rotate: [0, 0, 0.8], glow: 1 }),
    part(new TorusGeometry(0.42, 0.013, 6, 28, Math.PI * 0.42), glow, { at: [0, 0.16, -0.26], rotate: [0, 0, 1.7], glow: 1 }),
    part(new TorusGeometry(0.34, 0.008, 6, 28, Math.PI * 0.55), glow, { at: [0, 0.16, -0.26], rotate: [0, 0, 1.2], glow: 1 }),
  ],
  /** Gente: cabelo curto, comprido, boné. */
  short: (p) => [...person(p), part(new SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), p.hair, { at: [0, 0.14, -0.015], scale: [1, 1.05, 1.05] })],
  bun: (p) => [
    ...person(p), part(new SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), p.hair, { at: [0, 0.14, -0.02], scale: [1, 1.05, 1.05] }),
    part(new SphereGeometry(0.08, 10, 8), p.hair, { at: [0, 0.29, -0.11] }),
  ],
  /** Wren: um olho de cada cor como o pai, o cabelo da mãe, e dois totós que parecem asas. */
  wren: ({ skin, hair, trim, cloth }) => portrait({
    skin, brow: 0x5a3430, left: BLUE, right: GOLD, wide: 1.2, blush: 0xf0988a,
    hair: [
      part(new SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), hair, { at: [0, 0.225, -0.022], scale: [0.184, 0.2, 0.192], rotate: [-0.42, 0, 0] }),
      part(new SphereGeometry(1, 16, 12), hair, { at: [0, 0.16, -0.07], scale: [0.165, 0.17, 0.13] }),
      // Franja despenteada, com uma madeixa loira.
      lock([[0.02, 0.4, 0.06], [-0.05, 0.39, 0.15], [-0.105, 0.33, 0.178], [-0.13, 0.27, 0.16]], 0.05, hair),
      lock([[0.03, 0.405, 0.06], [0.0, 0.395, 0.165], [-0.03, 0.345, 0.2], [-0.05, 0.305, 0.2]], 0.04, 0xf7c948),
      lock([[0.03, 0.4, 0.06], [0.07, 0.39, 0.155], [0.075, 0.34, 0.19], [0.055, 0.3, 0.195]], 0.045, hair),
      lock([[0.05, 0.395, 0.06], [0.12, 0.37, 0.12], [0.155, 0.3, 0.13], [0.16, 0.22, 0.11]], 0.045, hair),
      ...[-1, 1].flatMap((side) => [
        part(new TorusGeometry(0.036, 0.016, 7, 14), trim, { at: [side * 0.185, 0.255, -0.05], rotate: [0, side * 1.2, 0] }),
        lock([[side * 0.18, 0.26, -0.05], [side * 0.27, 0.33, -0.07], [side * 0.34, 0.31, -0.09], [side * 0.39, 0.22, -0.11]], 0.062, hair),
        lock([[side * 0.18, 0.25, -0.05], [side * 0.26, 0.26, -0.08], [side * 0.31, 0.2, -0.1], [side * 0.33, 0.12, -0.12]], 0.052, hair),
      ]),
      // Um cachecol mais comprido do que ela.
      part(new TorusGeometry(0.12, 0.05, 9, 20), cloth[2], { at: [0, 0.0, 0.0], rotate: [Math.PI / 2, 0, 0], scale: [1, 1, 1.05] }),
      part(taperedTube([[0.07, -0.01, 0.13], [0.1, -0.14, 0.17], [0.085, -0.3, 0.165]], () => 0.045, { segments: 6, sides: 7, squash: 0.35 }), cloth[2]),
    ],
  }, 1.55, [0, -0.05, 0]),
  /** Tamsin: um lenço a segurar o cabelo, e fuligem na cara que ninguém lhe diz que tem. */
  tamsin: ({ skin, hair, trim }) => portrait({
    skin, brow: 0x2e1a24, left: AMBER, right: AMBER, wide: 1.04, blush: 0xa8604c,
    hair: [
      ...scalp(hair), ...scarf(0x3f8f9a, 0x8fd0d0),
      // O cabelo sai por cima do lenço, atado de qualquer maneira.
      part(new SphereGeometry(1, 14, 10), hair, { at: [0.01, 0.435, -0.12], scale: [0.105, 0.09, 0.1], top: 0x6a4450 }),
      lock([[0.02, 0.45, -0.1], [0.1, 0.53, -0.08], [0.17, 0.5, -0.06], [0.2, 0.44, -0.05]], 0.034, hair),
      lock([[-0.01, 0.46, -0.12], [-0.07, 0.55, -0.13], [-0.14, 0.54, -0.12], [-0.19, 0.48, -0.1]], 0.032, hair),
      lock([[0.03, 0.37, 0.12], [-0.02, 0.36, 0.185], [-0.08, 0.31, 0.19], [-0.1, 0.25, 0.18]], 0.032, hair),
      lock([[0.03, 0.37, 0.12], [0.075, 0.355, 0.18], [0.11, 0.3, 0.17], [0.12, 0.24, 0.155]], 0.03, hair),
      lock([[-0.15, 0.27, 0.07], [-0.18, 0.18, 0.08], [-0.17, 0.09, 0.09], [-0.185, 0.03, 0.08]], 0.026, hair),
      lock([[0.15, 0.27, 0.07], [0.182, 0.17, 0.08], [0.17, 0.09, 0.085], [0.185, 0.04, 0.07]], 0.026, hair),
      feature(faceDecal([[0.075, -0.085], [0.115, -0.07], [0.125, -0.082], [0.09, -0.1]], HEAD, 0.006), 0x4a3540),
      ...[-1, 1].map((side) => part(new TorusGeometry(0.014, 0.005, 6, 12), trim, { at: [side * 0.178, 0.12, 0], metal: 1 })),
    ],
  }, 1, [0, -0.06, 0]),
  /** Mr. Almond: bigode farinhento e o chapéu a cair para o lado. */
  almond: ({ skin, hair }) => portrait({
    skin, brow: hair, left: HAZEL, right: HAZEL, wide: 0.9, blush: 0xe88a72,
    hair: [
      part(new SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, { at: [0, 0.2, -0.026], scale: [0.18, 0.19, 0.188], rotate: [-0.62, 0, 0] }),
      ...[-1, 1].flatMap((side) => [
        lock([[side * 0.008, 0.112, 0.19], [side * 0.05, 0.106, 0.188], [side * 0.095, 0.088, 0.165], [side * 0.13, 0.118, 0.14]], 0.036, 0xd8d8e4),
        lock([[side * 0.04, 0.295, 0.17], [side * 0.075, 0.305, 0.165], [side * 0.11, 0.285, 0.145]], 0.017, 0xc4c4d2),
        part(new SphereGeometry(1, 10, 8), hair, { at: [side * 0.165, 0.2, -0.02], scale: [0.03, 0.07, 0.06] }),
      ]),
      part(new SphereGeometry(0.03, 10, 8), skin, { at: [0, 0.142, 0.19], scale: [1.05, 0.85, 0.85] }),
      part(new CylinderGeometry(0.178, 0.172, 0.085, 22), 0xe6dcf0, { at: [0, 0.36, -0.03], rotate: [-0.16, 0, -0.06], top: 0xfffaf0 }),
      part(new SphereGeometry(1, 18, 12), 0xf4ecf6, { at: [-0.03, 0.455, -0.05], scale: [0.225, 0.105, 0.215], rotate: [-0.12, 0, 0.2], top: 0xfffaf0 }),
      part(new SphereGeometry(1, 12, 9), 0xf4ecf6, { at: [-0.14, 0.47, -0.04], scale: [0.11, 0.075, 0.13], rotate: [0, 0, 0.5], top: 0xfffaf0 }),
    ],
  }, 1.02, [0, -0.06, 0]),
  /** Finch: barba branca, boné de quem anda à noite, e olhos que viram muita luz. */
  finch: ({ skin, cloth, trim }) => portrait({
    skin, brow: 0xd8d4de, left: AMBER, right: AMBER, wide: 0.92,
    hair: [
      part(new SphereGeometry(1, 18, 14), 0xc9c4d4, { at: [0, 0.18, -0.055], scale: [0.17, 0.17, 0.14] }),
      ...[-1, 1].flatMap((side) => [
        lock([[side * 0.16, 0.2, 0.04], [side * 0.155, 0.1, 0.09], [side * 0.11, 0.02, 0.14], [side * 0.05, -0.03, 0.165]], 0.042, 0xd6d2e0),
        lock([[side * 0.006, 0.112, 0.19], [side * 0.04, 0.104, 0.186], [side * 0.075, 0.075, 0.165]], 0.026, 0xe6e2ee),
      ]),
      lock([[0, 0.035, 0.155], [0.004, -0.01, 0.175], [-0.004, -0.06, 0.17], [0, -0.11, 0.15]], 0.07, 0xdedae8),
      part(new SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), cloth[1], { at: [0, 0.29, -0.02], scale: [0.2, 0.14, 0.205], rotate: [-0.1, 0, 0], top: cloth[2] }),
      part(new TorusGeometry(0.186, 0.018, 7, 24), cloth[0], { at: [0, 0.295, -0.012], rotate: [Math.PI / 2 - 0.1, 0, 0] }),
      part(new CylinderGeometry(0.15, 0.16, 0.02, 20, 1, false, -Math.PI / 2, Math.PI), cloth[0], { at: [0, 0.3, 0.1], rotate: [0.22, 0, 0], scale: [1, 1, 0.95] }),
      part(new CylinderGeometry(0.03, 0.03, 0.014, 12), trim, { at: [0, 0.335, 0.186], rotate: [Math.PI / 2 - 0.35, 0, 0], metal: 1 }),
    ],
  }, 1, [0, -0.06, 0]),
  /** Pell: franja por cima de um olho, para ter onde se esconder. */
  pell: ({ skin, hair }) => portrait({
    skin, brow: 0x43291f, left: MOSS, right: MOSS, wide: 1, blush: 0xe09080,
    hair: [
      ...scalp(hair),
      lock([[0.05, 0.4, 0.05], [-0.01, 0.4, 0.15], [-0.075, 0.34, 0.195], [-0.105, 0.235, 0.18]], 0.056, hair),
      lock([[0.04, 0.4, 0.05], [-0.06, 0.385, 0.13], [-0.135, 0.31, 0.15], [-0.165, 0.19, 0.12]], 0.052, hair),
      lock([[0.05, 0.4, 0.06], [0.045, 0.39, 0.165], [0.02, 0.34, 0.205], [-0.03, 0.27, 0.205]], 0.044, 0x7a5236),
      lock([[0.05, 0.395, 0.05], [0.12, 0.375, 0.12], [0.155, 0.3, 0.13], [0.17, 0.21, 0.1]], 0.044, hair),
      lock([[0.02, 0.4, -0.06], [0.06, 0.47, -0.07], [0.12, 0.48, -0.09]], 0.034, hair),
      lock([[-0.02, 0.4, -0.08], [-0.05, 0.465, -0.11], [-0.11, 0.47, -0.14]], 0.036, hair),
      lock([[-0.06, 0.24, -0.17], [-0.08, 0.12, -0.2], [-0.05, 0.03, -0.21]], 0.05, hair),
      lock([[0.07, 0.24, -0.17], [0.09, 0.12, -0.2], [0.07, 0.04, -0.22]], 0.05, hair),
      part(new TorusGeometry(0.115, 0.044, 9, 20), 0x5f8a8f, { at: [0, 0.005, 0.0], rotate: [Math.PI / 2, 0, 0], top: 0x9cc4c0 }),
    ],
  }, 1, [0, -0.06, 0]),
  /** June: chapéu de palha com uma flor de macieira, e a trança por cima do ombro. */
  june: ({ skin, hair, trim }) => portrait({
    skin, brow: 0x7a3f2a, left: MOSS, right: MOSS, wide: 1.02, blush: 0xf0988a,
    hair: [
      ...scalp(hair),
      lock([[0, 0.36, 0.13], [-0.06, 0.345, 0.185], [-0.115, 0.29, 0.165], [-0.15, 0.2, 0.13]], 0.044, hair),
      lock([[0, 0.36, 0.13], [0.06, 0.345, 0.185], [0.115, 0.29, 0.165], [0.15, 0.2, 0.13]], 0.044, hair),
      ...Array.from({ length: 6 }, (_, i) => part(new SphereGeometry(1, 10, 8), hair, { at: [0.15 + Math.sin(i * 1.1) * 0.012, 0.08 - i * 0.062, 0.03 + i * 0.022], scale: [0.045 - i * 0.003, 0.046, 0.043 - i * 0.003], top: 0xe08a54 })),
      part(new TorusGeometry(0.028, 0.012, 6, 12), trim, { at: [0.15, -0.27, 0.15], rotate: [Math.PI / 2, 0, 0] }),
      part(lathe([[0.36, -0.03], [0.3, 0.0], [0.19, 0.012], [0.175, 0.1], [0.13, 0.15], [0, 0.16]], 26), 0xd9b066, { at: [0, 0.32, -0.03], rotate: [-0.2, 0, 0], top: 0xf6dc9a }),
      part(new TorusGeometry(0.182, 0.018, 6, 26), 0x5f9a7a, { at: [0, 0.345, -0.035], rotate: [Math.PI / 2 - 0.2, 0, 0] }),
      ...Array.from({ length: 5 }, (_, i) => part(new SphereGeometry(1, 8, 6), 0xffeef4, { at: [0.12 + Math.cos(i * 1.257) * 0.03, 0.37 + Math.sin(i * 1.257) * 0.03, 0.135], scale: [0.02, 0.02, 0.01] })),
      part(new SphereGeometry(0.012, 8, 6), 0xffc857, { at: [0.12, 0.37, 0.145] }),
    ],
  }, 0.98, [0, -0.06, 0]),
  /** Tick: boné ao contrário, sardas, e um dente a menos. */
  tick: ({ skin, hair, cloth, trim }) => portrait({
    skin, brow: 0x3a2420, left: HAZEL, right: HAZEL, wide: 1.2, blush: 0xe08a70,
    hair: [
      ...scalp(hair),
      lock([[0.0, 0.37, 0.12], [-0.05, 0.36, 0.18], [-0.09, 0.3, 0.19], [-0.1, 0.26, 0.18]], 0.042, hair),
      lock([[0.02, 0.37, 0.12], [0.03, 0.365, 0.19], [0.015, 0.32, 0.21], [-0.01, 0.285, 0.205]], 0.036, hair),
      lock([[0.04, 0.37, 0.12], [0.09, 0.355, 0.17], [0.115, 0.31, 0.165], [0.115, 0.27, 0.155]], 0.036, hair),
      ...[-1, 1].map((side) => lock([[side * 0.15, 0.27, 0.05], [side * 0.18, 0.19, 0.06], [side * 0.185, 0.12, 0.05]], 0.032, hair)),
      part(new SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), cloth[1], { at: [0, 0.29, -0.03], scale: [0.2, 0.15, 0.2], rotate: [-0.24, 0, 0], top: 0x8fb0e0 }),
      part(new CylinderGeometry(0.13, 0.14, 0.02, 18, 1, false, Math.PI / 2, Math.PI), cloth[0], { at: [0, 0.25, -0.16], rotate: [0.35, 0, 0] }),
      part(new SphereGeometry(0.022, 8, 6), trim, { at: [0, 0.44, -0.06], metal: 1 }),
      ...[-1, 1].flatMap((side) => [[0.06, -0.066], [0.085, -0.058], [0.074, -0.082]].map(([x, y]) => feature(faceDecal(ellipse(side * x!, y!, 0.0045, 0.0045, 8), HEAD, 0.007), 0xa06048))),
      feature(faceDecal([[-0.014, -0.106], [0.0, -0.11], [0.0, -0.1], [-0.014, -0.097]], HEAD, 0.008), 0xffffff),
    ],
  }, 1.5, [0, -0.05, 0]),
  /** Nell Quarter: chapéu de estrada com um relógio na fita, e caracóis que não cabem lá dentro. */
  nell: ({ skin, hair, trim }) => portrait({
    skin, brow: 0x1e1220, left: MOSS, right: MOSS, wide: 1.04, blush: 0xb8604c,
    hair: [
      ...scalp(hair),
      ...Array.from({ length: 11 }, (_, i) => {
        const a = -0.35 + (i / 10) * (Math.PI + 0.7);
        return part(new SphereGeometry(1, 10, 8), hair, { at: [Math.cos(a) * 0.17, 0.14 - (i % 2) * 0.07, -0.03 - Math.abs(Math.sin(a)) * 0.13], scale: [0.068, 0.075, 0.068], top: 0x5a3a48 });
      }),
      lock([[0.02, 0.36, 0.12], [-0.05, 0.35, 0.185], [-0.1, 0.3, 0.18], [-0.12, 0.23, 0.16]], 0.04, hair),
      lock([[0.03, 0.36, 0.12], [0.085, 0.345, 0.175], [0.12, 0.29, 0.16], [0.135, 0.22, 0.14]], 0.036, hair),
      part(lathe([[0.33, -0.05], [0.3, 0.0], [0.19, 0.01], [0.17, 0.13], [0.12, 0.19], [0.05, 0.165], [0, 0.17]], 24), 0x4a5a86, { at: [0, 0.32, -0.03], rotate: [-0.16, 0, -0.1], top: 0x8c9cc8 }),
      part(new TorusGeometry(0.184, 0.02, 6, 24), 0x7a2f48, { at: [0, 0.35, -0.035], rotate: [Math.PI / 2 - 0.16, -0.1, 0] }),
      part(new CylinderGeometry(0.046, 0.046, 0.02, 16), 0xfff3d8, { at: [0.1, 0.37, 0.14], rotate: [Math.PI / 2 - 0.2, 0, -0.4], glow: 0.25 }),
      part(new TorusGeometry(0.047, 0.01, 6, 18), trim, { at: [0.1, 0.37, 0.145], rotate: [-0.2, 0.5, 0], metal: 1 }),
      part(new TorusGeometry(0.115, 0.044, 9, 20), 0x3f8f9a, { at: [0, 0.005, 0], rotate: [Math.PI / 2, 0, 0], top: 0x8fd0d0 }),
    ],
  }, 1, [0, -0.06, 0]),
  /** Miss Oriole: óculos redondos e nem um cabelo fora do sítio. */
  oriole: ({ skin, hair, trim }) => portrait({
    skin, brow: 0x8d84a2, left: LILAC, right: LILAC, wide: 1, blush: 0xe09a90,
    hair: [
      ...scalp(hair),
      lock([[0.03, 0.4, 0.06], [-0.05, 0.385, 0.14], [-0.13, 0.31, 0.145], [-0.168, 0.2, 0.08]], 0.055, hair),
      lock([[0.03, 0.4, 0.06], [0.09, 0.38, 0.13], [0.145, 0.3, 0.135], [0.17, 0.2, 0.08]], 0.05, hair),
      part(new SphereGeometry(1, 16, 12), hair, { at: [0, 0.15, -0.2], scale: [0.105, 0.095, 0.085], top: 0xf0eaf6 }),
      part(new TorusGeometry(0.085, 0.014, 6, 18), trim, { at: [0, 0.15, -0.165], metal: 1 }),
      ...[-1, 1].flatMap((side) => [
        part(new TorusGeometry(0.052, 0.0055, 6, 22), trim, { at: [side * 0.07, 0.176, 0.186], rotate: [0, side * 0.36, 0], metal: 1 }),
        part(new CylinderGeometry(0.0045, 0.0045, 0.13, 5), trim, { at: [side * 0.148, 0.182, 0.1], rotate: [Math.PI / 2, 0, side * 0.42], metal: 1 }),
        part(new SphereGeometry(0.011, 8, 6), 0xf4eeff, { at: [side * 0.178, 0.115, 0], glow: 0.2 }),
      ]),
      part(new CylinderGeometry(0.0045, 0.0045, 0.04, 5), trim, { at: [0, 0.18, 0.203], rotate: [0, 0, Math.PI / 2], metal: 1 }),
    ],
  }, 1, [0, -0.06, 0]),
  /** Maren: o cabelo apanhado à pressa, preso com um ponteiro de relógio. */
  maren: ({ skin, hair, trim }) => portrait({
    skin, brow: 0x4a2a30, left: [0x8fd0b0, 0x2f6a5a], right: [0x8fd0b0, 0x2f6a5a], wide: 1.02,
    hair: [
      part(new SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), hair, { at: [0, 0.225, -0.022], scale: [0.182, 0.2, 0.192], rotate: [-0.4, 0, 0] }),
      part(new SphereGeometry(1, 16, 12), hair, { at: [0, 0.17, -0.07], scale: [0.166, 0.17, 0.13] }),
      part(new SphereGeometry(1, 14, 10), hair, { at: [0, 0.4, -0.15], scale: [0.1, 0.085, 0.1], top: 0x7a4a48 }),
      part(new CylinderGeometry(0.007, 0.007, 0.36, 5), trim, { at: [0.02, 0.41, -0.15], rotate: [0.2, 0.3, 1.2], metal: 1 }),
      part(new TorusGeometry(0.028, 0.008, 6, 14), trim, { at: [0.17, 0.465, -0.13], metal: 1 }),
      lock([[-0.02, 0.4, 0.06], [-0.09, 0.38, 0.14], [-0.15, 0.3, 0.14], [-0.165, 0.18, 0.11]], 0.048, hair),
      lock([[-0.01, 0.4, 0.07], [0.07, 0.385, 0.15], [0.14, 0.31, 0.145], [0.168, 0.19, 0.11]], 0.05, hair),
      lock([[-0.155, 0.24, 0.08], [-0.185, 0.14, 0.09], [-0.165, 0.04, 0.1], [-0.18, -0.02, 0.09]], 0.026, hair),
      lock([[0.158, 0.24, 0.08], [0.188, 0.13, 0.085], [0.17, 0.05, 0.095], [0.188, 0.0, 0.08]], 0.024, hair),
    ],
  }, 1, [0, -0.06, 0]),
  cap: (p) => [
    ...person(p), part(new SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), p.cloth[1], { at: [0, 0.15, -0.01], scale: [1.04, 0.95, 1.08] }),
    part(new CylinderGeometry(0.14, 0.14, 0.02, 14), p.cloth[0], { at: [0, 0.16, 0.1], scale: [1, 1, 0.8] }),
  ],
} satisfies Record<string, Pieces>;

function person({ skin }: Paint): BufferGeometry[] {
  return [
    part(new SphereGeometry(0.155, 16, 12), skin, { at: [0, 0.1, 0.01], scale: [0.95, 1.1, 0.98] }),
    ...[-1, 1].map((side) => part(new SphereGeometry(0.017, 8, 6), INK, { at: [side * 0.055, 0.11, 0.152], scale: [1, 1.5, 0.5] })),
    part(new SphereGeometry(0.02, 6, 5), skin, { at: [0, 0.07, 0.165] }),
  ];
}

/** O cabelo colado à cabeça: por cima, puxado para trás da testa, e a nuca. */
const scalp = (hair: number): BufferGeometry[] => [
  part(new SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), hair, { at: [0, 0.225, -0.022], scale: [0.182, 0.2, 0.192], rotate: [-0.4, 0, 0] }),
  part(new SphereGeometry(1, 16, 12), hair, { at: [0, 0.17, -0.07], scale: [0.166, 0.17, 0.13] }),
];

/** Um lenço dobrado à volta da testa, com o nó de lado. */
const scarf = (color: number, light: number): BufferGeometry[] => [
  part(new TorusGeometry(0.176, 0.03, 8, 28), color, { at: [0, 0.325, 0.002], rotate: [Math.PI / 2 - 0.28, 0, 0], scale: [1, 1.04, 1.5], top: light }),
  part(new SphereGeometry(0.03, 10, 8), color, { at: [0.16, 0.355, 0.05], top: light }),
  lock([[0.16, 0.355, 0.05], [0.215, 0.4, 0.06], [0.255, 0.39, 0.05]], 0.03, color),
  lock([[0.16, 0.355, 0.05], [0.22, 0.33, 0.065], [0.24, 0.28, 0.06]], 0.028, color),
];

const AMBER: Iris = [0xf0a850, 0x7a3f1c];
const HAZEL: Iris = [0xc08a58, 0x54301e];
const MOSS: Iris = [0x9ac07a, 0x3c5a38];
const LILAC: Iris = [0xb8a4f0, 0x54408f];

const BACKS = {
  /** Páginas soltas a pairar. */
  pages: () => Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return part(new BoxGeometry(0.15, 0.2, 0.008), i % 3 ? PAPER : PAPER_DARK, { at: [Math.cos(a) * 0.62, 0.35 + Math.sin(a * 2) * 0.22, Math.sin(a) * 0.62], rotate: [0.3 * Math.sin(a * 3), -a, 0.4 * Math.cos(a * 2)] });
  }),
  /** Caldeira com chaminé. */
  boiler: ({ trim, glow }) => [
    part(new CylinderGeometry(0.2, 0.22, 0.5, 14), IRON, { at: [0, 0.08, -0.38], metal: 0.9, top: trim }),
    ...[-0.1, 0.2].map((y) => part(new TorusGeometry(0.215, 0.018, 6, 18), trim, { at: [0, y, -0.38], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
    part(new CylinderGeometry(0.055, 0.07, 0.42, 9), IRON, { at: [0.08, 0.5, -0.4], metal: 0.8 }),
    part(new SphereGeometry(0.05, 8, 6), glow, { at: [0.08, 0.72, -0.4], glow: 1 }),
    part(new BoxGeometry(0.14, 0.12, 0.03), glow, { at: [0, 0.02, -0.6], glow: 1 }),
  ],
  /** Ramos que nascem das costas. */
  branches: ({ skin, trim, glow }) => [-1, 1].flatMap((side) => [
    branch([[side * 0.1, 0.1, -0.16], [side * 0.36, 0.5, -0.32], [side * 0.62, 0.86, -0.2], [side * 0.9, 1, -0.1]], 0.05, skin, trim),
    branch([[side * 0.3, 0.42, -0.3], [side * 0.34, 0.8, -0.42], [side * 0.2, 1.16, -0.36]], 0.034, skin, trim),
    branch([[side * 0.6, 0.84, -0.2], [side * 0.62, 1.1, -0.06], [side * 0.78, 1.32, 0]], 0.024, skin, trim),
    ...[[0.9, 1.02, -0.1], [0.2, 1.2, -0.36], [0.78, 1.34, 0]].map(([x, y, z], i) => leaf([side * x!, y!, z!], [0.4, i, side * -0.6], 0.2, i === 1 ? glow : trim)),
  ]),
  /** Rede e bóias. */
  net: ({ trim, cloth }) => [
    part(taperedTube([[-0.3, 0.3, 0.05], [-0.1, 0.12, -0.3], [0.2, -0.1, -0.3], [0.3, -0.3, 0]], () => 0.03, { sides: 6 }), 0xb7a88c),
    ...[[-0.18, 0.2, -0.24], [0.06, 0.02, -0.34], [0.26, -0.18, -0.22]].map(([x, y, z], i) => part(new SphereGeometry(0.09, 10, 8), i === 1 ? trim : cloth[2], { at: [x!, y!, z!] })),
  ],
  /** Balões presos por um fio. */
  balloons: ({ cloth, trim, glow }) => [[-0.3, 1.5, -0.3, cloth[2]], [0.12, 1.75, -0.42, trim], [0.38, 1.35, -0.26, glow]].flatMap(([x, y, z, color], i) => [
    part(new SphereGeometry(0.2, 12, 10), color!, { at: [x!, y!, z!], scale: [1, 1.2, 1], ...(i === 2 ? { glow: 0.5 } : {}) }),
    part(taperedTube([[0, 0.1, -0.2], [x! * 0.5, y! * 0.5, z!], [x!, y! - 0.24, z!]], () => 0.006, { sides: 4 }), PAPER_DARK),
  ]),
  /** Meia roda dentada atrás da cabeça. */
  gear: ({ trim, glow }) => [
    part(new TorusGeometry(0.52, 0.05, 6, 32, Math.PI * 1.4), trim, { at: [0, 0.35, -0.3], rotate: [0, 0, -0.63], metal: 1 }),
    ...Array.from({ length: 11 }, (_, i) => {
      const a = -0.6 + (i / 10) * Math.PI * 1.38;
      return part(bevelBox(0.12, 0.09, 0.08, 0.02), trim, { at: [Math.cos(a) * 0.6, 0.35 + Math.sin(a) * 0.6, -0.3], rotate: [0, 0, a], metal: 1 });
    }),
    part(new TorusGeometry(0.42, 0.012, 5, 30, Math.PI * 1.3), glow, { at: [0, 0.35, -0.29], rotate: [0, 0, -0.5], glow: 1 }),
  ],
  /** Um saco cheio de minutos que não são dele. */
  sack: ({ cloth, trim, glow }) => [
    part(new SphereGeometry(0.36, 16, 12), cloth[1], { at: [0, 0.16, -0.42], scale: [1, 1.08, 0.92], top: cloth[2] }),
    part(lathe([[0.1, 0], [0.085, 0.05], [0.15, 0.16], [0.13, 0.17]], 12), cloth[1], { at: [0.02, 0.5, -0.4], rotate: [0.25, 0, 0], top: cloth[2] }),
    part(new TorusGeometry(0.095, 0.022, 6, 16), trim, { at: [0.02, 0.54, -0.39], rotate: [Math.PI / 2 + 0.25, 0, 0], metal: 1 }),
    // O que já não cabia lá dentro.
    ...[[0.05, 0.68, -0.37, 0.4], [-0.07, 0.65, -0.34, -0.5], [0.3, 0.3, -0.52, 1.1], [-0.28, 0.02, -0.56, 0.2]].map(([x, y, z, turn], i) => part(new CylinderGeometry(0.075, 0.075, 0.022, 14), i % 2 ? trim : glow, { at: [x!, y!, z!], rotate: [Math.PI / 2 - 0.5, turn!, 0], glow: 0.8 })),
    part(taperedTube([[-0.2, 0.3, 0.12], [-0.26, 0.42, -0.1], [-0.12, 0.42, -0.32]], () => 0.022, { sides: 5 }), trim),
  ],
  /** Mochila mais alta do que ela: relógios, uma frigideira, e um tapete enrolado por cima. */
  wares: ({ cloth, trim, glow }) => [
    part(bevelBox(0.5, 0.62, 0.26, 0.05), 0x6a4a44, { at: [0, 0.14, -0.36], top: 0x9a7058 }),
    part(new CylinderGeometry(0.1, 0.1, 0.72, 12), 0x7a2f48, { at: [0, 0.55, -0.36], rotate: [0, 0, Math.PI / 2], top: 0xc06a78 }),
    ...[-1, 1].map((side) => part(new TorusGeometry(0.102, 0.012, 5, 16), trim, { at: [side * 0.22, 0.55, -0.36], rotate: [0, Math.PI / 2, 0], metal: 1 })),
    ...[[-0.31, 0.24, 0.11], [0.31, 0.06, 0.13], [-0.3, -0.06, 0.085]].flatMap(([x, y, r]) => [
      part(new CylinderGeometry(r!, r!, 0.05, 18), 0xfff3d8, { at: [x!, y!, -0.34], rotate: [0, 0, Math.PI / 2], glow: 0.18 }),
      part(new TorusGeometry(r!, 0.018, 6, 20), trim, { at: [x! * 1.06, y!, -0.34], rotate: [0, Math.PI / 2, 0], metal: 1 }),
    ]),
    part(new CylinderGeometry(0.13, 0.11, 0.04, 16), IRON, { at: [0.12, 0.02, -0.52], rotate: [Math.PI / 2, 0, 0], metal: 0.9 }),
    part(new CylinderGeometry(0.016, 0.016, 0.24, 6), IRON, { at: [0.12, 0.24, -0.52], metal: 0.9 }),
    part(new IcosahedronGeometry(0.06, 0), glow, { at: [-0.14, -0.06, -0.52], glow: 0.9 }),
    ...[-1, 1].map((side) => part(taperedTube([[side * 0.16, 0.36, -0.2], [side * 0.2, 0.36, 0.08], [side * 0.2, 0.06, 0.19], [side * 0.22, -0.12, -0.1]], () => 0.022, { sides: 5, squash: 0.6 }), cloth[0])),
  ],
  /** Capa rasgada. */
  cloak: ({ cloth }) => Array.from({ length: 5 }, (_, i) => {
    const x = (i - 2) * 0.14;
    return part(taperedTube([[x * 0.8, 0.26, -0.16], [x * 1.3, -0.2, -0.3], [x * 1.7, -0.75 - (i % 2) * 0.16, -0.36]], (t) => 0.11 * (1 - t ** 3 * 0.8), { segments: 8, sides: 6, squash: 0.3 }), i % 2 ? cloth[0] : cloth[1], { top: cloth[2] });
  }),
} satisfies Record<string, Pieces>;

const shaft = (length: number, radius: number, color: number, from = -0.3): BufferGeometry =>
  part(new CylinderGeometry(radius * 0.85, radius, length, 8), color, { at: [0, 0, from + length / 2], rotate: [Math.PI / 2, 0, 0] });

/** Ferramentas: saem da mão para a frente (+Z). */
const TOOLS = {
  quill: ({ trim, glow }) => [
    shaft(1.5, 0.022, trim), part(new ConeGeometry(0.045, 0.2, 6), INK, { at: [0, 0, 1.28], rotate: [Math.PI / 2, 0, 0] }), part(new SphereGeometry(0.03, 8, 6), glow, { at: [0, 0, 1.38], glow: 1 }),
    ...Array.from({ length: 8 }, (_, i) => [-1, 1].map((side) => part(new BoxGeometry(0.2 - i * 0.012, 0.012, 0.15), i % 2 ? PAPER : PAPER_DARK, { at: [side * 0.1, 0, -0.28 + i * 0.12], rotate: [0, side * 0.55, 0] }))).flat(),
  ],
  hook: ({ trim }) => [shaft(1.9, 0.032, WOOD, -0.6), part(taperedTube([[0, 0, 1.25], [0, 0.03, 1.5], [0, -0.16, 1.6], [0, -0.28, 1.46]], (t) => 0.05 * (1 - t * 0.7), { sides: 7 }), trim, { metal: 1 })],
  pike: ({ trim, glow }) => [
    shaft(2.2, 0.034, WOOD, -0.85), part(bevelPrism([[0, 0], [0.12, 0.2], [0.045, 0.34], [0, 0.72], [-0.045, 0.34], [-0.12, 0.2]], 0.04, 0.012), trim, { at: [0.02, 0, 1.3], rotate: [Math.PI / 2, Math.PI / 2, 0], metal: 1 }),
    part(new TorusGeometry(0.055, 0.02, 6, 14), PALETTE.brass, { at: [0, 0, 1.3], metal: 1 }), part(new BoxGeometry(0.05, 0.02, 0.4), glow, { at: [0, 0, 1.58], glow: 1 }),
  ],
  /** Escudo alto, com um mostrador sem ponteiros a meio. */
  shield: ({ cloth, trim, glow }) => [
    part(bevelPrism([[-0.3, 0.36], [0, 0.46], [0.3, 0.36], [0.31, -0.12], [0.2, -0.4], [0, -0.58], [-0.2, -0.4], [-0.31, -0.12]], 0.06, 0.02), trim, { at: [0, 0, 0.12], metal: 0.8, top: 0xffffff }),
    part(bevelPrism([[-0.24, 0.3], [0, 0.38], [0.24, 0.3], [0.25, -0.1], [0.16, -0.33], [0, -0.48], [-0.16, -0.33], [-0.25, -0.1]], 0.03, 0.01), cloth[1], { at: [0, 0, 0.17], top: cloth[2] }),
    part(bevelPrism(arcOutline(0.1, 0.135, 0, Math.PI * 1.999, 22), 0.03, 0.008), PALETTE.brass, { at: [0, 0.02, 0.205], metal: 1 }), part(new SphereGeometry(0.035, 8, 6), glow, { at: [0, 0.02, 0.23], glow: 1 }),
  ],
  ladle: ({ trim, glow }) => [
    shaft(1.35, 0.032, IRON, -0.4), part(lathe([[0.05, -0.16], [0.17, -0.12], [0.22, 0], [0.225, 0.06], [0.2, 0.06]], 14), trim, { at: [0, 0, 1.12], metal: 0.9 }), part(new SphereGeometry(0.19, 12, 8), glow, { at: [0, 0.03, 1.12], scale: [1, 0.35, 1], glow: 1 }),
  ],
  shovel: ({ trim, glow }) => [
    shaft(1.6, 0.036, WOOD, -0.6), part(bevelPrism([[-0.17, 0], [0.17, 0], [0.2, 0.36], [0.11, 0.52], [0, 0.56], [-0.11, 0.52], [-0.2, 0.36]], 0.035, 0.01), trim, { at: [0, 0, 0.98], rotate: [Math.PI / 2, 0, 0], metal: 0.9 }),
    part(new BoxGeometry(0.26, 0.05, 0.035), glow, { at: [0, 0.01, 1.42], glow: 0.9 }), part(new CylinderGeometry(0.028, 0.028, 0.24, 8), trim, { at: [0, 0, -0.62], rotate: [0, 0, Math.PI / 2] }),
  ],
  oar: ({ trim, glow }) => [
    shaft(2.3, 0.045, WOOD, -0.8), part(bevelBox(0.09, 0.42, 0.85, 0.03), WOOD, { at: [0, 0, 1.8], top: trim }),
    ...[1.42, 1.5].map((z) => part(new TorusGeometry(0.07, 0.02, 5, 12), trim, { at: [0, 0, z], metal: 1 })), part(new BoxGeometry(0.1, 0.03, 0.6), glow, { at: [0, 0.12, 1.82], glow: 0.9 }),
  ],
  lantern: ({ trim, glow }) => [
    part(new TorusGeometry(0.09, 0.012, 5, 14), trim, { at: [0, -0.02, 0.05], rotate: [0, Math.PI / 2, 0], metal: 1 }), part(new SphereGeometry(0.085, 10, 8), glow, { at: [0, -0.3, 0.05], glow: 1 }),
    part(new ConeGeometry(0.13, 0.11, 6), trim, { at: [0, -0.14, 0.05], metal: 1 }), part(new CylinderGeometry(0.11, 0.12, 0.04, 6), trim, { at: [0, -0.42, 0.05], metal: 1 }),
    ...[0, 1, 2, 3].map((i) => part(new CylinderGeometry(0.008, 0.008, 0.26, 4), trim, { at: [Math.cos(i * 1.57) * 0.1, -0.29, 0.05 + Math.sin(i * 1.57) * 0.1] })),
  ],
  hammer: ({ trim, glow }) => [
    shaft(1.5, 0.05, WOOD, -0.45), part(bevelBox(0.34, 0.62, 0.36, 0.05), IRON, { at: [0, 0, 1.1], metal: 0.9, top: trim }),
    ...[-1, 1].map((s) => part(bevelBox(0.38, 0.1, 0.4, 0.03), trim, { at: [0, s * 0.27, 1.1], metal: 1 })), part(new BoxGeometry(0.36, 0.05, 0.1), glow, { at: [0, 0, 1.1], glow: 1 }),
  ],
  /** Um sino inteiro na ponta de um cabo. */
  bell: ({ trim, glow }) => [
    shaft(1.6, 0.06, WOOD, -0.5), part(lathe([[0.42, -0.4], [0.37, -0.26], [0.27, 0], [0.23, 0.24], [0.1, 0.36], [0, 0.37]], 20), trim, { at: [0, 0, 1.2], rotate: [Math.PI, 0, 0], metal: 1 }),
    part(new TorusGeometry(0.41, 0.03, 6, 26), PALETTE.goldBright, { at: [0, 0.39, 1.2], rotate: [Math.PI / 2, 0, 0], metal: 1 }), part(new SphereGeometry(0.13, 10, 8), glow, { at: [0, 0.4, 1.2], glow: 1 }),
  ],
  shears: ({ trim, glow }) => [-1, 1].flatMap((side) => [
    part(bevelPrism([[0, 0], [0.09, 0.06], [0.07, 0.66], [0, 0.92], [-0.02, 0.4]], 0.03, 0.008), trim, { at: [side * 0.02, 0, 0.24], rotate: [Math.PI / 2, side > 0 ? 0 : Math.PI, side * 0.16], metal: 1 }),
    part(new TorusGeometry(0.07, 0.018, 6, 14), IRON, { at: [side * 0.08, 0, -0.04], rotate: [Math.PI / 2, 0, 0], metal: 0.8 }),
  ]).concat(part(new SphereGeometry(0.03, 8, 6), glow, { at: [0, 0, 0.26], glow: 1 })),
  scythe: ({ trim, glow }) => [
    shaft(2.1, 0.034, WOOD, -0.8), part(bevelPrism(arcOutline(0.72, 0.9, 0.25, 1.9, 14), 0.035, 0.01), trim, { at: [0, -0.62, 1.26], rotate: [0, Math.PI / 2, 0], metal: 1 }),
    part(new TorusGeometry(0.9, 0.012, 4, 20, 1.5), glow, { at: [0, -0.62, 1.26], rotate: [0, Math.PI / 2, 0.3], glow: 1 }),
  ],
  cane: ({ trim, glow }) => [shaft(1.15, 0.024, INK, -0.12), part(new SphereGeometry(0.06, 10, 8), glow, { at: [0, 0, -0.14], glow: 1 }), part(new TorusGeometry(0.035, 0.012, 5, 12), trim, { at: [0, 0, -0.06], metal: 1 }), part(new ConeGeometry(0.03, 0.14, 6), trim, { at: [0, 0, 1.08], rotate: [Math.PI / 2, 0, 0], metal: 1 })],
  /** Três clavas em leque. */
  clubs: ({ cloth, trim, glow }) => [-1, 0, 1].map((i) => part(lathe([[0.02, 0], [0.025, 0.2], [0.075, 0.42], [0.03, 0.56], [0, 0.57]], 9), i ? cloth[2] : trim, { rotate: [Math.PI / 2, 0, i * 0.4], at: [i * 0.03, 0, 0] })).concat(part(new SphereGeometry(0.03, 8, 6), glow, { at: [0, 0, 0.6], glow: 1 })),
  book: ({ cloth, trim, glow }) => [
    part(bevelBox(0.3, 0.05, 0.4, 0.012), cloth[0], { at: [0, 0, 0.16] }), part(bevelBox(0.27, 0.06, 0.37, 0.01), PAPER, { at: [0, 0.03, 0.16] }), part(new BoxGeometry(0.2, 0.01, 0.02), glow, { at: [0, 0.066, 0.2], glow: 1 }),
    part(new BoxGeometry(0.04, 0.07, 0.4), trim, { at: [-0.15, 0.015, 0.16], metal: 1 }),
  ],
  anchor: ({ trim }) => [
    shaft(1.3, 0.05, IRON, -0.35), part(new TorusGeometry(0.1, 0.03, 6, 14), trim, { at: [0, 0, -0.42], rotate: [0, Math.PI / 2, 0], metal: 1 }), part(new CylinderGeometry(0.03, 0.03, 0.5, 7), IRON, { at: [0, 0, 0], metal: 0.9 }),
    part(new TorusGeometry(0.42, 0.055, 7, 20, Math.PI), trim, { at: [0, 0, 0.55], rotate: [Math.PI / 2, Math.PI / 2, 0], metal: 1 }), ...[-1, 1].map((s) => part(new ConeGeometry(0.1, 0.24, 4), trim, { at: [0, s * 0.42, 0.5], rotate: [-Math.PI / 2, 0, 0], metal: 1, flat: true })),
  ],
  /** Ponteiro-lâmina como o de Lucius, mas em brasa. */
  hand: ({ trim, glow }) => [
    shaft(0.5, 0.03, INK, -0.3), part(new TorusGeometry(0.11, 0.025, 6, 18), trim, { at: [0, 0, 0.28], rotate: [0, Math.PI / 2, 0], metal: 1 }),
    part(bevelPrism([[0, 0], [0.13, 0.34], [0.05, 0.6], [0, 1.4], [-0.05, 0.6], [-0.13, 0.34]], 0.035, 0.012), trim, { at: [0.018, 0, 0.38], rotate: [Math.PI / 2, Math.PI / 2, 0], metal: 1 }), part(new BoxGeometry(0.05, 0.02, 1), glow, { at: [0, 0, 0.95], glow: 1 }),
  ],
  baton: ({ trim, glow }) => [shaft(0.7, 0.02, trim, -0.1), part(new SphereGeometry(0.045, 8, 6), glow, { at: [0, 0, 0.62], glow: 1 })],
  broom: () => [shaft(1.5, 0.022, WOOD, -0.7), ...[-2, -1, 0, 1, 2].map((i) => part(new ConeGeometry(0.03, 0.34, 5), 0xc79a5a, { at: [i * 0.03, 0, 0.94], rotate: [-Math.PI / 2, 0, i * 0.12] }))],
  basket: ({ trim }) => [part(lathe([[0.1, 0], [0.16, 0.06], [0.18, 0.16]], 12), 0xb98a55, { at: [0, -0.24, 0.06] }), part(new TorusGeometry(0.15, 0.012, 5, 16, Math.PI), 0xb98a55, { at: [0, -0.09, 0.06] }), ...[0, 2, 4].map((a) => part(new SphereGeometry(0.06, 8, 6), trim, { at: [Math.cos(a) * 0.07, -0.07, 0.06 + Math.sin(a) * 0.07] }))],
} satisfies Record<string, Pieces>;

export type HeadName = keyof typeof HEADS;
export type BackName = keyof typeof BACKS;
export type ToolName = keyof typeof TOOLS;

/** Medidas de um corpo de gente, antes de `size`. */
const LEGS = { drop: 0.04, thigh: 0.42, shin: 0.4, sole: 0.08 };
const STILTS = { drop: 0.04, thigh: 0.78, shin: 0.86, sole: 0.06 };

function build(folk: Folk): CharacterBlueprint {
  const { girth = 1, lower, upper, cloth, skin, trim, glow, shirt } = folk;
  const [dark, mid, light] = cloth;
  const paint: Paint = { cloth, skin, trim, glow, girth, hair: folk.hair ?? dark };
  const legs = lower === 'stilts' ? STILTS : LEGS;
  const w = girth;
  const model = new CharacterBlueprint()
    .bone('hips', null, 0, legs.drop + legs.thigh + legs.shin + legs.sole, 0)
    .bone('spine', 'hips', 0, 0.1, 0)
    .bone('chest', 'spine', 0, 0.24, 0)
    .bone('head', 'chest', 0, 0.4, 0.03)
    .bone('back', 'chest', 0, 0.1, 0)
    .bone('skirt', 'hips', 0, 0.06, 0);
  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1;
    model.bone(`arm${side}`, 'chest', sign * 0.3 * w, 0.22, 0).bone(`fore${side}`, `arm${side}`, 0, -0.33, 0).bone(`held${side}`, `fore${side}`, 0, -0.34, 0.03)
      .bone(`leg${side}`, 'hips', sign * 0.12 * w, -legs.drop, 0).bone(`shin${side}`, `leg${side}`, 0, -legs.thigh, 0).bone(`foot${side}`, `shin${side}`, 0, -legs.shin, 0);
  }

  // Tronco.
  model.add('hips', [part(lathe([[0.14 * w, -0.12], [0.2 * w, -0.03], [0.19 * w, 0.1], [0.15 * w, 0.16]], 14), dark, { scale: [1, 1, 0.8] })]);
  const trunk: BufferGeometry[] = [part(lathe([[0.17 * w, -0.2], [0.21 * w, -0.05], [0.28 * w, 0.14], [0.26 * w, 0.27], [0.12 * w, 0.35]], 16), upper === 'plates' ? IRON : (shirt?.[0] ?? mid), { scale: [1, 1, 0.76], top: upper === 'plates' ? trim : (shirt?.[1] ?? light), ...(upper === 'plates' ? { metal: 0.9 } : {}) })];
  if (upper === 'coat') {
    trunk.push(
      ...[-1, 1].map((side) => part(taperedTube([[side * 0.1 * w, 0.33, 0.12], [side * 0.11 * w, 0.12, 0.215 * w], [side * 0.03 * w, -0.16, 0.18 * w]], () => 0.034, { sides: 5, squash: 0.5 }), light)),
      ...[0.06, -0.04, -0.14].map((y) => part(new SphereGeometry(0.02, 7, 5), trim, { at: [0.04, y, 0.205 * w], metal: 1 })),
      part(lathe([[0.15 * w, 0.3], [0.2 * w, 0.36], [0.19 * w, 0.44]], 14, Math.PI * 0.2, Math.PI * 1.6), dark),
    );
  } else if (upper === 'smock') {
    // Um casaquinho em balão, abotoado até acima.
    trunk.push(
      ...[0.12, 0, -0.12].map((y) => part(new SphereGeometry(0.03, 9, 6), trim, { at: [0, y, 0.215 * w], metal: 0.6 })),
      part(new TorusGeometry(0.205 * w, 0.03, 7, 20), light, { at: [0, 0.235, 0], rotate: [Math.PI / 2, 0, 0], scale: [1, 0.8, 1] }),
    );
  } else if (upper === 'apron') {
    trunk.push(part(bevelPrism([[-0.17 * w, -0.24], [0.17 * w, -0.24], [0.13 * w, 0.2], [-0.13 * w, 0.2]], 0.02, 0.008), light, { at: [0, 0, 0.195 * w] }), part(taperedTube([[-0.12 * w, 0.2, 0.2 * w], [-0.16 * w, 0.34, 0], [-0.1 * w, 0.1, -0.2 * w]], () => 0.018, { sides: 4 }), light), part(taperedTube([[0.12 * w, 0.2, 0.2 * w], [0.16 * w, 0.34, 0], [0.1 * w, 0.1, -0.2 * w]], () => 0.018, { sides: 4 }), light));
  } else if (upper === 'plates') {
    trunk.push(...[-1, 1].map((side) => part(new SphereGeometry(0.17, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55), trim, { at: [side * 0.32 * w, 0.22, 0], rotate: [0, 0, -side * 0.4], metal: 1 })), part(taperedTube([[-0.1, 0.18, 0.21 * w], [0, 0.06, 0.225 * w], [0.12, 0.12, 0.2 * w]], () => 0.014, { sides: 4 }), glow, { glow: 1 }));
  } else if (upper === 'ribs') {
    trunk.push(part(new IcosahedronGeometry(0.1, 0), glow, { at: [0, 0.06, 0.14 * w], glow: 1 }), ...[-0.08, 0.04, 0.16].flatMap((y) => [-1, 1].map((side) => part(taperedTube([[0, y, -0.17 * w], [side * 0.25 * w, y - 0.02, 0], [side * 0.05, y - 0.05, 0.225 * w]], (t) => 0.026 - 0.008 * t, { segments: 8, sides: 5 }), trim))));
  } else {
    trunk.push(part(taperedTube([[-0.2 * w, 0.3, 0.05], [0, 0.04, 0.22 * w], [0.2 * w, 0.3, 0.05]], () => 0.04, { sides: 5, squash: 0.6 }), light), part(new SphereGeometry(0.035, 9, 7), glow, { at: [0, 0.04, 0.235 * w], glow: 0.9 }));
  }
  model.add('chest', trunk);
  model.add('spine', [part(new CylinderGeometry(0.17 * w, 0.18 * w, 0.24, 14), dark, { at: [0, 0.03, 0], scale: [1, 1, 0.78] }), part(new TorusGeometry(0.178 * w, 0.02, 5, 18), trim, { at: [0, -0.04, 0], rotate: [Math.PI / 2, 0, 0], scale: [1, 0.78, 1], metal: 1 })]);
  model.add('chest', [part(new CylinderGeometry(0.07, 0.085, 0.14, 10), skin, { at: [0, 0.37, 0.015] })]);

  // Saia: um manto fechado, ou abas de casaco.
  const floor = legs.thigh + legs.shin + legs.sole + legs.drop;
  if (upper === 'smock') {
    // Curto e rodado: por baixo veem-se as pernas a correr.
    model.add('skirt', [
      part(lathe([[0.36 * w, -0.4], [0.335 * w, -0.28], [0.25 * w, -0.08], [0.19 * w, 0.07]], 20), mid, { scale: [1, 1, 0.92], top: light }),
      part(new TorusGeometry(0.355 * w, 0.024, 6, 26), trim, { at: [0, -0.385, 0], rotate: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] }),
    ]);
  } else if (lower === 'robe') {
    model.add('skirt', [
      part(lathe([[0.42 * w, -floor + 0.03], [0.36 * w, -floor * 0.7], [0.26 * w, -floor * 0.3], [0.2 * w, 0.06]], 20), mid, { scale: [1, 1, 0.92], top: light }),
      part(new TorusGeometry(0.415 * w, 0.018, 5, 26), trim, { at: [0, -floor + 0.06, 0], rotate: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1], metal: 0.8 }),
    ]);
  } else {
    model.add('skirt', Array.from({ length: 6 }, (_, i) => {
      const a = Math.PI * (0.22 + (i / 5) * 1.56) + Math.PI / 2;
      const [x, z] = [Math.cos(a) * 0.19 * w, Math.sin(a) * 0.16 * w];
      const hang = upper === 'coat' ? 0.62 : 0.34;
      return part(taperedTube([[x, 0, z], [x * 1.35, -hang * 0.55, z * 1.45], [x * 1.55, -hang - (i % 2) * 0.06, z * 1.75]], (t) => 0.1 * w * (1 - t ** 3 * 0.45), { segments: 6, sides: 6, squash: 0.28 }), i % 2 ? mid : dark, { top: light });
    }));
  }

  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1;
    const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.25) / 0.14, 0, 1) };
    const sleeve = shirt?.[0] ?? (upper === 'apron' ? skin : mid);
    const thick = 0.7 + 0.3 * w;
    model.add(`arm${side}`, [
      part(new SphereGeometry(0.108 * thick, 12, 9), sleeve, { at: [sign * -0.012, 0.0, 0], scale: [1, 1.02, 1], top: shirt?.[1] ?? (upper === 'apron' ? skin : light) }),
      ...(shirt ? [part(new TorusGeometry(0.083 * thick, 0.026, 7, 16), shirt[1], { at: [0, -0.31, 0], rotate: [Math.PI / 2, 0, 0] })] : []),
      part(taperedTube([[0, 0, 0], [sign * 0.01, -0.16, 0], [0, -0.33, 0], [0, -0.52, 0]], (t) => (0.09 - 0.02 * t) * thick, { segments: 10, sides: 9 }), sleeve),
    ], elbow);
    model.add(`fore${side}`, [
      part(lathe([[0.085 * w, -0.25], [lower === 'robe' ? 0.125 : 0.08 * w, -0.22], [0.075 * w, 0]], 12), shirt ? skin : upper === 'apron' ? WOOD : dark, { top: shirt ? skin : mid }),
      part(new SphereGeometry(0.072 * (0.6 + 0.4 * w), 10, 8), skin, { at: [0, -0.33, 0.015], scale: [0.85, 1.1, 1.05] }),
    ]);
    const tool = side === 'R' ? folk.right : folk.left;
    if (tool) model.add(`held${side}`, TOOLS[tool](paint));
    const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - legs.thigh + 0.07) / 0.13, 0, 1) };
    if (lower === 'stilts') {
      model.add(`leg${side}`, [part(taperedTube([[0, 0.04, 0], [0, -0.3, 0.01], [0, -0.78, 0], [0, -0.92, 0]], (t) => 0.1 - 0.045 * t, { segments: 10, sides: 8 }), sign > 0 ? mid : light)], knee);
      model.add(`shin${side}`, [part(new CylinderGeometry(0.045, 0.032, 0.86, 8), WOOD, { at: [0, -0.43, 0] }), ...[0, -0.3, -0.6].map((y) => part(new TorusGeometry(0.05, 0.014, 5, 12), trim, { at: [0, y, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }))]);
      model.add(`foot${side}`, [part(new CylinderGeometry(0.05, 0.075, 0.07, 9), IRON, { at: [0, -0.02, 0] })]);
      continue;
    }
    model.add(`leg${side}`, [part(taperedTube([[0, 0.04, 0], [0, -0.18, 0.01], [0, -0.42, 0], [0, -0.58, 0]], (t) => (0.115 - 0.035 * t) * (0.7 + 0.3 * w), { segments: 10, sides: 9 }), dark)], knee);
    model.add(`shin${side}`, [part(lathe([[0.085, -0.4], [0.088, -0.3], [0.108, -0.1], [0.098, 0]], 12), upper === 'plates' ? IRON : WOOD, { scale: [0.8 + 0.2 * w, 1, 0.8 + 0.2 * w] })]);
    model.add(`foot${side}`, [part(new SphereGeometry(0.09, 12, 8), upper === 'plates' ? IRON : WOOD, { at: [0, -0.02, 0.06], scale: [1.05, 0.68, 1.75] })]);
  }
  model.add('head', HEADS[folk.head](paint));
  if (folk.back) model.add('back', BACKS[folk.back](paint));
  return model;
}

const blueprints = new Map<Folk, CharacterBlueprint>();

/** Que gesto pede cada golpe. O nome do golpe começa por um destes. */
type Gesture = 'swing' | 'smash' | 'throw' | 'cast' | 'rush' | 'burst' | 'leap';
const gestureOf = (id = ''): Gesture => (['swing', 'smash', 'throw', 'cast', 'rush', 'burst', 'leap'] as const).find((name) => id.startsWith(name)) ?? 'swing';

const HELD_R = ['hips', 'spine', 'chest', 'armR', 'foreR'];
const HELD_L = ['hips', 'spine', 'chest', 'armL', 'foreL'];

/** Anima qualquer `Folk`. Os gestos são os mesmos; o peso, o tamanho e a ferramenta fazem o resto. */
export class FolkRig extends HumanoidRig {
  readonly #folk: Folk;
  readonly #pace: number;

  constructor(folk: Folk) {
    if (!blueprints.has(folk)) blueprints.set(folk, build(folk));
    const legs = folk.lower === 'stilts' ? STILTS : LEGS;
    super(blueprints.get(folk)!, { outline: 0.013, silhouette: 0xff9a66 }, folk.size, legs);
    this.#folk = folk;
    this.#pace = { heavy: 6.6, quick: 13, calm: 8.4 }[folk.gait ?? 'calm'] / Math.sqrt(folk.lower === 'stilts' ? 2.2 : 1);
  }

  protected animate(pose: CharacterPose, dt: number): number {
    const { speed, action, progress } = pose;
    const { gait = 'calm', lower } = this.#folk;
    this.stride += dt * this.#pace * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const settle = Math.sin(this.time * (gait === 'heavy' ? 1.3 : 1.9));
    const { uHeat } = this.model.material.toon;
    uHeat.value = action === 'windup' || action === 'turning' ? 1 + progress * 0.9 : 0.85 + 0.15 * settle;

    const gesture = gestureOf(pose.attackId);
    const robed = lower === 'robe' ? 0.45 : 1;
    const legs = (left: number, leftBend: number, right: number, rightBend: number, rate = 24) => {
      this.limb('leg', 'L', [[left * robed, 0.07, 0.05], leftBend * robed], rate, dt);
      this.limb('leg', 'R', [[right * robed, -0.07, -0.05], rightBend * robed], rate, dt);
    };
    const arm = (side: 'L' | 'R', x: number, y: number, z: number, bend: number, rate = 18) => this.limb('arm', side, [[x, y, side === 'L' ? z : -z], bend], rate, dt);
    const body = (hips: Triple, chest: Triple, rate = 18) => {
      this.turn('hips', hips, rate, dt);
      this.turn('chest', chest, rate, dt);
    };
    let [right, left, rate] = [0.55, 0.5, 14];
    let lift = 0;

    if (action === 'windup' || action === 'turning') {
      const t = smoothstep(progress * 1.5);
      const shake = Math.sin(this.time * 44) * 0.03 * smoothstep(progress * 2 - 0.8);
      if (action === 'turning' || gesture === 'cast') {
        // Braços ao alto, a puxar o tempo para si.
        body([-0.1 * t, 0, 0], [-0.28 * t, shake, 0]);
        arm('R', -2.5 * t, 0, 0.45 * t, -0.35);
        arm('L', -2.5 * t, 0, 0.45 * t, -0.35);
        legs(-0.15 * t, 0.2, 0.15 * t, 0.1);
        [right, left] = [-1.15, -1.15];
        lift = 0.1 * t * (lower === 'robe' ? 1.6 : 0.6);
      } else if (gesture === 'smash') {
        body([-0.12 * t, 0, 0], [-0.42 * t, 0.12 * t, shake]);
        arm('R', -2.95 * t, 0, 0.12, -0.5 * t);
        arm('L', -2.8 * t, 0, -0.2 * t, -0.6 * t);
        legs(-0.5 * t, 0.3 * t, 0.4 * t, 0.3 * t);
        right = -2.4;
      } else if (gesture === 'throw') {
        body([0, -0.35 * t, 0], [0.05, -0.7 * t, shake]);
        arm('R', -1.9 * t, 0, 0.7 * t, -1.3 * t);
        arm('L', -1.45 * t, 0, 0.1, -0.15);
        legs(-0.5 * t, 0.35 * t, 0.4 * t, 0.2 * t);
        right = -1.2;
      } else if (gesture === 'rush' || gesture === 'leap' || gesture === 'burst') {
        body([0.55 * t, shake, 0], [0.22 * t, 0, shake]);
        arm('R', 0.9 * t, 0, 0.4, -0.7);
        arm('L', 0.9 * t, 0, 0.4, -0.7);
        legs(-1.15 * t, 1.5 * t, -0.5 * t, 1.4 * t);
        if (gesture === 'burst') lift = Math.abs(Math.sin(this.time * 30)) * 0.05 * t;
        right = 0.2;
      } else {
        // Golpe largo: roda o corpo todo para trás.
        body([0, -0.5 * t, 0], [-0.08 * t, -0.95 * t, shake]);
        arm('R', -1.5 * t, -0.3 * t, 0.95 * t, -0.5);
        arm('L', -1.1 * t, 0.4 * t, 0.2, -0.8);
        legs(-0.5 * t, 0.4 * t, 0.42 * t, 0.35 * t);
        right = -0.2;
      }
      rate = 20;
    } else if (action === 'strike') {
      if (gesture === 'cast') {
        body([0, 0, 0], [-0.2, 0, 0], 26);
        arm('R', -2.2, 0, 0.8, -0.2, 26);
        arm('L', -2.2, 0, 0.8, -0.2, 26);
        legs(-0.1, 0.15, 0.1, 0.1);
        [right, left] = [-1.15, -1.15];
        lift = lower === 'robe' ? 0.16 : 0;
      } else {
        body([0.5, 0, 0], [0.08, 0.35, 0], 40);
        arm('R', -1.75, 0, 0, -0.08, 44);
        arm('L', 0.8, 0, 0.35, -0.5, 30);
        legs(0.7, 0.7, -1.2, 0.5, 38);
        right = 0;
      }
      rate = 44;
    } else if (action === 'recover') {
      const hold = 1 - smoothstep((progress - 0.4) / 0.6);
      if (gesture === 'smash') {
        body([0.5 * hold, 0, 0], [0.55 * hold, 0, 0], 40);
        arm('R', -0.95 * hold, 0, 0.1, -0.2, 44);
        arm('L', -0.85 * hold, 0, 0, -0.35, 44);
        legs(-0.85 * hold, 0.9 * hold, 0.45 * hold, 0.6 * hold);
        right = 0.1 * hold + 0.5 * (1 - hold);
      } else if (gesture === 'throw' || gesture === 'cast') {
        body([0.12 * hold, 0.3 * hold, 0], [0.12 * hold, 0.45 * hold, 0], 32);
        arm('R', -1.6 * hold, 0, 0.05, -0.1, 40);
        arm('L', 0.4 * hold, 0, 0.3, -0.4);
        legs(0.25 * hold, 0.2, -0.45 * hold, 0.3 * hold);
        right = 0.1;
      } else {
        body([0.18 * hold, 0.45 * hold, 0], [0.14 * hold, 1.15 * hold, 0], 40);
        arm('R', -1.2 * hold - 0.2, 0.5 * hold, -0.55 * hold, -0.25, 44);
        arm('L', 0.35 * hold, 0, 0.4, -0.4);
        legs(0.4 * hold, 0.3 * hold, -0.6 * hold, 0.5 * hold);
        right = 0.1 * hold + 0.5 * (1 - hold);
      }
      rate = 36;
    } else if (action === 'stunned') {
      body([0.22, 0, Math.sin(this.time * 5) * 0.09], [0.34, 0, 0], 13);
      arm('R', -0.3, 0, 0.2, -0.25, 12);
      arm('L', -0.35, 0, 0.2, -0.3, 12);
      legs(-0.45, 0.6, -0.2, 0.15);
      right = left = 0.9;
    } else if (action === 'kneel') {
      body([0.16, 0, 0], [0.26 + 0.03 * settle, 0, 0], 8);
      arm('R', -0.5, 0, 0.12, -0.5, 8);
      arm('L', -0.62, 0, 0.1, -0.7, 8);
      this.limb('leg', 'L', [[-1.45, 0.08, 0.06], 1.5], 8, dt);
      this.limb('leg', 'R', [[-0.05, 0, -0.06], 1.6], 8, dt);
      right = left = 1.1;
    } else if (action === 'offer') {
      body([0.02, 0, 0], [0.1 + 0.03 * settle, 0, 0], 8);
      arm('R', -0.2, 0, 0.14, -0.35, 8);
      arm('L', -1.15, -0.1, 0.02, -0.35, 8);
      legs(-0.08, 0.08, 0.06, 0.05);
      left = 0;
    } else {
      const idle = 1 - speed;
      const heavy = gait === 'heavy' ? 1 : 0;
      body([(0.1 + 0.08 * heavy) * speed, swing * 0.12, swing * 0.05 * heavy], [0.03 * settle, -swing * 0.2, -swing * 0.06 * heavy], 14);
      arm('R', -0.22 + swing * 0.45 - 0.35 * idle * (this.#folk.right ? 1 : 0), 0, 0.16, -0.45 - 0.2 * speed, 14);
      if (pose.hand) arm('R', -0.1 + swing * 0.1, 0, 1.75, -0.05, 14);
      arm('L', -0.15 - swing * 0.5 - 0.3 * idle * (this.#folk.left ? 1 : 0), 0, 0.16, -0.4 - 0.25 * speed, 14);
      const reach = gait === 'quick' ? 0.95 : 0.7;
      legs(-swing * reach - 0.06 * idle, (0.12 + Math.max(0, step)) * speed + 0.06 * idle, swing * reach + 0.06 * idle, (0.12 + Math.max(0, -step)) * speed + 0.06 * idle);
      lift = (Math.abs(step) * (gait === 'quick' ? 0.09 : 0.045) - 0.01) * speed;
    }
    // Uma lanterna ou um cesto pendem sempre a direito; o resto aponta para onde o golpe manda.
    const hangs = (tool?: ToolName) => tool === 'lantern' || tool === 'basket';
    if (this.#folk.right) this.aimHeld('heldR', hangs(this.#folk.right) ? 0.1 * swing : right, HELD_R, rate, dt);
    if (this.#folk.left) this.aimHeld('heldL', hangs(this.#folk.left) ? 0.1 * swing : left, HELD_L, rate, dt);
    this.turn('head', [action === 'stunned' ? 0.4 : settle * 0.03 - this.bone('chest').rotation.x * 0.5, -this.bone('chest').rotation.y * 0.7, 0], 16, dt);
    this.turn('skirt', [lower === 'robe' ? 0.1 * speed : 0.18 * speed - this.bone('hips').rotation.x * 0.6, 0, swing * 0.05], 9, dt);
    if (this.#folk.back === 'pages') this.bone('back').rotation.y += dt * (action === 'windup' ? 5 : 0.9);
    else this.turn('back', [0.12 * speed + 0.03 * settle, 0, 0], 7, dt);
    return lift;
  }
}
