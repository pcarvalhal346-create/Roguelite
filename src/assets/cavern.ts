import { SphereGeometry } from 'three';
import { merge, part, taperedTube, turned, type Triple, withOutlineNormals } from './geometry.ts';
import { PALETTE } from './palette.ts';
import type { Plant } from './plants.ts';

type Random = () => number;

/** O que nasce numa caverna em vez de árvores. */
export type CaveKind = 'spire' | 'crystal' | 'fungus' | 'root';

export interface CaveTones {
  rock: number;
  rockTop: number;
  /** Cristal, cogumelo ou gelo: o que tem luz própria. */
  gem: number;
  gemTop: number;
}

const TURN = Math.PI * 2;

/** Um cone de pedra que cresceu gota a gota, com anéis e um bico rombo. */
function spire(at: Triple, radius: number, height: number, { rock, rockTop }: CaveTones, random: Random) {
  const lean: Triple = [(random() - 0.5) * 0.12, random() * TURN, (random() - 0.5) * 0.12];
  const wave = (k: number) => 0.86 + 0.28 * Math.abs(Math.sin(k * 2.3 + at[0] * 3));
  const profile = [[1.25, -0.12], [1, 0.1], [0.74, 0.32], [0.62, 0.36], [0.44, 0.62], [0.35, 0.65], [0.2, 0.88], [0.06, 1]] as const;
  return part(turned(profile.map(([r, y], k) => (angle: number) => [r * radius * wave(angle + k), y * height] as const), 7), rock, { at, rotate: lean, top: rockTop, flat: true });
}

/** Estalactites em molho, com a ponta para baixo. A origem é onde pegam ao teto. */
export function stalactiteGeometry(tones: CaveTones, random: Random) {
  const down = { ...tones, rock: tones.rock, rockTop: tones.rock };
  return merge([spire([0, 0, 0], 0.5, 2.2, down, random), spire([0.62, 0, 0.2], 0.3, 1.3, down, random), spire([-0.4, 0, 0.46], 0.26, 1, down, random), spire([-0.2, 0, -0.6], 0.32, 1.6, down, random)]).rotateX(Math.PI);
}

/** Um prisma de seis faces, inclinado para fora do molho. */
function shard(angle: number, tilt: number, radius: number, height: number, { gem, gemTop }: CaveTones, glow: number) {
  const profile = [[0.72, -0.2], [1, height * 0.62], [0.55, height * 0.88], [0.02, height]] as const;
  return part(turned(profile.map(([r, y]) => () => [r * radius, y] as const), 6), gem, {
    at: [Math.cos(angle) * radius * 1.5, 0, Math.sin(angle) * radius * 1.5], rotate: [Math.sin(angle) * tilt, angle * 2, -Math.cos(angle) * tilt], top: gemTop, flat: true, glow,
  });
}

const BUILD: Record<CaveKind, (tones: CaveTones, random: Random) => ReturnType<typeof part>[]> = {
  spire: (tones, random) => [
    spire([0, 0, 0], 0.62, 2.1 + random() * 1.1, tones, random),
    ...Array.from({ length: 3 }, (_, i) => {
      const a = (i / 3) * TURN + random();
      return spire([Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72], 0.26 + random() * 0.18, 0.6 + random() * 0.9, tones, random);
    }),
  ],
  crystal: (tones, random) => [
    shard(0, 0.05, 0.24, 1.7 + random() * 0.6, tones, 0.42),
    ...Array.from({ length: 5 }, (_, i) => shard((i / 5) * TURN + random() * 0.6, 0.34 + random() * 0.4, 0.12 + random() * 0.09, 0.7 + random() * 0.75, tones, 0.36)),
    spire([0.1, -0.05, 0.05], 0.5, 0.34, tones, random),
  ],
  fungus: (tones, random) =>
    [[0, 0, 1.7, 0.95], [0.72, 0.3, 0.95, 0.52], [-0.5, 0.5, 0.62, 0.36]].flatMap(([x, z, height, cap]) => {
      const lean = (random() - 0.5) * 0.3;
      const [r, h] = [cap!, height!];
      return [
        part(taperedTube([[x!, -0.05, z!], [x! + lean * 0.4, h * 0.5, z!], [x! + lean, h, z!]], (t) => r * (0.24 - 0.08 * t), { segments: 5, sides: 7 }), 0xb9b3cc, { top: 0xf2ecff, glow: 0.06 }),
        part(turned([[0.18, -0.05], [0.96, -0.03], [1, 0.06], [0.8, 0.4], [0.4, 0.6], [0.02, 0.66]].map(([a, y]) => () => [a! * r, y! * r] as const), 13), tones.gem, { at: [x! + lean, h, z!], top: tones.gemTop, glow: 0.36 }),
        ...Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * TURN + x!;
          return part(new SphereGeometry(r * 0.085, 6, 4), PALETTE.goldBright, { at: [x! + lean + Math.cos(a) * r * 0.64, h + r * 0.47, z! + Math.sin(a) * r * 0.64], glow: 0.8 });
        }),
      ];
    }),
  /** Raízes do moinho, que vieram do teto procurar água. */
  root: (_, random) =>
    Array.from({ length: 4 }, (__, i) => {
      const a = (i / 4) * TURN + random();
      const [x, z] = [Math.cos(a), Math.sin(a)];
      const high = 3 + random() * 1.5;
      return part(taperedTube([[x * 1.1, -0.1, z * 1.1], [x * 0.75, 0.35, z * 0.75], [x * 0.3, high * 0.42, z * 0.24], [x * 0.16, high * 0.75, -z * 0.12], [-x * 0.4, high, z * 0.3]], (t) => 0.2 - 0.07 * t + 0.03 * Math.sin(t * 17), { segments: 14, sides: 6 }), PALETTE.bark, { top: PALETTE.barkLight });
    }),
};

export function cavePlant(kind: CaveKind, tones: CaveTones, random: Random, small = false): Plant {
  const pieces = BUILD[small && kind === 'root' ? 'spire' : kind](tones, random);
  const full = merge(pieces);
  if (small) full.scale(0.5, 0.42, 0.5);
  return { solid: withOutlineNormals(full), full };
}

/** Lanterna pendurada numa estaca. É o que se leva para onde não há ruas. */
export function lanternGeometry(random: Random) {
  const wood = { top: PALETTE.barkLight };
  const lean = (random() - 0.5) * 0.12;
  const [x, y] = [0.52, 1.62];
  return merge([
    part(taperedTube([[0, -0.1, 0], [lean, 1.1, 0.03], [lean * 1.4, 2.15, 0]], (t) => 0.075 - 0.02 * t, { segments: 5, sides: 6 }), PALETTE.timber, wood),
    part(taperedTube([[lean * 1.3, 1.9, 0], [0.3, 2.06, 0], [x, 2.02, 0]], (t) => 0.045 - 0.012 * t, { segments: 5, sides: 5 }), PALETTE.timber, wood),
    part(taperedTube([[x, 2.02, 0], [x, y + 0.24, 0]], () => 0.014, { segments: 1, sides: 4 }), PALETTE.iron, { metal: 0.5 }),
    part(turned([[0.03, 0.26], [0.15, 0.2], [0.17, 0.16]].map(([r, h]) => () => [r!, h!] as const).reverse(), 6), PALETTE.iron, { at: [x, y, 0], metal: 0.5 }),
    part(turned([[0.1, -0.16], [0.15, 0], [0.11, 0.16]].map(([r, h]) => () => [r!, h!] as const), 6), 0xffc163, { at: [x, y, 0], glow: 1, top: 0xffeab0 }),
    part(turned([[0.15, -0.2], [0.16, -0.15]].map(([r, h]) => () => [r!, h!] as const), 6), PALETTE.iron, { at: [x, y, 0], metal: 0.5 }),
    ...Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * TURN + random();
      return part(turned([[1, -0.4], [0.9, 0.3], [0.3, 0.6]].map(([r, h]) => () => [r! * 0.15, h! * 0.2] as const), 5), PALETTE.stoneDark, { at: [Math.cos(a) * 0.17, 0.02, Math.sin(a) * 0.17], rotate: [0, a, 0], top: PALETTE.stone[1], flat: true });
    }),
  ]);
}
/** Onde está a chama da lanterna, em relação à estaca. */
export const LANTERN_FLAME = { x: 0.52, y: 1.62 };
