import type { BufferGeometry } from 'three';
import { bevelPrism, part } from './geometry.ts';

/** As dobras de um pássaro de papel, a olhar para +z. */
export const birdPieces = (paper = 0xfff4dc, fold = 0xe2cfae): BufferGeometry[] => [
  part(bevelPrism([[-0.34, 0], [0.1, 0.12], [0.44, 0.05], [0.1, -0.1]], 0.1, 0.02), paper, { rotate: [0, -Math.PI / 2, 0], at: [0.05, 0, 0], glow: 0.22 }),
  ...[-1, 1].map((side) => part(bevelPrism([[0, -0.16], [0, 0.14], [0.62, 0.3], [0.5, 0.02]], 0.012, 0.003), side > 0 ? paper : fold, { rotate: [-Math.PI / 2, side > 0 ? 0.42 : Math.PI - 0.42, 0], at: [0, 0.05, 0], glow: 0.22 })),
  part(bevelPrism([[0, 0], [0.2, 0.26], [0.26, 0.2], [0.1, -0.04]], 0.04, 0.008), fold, { rotate: [0, -Math.PI / 2, 0], at: [0.02, 0.04, 0.24] }),
  part(bevelPrism([[0, 0], [-0.3, 0.2], [-0.24, -0.04]], 0.03, 0.006), fold, { rotate: [0, -Math.PI / 2, 0], at: [0.015, 0.02, -0.24] }),
];
