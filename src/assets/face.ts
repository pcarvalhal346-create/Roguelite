import { type BufferGeometry, SphereGeometry } from 'three';
import { ellipse, faceDecal, part, type PartOptions, taperedTube, type Triple } from './geometry.ts';

/** O crânio de Lucius. Quem é da família tem a mesma cara, noutro tamanho. */
export const HEAD: { centre: Triple; radii: Triple } = { centre: [0, 0.2, 0.005], radii: [0.166, 0.2, 0.178] };
/** Cor clara e escura de cada íris. */
export type Iris = readonly [light: number, dark: number];
export const BLUE: Iris = [0x67b8ff, 0x2a4fb0];
export const GOLD: Iris = [0xffc857, 0xa8661c];

/** Os traços são formas coladas ao crânio, nítidas a qualquer distância. */
export const feature = (geometry: BufferGeometry, color: number, options: PartOptions = {}): BufferGeometry => part(geometry, color, { face: true, ...options });

/** `wide` abre o olho: 1 é o de um adulto. */
export function eye(side: 1 | -1, [iris, irisDark]: Iris, wide = 1): BufferGeometry[] {
  const x = 0.069 * side;
  const y = -0.022;
  const oval = (dx: number, dy: number, rx: number, ry: number, lift: number, count?: number) => faceDecal(ellipse(x + dx, y + dy, rx * wide, ry * wide, count), HEAD, lift);
  const lash = ([[-0.044, 0.026], [-0.012, 0.047], [0.036, 0.036], [0.052, 0.014], [0.036, 0.027], [-0.012, 0.036]] as const).map(([a, b]) => [x + a * side * wide, y + b * wide] as const);
  return [
    feature(oval(0, 0, 0.036, 0.04, 0.003), 0xffffff),
    feature(oval(-0.003 * side, -0.002, 0.024, 0.036, 0.005), irisDark),
    feature(oval(-0.003 * side, -0.011, 0.019, 0.022, 0.007), iris, { glow: 0.35 }),
    feature(oval(-0.003 * side, -0.002, 0.009, 0.015, 0.009), 0x1b1533),
    feature(oval(0.007, 0.015, 0.0075, 0.009, 0.011, 10), 0xffffff, { glow: 0.3 }),
    feature(faceDecal(lash, HEAD, 0.01), 0x4a2e2c),
  ];
}

/** Uma madeixa: engrossa a meio e acaba em ponta. */
export const lock = (points: Triple[], width: number, color: number): BufferGeometry =>
  part(taperedTube(points, (t) => width * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.5 + 0.18) * Math.PI * 0.62)) * (1 - t ** 2.6), { segments: 10, sides: 8, squash: 0.62 }), color);

const sphere = (across: number, down: number) => new SphereGeometry(1, across, down);

interface Portrait {
  skin: number;
  brow: number;
  left: Iris;
  right: Iris;
  wide?: number;
  /** Bochechas. */
  blush?: number;
  hair: BufferGeometry[];
}

/** Uma cara inteira que não muda de expressão, já com cabelo. `size` é em relação à de Lucius. */
export function portrait({ skin, brow, left, right, wide = 1, blush, hair }: Portrait, size: number, at: Triple): BufferGeometry[] {
  const pieces = [
    part(sphere(26, 20), skin, { face: true, at: HEAD.centre, scale: HEAD.radii }),
    // O queixo de uma cara nova quase não se nota.
    part(sphere(14, 10), skin, { face: true, at: [0, 0.075, 0.062], scale: [0.09 * wide, 0.066, 0.09] }),
    ...[-1, 1].map((side) => part(sphere(10, 8), skin, { at: [side * 0.166, 0.17, -0.01], scale: [0.017, 0.039, 0.029] })),
    feature(faceDecal([[-0.004, -0.062], [0.013, -0.06], [0.004, -0.044]], HEAD, 0.004), brow),
    feature(faceDecal([[-0.036, -0.094], [0, -0.108], [0.036, -0.094], [0, -0.121]], HEAD, 0.006), 0x9c4a42),
    ...([1, -1] as const).flatMap((side) => {
      const [x, y] = [0.069 * side, -0.022 + (wide - 1) * 0.05];
      return [
        ...eye(side, side > 0 ? left : right, wide),
        feature(faceDecal([[x - 0.036 * side, y + 0.079], [x + 0.008 * side, y + 0.094], [x + 0.046 * side, y + 0.076], [x + 0.008 * side, y + 0.084]], HEAD, 0.008), brow),
        ...(blush === undefined ? [] : [feature(faceDecal(ellipse(x + 0.022 * side, -0.075, 0.024, 0.013), HEAD, 0.004), blush)]),
      ];
    }),
    ...hair,
  ];
  for (const piece of pieces) piece.scale(size, size, size).translate(...at);
  return pieces;
}
