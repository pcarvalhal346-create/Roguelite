import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { ObstacleConfig } from '../config/index.ts';
import { arcOutline, bevelBox, bevelPrism, facets, lathe, merge, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { block, gear, OBSTACLE_MODELS } from './props.ts';

type Random = () => number;
const TURN = Math.PI * 2;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;
const WOOD = 0x7a5650;
const WOOD_LIGHT = 0xb98a6a;
const DIAL = 0xfff3d8;

/** Mostrador de parede, a olhar para +Z. */
const clock = (r: number, at: Triple, hours: [number, number]): BufferGeometry[] => [
  part(new CylinderGeometry(r, r, 0.05, 20), DIAL, { at, rotate: [Math.PI / 2, 0, 0], glow: 0.12 }),
  part(new TorusGeometry(r, r * 0.14, 6, 22), PALETTE.brass, { ...BRASS, at: [at[0], at[1], at[2] + 0.02] }),
  ...hours.map((h, i) => {
    const length = r * (i ? 0.78 : 0.54);
    const a = Math.PI / 2 - (h / 12) * TURN;
    return part(new BoxGeometry(length, r * 0.09, 0.02), 0x2a2140, { at: [at[0] + Math.cos(a) * length * 0.5, at[1] + Math.sin(a) * length * 0.5, at[2] + 0.04], rotate: [0, 0, a] });
  }),
];

/** Uma roda de carroça no plano XY. */
const wheel = (r: number, at: Triple): BufferGeometry[] => [
  part(new TorusGeometry(r, 0.055, 6, 26), WOOD, { at, top: WOOD_LIGHT }),
  part(new TorusGeometry(r * 1.06, 0.022, 5, 26), PALETTE.iron, { at, metal: 0.8 }),
  part(new CylinderGeometry(0.1, 0.1, 0.16, 10), PALETTE.brass, { ...BRASS, at, rotate: [Math.PI / 2, 0, 0] }),
  ...Array.from({ length: 4 }, (_, i) => part(new BoxGeometry(r * 1.95, 0.05, 0.05), WOOD_LIGHT, { at, rotate: [0, 0, (i / 4) * Math.PI] })),
];

/** O que se encontra à beira do caminho; ver `worldgen/sets.ts`. */
Object.assign(OBSTACLE_MODELS, {
  /** Carroça de quem compra e vende horas: toldo às riscas, e relógios que não batem certo uns com os outros. */
  cart(_: ObstacleConfig, random: Random) {
    const stripes = 8;
    const awning = Array.from({ length: stripes }, (_a, i) => {
      const [from, to] = [(i / stripes) * Math.PI, ((i + 1) / stripes) * Math.PI];
      return part(bevelPrism(arcOutline(0.86, 0.94, from, to, 3), 2.5, 0.02), i % 2 ? 0x2f7f8c : 0xf4e6c4, { at: [-1.25, 1.35, 0], rotate: [0, Math.PI / 2, 0], top: i % 2 ? 0x7fd0d4 : 0xfffaf0 });
    });
    return merge([
      part(bevelBox(2.6, 0.18, 1.5, 0.04), WOOD, { at: [0, 0.72, 0], top: WOOD_LIGHT }),
      ...[-1, 1].map((side) => part(bevelBox(2.6, 0.46, 0.1, 0.03), side > 0 ? 0xa8506a : WOOD, { at: [0, 1.03, side * 0.72], top: 0xe08a94 })),
      part(bevelBox(0.1, 0.62, 1.46, 0.03), WOOD, { at: [-1.26, 1.1, 0], top: WOOD_LIGHT }),
      ...awning,
      ...wheel(0.52, [-0.82, 0.54, 0.86]), ...wheel(0.52, [0.82, 0.54, 0.86]), ...wheel(0.52, [-0.82, 0.54, -0.86]), ...wheel(0.52, [0.82, 0.54, -0.86]),
      // As varas pousadas no chão: não há quem a puxe.
      ...[-1, 1].map((side) => part(taperedTube([[1.2, 0.72, side * 0.4], [1.9, 0.5, side * 0.38], [2.6, 0.08, side * 0.34]], () => 0.045, { segments: 6, sides: 6 }), WOOD, { top: WOOD_LIGHT })),
      ...clock(0.23, [-0.72, 1.08, 0.79], [10, 8.3]), ...clock(0.16, [-0.14, 1.1, 0.79], [3, 1]), ...clock(0.2, [0.42, 1.06, 0.79], [6, 11]), ...clock(0.13, [0.92, 1.12, 0.79], [1, 5]),
      ...gear(0.26, 0.08, 9, PALETTE.brass, BRASS).map((g) => g.rotateY(Math.PI / 2).translate(1.28, 1.15, 0.35)),
      // Pechisbeque pendurado da borda do toldo.
      ...[-0.95, -0.35, 0.3, 0.95].flatMap((x, i) => [
        part(new CylinderGeometry(0.008, 0.008, 0.3, 4), PALETTE.iron, { at: [x, 1.32, 0.94] }),
        part(i % 2 ? new SphereGeometry(0.07, 9, 7) : new CylinderGeometry(0.02, 0.075, 0.14, 9), i % 2 ? PALETTE.time : PALETTE.goldBright, { at: [x, 1.14, 0.94], glow: i % 2 ? 0.7 : 0.1, metal: i % 2 ? 0 : 0.9 }),
      ]),
      block([0.44, 0.34, 0.4], random, { at: [-0.6, 0.98, 0.1], rotate: [0, 0.3, 0] }, WOOD_LIGHT),
    ]);
  },

  /** Caixotes, e um relógio de pé que já não cabia em cima deles. */
  crates({ radius: r }: ObstacleConfig, random: Random) {
    const crate = (size: number, at: Triple, turn: number) => [
      part(bevelBox(size, size, size, 0.03), WOOD, { at, rotate: [0, turn, 0], top: WOOD_LIGHT }),
      ...[-0.36, 0.36].map((y) => part(bevelBox(size * 1.05, size * 0.12, size * 1.05, 0.015), WOOD_LIGHT, { at: [at[0], at[1] + y * size, at[2]], rotate: [0, turn, 0] })),
    ];
    const lean = (random() - 0.5) * 0.12;
    return merge([
      ...crate(r * 0.95, [-r * 0.35, r * 0.48, 0], 0.3), ...crate(r * 0.7, [r * 0.5, r * 0.35, r * 0.35], -0.4), ...crate(r * 0.62, [-r * 0.3, r * 1.26, 0.02], 0.9),
      part(bevelBox(0.3, 1.25, 0.24, 0.03), 0x5a3a4a, { at: [r * 0.62, 0.62, -r * 0.45], rotate: [0, 0, lean], top: 0x9a6a78 }),
      part(new CylinderGeometry(0.11, 0.11, 0.03, 16), DIAL, { at: [r * 0.62, 1.05, -r * 0.45 + 0.13], rotate: [Math.PI / 2, 0, 0], glow: 0.15 }),
    ]);
  },

  /** Tenda remendada de quem já não se lembra do caminho para casa. A entrada olha para +Z. */
  tent({ radius: r, height: h }: ObstacleConfig, random: Random) {
    const [w, d] = [r * 1.02, r * 1.25];
    const cloth = random() < 0.5 ? [0x4f4680, 0x9a90cc] as const : [0x6a4456, 0xc08a90] as const;
    const slope = Math.hypot(w, h);
    const lean = Math.atan2(w, h);
    const side = (sign: 1 | -1): BufferGeometry[] => [
      part(bevelBox(0.06, slope + 0.16, d * 2, 0.02), cloth[0], { at: [sign * w * 0.5, h * 0.5, 0], rotate: [0, 0, sign * lean], top: cloth[1] }),
      part(bevelBox(0.075, 0.36, 0.46, 0.01), 0xd8c6a0, { at: [sign * (w * 0.62 + 0.02), h * 0.4, sign * d * 0.35], rotate: [0.12, 0, sign * lean] }),
      part(taperedTube([[sign * w * 0.98, 0.05, d * 0.9], [sign * (w + 0.5), -0.02, d * 1.15]], () => 0.014, { sides: 4 }), 0xd9c49a),
    ];
    const cross = [-1, 1].flatMap((end) => [-1, 1].map((sign) => part(new CylinderGeometry(0.045, 0.05, slope + 0.62, 6), PALETTE.timber, { at: [sign * w * 0.42, h * 0.5 + 0.1, end * d * 0.98], rotate: [0, 0, sign * lean], top: PALETTE.barkLight })));
    const triangle = (z: number, color: number, size = 0.96) => part(facets([-w * size, 0.02, z, w * size, 0.02, z, 0, h * size, z]), color);
    return merge([
      ...side(1), ...side(-1), ...cross,
      part(new CylinderGeometry(0.05, 0.05, d * 2.3, 7), PALETTE.timber, { at: [0, h + 0.02, 0], rotate: [Math.PI / 2, 0, 0], top: PALETTE.barkLight }),
      triangle(d * 0.62, 0x120d24, 0.9),
      part(facets([-w * 0.96, 0.02, d * 0.97, -w * 0.3, 0.02, d * 1.04, 0, h * 0.95, d * 0.97]), cloth[1]), part(facets([w * 0.42, 0.02, d * 1.1, w * 0.96, 0.02, d * 0.97, 0, h * 0.95, d * 0.97]), cloth[0]),
      part(bevelBox(w * 1.1, 0.07, d * 0.9, 0.02), 0x8a3f50, { at: [0, 0.06, d * 0.55], top: 0xc8747a }),
    ]);
  },
});

/** Lenha a arder num círculo de pedras. O lume põe-no quem a desenha. */
export function campfirePieces(r: number, random: Random): BufferGeometry[] {
  return [
    ...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * TURN;
      return block([r * 0.42, r * 0.34, r * 0.3], random, { at: [Math.cos(a) * r, r * 0.14, Math.sin(a) * r], rotate: [0, -a + random() * 0.4, 0] });
    }),
    ...Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * TURN + 0.3;
      return part(new CylinderGeometry(0.06, 0.08, r * 1.5, 6), PALETTE.timber, { at: [Math.cos(a) * r * 0.34, r * 0.42, Math.sin(a) * r * 0.34], rotate: [Math.sin(a) * -0.75, 0, Math.cos(a) * 0.75], top: 0x2a1c26 });
    }),
    // Uma chaleira que nunca chegou a ferver.
    part(lathe([[0, 0], [0.13, 0.01], [0.16, 0.1], [0.1, 0.2], [0, 0.21]], 12), PALETTE.iron, { at: [r * 1.75, 0.02, r * 0.4], metal: 0.8 }),
    part(new ConeGeometry(0.03, 0.12, 6), PALETTE.iron, { at: [r * 1.75 + 0.17, 0.14, r * 0.4], rotate: [0, 0, -0.9], metal: 0.8 }),
  ];
}
