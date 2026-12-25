import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { arcOutline, bevelBox, bevelPrism, lathe, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { block, boulder, gear } from './props.ts';

type Random = () => number;
type Pieces = BufferGeometry[];

/** Meia largura da passagem, e a altura a que se penduram as lanternas. */
export const GATE = { half: 1.95, lantern: 2.32 };
/** Altura de cada batente, e a que distância do chão. */
const LEAF = { height: 1.5, lift: 0.16 };
const TURN = Math.PI * 2;
const IRON = { metal: 0.5, top: 0x5a5488 } as const;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;
const SNOW = 0xeaf4ff;

interface Style {
  /** Um poste, com a base na origem. */
  post(random: Random): Pieces;
  /** O que passa por cima, de poste a poste. */
  over?(random: Random): Pieces;
  leaf: 'stakes' | 'bars' | 'planks';
  /** Madeira ou ferro dos batentes. */
  tone: number;
  light: number;
}

const log = (random: Random, height: number, color: number, top: number, thick = 0.24): BufferGeometry =>
  part(taperedTube([[0, -0.1, 0], [(random() - 0.5) * 0.08, height * 0.5, 0], [(random() - 0.5) * 0.1, height, 0]], (t) => thick * (1.12 - 0.22 * t), { segments: 5, sides: 8 }), color, { top });
/** Uma corda de um poste ao outro, com `sag` metros de barriga. */
const rope = (y: number, sag: number, color = 0xb9a184, thick = 0.035): BufferGeometry =>
  part(taperedTube([-1, -0.5, 0, 0.5, 1].map((t): Triple => [t * GATE.half, y - sag * (1 - t * t), 0]), () => thick, { segments: 12, sides: 5 }), color);
const pier = (random: Random, rows: number, wide = 0.62): Pieces => [
  block([wide + 0.26, 0.26, wide + 0.26], random, { at: [0, 0.1, 0] }, PALETTE.stoneDark),
  ...Array.from({ length: rows }, (_, row) => block([wide, 0.42, wide], random, { at: [0, 0.42 + row * 0.41, 0], rotate: [0, (random() - 0.5) * 0.08, 0] })),
];
const capped = (random: Random, rows: number, color: number = PALETTE.stoneDark): Pieces => [...pier(random, rows), block([0.86, 0.17, 0.86], random, { at: [0, 0.3 + rows * 0.41, 0] }, color)];

const stone: Style = {
  post: (random) => [...capped(random, 4), part(new SphereGeometry(0.2, 10, 8), PALETTE.brass, { ...BRASS, at: [0, 2.2, 0] })],
  leaf: 'bars', tone: PALETTE.iron, light: PALETTE.gold,
};

const STYLES: Record<string, Style> = {
  woods: {
    post: (random) => [
      log(random, 2.6, PALETTE.bark, PALETTE.barkLight, 0.26),
      ...[0.5, 1.75].map((y) => part(new TorusGeometry(0.27, 0.045, 5, 14).rotateX(Math.PI / 2), 0xb9a184, { at: [0, y, 0] })),
      ...[0, 1, 2].map((i) => boulder(0.2 + random() * 0.1, random, { at: [Math.cos(i * 2.1) * 0.4, 0.06, Math.sin(i * 2.1) * 0.36] })),
    ],
    over: (random) => [part(taperedTube([[-2.5, 2.5, 0], [-0.9, 2.66, 0.04], [0.8, 2.6, 0], [2.5, 2.72, 0]], () => 0.13, { segments: 9, sides: 7 }), PALETTE.bark, { top: PALETTE.barkLight }), rope(2.5, 0.34 + random() * 0.1)],
    leaf: 'stakes', tone: PALETTE.bark, light: PALETTE.gold,
  },
  sanctuary: {
    post: (random) => pier(random, 5, 0.66),
    over: (random) => Array.from({ length: 11 }, (_, i) => {
      const [from, to] = [(i / 11) * Math.PI + 0.012, ((i + 1) / 11) * Math.PI - 0.012];
      return part(bevelPrism(arcOutline(GATE.half - 0.3, GATE.half + (i === 5 ? 0.42 : 0.26), from, to, 2), 0.58, 0.04), PALETTE.stone[Math.floor(random() * 3)]!, { at: [0, 2.24, -0.29], top: PALETTE.stone[2] });
    }),
    leaf: 'bars', tone: PALETTE.iron, light: PALETTE.gold,
  },
  harbor: {
    post: (random) => [
      log(random, 2.7, 0x55485e, 0x8a7f92, 0.28),
      ...[1.5, 1.6, 1.7, 1.8].map((y) => part(new TorusGeometry(0.285, 0.05, 5, 14).rotateX(Math.PI / 2), 0xc9b48e, { at: [0, y, 0] })),
      part(new TorusGeometry(0.3, 0.085, 7, 16), 0xe9e3d8, { at: [0, 0.98, -0.3], top: 0xffffff }),
    ],
    over: () => [rope(2.42, 0.42), ...[-0.62, -0.2, 0.24, 0.66].map((t, i) => part(new SphereGeometry(0.13, 9, 7), i % 2 ? 0x3a6a86 : 0xe9e3d8, { at: [t * GATE.half, 2.42 - 0.42 * (1 - t * t) - 0.1, 0], top: i % 2 ? 0x7fb0c0 : 0xffffff }))],
    leaf: 'planks', tone: 0x6a5a68, light: PALETTE.time,
  },
  foundry: {
    post: (random) => [
      ...pier(random, 1, 0.76),
      part(bevelBox(0.42, 2.1, 0.42, 0.04), PALETTE.iron, { ...IRON, at: [0, 1.75, 0] }),
      ...[1.1, 1.8, 2.5].flatMap((y) => [-1, 1].map((side) => part(new SphereGeometry(0.05, 6, 5), PALETTE.brass, { ...BRASS, at: [side * 0.12, y, -0.22] }))),
    ],
    over: () => [
      part(bevelBox(GATE.half * 2 + 0.9, 0.34, 0.36, 0.05), PALETTE.iron, { ...IRON, at: [0, 2.82, 0] }),
      ...gear(0.52, 0.14, 13, PALETTE.brass, { metal: 0.9 }).map((g) => g.translate(0, 2.86, -0.34)),
    ],
    leaf: 'bars', tone: PALETTE.iron, light: 0xffd9a0,
  },
  winter: {
    post: (random) => [...capped(random, 4), part(new SphereGeometry(0.44, 12, 6, 0, TURN, 0, Math.PI / 2).scale(1, 0.5, 1), SNOW, { at: [0, 2, 0], top: 0xffffff }), boulder(0.34, random, { at: [0.42, 0, 0.1], top: 0xffffff }, SNOW)],
    leaf: 'bars', tone: PALETTE.iron, light: 0xbfe6ff,
  },
  carnival: {
    post: () => [
      ...Array.from({ length: 7 }, (_, i) => part(new CylinderGeometry(0.21, 0.21, 0.37, 12), i % 2 ? 0xf2e6d6 : 0x9a4fa8, { at: [0, 0.18 + i * 0.37, 0], top: i % 2 ? 0xffffff : 0xc27fd0 })),
      part(new SphereGeometry(0.29, 12, 9), PALETTE.brass, { ...BRASS, at: [0, 2.78, 0] }),
      part(lathe([[0.4, 0], [0.36, 0.1], [0.24, 0.16]], 12), 0x6b3a86, { at: [0, 0, 0] }),
    ],
    over: () => [
      rope(2.62, 0.4, 0xf2e6d6, 0.028),
      ...Array.from({ length: 9 }, (_, i) => {
        const t = -0.88 + i * 0.22;
        return part(new ConeGeometry(0.16, 0.34, 3).scale(1, 1, 0.16).rotateX(Math.PI), [0x9a4fa8, 0xf0c25a, 0x5aa6d8][i % 3]!, { at: [t * GATE.half, 2.62 - 0.4 * (1 - t * t) - 0.19, 0] });
      }),
    ],
    leaf: 'planks', tone: 0x7a4690, light: PALETTE.gold,
  },
  paradox: {
    post: (random) => [...pier(random, 2, 0.6), ...[0, 1, 2].map((i) => block([0.6, 0.38, 0.6], random, { at: [(random() - 0.5) * 0.34, 1.5 + i * 0.52, (random() - 0.5) * 0.3], rotate: [(random() - 0.5) * 0.4, random(), (random() - 0.5) * 0.4] }))],
    over: (random) => [-1.3, -0.45, 0.42, 1.28].map((x) => block([0.78, 0.36, 0.54], random, { at: [x, 3.02 + Math.cos(x) * 0.3, 0], rotate: [0, (random() - 0.5) * 0.5, -x * 0.2] })),
    leaf: 'planks', tone: 0x4c4390, light: PALETTE.violet,
  },
  stone,
};
const styleOf = (look: string): Style => STYLES[look] ?? stone;

STYLES.green = STYLES.woods!;

/** O que está sempre de pé: os dois postes, o que os liga, e uma lanterna em cada um. */
export function gatePosts(look: string, random: Random): Pieces {
  const { post, over } = styleOf(look);
  return [
    ...[-1, 1].flatMap((side) => [
      ...post(random).map((piece) => piece.translate(side * (GATE.half + 0.12), 0, 0)),
      // A lanterna pende para o lado de dentro do mapa, onde se vê de longe.
      part(taperedTube([[0, 0.34, 0.1], [0, 0.4, -0.22], [0, 0.26, -0.42]], () => 0.028, { segments: 6, sides: 5 }), PALETTE.iron, { ...IRON, at: [side * (GATE.half + 0.12), GATE.lantern - 0.12, -0.1] }),
      part(new CylinderGeometry(0.03, 0.15, 0.1, 6), PALETTE.iron, { ...IRON, at: [side * (GATE.half + 0.12), GATE.lantern + 0.1, -0.52] }),
      part(new CylinderGeometry(0.115, 0.09, 0.05, 6), PALETTE.iron, { ...IRON, at: [side * (GATE.half + 0.12), GATE.lantern - 0.2, -0.52] }),
    ]),
    ...(over?.(random) ?? []),
  ];
}
export const lampAt = (side: number): Triple => [side * (GATE.half + 0.12), GATE.lantern - 0.05, -0.62];
export const lanternGlass = (): BufferGeometry => new CylinderGeometry(0.105, 0.085, 0.24, 6);
export const gateLight = (look: string): number => styleOf(look).light;

/** Um batente, com os gonzos na origem e a abrir para o lado de `side`. */
export function gateLeaf(look: string, side: number, random: Random): Pieces {
  const { leaf, tone } = styleOf(look);
  const wide = GATE.half - 0.14;
  const along = (t: number): number => side * -(0.12 + t * (wide - 0.12));
  const { height: h, lift } = LEAF;
  const iron = leaf === 'bars';
  const paint = iron ? IRON : { top: leaf === 'stakes' ? PALETTE.barkLight : undefined };
  const rail = (y: number, thick = 0.1) => part(bevelBox(wide, thick, 0.09, 0.02), tone, { ...paint, at: [along(0.5), y, 0] });
  const count = leaf === 'planks' ? 5 : 6;
  const uprights = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const tall = h + (iron ? 0.24 * Math.sin(t * Math.PI * 0.5) : (random() - 0.5) * 0.14);
    const at: Triple = [along(t), lift + tall / 2, leaf === 'planks' ? -0.05 : 0];
    if (iron) return [part(new CylinderGeometry(0.035, 0.035, tall, 6), tone, { ...paint, at }), part(new ConeGeometry(0.07, 0.18, 5), PALETTE.brass, { ...BRASS, at: [at[0], lift + tall + 0.08, 0] })];
    if (leaf === 'stakes') return [part(new CylinderGeometry(0.05, 0.085, tall, 6), tone, { ...paint, at, rotate: [0, 0, (random() - 0.5) * 0.06] })];
    return [part(bevelBox((wide - 0.1) / count - 0.03, tall, 0.07, 0.015, 0.01, random), tone, { at, rotate: [0, 0, (random() - 0.5) * 0.03] })];
  }).flat();
  return [rail(lift + 0.28), rail(lift + h * 0.78), ...uprights, part(new BoxGeometry(wide * 0.98, 0.07, 0.05), tone, { ...paint, at: [along(0.5), lift + h * 0.52, 0.02], rotate: [0, 0, side * 0.42] })];
}
/** O fecho: um mostrador pequeno, sem horas, preso ao batente da esquerda. */
export const gateLock = (): Pieces => [
  part(bevelPrism(arcOutline(0.2, 0.29, 0, TURN * 0.999, 22), 0.07, 0.015), PALETTE.brass, { ...BRASS, at: [0, 0, -0.03] }),
  part(new CylinderGeometry(0.21, 0.21, 0.04, 18).rotateX(Math.PI / 2), PALETTE.stoneDark, {}),
];
