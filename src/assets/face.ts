import { type BufferGeometry, SphereGeometry } from 'three';
import { lerp } from '../core/math.ts';
import { ellipse, faceDecal, part, type PartOptions, type Skull, strand, stroke, type Triple } from './geometry.ts';
import { blendOf, Bust, FACE } from './sculpt.ts';

/** As cabeças já esculpidas, por suavidade. */
const busts = new Map<number, Bust>();
export const bustOf = (soft: number): Bust => busts.get(soft) ?? busts.set(soft, new Bust(soft)).get(soft)!;

/** O crânio de Lucius: homem feito. */
export const HEAD: Skull = bustOf(0);
/** Quanto a cabeça encolhe ao pousar nos ombros: esculpe-se grande e fica à medida de um corpo de homem. */
export const HEAD_SIZE = 0.79;

/** Cor clara e escura de cada íris. */
export type Iris = readonly [light: number, dark: number];
export const BLUE: Iris = [0x57b4ff, 0x1f49a8];
export const GOLD: Iris = [0xffd23a, 0xb0721a];

/** Os traços são formas coladas ao crânio, nítidas a qualquer distância. */
export const feature = (geometry: BufferGeometry, color: number, options: PartOptions = {}): BufferGeometry => part(geometry, color, { face: true, line: 0, ...options });

export function ear(side: 1 | -1, skin: number): BufferGeometry[] {
  const deep = blendOf(skin, 0x8a3a3a, 0.45);
  return [
    part(new SphereGeometry(0.034, 12, 9), skin, { at: [side * 0.153, 0.196, -0.016], scale: [0.42, 1.12, 0.78], rotate: [-0.14, side * 0.3, side * -0.12], face: 0.4 }),
    part(new SphereGeometry(0.021, 9, 7), deep, { at: [side * 0.164, 0.2, -0.009], scale: [0.4, 1.12, 0.74], rotate: [-0.14, side * 0.3, 0], line: 0, face: 0.4 }),
  ];
}

type Points = readonly (readonly [number, number])[];

/** `wide` abre o olho: 1 é o de um adulto. `soft` arredonda-o. */
export function eye(side: 1 | -1, [iris, irisDark]: Iris, wide = 1, soft = 0): BufferGeometry[] {
  const skull = bustOf(soft);
  const [x, y] = [FACE.eye[0] * side, FACE.eye[1]];
  const [rx, ry] = [lerp(0.0335, 0.0365, soft) * wide, lerp(0.0198, 0.027, soft) * wide];
  const draw = (points: Points, lift: number, color: number, options: PartOptions = {}) => feature(faceDecal(points, skull, lift, 0.012), color, options);
  /** Pontos em medidas do olho: 1 é o canto. Do lado de dentro para o de fora. */
  const place = (points: Points): Points => points.map(([a, b]) => [x + a * rx * side, y + b * ry] as const);
  const almond = Array.from({ length: 28 }, (_, i): [number, number] => {
    const a = (i / 28) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [c, (s > 0 ? 1 : 0.86) * Math.sign(s) * Math.abs(s) ** 0.9 + 0.13 * c];
  });
  const r = ry * lerp(0.98, 0.94, soft);
  const at = (dx: number, dy: number, size: number, lift: number, color: number, options: PartOptions = {}, count = 18) =>
    draw(ellipse(x - 0.0015 * side + dx * r, y + 0.0008 + dy * r, size * r * 0.94, size * r, count), lift, color, options);
  const ink = 0x2a1820;
  return [
    draw(place(almond), 0.0022, 0xf6f1ea, { top: 0x9d8fa6 }),
    at(0, 0, 1, 0.0034, blendOf(irisDark, 0x120a1a, 0.6)),
    at(0, 0, 0.84, 0.0044, blendOf(iris, 0xffffff, 0.22), { top: irisDark, glow: 0.12 }),
    at(0, -0.4, 0.42, 0.0052, blendOf(iris, 0xffffff, 0.4), { glow: 0.38 }, 12),
    at(0, 0.02, 0.4, 0.0058, 0x0f0a16, {}, 12),
    at(-0.36, 0.4, 0.25, 0.0068, 0xffffff, { glow: 0.42 }, 10),
    // Pálpebra de cima carregada, a de baixo só uma sombra, e a prega.
    draw(stroke(place([[-1.1, -0.28], [-0.62, 0.62], [0.05, 1.04], [0.66, 0.86], [1.16, 0.12]]), [0.0022, 0.0058, 0.0068, 0.0068, 0.0012].map((t) => t * wide), 18), 0.0078, ink),
    draw(stroke(place([[-0.7, -0.72], [0, -0.98], [0.66, -0.72], [1.08, -0.08]]), [0.0004, 0.0022, 0.003, 0.001].map((t) => t * wide), 12), 0.006, 0x7a4038),
    draw(stroke(place([[-0.9, 0.95], [0, 1.62], [0.8, 1.4], [1.25, 0.72]]), [0.0004, 0.0026, 0.003, 0.0004], 12), 0.003, 0x8a4a40),
  ];
}

/** Uma sobrancelha: grossa junto ao nariz, a acabar em ponta. */
export const browLine = (side: 1 | -1, soft = 0): [number, number][] =>
  stroke([[(0.02 + 0.004 * soft) * side, FACE.brow + lerp(-0.007, 0.0045, soft)], [0.046 * side, FACE.brow + lerp(0.0025, 0.0105, soft)], [0.078 * side, FACE.brow + lerp(0.01, 0.012, soft)], [0.108 * side, FACE.brow - 0.0035]], [0.0095, 0.0135, 0.0112, 0.0012].map((t) => t * lerp(1, 0.72, soft)), 14);

export const mouthLine = (bend: number, width = 0.036): [number, number][] =>
  stroke([[-width, FACE.mouth + bend], [-width * 0.42, FACE.mouth - 0.0012], [width * 0.42, FACE.mouth - 0.0012], [width, FACE.mouth + bend * 1.25]], [0.0008, 0.0036, 0.0036, 0.0008], 14);

/** Uma madeixa: larga a meio, em ponta no fim, mais escura na raiz e com um brilho a atravessá-la. */
export const lock = (points: Triple[], width: number, color: number, options: Parameters<typeof strand>[2] = {}): BufferGeometry =>
  part(strand(points, (t) => width * 1.18 * (0.5 + 0.5 * Math.sin(Math.min(1, t * 1.9 + 0.1) * Math.PI * 0.55)) * (1 - t ** 2.3), options), color, {
    along: [blendOf(color, 0x6a2a1a, 0.46), blendOf(color, 0x7a3a2a, 0.16), blendOf(color, 0xffffff, 0.34), color, blendOf(color, 0x8a4a3a, 0.16), blendOf(color, 0xffffff, 0.16)],
    line: 0.72,
  });

interface Portrait {
  skin: number;
  brow: number;
  left: Iris;
  right: Iris;
  wide?: number;
  /** 0 é um rosto talhado, 1 o de uma criança. */
  soft?: number;
  /** Bochechas. */
  blush?: number;
  hair: BufferGeometry[];
}

/** O que não mexe numa cara: cabeça esculpida e orelhas. */
export const bareFace = (skin: number, soft = 0, detail: 'fine' | 'plain' = 'fine'): BufferGeometry[] => [bustOf(soft).build(skin, detail), ...([1, -1] as const).flatMap((side) => ear(side, skin))];

/** Uma cara inteira que não muda de expressão, já com cabelo. `size` é em relação à de Lucius. */
export function portrait({ skin, brow, left, right, wide = 1, soft = wide > 1.05 ? 1 : 0.45, blush, hair }: Portrait, size: number, at: Triple): BufferGeometry[] {
  const skull = bustOf(soft);
  const pieces = [
    ...bareFace(skin, soft, 'plain'),
    feature(faceDecal(mouthLine(0.0055), skull, 0.002), 0x5a1f26),
    ...([1, -1] as const).flatMap((side) => [
      ...eye(side, side > 0 ? left : right, wide, soft),
      feature(faceDecal(browLine(side, soft).map(([x, y]) => [x, y + (wide - 1) * 0.05] as const), skull, 0.004), brow),
      ...(blush === undefined ? [] : [feature(faceDecal(ellipse(0.09 * side, -0.056, 0.022, 0.011), skull, 0.002), blendOf(skin, blush, 0.5))]),
    ]),
    ...hair,
  ];
  for (const piece of pieces) piece.scale(size, size, size).translate(...at);
  return pieces;
}

