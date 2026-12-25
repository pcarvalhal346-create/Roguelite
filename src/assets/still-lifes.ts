import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { bevelBox, bevelPrism, facets, lathe, merge, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { OBSTACLE_MODELS } from './props.ts';

/** O que alguém deixou a meio, nos recantos dos mapas; ver `data/roadside.json`. Tudo olha para +Z. */
const WOOD = 0x7a5650;
const WOOD_LIGHT = 0xb98a6a;
const PALE = 0xf4ead6;
const ROSE = 0xd98aa8;
const TEAL = 0x3f8f94;
const INK = 0x2a2140;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;
const wood = { top: WOOD_LIGHT } as const;

const box = (w: number, h: number, d: number, color: number, at: Triple, options: Parameters<typeof part>[2] = {}) => part(bevelBox(w, h, d, Math.min(0.03, w * 0.2, h * 0.2, d * 0.2)), color, { at, ...options });
const rod = (r: number, length: number, color: number, at: Triple, options: Parameters<typeof part>[2] = {}) => part(new CylinderGeometry(r, r, length, 8), color, { at, ...options });
/** Vira e muda de sítio um grupo de peças. */
const placed = (pieces: BufferGeometry[], [x, y, z]: Triple, turn = 0): BufferGeometry[] => pieces.map((g) => g.rotateY(turn).translate(x, y, z));

const table = (w: number, d: number, h: number): BufferGeometry[] => [
  box(w, 0.08, d, WOOD, [0, h, 0], wood),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => rod(0.035, h, WOOD, [x * (w / 2 - 0.09), h / 2, z * (d / 2 - 0.09)]))),
];
const chair = (color = WOOD): BufferGeometry[] => [
  box(0.46, 0.06, 0.44, color, [0, 0.46, 0], wood),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => rod(0.026, z < 0 ? 1.02 : 0.46, color, [x * 0.19, z < 0 ? 0.51 : 0.23, z * 0.18], wood))),
  ...[0.7, 0.92].map((y) => box(0.42, 0.09, 0.035, color, [0, y, -0.18], wood)),
];
const plate = (x: number, y: number, z: number): BufferGeometry => part(new CylinderGeometry(0.15, 0.11, 0.025, 16), 0xfffaf0, { at: [x, y, z] });
const hat = (color: number, band: number): BufferGeometry[] => [
  part(new CylinderGeometry(0.2, 0.21, 0.025, 18), color, { at: [0, 0.012, 0] }),
  part(new CylinderGeometry(0.105, 0.125, 0.15, 16), color, { at: [0, 0.095, 0] }), part(new CylinderGeometry(0.129, 0.131, 0.04, 16), band, { at: [0, 0.045, 0] }),
];
/** Uma folha de pano direita, com uma onda. */
const cloth = (w: number, h: number, color: number, at: Triple, wave = 0.05): BufferGeometry => {
  const [cols, positions] = [6, [] as number[]];
  // Com alguma espessura: uma folha sem ela ficava tapada pelo próprio contorno.
  const p = (i: number, y: number, side: number): Triple => [(i / cols - 0.5) * w, y, Math.sin(i * 1.7) * wave * (1 - y / h) + side * 0.02];
  for (let i = 0; i < cols; i++) for (const side of [1, -1]) {
    const [a, b, c, d] = [p(i, 0, side), p(i + 1, 0, side), p(i + 1, h, side), p(i, h, side)];
    positions.push(...(side > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
  }
  return part(facets(positions), color, { at });
};

Object.assign(OBSTACLE_MODELS, {
  /** Duas cadeiras e um tabuleiro a meio do jogo. */
  chess() {
    const men = [[-2, -2, 1], [0, -2, 1], [2, -1, 1], [1, 0, 1], [-1, 2, 0], [0, 3, 0], [2, 2, 0], [-3, 1, 0]] as const;
    return merge([
      ...table(0.78, 0.78, 0.72), box(0.6, 0.04, 0.6, PALE, [0, 0.78, 0]),
      ...Array.from({ length: 32 }, (_, i) => part(new BoxGeometry(0.066, 0.012, 0.066), INK, { at: [((i % 4) * 2 + (Math.floor(i / 4) % 2) - 3.5) * 0.068, 0.802, (Math.floor(i / 4) - 3.5) * 0.068] })),
      ...men.flatMap(([x, z, white]) => [part(new ConeGeometry(0.033, 0.11, 8), white ? 0xfffaf0 : 0x3a2f66, { at: [(x + 0.5) * 0.068, 0.86, (z + 0.5) * 0.068] }), part(new SphereGeometry(0.022, 8, 6), white ? 0xfffaf0 : 0x3a2f66, { at: [(x + 0.5) * 0.068, 0.92, (z + 0.5) * 0.068] })]),
      ...placed(chair(), [-0.78, 0, 0.05], Math.PI / 2), ...placed(chair(), [0.98, 0, -0.2], -Math.PI / 2 - 0.5),
    ]);
  },
  /** Uma tábua que diz para onde vai a estrada. Aponta para +Z. */
  signpost() {
    return merge([
      part(taperedTube([[0, -0.1, 0], [0.03, 1.2, 0], [0, 2.4, 0]], (t) => 0.1 - 0.02 * t, { segments: 5, sides: 7 }), WOOD, wood),
      part(bevelPrism([[-0.7, 0], [0.5, 0], [0.82, 0.2], [0.5, 0.4], [-0.7, 0.4]], 0.09, 0.02).rotateY(-Math.PI / 2), WOOD_LIGHT, { at: [0.12, 1.72, 0], top: PALE }),
      part(new ConeGeometry(0.17, 0.2, 7), PALETTE.brass, { ...BRASS, at: [0, 2.46, 0] }),
      ...[0.3, 2.4, 4.4].map((a) => part(new SphereGeometry(0.16, 7, 5), PALETTE.stone[1]!, { at: [Math.cos(a) * 0.2, 0.04, Math.sin(a) * 0.2], flat: true, top: PALETTE.stone[2] })),
    ]);
  },
  /** O baloiço parou no ar, a caminho de cima. */
  swing() {
    const lean = 0.85;
    const seat: Triple = [0, 2.2 - Math.cos(lean) * 1.65, Math.sin(lean) * 1.65];
    return merge([
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => part(taperedTube([[x * 1.05, 0, z * 0.62], [x * 0.95, 2.3, 0]], () => 0.055, { segments: 2, sides: 7 }), WOOD, wood))),
      rod(0.06, 2.3, WOOD, [0, 2.24, 0], { rotate: [0, 0, Math.PI / 2], ...wood }),
      ...[-0.24, 0.24].map((x) => part(taperedTube([[x, 2.2, 0], [x, seat[1], seat[2]]], () => 0.013, { segments: 2, sides: 5 }), 0xe6d3ae)),
      box(0.62, 0.05, 0.24, 0xa8506a, seat, { rotate: [-lean, 0, 0], top: ROSE }),
      // Um dos sapatos ficou no chão.
      box(0.12, 0.09, 0.24, TEAL, [0.5, 0.05, 0.75], { rotate: [0, 0.6, 0] }),
    ]);
  },
  /** Uma camisa grande e uma pequena, na mesma corda. */
  laundry() {
    const shirt = (size: number, color: number, x: number, sag: number): BufferGeometry[] => [
      cloth(0.62 * size, 0.78 * size, color, [x, 1.62 - sag - 0.78 * size, 0.02]),
      ...[-1, 1].map((side) => part(bevelBox(0.17 * size, 0.42 * size, 0.03, 0.01), color, { at: [x + side * 0.38 * size, 1.5 - sag - 0.13 * size, 0.02], rotate: [0, 0, side * 0.42] })),
      ...[-1, 1].map((side) => box(0.03, 0.09, 0.05, WOOD_LIGHT, [x + side * 0.24 * size, 1.63 - sag, 0.02])),
    ];
    return merge([
      ...[-1, 1].flatMap((x) => [rod(0.05, 1.85, WOOD, [x * 1.2, 0.92, 0], wood), box(0.5, 0.06, 0.06, WOOD, [x * 1.2, 1.76, 0], { rotate: [0, Math.PI / 2, 0], ...wood })]),
      part(taperedTube([[-1.2, 1.76, 0], [0, 1.6, 0.01], [1.2, 1.76, 0]], () => 0.012, { segments: 8, sides: 5 }), PALE),
      ...shirt(1, 0xf6f0e2, -0.42, 0.04), ...shirt(0.5, 0x9cc9e8, 0.52, 0.06),
      part(lathe([[0.2, 0], [0.27, 0.24], [0.25, 0.24], [0.18, 0.03]], 14), WOOD_LIGHT, { at: [0.85, 0, 0.5] }), part(new SphereGeometry(0.2, 9, 6), 0xf0e6f4, { at: [0.85, 0.19, 0.5], scale: [1, 0.5, 1] }),
    ]);
  },
  /** Uma manta, um cesto e três pratos. */
  picnic() {
    const checks = Array.from({ length: 36 }, (_, i) => [i % 6, Math.floor(i / 6)] as const).filter(([x, z]) => (x + z) % 2);
    return merge([
      box(1.9, 0.04, 1.9, 0xf6efe2, [0, 0.03, 0], { rotate: [0, 0.2, 0] }),
      ...placed(checks.map(([x, z]) => part(new BoxGeometry(0.3, 0.02, 0.3), ROSE, { at: [(x - 2.5) * 0.315, 0.05, (z - 2.5) * 0.315] })), [0, 0, 0], 0.2),
      box(0.56, 0.3, 0.38, WOOD, [-0.35, 0.21, -0.42], { rotate: [0, 0.35, 0], ...wood }), part(new TorusGeometry(0.24, 0.024, 6, 14, Math.PI), WOOD_LIGHT, { at: [-0.35, 0.34, -0.42], rotate: [0, 0.35, 0] }),
      plate(0.42, 0.08, -0.32), plate(0.48, 0.08, 0.4), plate(-0.4, 0.08, 0.42),
      box(0.14, 0.07, 0.11, 0xe2b777, [0.42, 0.13, -0.32], { rotate: [0, 0.5, 0] }), box(0.13, 0.06, 0.1, 0xe2b777, [0.48, 0.12, 0.4], { rotate: [0, -0.3, 0] }),
      part(lathe([[0.001, 0], [0.09, 0], [0.09, 0.22], [0.03, 0.3], [0.035, 0.38], [0.001, 0.38]], 12), 0x3f7a6a, { at: [0.03, 0.06, 0.02], top: 0x8fd6b8 }),
    ]);
  },
  /** Um piano direito, com a partitura aberta e o banco puxado para trás. */
  piano() {
    return merge([
      box(1.56, 1.16, 0.44, 0x4a2f4a, [0, 0.62, -0.2], { top: 0x8a5a7a }), box(1.66, 0.07, 0.54, 0x5e3c5a, [0, 1.23, -0.2], { top: 0xa87494 }),
      box(1.52, 0.1, 0.34, 0x5e3c5a, [0, 0.68, 0.16], { top: 0x8a5a7a }), part(new BoxGeometry(1.36, 0.035, 0.22), 0xfffaf0, { at: [0, 0.745, 0.2] }),
      ...Array.from({ length: 13 }, (_, i) => i).filter((i) => ![2, 6, 9].includes(i)).map((i) => part(new BoxGeometry(0.045, 0.03, 0.13), INK, { at: [-0.62 + i * 0.103, 0.775, 0.155] })),
      ...[-1, 1].map((x) => box(0.09, 0.66, 0.09, 0x4a2f4a, [x * 0.68, 0.33, 0.24], { top: 0x8a5a7a })),
      ...[-1, 1].map((x) => box(0.24, 0.3, 0.012, 0xfffaf0, [x * 0.125, 0.99, 0.05], { rotate: [-0.2, x * 0.09, 0] })),
      ...[-0.42, 0.42].flatMap((x) => [rod(0.02, 0.1, PALETTE.brass, [x * 1.35, 1.06, 0.07], BRASS), part(new SphereGeometry(0.03, 8, 6), PALETTE.goldBright, { at: [x * 1.35, 1.14, 0.07], glow: 0.5 })]),
      ...placed([box(0.62, 0.09, 0.32, 0x8c3f5e, [0, 0.46, 0], { top: ROSE }), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => rod(0.026, 0.42, 0x4a2f4a, [x * 0.25, 0.21, z * 0.1])))], [0.28, 0, 0.85], 0.4),
    ]);
  },
  /** Cartas até acima, e as que já não couberam. */
  mailbox() {
    const letters = [[0.32, 0.05, 0.3, 0.4], [-0.3, 0.05, 0.42, -0.5], [0.05, 0.06, 0.55, 1.2], [0.5, 0.05, -0.05, 0.1], [-0.52, 0.05, 0.1, 0.9], [0.24, 0.09, 0.44, -0.8]] as const;
    return merge([
      rod(0.055, 1, PALETTE.iron, [0, 0.5, 0], { metal: 0.6 }), box(0.62, 0.5, 0.42, 0x3f5fb0, [0, 1.2, 0], { top: 0x7fa0ec }),
      part(new CylinderGeometry(0.31, 0.31, 0.42, 18, 1, false, -Math.PI / 2, Math.PI), 0x3f5fb0, { at: [0, 1.45, 0], rotate: [Math.PI / 2, 0, 0], top: 0x9fbcff }),
      box(0.42, 0.06, 0.03, INK, [0, 1.36, 0.215]), box(0.05, 0.26, 0.03, PALETTE.brass, [0.36, 1.5, 0], BRASS),
      ...[-0.1, 0.04, 0.13].map((x, i) => box(0.24, 0.16, 0.012, i % 2 ? 0xf0e2ff : 0xfffaf0, [x, 1.42 + i * 0.015, 0.2 + i * 0.02], { rotate: [0.5, 0, (i - 1) * 0.3] })),
      ...letters.map(([x, y, z, turn], i) => box(0.27, 0.018, 0.18, i % 3 ? 0xfffaf0 : 0xf0e2ff, [x, y, z], { rotate: [0, turn, 0.04] })),
    ]);
  },
  /** Aponta para baixo, para uma janela que já não está lá. */
  telescope() {
    return merge([
      ...[0.4, 2.5, 4.6].map((a) => part(taperedTube([[Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [0, 1.28, 0]], () => 0.036, { segments: 2, sides: 6 }), WOOD, wood)),
      part(new SphereGeometry(0.09, 10, 8), PALETTE.brass, { ...BRASS, at: [0, 1.3, 0] }),
      ...[[0.115, 0.6, 0.38], [0.09, 0.5, -0.12], [0.066, 0.42, -0.52]].map(([r, length, z]) => part(new CylinderGeometry(r!, r!, length!, 14), z! > 0 ? 0x34508f : PALETTE.brass, { at: [z! * 0.94, 1.42 - z! * 0.34, 0], rotate: [0, 0, Math.PI / 2 - 0.35], metal: 0.7, top: z! > 0 ? 0x86a8ea : PALETTE.goldBright })),
      part(new TorusGeometry(0.118, 0.018, 6, 16), PALETTE.goldBright, { at: [0.64, 1.19, 0], rotate: [0, Math.PI / 2, -0.35], metal: 0.9 }),
      ...placed([part(new CylinderGeometry(0.19, 0.19, 0.06, 14), 0x8c3f5e, { at: [0, 0.5, 0], top: ROSE }), ...[0, 2.1, 4.2].map((a) => rod(0.024, 0.48, WOOD, [Math.cos(a) * 0.13, 0.24, Math.sin(a) * 0.13]))], [-0.72, 0, 0.36]),
    ]);
  },
  /** Um banco, e dois chapéus encostados. */
  bench() {
    return merge([
      ...[-0.14, 0.04, 0.22].map((z) => box(1.7, 0.06, 0.15, WOOD, [0, 0.46, z], wood)), ...[0.68, 0.88].map((y) => box(1.7, 0.13, 0.05, WOOD, [0, y, -0.26], { rotate: [-0.14, 0, 0], ...wood })),
      ...[-1, 1].flatMap((x) => [box(0.07, 0.46, 0.46, PALETTE.iron, [x * 0.74, 0.23, 0.03], { metal: 0.6 }), box(0.06, 0.62, 0.06, PALETTE.iron, [x * 0.74, 0.72, -0.29], { rotate: [-0.14, 0, 0], metal: 0.6 })]),
      ...placed(hat(0x3a3568, PALETTE.brass), [-0.16, 0.49, 0.06]), ...placed(hat(0xf0dcc0, ROSE), [0.2, 0.49, 0.03]),
    ]);
  },
  /** Uma porta de pé, sem casa, e os sapatos de quem entrou. */
  shoes() {
    const pair = (size: number, color: number, x: number, z: number, turn: number): BufferGeometry[] => placed([-0.075, 0.075].flatMap((side) => [box(0.11 * size, 0.08 * size, 0.27 * size, color, [side * size, 0.05 * size, 0]), box(0.1 * size, 0.12 * size, 0.12 * size, color, [side * size, 0.11 * size, -0.07 * size])]), [x, 0, z], turn);
    return merge([
      ...[-1, 1].map((x) => box(0.13, 2.12, 0.18, 0xe9dcc8, [x * 0.55, 1.06, -0.2])), box(1.36, 0.16, 0.22, 0xe9dcc8, [0, 2.16, -0.2]),
      box(0.98, 2.02, 0.07, 0x3f7f86, [0, 1.03, -0.2], { top: 0x7fc4c2 }), ...[0.52, 1.48].map((y) => box(0.66, 0.68, 0.03, 0x357078, [0, y, -0.155], { top: 0x6ab0b2 })),
      part(new SphereGeometry(0.045, 9, 7), PALETTE.brass, { ...BRASS, at: [0.38, 1, -0.12] }), box(1.2, 0.05, 0.5, 0x9a6f86, [0, 0.03, 0.18]),
      ...pair(1.15, 0x3a2f4a, -0.4, 0.24, Math.PI + 0.1), ...pair(1, 0x8c3f5e, -0.02, 0.26, Math.PI - 0.05), ...pair(0.66, 0xf0c765, 0.3, 0.2, Math.PI + 0.3), ...pair(0.52, 0x6fa8d8, 0.52, 0.36, Math.PI - 0.6),
    ]);
  },
  /** Oito velas por apagar. */
  cake() {
    return merge([
      ...table(1.1, 0.8, 0.7), box(1.16, 0.03, 0.86, 0xf6efe2, [0, 0.75, 0]), ...[-1, 1].map((z) => cloth(1.14, 0.2, 0xf6efe2, [0, 0.56, z * 0.43], 0.03)),
      part(new CylinderGeometry(0.3, 0.3, 0.17, 22), 0xf2c6d6, { at: [0, 0.86, 0] }), part(new CylinderGeometry(0.306, 0.306, 0.05, 22), 0xfffaf0, { at: [0, 0.94, 0] }),
      ...Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2).flatMap((a) => [rod(0.013, 0.13, 0x9cc9ff, [Math.cos(a) * 0.2, 1.02, Math.sin(a) * 0.2]), part(new ConeGeometry(0.02, 0.06, 6), PALETTE.goldBright, { at: [Math.cos(a) * 0.2, 1.12, Math.sin(a) * 0.2], glow: 1 })]),
      plate(0.42, 0.78, 0.22), plate(-0.42, 0.78, 0.2), plate(-0.4, 0.78, -0.22),
      ...placed(chair(0x8a5a7a), [-0.7, 0, 0.62], 2.6), ...placed(chair(0x5a78a8), [0.72, 0, 0.66], -2.6),
      ...[[0.5, 1.75, ROSE], [0.62, 1.95, 0x9cc9ff], [0.4, 2.02, PALETTE.gold]].flatMap(([x, y, color]) => [part(new SphereGeometry(0.15, 12, 9), color!, { at: [x!, y!, -0.45], scale: [1, 1.2, 1] }), part(taperedTube([[x!, y! - 0.18, -0.45], [0.5, 0.78, -0.36]], () => 0.007, { segments: 2, sides: 4 }), PALE)]),
    ]);
  },
  /** Faz o que pode. */
  scarecrow() {
    return merge([
      rod(0.05, 2, WOOD, [0, 1, 0], wood), rod(0.042, 1.5, WOOD, [0, 1.42, 0], { rotate: [0, 0, Math.PI / 2 + 0.05], ...wood }),
      part(lathe([[0.33, 0.72], [0.27, 1.1], [0.23, 1.5], [0.09, 1.58]], 10), 0x4a5aa8, { flat: true, top: 0x7f90dc }), ...[-1, 1].map((x) => box(0.5, 0.2, 0.2, 0x4a5aa8, [x * 0.4, 1.43 + x * 0.02, 0], { rotate: [0, 0, x * 0.05], top: 0x7f90dc })),
      part(new SphereGeometry(0.21, 10, 8), 0xe6cf9c, { at: [0, 1.79, 0] }), ...[-1, 1].map((x) => part(new SphereGeometry(0.026, 6, 5), INK, { at: [x * 0.075, 1.82, 0.19] })), box(0.13, 0.016, 0.02, INK, [0, 1.71, 0.19]),
      ...placed(hat(0x8a5a4a, ROSE).map((g) => g.scale(1.35, 1.35, 1.35)), [0, 1.93, 0]),
      ...[-0.72, 0.72].flatMap((x) => [-0.2, 0, 0.2].map((a) => part(new ConeGeometry(0.02, 0.24, 5), 0xe8cf86, { at: [x * 1.06, 1.42 + a * 0.2, a * 0.2], rotate: [a, 0, x > 0 ? -Math.PI / 2 : Math.PI / 2] }))),
      ...[0.4, 2.2, 4.1].map((a) => part(new ConeGeometry(0.1, 0.2, 7), 0xe8cf86, { at: [Math.cos(a) * 0.26, 0.09, Math.sin(a) * 0.26] })),
    ]);
  },
  /** O cachecol foi para o mais pequeno. */
  snowfolk() {
    const snow = (size: number, x: number, z: number, scarf: boolean): BufferGeometry[] => [
      ...[[0.42, 0.34], [0.3, 0.88], [0.21, 1.27]].map(([r, y]) => part(new SphereGeometry(r! * size, 14, 10), 0xdfe9ff, { at: [x, y! * size, z], top: 0xffffff })),
      ...[-1, 1].map((side) => part(new SphereGeometry(0.03 * size, 6, 5), INK, { at: [x + side * 0.075 * size, 1.32 * size, z + 0.19 * size] })),
      part(new ConeGeometry(0.035 * size, 0.2 * size, 7), 0xe8b45a, { at: [x, 1.26 * size, z + 0.27 * size], rotate: [Math.PI / 2, 0, 0] }),
      ...[-1, 1].map((side) => part(taperedTube([[x + side * 0.26 * size, 0.92 * size, z], [x + side * 0.62 * size, (1.1 + side * 0.06) * size, z + 0.05]], () => 0.018 * size, { segments: 3, sides: 5 }), WOOD)),
      ...(scarf ? [part(new TorusGeometry(0.2 * size, 0.055 * size, 7, 16), 0x4a6fd0, { at: [x, 1.1 * size, z], rotate: [Math.PI / 2, 0, 0], top: 0x8fb4ff }), box(0.1 * size, 0.4 * size, 0.05 * size, 0x4a6fd0, [x + 0.12 * size, 0.92 * size, z + 0.22 * size])] : []),
    ];
    return merge([...snow(1.05, -0.58, -0.12, false), ...snow(0.86, 0.38, -0.2, false), ...snow(0.52, 0.02, 0.5, true)]);
  },
  /** Um barco a remos, longe de qualquer água. */
  rowboat() {
    const rib = (t: number): [w: number, low: number] => [0.52 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6)), 0.05 + 0.22 * Math.abs(t) ** 3];
    const hull: number[] = [];
    const steps = 12;
    for (let i = 0; i < steps; i++) for (const side of [-1, 1]) {
      const [t, u] = [(i / steps) * 2 - 1, ((i + 1) / steps) * 2 - 1];
      const [[w, l], [v, m]] = [rib(t), rib(u)];
      // Por fora e por dentro, com a espessura da tábua entre os dois.
      for (const [thin, up, inside] of [[1, 0, false], [0.88, 0.05, true]] as const) {
        const at = (s: number, half: number, low: number): Triple[] => [[s * 1.25 * thin, low + up, 0], [s * 1.25 * thin, low + 0.12 + up, side * half * 0.7 * thin], [s * 1.25 * thin, 0.56 + 0.12 * s * s, side * half * thin]];
        const [near, far] = [at(t, w, l), at(u, v, m)];
        for (const row of [0, 1]) {
          const [a, b, c, d] = [near[row]!, far[row]!, far[row + 1]!, near[row + 1]!];
          hull.push(...((side > 0) !== inside ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
        }
      }
    }
    const pieces = [
      part(facets(hull), 0x3f7f9a, { top: 0x8fd0dc }),
      ...[-1, 1].map((side) => part(taperedTube(Array.from({ length: 13 }, (_, i): Triple => { const t = (i / 12) * 2 - 1; return [t * 1.25, 0.57 + 0.12 * t * t, side * rib(t)[0]]; }), () => 0.032, { segments: 14, sides: 6 }), 0xf4ead6)),
      ...[-0.45, 0.35].map((x) => box(0.2, 0.05, 0.92, WOOD, [x, 0.42, 0], wood)),
    ];
    const oar = [rod(0.024, 1.7, WOOD, [0, 0.03, 0], { rotate: [0, 0, Math.PI / 2], ...wood }), box(0.42, 0.03, 0.15, WOOD, [0.95, 0.03, 0], wood)];
    // Tombado para um lado, como ficam quando a água se vai.
    return merge([...pieces.map((g) => g.rotateX(0.2)), ...placed(oar, [0.1, 0, 0.92], 0.18), part(new SphereGeometry(0.3, 8, 6), PALETTE.grassMid, { at: [-0.9, 0, 0.42], scale: [1, 0.4, 0.7] })]);
  },
  /** O céu está feito, e o resto da tela não. */
  easel() {
    const lean = -0.16;
    return merge([
      ...[-0.36, 0.36].map((x) => part(taperedTube([[x, 0, 0.16], [x * 0.22, 1.72, -0.12]], () => 0.03, { segments: 2, sides: 6 }), WOOD, wood)), part(taperedTube([[0, 0, -0.72], [0, 1.62, -0.13]], () => 0.03, { segments: 2, sides: 6 }), WOOD, wood),
      box(0.86, 0.05, 0.1, WOOD, [0, 0.72, 0.1], wood),
      box(0.92, 0.72, 0.04, 0xfffaf0, [0, 1.1, 0.03], { rotate: [lean, 0, 0] }),
      part(new BoxGeometry(0.84, 0.3, 0.012), 0x6f8fe0, { at: [0, 1.27, 0.026], rotate: [lean, 0, 0], top: 0x4a5ac8 }), part(new BoxGeometry(0.84, 0.09, 0.013), 0xf2b8c8, { at: [0, 1.09, 0.057], rotate: [lean, 0, 0] }),
      part(new CylinderGeometry(0.06, 0.06, 0.014, 14), 0xffe9b0, { at: [0.22, 1.25, 0.04], rotate: [Math.PI / 2 + lean, 0, 0], glow: 0.35 }),
      ...placed([part(new CylinderGeometry(0.2, 0.2, 0.06, 14), WOOD, { at: [0, 0.46, 0], ...wood }), ...[0, 2.1, 4.2].map((a) => rod(0.024, 0.44, WOOD, [Math.cos(a) * 0.13, 0.22, Math.sin(a) * 0.13])), part(new CylinderGeometry(0.15, 0.15, 0.02, 14), WOOD_LIGHT, { at: [0, 0.5, 0], scale: [1.2, 1, 0.85] }), ...[0x6f8fe0, ROSE, 0xf0c765, TEAL].map((color, i) => part(new SphereGeometry(0.032, 7, 5), color, { at: [Math.cos(i * 1.2) * 0.1, 0.52, Math.sin(i * 1.2) * 0.075], scale: [1, 0.5, 1] }))], [0.62, 0, 0.42]),
    ]);
  },
  /** Malas feitas, e a cadeira onde se sentaram só um minuto. */
  luggage() {
    const bag = (w: number, h: number, d: number, color: number, light: number): BufferGeometry[] => [
      box(w, h, d, color, [0, h / 2, 0], { top: light }), ...[-0.28, 0.28].map((x) => box(0.05, h * 1.02, d * 1.04, 0x4a3040, [x * w, h / 2, 0])), ...[-0.28, 0.28].map((x) => box(0.08, 0.06, 0.03, PALETTE.brass, [x * w, h * 0.72, d / 2 + 0.01], BRASS)),
      part(new TorusGeometry(0.09, 0.02, 6, 12, Math.PI), 0x4a3040, { at: [0, h, 0] }),
    ];
    return merge([
      ...placed(bag(0.86, 0.56, 0.3, 0x8a4f5e, 0xc98a90), [-0.42, 0, 0.1], 0.2), ...placed(bag(0.62, 0.42, 0.26, 0x3f6f94, 0x8fc0dc), [-0.38, 0.56, 0.08], -0.12), ...placed(bag(0.4, 0.3, 0.2, 0xc9973f, 0xffe0a0), [0.22, 0, 0.52], -0.5),
      ...placed(chair(), [0.6, 0, -0.18], -0.35), ...placed(hat(0x3a3568, ROSE), [0.6, 0.49, -0.18]),
    ]);
  },
});

/** Uma placa de latão no chão: quem a pisa acerta-lhe as horas. */
export function platePieces(): BufferGeometry[] {
  const face = Array.from({ length: 12 }, (_, i) => part(new BoxGeometry(i % 3 ? 0.035 : 0.06, 0.02, i % 3 ? 0.09 : 0.16), i % 3 ? 0x5b3a2a : PALETTE.danger, { at: [Math.sin((i / 12) * Math.PI * 2) * 0.6, 0.065, Math.cos((i / 12) * Math.PI * 2) * 0.6], rotate: [0, (i / 12) * Math.PI * 2, 0], glow: i % 3 ? 0 : 0.55 }));
  return [
    part(new CylinderGeometry(0.8, 0.86, 0.05, 30), 0x6e5a52, { at: [0, 0.02, 0], metal: 0.4 }), part(new CylinderGeometry(0.72, 0.74, 0.03, 30), PALETTE.brass, { at: [0, 0.045, 0], metal: 0.8, top: 0xc79048 }),
    part(new TorusGeometry(0.76, 0.03, 6, 34), 0x8a5a34, { at: [0, 0.05, 0], rotate: [Math.PI / 2, 0, 0], metal: 0.9, top: PALETTE.goldBright }), ...face,
    part(new BoxGeometry(0.05, 0.02, 0.42), 0x3a2422, { at: [0.1, 0.07, 0.14], rotate: [0, 0.62, 0] }), part(new CylinderGeometry(0.07, 0.07, 0.04, 12), 0x3a2422, { at: [0, 0.07, 0] }),
  ];
}
