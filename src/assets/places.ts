import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { ObstacleConfig } from '../config/index.ts';
import { arcOutline, bevelBox, bevelPrism, lathe, merge, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { block, boulder, gear, OBSTACLE_MODELS, RUIN_MODELS, type Ruin, turf, underside } from './props.ts';

type Random = () => number;
type Place = (o: ObstacleConfig, random: Random) => BufferGeometry;

const TURN = Math.PI * 2;
const { brass: BRASS, goldBright: BRIGHT, gold: GOLD, iron: IRON, timber: TIMBER, barkLight: PLANK } = PALETTE;
const METAL = { metal: 0.9, top: BRIGHT } as const;
const PAPER = 0xeadfc8;
const COVERS = [0x4a4a9a, 0x6a3f7a, 0x2f6a7a, 0x8a6a3a, 0x3a3a6a, 0x7a4a5a];
const jitter = (random: Random, amount: number): number => (random() - 0.5) * amount;
const any = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
const spanOf = ({ a, b = a, radius }: ObstacleConfig, over = 1.7): number => Math.hypot(b.x - a.x, b.z - a.z) + radius * over;

/** Um livro: capa e miolo. */
const book = (size: Triple, at: Triple, rotate: Triple, color: number): BufferGeometry[] => [
  part(bevelBox(size[0], size[1], size[2], 0.015), color, { at, rotate }),
  part(new BoxGeometry(size[0] * 0.94, size[1] * 0.7, size[2] * 1.02), PAPER, { at, rotate }),
];

/** Uma tábua com a madeira gasta. */
const plank = (size: Triple, random: Random, at: Triple, rotate: Triple = [0, 0, 0]): BufferGeometry =>
  part(bevelBox(...size, 0.02, 0.012, random), any([TIMBER, 0x5c4552, 0x74584f], random), { at, rotate, top: PLANK });

/** Um casco de barco ao comprido no X, com a proa para a frente. */
function hull(length: number, width: number, height: number, random: Random): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const at = (t: number) => Math.sin(Math.min(1, (1 - Math.abs(t * 2 - 1)) * 1.7) * Math.PI * 0.5);
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      const out = [0.55, 0.86, 1][row]!;
      pieces.push(part(taperedTube([0, 0.2, 0.5, 0.8, 1].map((t): Triple => [(t - 0.5) * length, height * (0.2 + row * 0.33) + (1 - at(t)) * height * 0.22, side * at(t) * width * 0.5 * out]), () => height * 0.19, { segments: 10, sides: 5, squash: 0.45 }), row === 2 ? 0x3a6a86 : TIMBER, { top: row === 2 ? 0x7fb0c0 : PLANK }));
    }
  }
  pieces.push(
    part(bevelBox(length * 0.78, 0.08, width * 0.62, 0.02), 0x4a3b52, { at: [0, height * 0.2, 0] }),
    ...[-0.22, 0.16].map((x) => plank([0.26, 0.07, width * 0.9], random, [x * length, height * 0.72, 0])),
    part(new CylinderGeometry(0.05, 0.07, height * 1.1, 6), TIMBER, { at: [length * 0.49, height * 0.75, 0] }),
  );
  return pieces;
}

const obstacles: Record<string, Place> = {
  /** Campa com um mostrador sem ponteiros. */
  tomb(o, random) {
    const { radius: r, height: h } = o;
    const span = spanOf(o);
    return merge([
      block([span * 1.06, 0.18, r * 2.1], random, { at: [0, 0.08, 0] }, PALETTE.stoneDark),
      block([span * 0.94, h * 0.55, r * 1.66], random, { at: [0, h * 0.36, 0] }),
      block([span * 1.02, h * 0.2, r * 1.9], random, { at: [0, h * 0.72, 0], rotate: [jitter(random, 0.04), jitter(random, 0.05), 0] }),
      part(bevelPrism(arcOutline(r * 0.52, r * 0.62, 0, TURN * 0.999, 24), 0.04, 0.008), BRASS, { ...METAL, at: [0, h * 0.83, 0], rotate: [-Math.PI / 2, 0, 0] }),
      ...Array.from({ length: 8 }, (_, i) => part(new BoxGeometry(r * 0.13, 0.03, r * 0.05), BRASS, { ...METAL, at: [Math.cos((i / 8) * TURN) * r * 0.4, h * 0.83, Math.sin((i / 8) * TURN) * r * 0.4], rotate: [0, (-i / 8) * TURN, 0] })),
      block([r * 1.5, h * 0.9, 0.24], random, { at: [span * 0.52, h * 0.55, 0], rotate: [0, Math.PI / 2, jitter(random, 0.16)] }),
    ]);
  },

  /** Estante de duas faces, meio despejada. */
  shelf(o, random) {
    const { radius: r, height: h } = o;
    const span = spanOf(o);
    const pieces = [
      ...[-0.5, 0, 0.5].map((x) => part(bevelBox(0.12, h, r * 1.7, 0.03), TIMBER, { at: [x * span, h / 2, 0], top: PLANK })),
      part(bevelBox(span + 0.24, 0.14, r * 1.95, 0.04), TIMBER, { at: [0, h, 0], top: BRASS }),
      part(bevelBox(span + 0.16, 0.14, r * 1.85, 0.03), 0x4a3b52, { at: [0, 0.08, 0] }),
      part(bevelBox(span, h * 0.96, 0.06, 0.01), 0x3d3048, { at: [0, h / 2, 0] }),
    ];
    const rows = Math.max(3, Math.round(h / 0.62));
    for (let row = 0; row < rows; row++) {
      const y = 0.16 + (row / rows) * (h - 0.2);
      pieces.push(part(new BoxGeometry(span, 0.05, r * 1.6), PLANK, { at: [0, y, 0] }));
      for (const side of [-1, 1]) {
        for (let x = -span / 2 + 0.16; x < span / 2 - 0.16; ) {
          const thick = 0.09 + random() * 0.1;
          const tall = (h / rows) * (0.52 + random() * 0.3);
          if (random() < 0.72) pieces.push(part(new BoxGeometry(thick * 0.92, tall, r * 0.56), any(COVERS, random), { at: [x + thick / 2, y + 0.03 + tall / 2, side * r * 0.42], rotate: [0, 0, random() < 0.16 ? 0.22 : 0], top: PAPER }));
          x += thick;
        }
      }
    }
    for (let i = 0; i < 4; i++) pieces.push(...book([0.3, 0.09, 0.4], [jitter(random, span), 0.06, any([-1, 1], random) * (r + 0.2)], [0, random() * 6, 0], any(COVERS, random)));
    return merge(pieces);
  },

  /** Pilha de livros que ninguém voltou a abrir. */
  books({ radius: r, height: h }, random) {
    const pieces: BufferGeometry[] = [];
    for (const [x, z, share] of [[0, 0, 1], [0.62, 0.3, 0.62], [-0.5, 0.52, 0.5], [0.1, -0.68, 0.4]] as const) {
      const size = r * (0.95 - 0.25 * (1 - share));
      for (let y = 0; y < h * share; ) {
        const thick = 0.1 + random() * 0.09;
        pieces.push(...book([size * (0.8 + random() * 0.25), thick, size * (0.58 + random() * 0.2)], [x * r + jitter(random, 0.1), y + thick / 2, z * r + jitter(random, 0.1)], [0, random() * 3, 0], any(COVERS, random)));
        y += thick;
      }
    }
    // Um aberto por cima, com uma linha acesa.
    pieces.push(...[-1, 1].map((side) => part(new BoxGeometry(r * 0.42, 0.04, r * 0.55), PAPER, { at: [side * r * 0.2, h + 0.06, 0], rotate: [0, 0, side * 0.2] })), part(new BoxGeometry(r * 0.26, 0.02, 0.03), PALETTE.time, { glow: 1, at: [r * 0.22, h + 0.11, 0], rotate: [0, 0, 0.2] }));
    return merge(pieces);
  },

  /** Caixotes de um barco que não chegou a partir. */
  crates({ radius: r, height: h }) {
    const crate = (size: number, at: Triple, yaw: number) => {
      const half = size / 2;
      return [
        part(bevelBox(size * 0.94, size * 0.94, size * 0.94, 0.02), 0x6d5560, { rotate: [0, yaw, 0], at, top: PLANK }),
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => part(new BoxGeometry(size * 0.13, size, size * 0.13).translate(sx * half * 0.9, 0, sz * half * 0.9), TIMBER, { rotate: [0, yaw, 0], at }))),
        ...[-1, 1].flatMap((sy) => [0, Math.PI / 2].map((turn) => part(new BoxGeometry(size * 1.01, size * 0.12, size * 1.01), turn ? TIMBER : 0x5a4552, { rotate: [0, yaw, 0], at: [at[0], at[1] + sy * half * 0.88, at[2]], top: PLANK })).slice(0, 1)),
      ];
    };
    const size = r * 1.08;
    return merge([
      ...crate(size, [-r * 0.32, size / 2, -r * 0.2], 0.2), ...crate(size * 0.86, [r * 0.62, size * 0.43, r * 0.18], 0.9), ...crate(size * 0.7, [-r * 0.2, size * 0.35, r * 0.78], 1.5), ...crate(size * 0.72, [-r * 0.12, size + size * 0.36, -r * 0.16], 0.7),
      part(new TorusGeometry(r * 0.3, 0.05, 6, 16), 0xb7a88c, { at: [r * 0.7, size * 0.9, r * 0.2], rotate: [Math.PI / 2, 0, 0] }), part(new BoxGeometry(0.1, h * 0.2, 0.02), BRASS, { ...METAL, at: [-r * 0.32, size * 0.6, r * 0.36] }),
    ]);
  },

  /** Cabeço de amarração, com a corda ainda enrolada. */
  bollard({ radius: r, height: h }) {
    return merge([
      part(lathe([[r * 1.2, 0], [r * 1.15, h * 0.1], [r * 0.72, h * 0.2], [r * 0.66, h * 0.66], [r * 1.02, h * 0.8], [r * 0.92, h * 0.96], [0, h]], 16), IRON, { metal: 0.6, top: 0x8f8ab0 }),
      ...[0.34, 0.45, 0.56].map((y, i) => part(new TorusGeometry(r * 0.78, r * 0.13, 6, 20), 0xb7a88c, { at: [0, h * y, 0], rotate: [Math.PI / 2 + 0.06 * (i - 1), 0, 0] })),
      part(taperedTube([[r * 0.7, h * 0.34, 0], [r * 1.3, 0.12, r * 0.4], [r * 2.1, 0.05, r * 1.4]], () => r * 0.12, { segments: 6, sides: 5 }), 0xb7a88c),
    ]);
  },

  /** Barco a remos puxado para terra. */
  boat(o, random) {
    return merge(hull(spanOf(o, 2), o.radius * 2, o.height, random).map((g) => g.rotateX(0.14)));
  },

  anvil({ radius: r, height: h }, random) {
    return merge([
      part(new CylinderGeometry(r * 0.78, r * 0.92, h * 0.5, 12), TIMBER, { at: [0, h * 0.25, 0], top: PLANK }),
      ...[0.12, 0.4].map((y) => part(new TorusGeometry(r * 0.84, 0.045, 5, 18), IRON, { at: [0, h * y, 0], rotate: [Math.PI / 2, 0, 0], metal: 0.6 })),
      part(bevelPrism([[-0.5, 0], [0.5, 0], [0.3, 0.16], [0.3, 0.3], [1.05, 0.42], [0.7, 0.6], [-0.85, 0.6], [-0.85, 0.42], [-0.3, 0.3], [-0.3, 0.16]].map(([x, y]) => [x! * r, y! * h * 0.86] as const), r * 0.6, 0.03), IRON, { at: [0, h * 0.5, 0], metal: 0.8, top: 0xa39cc4 }),
      part(new BoxGeometry(r * 0.7, 0.05, r * 0.2), PALETTE.ember, { at: [0, h * 1.03, 0], glow: 1 }),
      boulder(r * 0.2, random, { at: [r, r * 0.08, r * 0.3] }, 0x4a4668),
    ]);
  },

  /** Cadinho de bronze que nunca arrefeceu. */
  crucible({ radius: r, height: h }) {
    return merge([
      part(lathe([[r * 0.62, 0.3], [r * 0.92, h * 0.36], [r, h * 0.7], [r * 0.9, h * 0.98], [r * 0.78, h], [r * 0.74, h * 0.86], [0, h * 0.84]], 20), 0x5b4a5c, { metal: 0.6, top: 0x9a7a72 }),
      part(new CylinderGeometry(r * 0.76, r * 0.76, 0.04, 20), 0xffb35a, { at: [0, h * 0.9, 0], glow: 1 }),
      part(new TorusGeometry(r * 0.99, 0.06, 6, 24), BRASS, { ...METAL, at: [0, h * 0.62, 0], rotate: [Math.PI / 2, 0, 0] }),
      ...[0, 1, 2].map((i) => part(taperedTube([[Math.cos(i * 2.1) * r * 0.7, h * 0.36, Math.sin(i * 2.1) * r * 0.7], [Math.cos(i * 2.1) * r * 1.08, h * 0.14, Math.sin(i * 2.1) * r * 1.08], [Math.cos(i * 2.1) * r * 1.1, 0, Math.sin(i * 2.1) * r * 1.1]], () => 0.09, { segments: 5, sides: 6 }), IRON, { metal: 0.6 })),
      part(new CylinderGeometry(r * 0.5, r * 0.6, 0.16, 12), 0x3a3048, { at: [0, 0.08, 0], top: PALETTE.ember }),
    ]);
  },

  /** Conduta com juntas de latão. */
  pipe(o, random) {
    const { radius: r, height: h } = o;
    const span = spanOf(o);
    const y = Math.max(r * 0.9, h * 0.5);
    return merge([
      part(new CylinderGeometry(r * 0.82, r * 0.82, span, 14), 0x5d587c, { at: [0, y, 0], rotate: [0, 0, Math.PI / 2], metal: 0.5, top: 0x9a94ba }),
      ...[-0.46, -0.05, 0.42].map((x) => part(new CylinderGeometry(r, r, 0.2, 14), BRASS, { ...METAL, at: [x * span, y, 0], rotate: [0, 0, Math.PI / 2] })),
      ...[-0.3, 0.26].map((x) => block([0.24, y * 1.1, r * 2], random, { at: [x * span, y * 0.4, 0] }, 0x5a5470)),
      part(new CylinderGeometry(r * 0.3, r * 0.3, r * 0.9, 8), IRON, { at: [span * 0.18, y + r, 0], metal: 0.6 }), part(new TorusGeometry(r * 0.46, 0.045, 5, 14), BRASS, { ...METAL, at: [span * 0.18, y + r * 1.5, 0], rotate: [Math.PI / 2, 0, 0] }),
    ]);
  },

  /** Sebe coberta de neve. */
  hedge(o, random) {
    const { radius: r, height: h } = o;
    const span = spanOf(o);
    const count = Math.max(3, Math.round(span / (r * 1.1)));
    return merge(Array.from({ length: count }, (_, i) => {
      const x = -span / 2 + ((i + 0.5) / count) * span;
      const size = r * (1.02 + random() * 0.2);
      return [
        part(new IcosahedronGeometry(size, 1), 0x3f6a72, { at: [x, h * 0.46, jitter(random, r * 0.3)], scale: [1, h / r / 2, 0.95], flat: true, top: 0x6f9a9c }),
        part(new SphereGeometry(size * 0.86, 10, 6, 0, TURN, 0, Math.PI * 0.42), 0xeef4ff, { at: [x, h * 0.66, 0], scale: [1.06, 0.72, 1.02] }),
        ...(random() < 0.6 ? [part(new SphereGeometry(0.07, 7, 5), 0xc97aa0, { at: [x + jitter(random, r), h * 0.62, r * 0.85] })] : []),
      ];
    }).flat());
  },

  /** Vaso de jardim com uma roseira de gelo. */
  urn({ radius: r, height: h }, random) {
    return merge([
      part(lathe([[r * 0.72, 0], [r * 0.7, h * 0.08], [r * 0.34, h * 0.16], [r * 0.4, h * 0.24], [r * 0.95, h * 0.5], [r * 0.9, h * 0.62], [r * 1.05, h * 0.68], [r * 0.8, h * 0.7]], 18), PALETTE.stone[1]!, { top: 0xf2f4ff }),
      part(new SphereGeometry(r * 0.88, 12, 7, 0, TURN, 0, Math.PI * 0.5), 0xeaf1ff, { at: [0, h * 0.66, 0], scale: [1, 0.5, 1] }),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * TURN + jitter(random, 0.5);
        return part(taperedTube([[0, h * 0.68, 0], [Math.cos(a) * r * 0.4, h * 0.94, Math.sin(a) * r * 0.4], [Math.cos(a) * r * 0.9, h * (1 + random() * 0.24), Math.sin(a) * r * 0.9]], (t) => 0.05 * (1 - t * 0.7), { segments: 6, sides: 5 }), 0x8f86aa, { top: 0xdfe9ff });
      }),
      ...Array.from({ length: 4 }, (_, i) => part(new IcosahedronGeometry(0.1, 0), PALETTE.timeBright, { at: [Math.cos(i * 1.7) * r * 0.75, h * (1.02 + 0.05 * i), Math.sin(i * 1.7) * r * 0.75], glow: 0.7, flat: true })),
    ]);
  },

  /** Barraca de feira às riscas. */
  booth({ radius: r, height: h }) {
    const stripes = 12;
    return merge([
      part(bevelBox(r * 1.5, h * 0.4, r * 1.5, 0.04), 0x5a3f7a, { at: [0, h * 0.2, 0], top: 0xe0b45e }),
      part(new BoxGeometry(r * 1.62, 0.08, r * 1.62), GOLD, { at: [0, h * 0.41, 0], metal: 0.5 }),
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => part(new CylinderGeometry(0.05, 0.05, h * 0.5, 6), PAPER, { at: [x * r * 0.7, h * 0.6, z * r * 0.7] }))),
      ...Array.from({ length: stripes }, (_, i) => part(new ConeGeometry(r * 1.2, h * 0.34, 1, 1, true, (i / stripes) * TURN, TURN / stripes), i % 2 ? PAPER : 0x9a4a8a, { at: [0, h * 0.98, 0] })),
      ...Array.from({ length: stripes }, (_, i) => part(new SphereGeometry(r * 0.17, 7, 5), i % 2 ? PAPER : 0x9a4a8a, { at: [Math.cos(((i + 0.5) / stripes) * TURN) * r * 1.13, h * 0.8, Math.sin(((i + 0.5) / stripes) * TURN) * r * 1.13], scale: [1, 0.7, 1] })),
      part(new SphereGeometry(0.09, 8, 6), BRIGHT, { at: [0, h * 1.18, 0], metal: 1 }),
      ...[-0.3, 0.1, 0.4].map((x, i) => part(new SphereGeometry(0.11, 8, 6), COVERS[i + 1]!, { at: [x * r, h * 0.47, r * 0.4] })),
    ]);
  },

  /** Tambor de desfile. */
  drum({ radius: r, height: h }) {
    return merge([
      part(new CylinderGeometry(r, r, h * 0.86, 20), 0x7a3f8a, { at: [0, h * 0.45, 0] }),
      ...[0.06, 0.84].map((y) => part(new CylinderGeometry(r * 1.06, r * 1.06, h * 0.12, 20), GOLD, { at: [0, h * y, 0], metal: 0.6 })),
      part(new CylinderGeometry(r * 0.98, r * 0.98, 0.04, 20), PAPER, { at: [0, h * 0.92, 0] }),
      ...Array.from({ length: 12 }, (_, i) => part(new CylinderGeometry(0.02, 0.02, h * 0.76, 4), PAPER, { at: [Math.cos((i / 12) * TURN) * r * 1.03, h * 0.45, Math.sin((i / 12) * TURN) * r * 1.03], rotate: [0, (-i / 12) * TURN, 0, ].map((v, k) => (k === 2 ? (i % 2 ? 0.28 : -0.28) : v)) as unknown as Triple })),
      ...[-0.3, 0.25].map((x) => part(new CylinderGeometry(0.035, 0.03, r * 1.3, 6), PLANK, { at: [x * r, h * 0.97, 0], rotate: [Math.PI / 2, 0, x * 2] })),
    ]);
  },

  /** Um pedaço de tempo solidificado. */
  shard({ radius: r, height: h }, random) {
    const lean = jitter(random, 0.3);
    return merge([
      part(new ConeGeometry(r * 0.86, h, 5), 0x4b4390, { at: [0, h * 0.46, 0], rotate: [lean, random() * 3, -lean], flat: true, top: 0xa79cf0 }),
      ...Array.from({ length: 4 }, (_, i) => {
        const a = (i / 4) * TURN + jitter(random, 0.8);
        const tall = h * (0.3 + random() * 0.26);
        return part(new ConeGeometry(r * 0.36, tall, 4), 0x5a50a8, { at: [Math.cos(a) * r * 0.76, tall * 0.4, Math.sin(a) * r * 0.76], rotate: [Math.sin(a) * 0.4, a, -Math.cos(a) * 0.4], flat: true, top: 0xc6bcff });
      }),
      part(new BoxGeometry(0.05, h * 0.5, 0.05), PALETTE.time, { at: [0, h * 0.5, r * 0.5], rotate: [-0.28 + lean, 0, 0.1], glow: 1 }),
    ]);
  },
};

const ruins: Record<string, Ruin> = {
  /** Uma ala inteira de estantes que se soltou com o chão. */
  books(random, ground) {
    const o = { model: 'shelf', a: { x: -1.6, z: 0 }, b: { x: 1.6, z: 0 }, radius: 0.5, height: 2.7 } as ObstacleConfig;
    return merge([
      underside(2.3, 2.4, random, ground, [1.1, 1, 0.8]), turf(2.3, random, ground, [1.1, 1, 0.8]),
      obstacles.shelf!(o, random).rotateZ(0.1),
      ...Array.from({ length: 12 }, () => part(new BoxGeometry(0.28, 0.02, 0.36), PAPER, { at: [jitter(random, 5), 1 + random() * 3.4, jitter(random, 3)], rotate: [random() * 3, random() * 3, random() * 3] })),
    ]);
  },
  /** Barco que ficou suspenso a meio da onda. */
  boat(random) {
    return merge([
      ...hull(5.4, 2, 1.3, random).map((g) => g.rotateZ(0.16)),
      part(new CylinderGeometry(0.08, 0.11, 4.4, 7), TIMBER, { at: [-0.3, 2.6, 0], rotate: [0, 0, 0.16] }),
      part(bevelPrism([[0, 0], [1.7, 0.1], [0.1, 2.7]], 0.05, 0.01), 0xd8d2e6, { at: [-0.55, 1.7, 0], rotate: [0, 0, 0.16], top: 0xffffff }),
      ...Array.from({ length: 9 }, (_, i) => part(new SphereGeometry(0.16 + random() * 0.2, 7, 5), 0x9fd6e0, { at: [-2.6 + i * 0.65, -0.3 - random() * 0.5, jitter(random, 1.6)], flat: true, top: 0xeaffff })),
    ]);
  },
  /** Roda dentada do tamanho de uma casa. */
  gear(random, ground) {
    return merge([
      underside(1.6, 1.8, random, ground), turf(1.6, random, ground, [1, 1, 1]),
      ...gear(2.1, 0.34, 18, BRASS, { ...METAL }).map((g) => g.rotateY(0.4).translate(0, 1.7, 0)),
      ...gear(1, 0.26, 11, GOLD, { ...METAL }).map((g) => g.rotateX(-1.1).translate(1.5, 0.35, 0.7)),
      ...Array.from({ length: 4 }, () => boulder(0.2 + random() * 0.15, random, { at: [jitter(random, 2.4), 0.12, jitter(random, 2.4)] })),
    ]);
  },
  /** Tenda de circo, com a bandeira parada a meio do vento. */
  tent(random, ground) {
    const stripes = 14;
    return merge([
      underside(2.5, 2.4, random, ground), turf(2.5, random, ground, [1, 1, 1]),
      ...Array.from({ length: stripes }, (_, i) => part(new CylinderGeometry(1.7, 1.95, 1.5, 1, 1, true, (i / stripes) * TURN, TURN / stripes), i % 2 ? 0xe8dcf2 : 0x8a4a96, { at: [0, 0.75, 0] })),
      ...Array.from({ length: stripes }, (_, i) => part(new ConeGeometry(2.15, 1.9, 1, 1, true, (i / stripes) * TURN, TURN / stripes), i % 2 ? 0x8a4a96 : 0xe8dcf2, { at: [0, 2.42, 0] })),
      part(new CylinderGeometry(0.04, 0.04, 1.1, 5), GOLD, { at: [0, 3.8, 0], metal: 1 }), part(bevelPrism([[0, 0], [0.85, 0.12], [0.6, 0.24], [0.85, 0.4], [0, 0.42]], 0.03, 0.005), PALETTE.time, { at: [0.03, 3.85, 0], glow: 0.3 }),
      part(new BoxGeometry(0.7, 1.15, 0.1), 0x241c44, { at: [0, 0.58, 1.86] }),
    ]);
  },
};

Object.assign(OBSTACLE_MODELS, obstacles);
Object.assign(RUIN_MODELS, ruins);
