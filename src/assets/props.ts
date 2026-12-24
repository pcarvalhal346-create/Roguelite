import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { ObstacleConfig } from '../config/index.ts';
import { arcOutline, bevelBox, bevelPrism, merge, part, type PartOptions, taperedTube, type Triple, turned } from './geometry.ts';
import { PALETTE } from './palette.ts';

type Random = () => number;
type Outline = readonly (readonly [number, number])[];

const TURN = Math.PI * 2;
/** Madeira que o tempo parado transformou em pedra. */
const PETRIFIED = 0x7b6f96;
const PETRIFIED_LIGHT = 0xb9aebb;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;
const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
const jitter = (random: Random, amount: number): number => (random() - 0.5) * amount;

/** Bloco de pedra talhada, com as arestas gastas. */
export function block(size: Triple, random: Random, options: PartOptions = {}, color: number = pick(PALETTE.stone, random)): BufferGeometry {
  return part(bevelBox(...size, Math.min(0.055, Math.min(...size) * 0.22), 0.016, random), color, options);
}

/** Rocha facetada. */
export function boulder(radius: number, random: Random, options: PartOptions = {}, color: number = pick(PALETTE.stone, random)): BufferGeometry {
  const shift = random() * 9;
  const rough = (a: number, level: number) => 1 + 0.16 * Math.sin(a * 3 + shift + level * 2) + 0.1 * Math.sin(a * 5 - shift * 2 + level);
  return part(
    turned(
      ([[0.62, -0.62], [0.98, -0.2], [0.94, 0.26], [0.52, 0.68]] as const).map(([r, y], level) => (a: number) => [radius * r * rough(a, level), radius * y] as const),
      7,
    ),
    color,
    options,
  );
}

/** Coluna canelada. `cut` é a altura do pedaço que falta de um dos lados do topo. */
function column(radius: number, height: number, cut: number, random: Random): BufferGeometry {
  const side = random() * TURN;
  const flute = (k: number) => (k % 2 ? 0.9 : 1);
  const broken = (a: number, k: number) => height - cut * (0.5 + 0.5 * Math.cos(a - side)) - (cut ? 0.12 * Math.sin(k * 2.7 + side * 3) : 0);
  return turned(
    [
      (_, k) => [radius * 1.02 * flute(k), 0],
      (a, k) => [radius * 0.92 * flute(k), broken(a, k) - 0.05],
      (a, k) => [radius * 0.8 * flute(k), broken(a, k)],
      (a, k) => [radius * 0.35, broken(a, k) - (cut ? 0.1 : 0)],
    ],
    18,
  );
}

const ring = (radius: number, height: number): BufferGeometry =>
  turned([() => [radius * 0.94, 0], () => [radius, height * 0.25], () => [radius, height * 0.75], () => [radius * 0.94, height]], 18, false);

/** Roda dentada no plano XY, centrada na origem. */
export function gear(radius: number, depth: number, teeth: number, color: number, options: PartOptions = {}): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TURN;
    pieces.push(part(bevelPrism(arcOutline(radius * 0.66, radius * 0.86, a, a + TURN / 4, 6), depth, depth * 0.2), color, options));
    pieces.push(part(new BoxGeometry(radius * 0.6, radius * 0.11, depth * 0.7), color, { ...options, at: [Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, depth * 0.4], rotate: [0, 0, a] }));
  }
  for (let i = 0; i < teeth; i++) {
    const a = ((i + 0.5) / teeth) * TURN;
    pieces.push(part(new BoxGeometry(radius * 0.2, (radius * 3.4) / teeth, depth * 0.86), color, { ...options, at: [Math.cos(a) * radius * 0.92, Math.sin(a) * radius * 0.92, depth * 0.45], rotate: [0, 0, a] }));
  }
  pieces.push(part(new CylinderGeometry(radius * 0.17, radius * 0.17, depth * 1.4, 10), color, { ...options, at: [0, 0, depth * 0.5], rotate: [Math.PI / 2, 0, 0] }));
  return pieces;
}

/** Obstáculos: o tamanho vem dos dados, para o que se vê coincidir com o que trava. */
export const OBSTACLE_MODELS: Record<string, (o: ObstacleConfig, random: Random) => BufferGeometry> = {
  /** Coluna da antiga galeria dos relojoeiros, com um aro de latão. */
  pillar({ radius: r, height: h }, random) {
    const lean = jitter(random, 0.05);
    const pose = { rotate: [lean, random() * 6, lean] as Triple };
    const pieces = [
      part(turned([() => [r * 1.16, -0.04], () => [r * 1.16, 0.13], () => [r * 1.08, 0.19]], 8), PALETTE.stoneDark, { top: PALETTE.stone[1] }),
      part(ring(r * 1.02, 0.13), PALETTE.stone[1], { at: [0, 0.19, 0] }),
      part(column(r * 0.86, h + 0.35, h * 0.36, random), PALETTE.stone[1], { ...pose, at: [0, 0.28, 0], top: PALETTE.stone[2] }),
      part(ring(r * 0.93, 0.12), PALETTE.brass, { ...BRASS, at: [0, 0.3 + h * 0.5, 0], rotate: [lean, 0, lean] }),
      part(ring(r * 0.93, 0.05), PALETTE.brass, { ...BRASS, at: [0, 0.3 + h * 0.5 + 0.18, 0], rotate: [lean, 0, lean] }),
    ];
    // O que caiu do topo ficou encostado à base.
    for (let i = 0; i < 4; i++) {
      const a = random() * TURN;
      const size = r * (0.2 + random() * 0.2);
      pieces.push(block([size * 1.5, size, size * 1.2], random, { at: [Math.cos(a) * r * 1.1, size * 0.4, Math.sin(a) * r * 1.1], rotate: [jitter(random, 0.8), random() * 6, jitter(random, 0.8)] }));
    }
    return merge(pieces);
  },

  /** Monte de cantaria com uma roda dentada meio enterrada. */
  rubble({ radius: r, height: h }, random) {
    const pieces = [
      boulder(r * 0.62, random, { at: [-r * 0.18, h * 0.3, -r * 0.1], scale: [1.1, h / r, 1] }),
      block([r * 0.95, h * 0.42, r * 0.7], random, { at: [r * 0.3, h * 0.34, r * 0.3], rotate: [0.22, 0.6, -0.3] }),
      block([r * 0.7, h * 0.36, r * 0.55], random, { at: [-r * 0.3, h * 0.78, r * 0.05], rotate: [-0.2, 1.9, 0.24] }),
      ...gear(r * 0.6, 0.12, 11, PALETTE.brass, { ...BRASS }).map((g) => g.rotateX(-0.5).rotateY(0.9).translate(r * 0.36, h * 0.5, -r * 0.36)),
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TURN + jitter(random, 0.5);
      const size = r * (0.17 + random() * 0.2);
      const at: Triple = [Math.cos(a) * r * 0.86, size * 0.42, Math.sin(a) * r * 0.86];
      const rotate: Triple = [jitter(random, 0.9), random() * 6, jitter(random, 0.9)];
      pieces.push(i % 3 ? block([size * 1.7, size, size * 1.2], random, { at, rotate }) : boulder(size, random, { at, rotate }));
    }
    return merge(pieces);
  },

  /** Muro em fiadas desencontradas, a desfazer-se nas pontas. */
  wall({ a, b = a, radius: r, height: h }, random) {
    const span = Math.hypot(b.x - a.x, b.z - a.z) + r * 1.7;
    const rows = Math.max(2, Math.round(h / 0.36));
    const tall = h / rows;
    const pieces: BufferGeometry[] = [];
    for (let row = 0; row < rows; row++) {
      const reach = (span / 2) * (1 - (row / rows) ** 2 * 0.34);
      const count = Math.round((reach * 2) / 0.66);
      const width = (reach * 2) / count;
      for (let i = 0; i < count; i++) {
        const top = row === rows - 1;
        if (top && random() < 0.3) continue;
        pieces.push(
          block([width - 0.03, tall - 0.025, r * (1.6 - row * 0.06)], random, {
            at: [-reach + (i + 0.5) * width + (row % 2 ? width * 0.16 : 0), tall * (row + 0.5), jitter(random, 0.05)],
            rotate: [0, jitter(random, 0.09), top ? jitter(random, 0.08) : 0],
          }),
        );
      }
    }
    for (const side of [-1, 1]) {
      const size = r * 0.7;
      pieces.push(block([size * 1.4, size * 0.8, size], random, { at: [side * (span / 2 + 0.02), size * 0.3, side * r * 0.5], rotate: [0.2, random() * 3, side * 0.3] }));
    }
    return merge(pieces);
  },
};

/** Obstáculos da floresta: madeira que virou pedra, e pedra que se lembra das horas. */
Object.assign(OBSTACLE_MODELS, {
  /** Tronco cortado: os anéis lá dentro são os de um mostrador. */
  stump({ radius: r, height: h }: ObstacleConfig, random: Random) {
    const shift = random() * 9;
    const ridge = (a: number, k: number) => (k % 2 ? 0.93 : 1.03) + 0.05 * Math.sin(a * 3 + shift);
    const cut = (a: number) => h + 0.1 * Math.sin(a + shift);
    const top = h + 0.02;
    const pieces = [
      part(turned([(a, k) => [r * 1.3 * ridge(a, k), -0.05], (a, k) => [r * 1.02 * ridge(a, k), h * 0.28], (a, k) => [r * 0.94 * ridge(a, k), h * 0.7], (a, k) => [r * 0.98 * ridge(a, k), cut(a)], (a) => [r * 0.84, cut(a) - 0.05]], 20), PETRIFIED, { top: PETRIFIED_LIGHT }),
      part(new CylinderGeometry(r * 0.88, r * 0.88, 0.1, 24), 0xd8cbb8, { at: [0, top - 0.06, 0] }),
      ...[0.7, 0.47, 0.25].map((d) => part(bevelPrism(arcOutline(r * d, r * (d + 0.035), random() * TURN, random() * TURN + TURN * 0.8, 22), 0.03, 0.004), 0xa58f84, { rotate: [-Math.PI / 2, 0, 0], at: [0, top - 0.02, 0] })),
    ];
    for (let hour = 0; hour < 12; hour++) {
      const a = (hour / 12) * TURN;
      pieces.push(part(new BoxGeometry(r * (hour % 3 ? 0.09 : 0.16), 0.03, r * 0.035), PALETTE.brass, { ...BRASS, at: [Math.cos(a) * r * 0.78, top, Math.sin(a) * r * 0.78], rotate: [0, -a, 0] }));
    }
    for (const [a, length, width] of [[0.9, 0.36, 0.05], [2.7, 0.56, 0.035]] as const) {
      pieces.push(part(new BoxGeometry(r * length, 0.03, r * width), 0xfff0c8, { metal: 0.6, glow: 0.25, at: [Math.cos(a) * r * length * 0.5, top + 0.02, Math.sin(a) * r * length * 0.5], rotate: [0, -a, 0] }));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TURN + jitter(random, 0.5);
      const d = r * (1.5 + random() * 0.4);
      const side = a + jitter(random, 0.7);
      pieces.push(part(taperedTube([[Math.cos(a) * r * 0.7, h * 0.34, Math.sin(a) * r * 0.7], [Math.cos(a) * r * 1.15, 0.12, Math.sin(a) * r * 1.15], [Math.cos(side) * d, -0.06, Math.sin(side) * d]], (t) => r * (0.24 - 0.17 * t), { segments: 5, sides: 6 }), PETRIFIED, { top: PETRIFIED_LIGHT }));
    }
    return merge(pieces);
  },

  /** Pedra ao alto, com um relógio de sol gravado que ainda dá luz. */
  menhir({ radius: r, height: h }: ObstacleConfig, random: Random) {
    const lean = jitter(random, 0.12);
    const shift = random() * 9;
    const rough = (a: number, level: number) => 1 + 0.09 * Math.sin(a * 2 + shift + level) + 0.05 * Math.sin(a * 5 - shift);
    const levels = [[1.08, -0.05], [1, h * 0.2], [0.92, h * 0.55], [0.76, h * 0.86], [0.34, h * 1.02]] as const;
    const pieces = [
      part(turned(levels.map(([d, y], i) => (a: number) => [r * d * rough(a, i), y + (i > 2 ? 0.14 * Math.sin(a + shift) : 0)] as const), 9), 0x8d96b4, { top: 0xc8d0d8, rotate: [lean, 0, -lean] }),
      part(turned([() => [r * 1.12, 0], () => [r * 1.06, 0.16], () => [r * 0.9, 0.2]], 9), PALETTE.moss, { top: 0x9cc06a }),
    ];
    // O mostrador vê-se de cima e da frente, que é de onde a câmara olha.
    const facing = Math.PI / 4;
    const dial = [
      part(bevelPrism(arcOutline(r * 0.36, r * 0.42, 0, TURN * 0.999, 28), 0.03, 0.004), PALETTE.time, { glow: 1 }),
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TURN;
        return part(new BoxGeometry(r * 0.13, r * 0.045, 0.03), PALETTE.time, { glow: 1, at: [Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27, 0.015], rotate: [0, 0, a] });
      }),
      part(new BoxGeometry(r * 0.05, r * 0.32, 0.03), PALETTE.timeBright, { glow: 1, at: [0, r * 0.1, 0.02], rotate: [0, 0, 0.4] }),
    ];
    pieces.push(...dial.map((g) => g.rotateX(-0.22).translate(0, h * 0.62, r * 0.98).rotateY(facing)));
    for (let i = 0; i < 3; i++) {
      const a = random() * TURN;
      const size = r * (0.2 + random() * 0.16);
      pieces.push(boulder(size, random, { at: [Math.cos(a) * r * 1.25, size * 0.4, Math.sin(a) * r * 1.25] }, 0x9ba4bd));
    }
    return merge(pieces);
  },

  /** Raiz que sai da terra e volta a entrar. */
  root({ a, b = a, radius: r, height: h }: ObstacleConfig, random: Random) {
    const span = Math.hypot(b.x - a.x, b.z - a.z) + r;
    const half = span / 2;
    const pieces = [
      part(taperedTube([[-half - 0.4, -0.35, jitter(random, 0.3)], [-half * 0.72, h * 0.62, 0.05], [-half * 0.12, h * 0.82, -0.08], [half * 0.5, h * 0.62, 0.06], [half + 0.4, -0.35, jitter(random, 0.4)]], (t) => r * (1.02 - 0.34 * Math.abs(t - 0.4)), { segments: 16, sides: 8 }), PETRIFIED, { top: PETRIFIED_LIGHT }),
      part(taperedTube([[-half * 0.8, -0.2, r * 0.8], [-half * 0.2, h * 0.42, r * 0.7], [half * 0.4, h * 0.3, r * 0.85], [half * 0.86, -0.2, r * 0.9]], (t) => r * (0.5 - 0.2 * t), { segments: 11, sides: 6 }), PETRIFIED, { top: PETRIFIED_LIGHT }),
    ];
    for (let i = 0; i < 4; i++) {
      const x = -half + (i + 0.5) * (span / 4);
      const side = i % 2 ? 1 : -1;
      pieces.push(part(taperedTube([[x, h * 0.5, 0], [x + 0.15, h * 0.28, side * r], [x + jitter(random, 0.6), -0.1, side * r * 1.9]], (t) => r * (0.34 - 0.24 * t), { segments: 4, sides: 5 }), PETRIFIED, { top: PETRIFIED_LIGHT }));
    }
    return merge(pieces);
  },
});

/** O que ficou agarrado por baixo quando o chão se partiu. */
/** De que é feito o chão que se soltou: cada lugar tem o seu. */
export interface Ground {
  turf: number;
  turfTop: number;
  rock: number;
  rockTop: number;
  roof: number;
  roofTop: number;
}
export type Ruin = (random: Random, ground: Ground) => BufferGeometry;

export function underside(radius: number, depth: number, random: Random, ground: Ground, scale: Triple = [1, 1, 1]): BufferGeometry {
  const shift = random() * 9;
  const rough = (a: number, level: number) => 1 + 0.14 * Math.sin(a * 3 + shift + level * 1.7) + 0.1 * Math.sin(a * 7 - shift + level * 3);
  const levels = [[0.12, -1], [0.44, -0.72], [0.62, -0.62], [0.72, -0.34], [0.96, -0.26], [1, -0.04], [0.97, 0]] as const;
  return part(
    turned(levels.map(([r, y], i) => (a: number) => [radius * r * rough(a, i), depth * y] as const), 11),
    ground.rock,
    { top: ground.rockTop, scale },
  );
}

export const turf = (radius: number, random: Random, ground: Ground, scale: Triple): BufferGeometry => {
  const shift = random() * 9;
  const edge = (a: number) => radius * (1.02 + 0.07 * Math.sin(a * 5 + shift));
  return part(turned([(a) => [edge(a) * 1.02, -0.16 - 0.1 * Math.sin(a * 9)], (a) => [edge(a) * 1.04, 0.02], (a) => [edge(a) * 0.94, 0.09]], 18), ground.turf, { top: ground.turfTop, scale });
};

/** Água de telhado em telhas, com falhas junto à parte que falta. */
function tiles(width: number, length: number, at: Triple, slope: number, random: Random, missing: number, ground: Ground): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const [rows, columns] = [Math.round(length / 0.34), Math.round(width / 0.36)];
  const [cos, sin] = [Math.cos(slope), Math.sin(slope)];
  for (let row = 0; row < rows; row++) {
    for (let c = 0; c < columns; c++) {
      if (random() < missing * (c / columns) ** 2) continue;
      const along = (row + 0.5) * (length / rows) - length / 2;
      const z = (c + 0.5) * (width / columns) - width / 2;
      pieces.push(
        part(new BoxGeometry(length / rows + 0.09, 0.07, width / columns - 0.02), pick([ground.roof, ground.roof, ground.roofTop], random), {
          at: [at[0] + along * cos, at[1] + along * sin + jitter(random, 0.02), at[2] + z],
          rotate: [jitter(random, 0.06), 0, slope - 0.12],
        }),
      );
    }
  }
  return pieces;
}

export const RUIN_MODELS: Record<string, Ruin> = {
  /** Meia casa de enxaimel, cortada como se o resto nunca tivesse sido construído. */
  house(random, ground) {
    const beam = (size: Triple, at: Triple, rotate: Triple = [0, 0, 0]) => part(bevelBox(...size, 0.03, 0.01, random), PALETTE.timber, { at, rotate });
    const pieces = [
      underside(2.35, 2.6, random, ground, [1.05, 1, 0.95]),
      turf(2.35, random, ground, [1.05, 1, 0.95]),
      // Embasamento de pedra e paredes de cal.
      ...[-1.2, -0.4, 0.4, 1.2].map((x) => block([0.78, 0.42, 0.34], random, { at: [x, 0.24, -1.3] })),
      ...[-0.9, -0.1, 0.7].map((z) => block([0.34, 0.42, 0.78], random, { at: [-1.4, 0.24, z] })),
      part(bevelBox(3, 1.75, 0.2, 0.03), PALETTE.plaster, { at: [0, 1.3, -1.3] }),
      part(bevelBox(0.2, 1.75, 2.3, 0.03), PALETTE.plaster, { at: [-1.4, 1.3, -0.25] }),
      part(bevelPrism([[-1.5, 0], [1.4, 0], [0.62, 0.72], [0.1, 1.14], [-0.35, 0.78], [-0.7, 1.0]], 0.2), PALETTE.plaster, { at: [0, 2.15, -1.4] }),
      part(bevelPrism([[0, 0], [0.95, 0], [0.8, 0.55], [0.5, 0.5], [0.35, 1], [0, 1.15]], 0.2), PALETTE.plaster, { at: [1.32, 0.42, -0.4], rotate: [0, Math.PI / 2, 0] }),
      // Vigas.
      beam([3.2, 0.17, 0.3], [0, 2.2, -1.3]),
      beam([0.3, 0.17, 2.5], [-1.4, 2.2, -0.2]),
      ...[-1.42, -0.5, 0.5, 1.42].map((x) => beam([0.17, 1.8, 0.28], [x, 1.3, -1.3])),
      ...[0.2, 0.92].map((z) => beam([0.28, 1.8, 0.17], [-1.4, 1.3, z])),
      beam([0.12, 1.2, 0.26], [-0.96, 1.32, -1.3], [0, 0, 0.62]),
      beam([0.12, 1.2, 0.26], [0.97, 1.32, -1.3], [0, 0, -0.62]),
      beam([0.16, 0.16, 2.9], [-0.05, 3.3, -0.2], [0.04, 0, 0]),
      // Janela ainda acesa.
      part(new BoxGeometry(0.62, 0.78, 0.05), PALETTE.gold, { at: [0, 1.42, -1.18], glow: 0.55 }),
      beam([0.72, 0.07, 0.1], [0, 1.03, -1.15]),
      beam([0.05, 0.8, 0.08], [0, 1.42, -1.15]),
      beam([0.64, 0.05, 0.08], [0, 1.45, -1.15]),
      ...tiles(2.8, 1.9, [-0.86, 2.72, -0.2], 0.7, random, 0.5, ground),
      ...tiles(1.5, 1.7, [0.7, 2.76, -0.86], -0.7, random, 0.9, ground),
    ];
    // Pedaços que se foram embora e nunca chegaram a cair.
    for (let i = 0; i < 9; i++) {
      const at: Triple = [1.3 + random() * 1.6, 1.2 + random() * 2.3, -0.8 + random() * 2.2];
      const rotate: Triple = [random() * 3, random() * 3, random() * 3];
      const s = 0.16 + random() * 0.22;
      pieces.push(i % 3 ? block([s * 1.6, s, s], random, { at, rotate }) : part(new BoxGeometry(s * 1.8, 0.07, s * 1.5), ground.roof, { at, rotate }));
    }
    return merge(pieces);
  },

  chimney(random, ground) {
    const pieces = [underside(1.05, 1.5, random, ground), turf(1.05, random, ground, [1, 1, 1])];
    for (let row = 0; row < 6; row++) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TURN + (row % 2 ? 0 : 0.0001);
        const [x, z] = [Math.cos(a) * 0.26, Math.sin(a) * 0.26];
        if (row === 5 && i === 1) continue;
        pieces.push(block(i % 2 ? [0.76, 0.27, 0.26] : [0.26, 0.27, 0.3], random, { at: [x, 0.24 + row * 0.28, z] }));
      }
    }
    pieces.push(
      block([1, 0.16, 1], random, { at: [0, 1.86, 0], rotate: [0.03, 0.05, -0.02] }, PALETTE.stoneDark),
      part(turned([() => [0.17, 0], () => [0.13, 0.36], () => [0.18, 0.42], () => [0.16, 0.48]], 9), 0xb98a84, { at: [-0.18, 1.94, 0.08] }),
      part(turned([() => [0.15, 0], () => [0.12, 0.24], () => [0.16, 0.3]], 9), 0xb98a84, { at: [0.22, 1.94, -0.12], rotate: [0, 0, -0.12] }),
    );
    for (let i = 0; i < 6; i++) pieces.push(block([0.2, 0.14, 0.14], random, { at: [0.6 + random() * 0.6, 1.4 + random() * 1.5, jitter(random, 1.2)], rotate: [random() * 3, random() * 3, 0] }));
    return merge(pieces);
  },

  arch(random, ground) {
    const pieces = [underside(1.95, 1.9, random, ground, [1.1, 1, 0.62]), turf(1.95, random, ground, [1.1, 1, 0.62])];
    for (const [x, rows] of [[-1.25, 6], [1.25, 4]] as const) {
      pieces.push(block([0.86, 0.24, 0.8], random, { at: [x, 0.14, 0] }, PALETTE.stoneDark));
      for (let row = 0; row < rows; row++) {
        pieces.push(block([0.62, 0.38, 0.58], random, { at: [x + jitter(random, 0.03), 0.45 + row * 0.39, 0], rotate: [0, jitter(random, 0.1), 0] }));
      }
    }
    // Aduelas: a fiada para a meio do vão, e as que faltam pairam adiante.
    const stones = 9;
    for (let i = 0; i < stones; i++) {
      const loose = i < 3;
      const [from, to] = [(i / stones) * Math.PI + 0.012, ((i + 1) / stones) * Math.PI - 0.012];
      const middle = (from + to) / 2;
      const away = loose ? 0.22 + (3 - i) * 0.16 : 0;
      pieces.push(
        part(bevelPrism(arcOutline(0.95, i === 4 ? 1.7 : 1.56, from, to, 2), 0.58, 0.04), pick(PALETTE.stone, random), {
          at: [Math.cos(middle) * away, 2.68 + Math.sin(middle) * away + (loose ? 0.16 : 0), -0.29 + (loose ? jitter(random, 0.4) : 0)],
          rotate: loose ? [jitter(random, 0.3), jitter(random, 0.3), jitter(random, 0.3)] : [0, 0, 0],
        }),
      );
    }
    return merge(pieces);
  },

  steps(random, ground) {
    const pieces = [underside(1.5, 1.7, random, ground, [1, 1, 1.05]), turf(1.5, random, ground, [1, 1, 1.05])];
    for (let i = 0; i < 5; i++) {
      for (const side of [-1, 1]) {
        if (i === 4 && side === 1) continue;
        pieces.push(block([1.04, 0.3, 0.56], random, { at: [side * 0.53, 0.2 + i * 0.29, 0.9 - i * 0.52], rotate: [0, jitter(random, 0.05), 0] }));
        if (i > 1) pieces.push(block([1, 0.29 * i, 0.5], random, { at: [side * 0.52, 0.05 + 0.145 * i, 0.9 - i * 0.52] }, PALETTE.stoneDark));
      }
    }
    return merge(pieces);
  },
};

Object.assign(RUIN_MODELS, {
  /** Sino de torre, tombado, com o badalo de fora. */
  bell(random: Random, ground: Ground) {
    const profile = [[1.02, 0], [0.98, 0.16], [0.8, 0.46], [0.66, 0.9], [0.6, 1.3], [0.46, 1.56], [0.16, 1.68]] as const;
    const pose = { at: [0.1, 0.32, 0] as Triple, rotate: [0.16, 0, 0.5] as Triple };
    const inside = [[0.5, 1.4], [0.58, 0.9], [0.74, 0.46], [0.92, 0.14], [0.98, 0]] as const;
    return merge([
      underside(1.75, 2.1, random, ground),
      turf(1.75, random, ground, [1, 1, 1]),
      part(turned(profile.map(([d, y]) => () => [d, y] as const), 22), PALETTE.brass, { ...BRASS, ...pose }),
      part(turned(inside.map(([d, y]) => () => [d * 0.93, y] as const), 22), 0x6d4a3a, pose),
      ...[[0.95, 0.08], [0.74, 0.62], [0.63, 1.1]].map(([d, y]) => part(new TorusGeometry(d!, 0.035, 5, 26).rotateX(Math.PI / 2).translate(0, y!, 0), PALETTE.goldBright, { ...BRASS, ...pose })),
      part(new TorusGeometry(0.2, 0.06, 6, 12).translate(0, 1.84, 0), PALETTE.iron, { metal: 0.5, ...pose }),
      part(taperedTube([[0, 1.3, 0], [0.12, 0.5, 0.05], [0.2, -0.1, 0.1]], (t) => 0.05 + 0.12 * t ** 4, { segments: 7, sides: 6 }), PALETTE.iron, { metal: 0.5, ...pose }),
      ...Array.from({ length: 5 }, () => block([0.3, 0.2, 0.24], random, { at: [jitter(random, 2.6), 0.14, jitter(random, 2.6)], rotate: [jitter(random, 0.5), random() * 3, 0] })),
    ]);
  },

  /** Ponteiro gigante espetado numa ilha, com a roda que o movia. */
  hand(random: Random, ground: Ground) {
    return merge([
      underside(1.7, 2, random, ground, [1, 1, 0.9]),
      turf(1.7, random, ground, [1, 1, 0.9]),
      clockHandGeometry(4.2, 0.2).rotateZ(Math.PI - 0.22).translate(0.5, 3.3, 0),
      ...gear(0.95, 0.16, 15, PALETTE.brass, { ...BRASS }).map((g) => g.rotateX(-0.9).rotateY(0.6).translate(-0.7, 0.34, 0.45)),
      ...Array.from({ length: 5 }, () => boulder(0.16 + random() * 0.16, random, { at: [0.5 + jitter(random, 1.1), 0.12, jitter(random, 1.1)] })),
    ]);
  },
});

/** Cogumelos com luz própria: na floresta não há candeeiros. */
export function mushroomGeometry(random: Random): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  const stems = [[0, 0, 0.95, 0.42], [0.42, 0.2, 0.58, 0.28], [-0.36, 0.28, 0.44, 0.24], [0.08, -0.42, 0.34, 0.2], [-0.3, -0.24, 0.24, 0.15]] as const;
  for (const [x, z, height, cap] of stems) {
    const [lx, lz] = [x * 1.25 + jitter(random, 0.1), z * 1.25 + jitter(random, 0.1)];
    pieces.push(
      part(taperedTube([[x * 0.7, -0.04, z * 0.7], [x * 0.85, height * 0.5, z * 0.85], [lx, height, lz]], (t) => cap * (0.26 - 0.1 * t), { segments: 5, sides: 7 }), 0xcfd9e6, { top: 0xffffff, glow: 0.12 }),
      part(turned([() => [cap * 0.2, -0.02], () => [cap * 0.98, 0], () => [cap, 0.05], () => [cap * 0.78, cap * 0.42], () => [cap * 0.36, cap * 0.62], () => [0.02, cap * 0.67]], 14), 0x3fb4d8, { at: [lx, height, lz], top: 0xc9f7ff, glow: 0.62 }),
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * TURN + x * 3;
        return part(new SphereGeometry(cap * 0.09, 6, 4), PALETTE.goldBright, { at: [lx + Math.cos(a) * cap * 0.62, height + cap * 0.48, lz + Math.sin(a) * cap * 0.62], glow: 1 });
      }),
    );
  }
  return merge(pieces);
}

/** Candeeiro de ferro forjado. O vidro é luz própria. */
export function lampGeometry(): BufferGeometry {
  const iron = { metal: 0.5, top: 0x4d4778 };
  const turnedIron = (profile: readonly (readonly [number, number])[], y: number, sides = 8) =>
    part(turned(profile.map(([r, h]) => () => [r, h] as const), sides), PALETTE.iron, { ...iron, at: [0, y, 0] });
  const pieces = [
    turnedIron([[0.24, 0], [0.24, 0.1], [0.17, 0.16], [0.15, 0.3], [0.09, 0.4]], 0),
    turnedIron([[0.055, 0], [0.045, 1.6]], 0.38, 7),
    turnedIron([[0.05, 0], [0.09, 0.05], [0.05, 0.1]], 1.02),
    turnedIron([[0.05, 0], [0.1, 0.06], [0.06, 0.12]], 1.9),
    turnedIron([[0.1, 0], [0.2, 0.07], [0.2, 0.1]], 2.04, 6),
    turnedIron([[0.31, 0], [0.29, 0.05], [0.1, 0.22], [0.06, 0.24]], 2.58, 6),
    part(new SphereGeometry(0.055, 8, 6), PALETTE.brass, { ...BRASS, at: [0, 2.87, 0] }),
    part(turned([() => [0.13, 0], () => [0.19, 0.44]], 6), 0xffc163, { at: [0, 2.13, 0], glow: 1, top: 0xffeab0 }),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    pieces.push(part(taperedTube([[Math.cos(a) * 0.15, 2.12, Math.sin(a) * 0.15], [Math.cos(a) * 0.19, 2.36, Math.sin(a) * 0.19], [Math.cos(a) * 0.22, 2.6, Math.sin(a) * 0.22]], () => 0.017, { segments: 2, sides: 4 }), PALETTE.iron, iron));
  }
  // Volutas que seguram a lanterna.
  for (const side of [-1, 1]) {
    pieces.push(part(taperedTube([[0, 1.55, 0], [side * 0.2, 1.62, 0], [side * 0.27, 1.82, 0], [side * 0.17, 1.93, 0], [side * 0.12, 1.83, 0]], (t) => 0.026 - 0.012 * t, { segments: 9, sides: 5 }), PALETTE.iron, iron));
  }
  return merge(pieces);
}

/** Altura da chama de um candeeiro. */
export const LAMP_LIGHT = 2.35;

/** Número romano feito de traços, no plano XY e com a base virada para a origem. */
function numeral(hour: number, size: number, depth: number): BufferGeometry[] {
  const text = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][hour % 12]!;
  const widths = [...text].map((c) => (c === 'I' ? 0.27 : 0.62));
  const total = widths.reduce((a, b) => a + b, 0);
  const pieces: BufferGeometry[] = [];
  let x = -total / 2;
  const stroke = (at: number, lean: number, thick: number) =>
    pieces.push(part(new BoxGeometry(size * thick, size * (1 / Math.cos(lean)), depth), PALETTE.brass, { ...BRASS, at: [at * size, 0, 0], rotate: [0, 0, lean] }));
  [...text].forEach((c, i) => {
    const middle = x + widths[i]! / 2;
    if (c === 'I') stroke(middle, 0, 0.13);
    if (c === 'V') { stroke(middle - 0.12, 0.25, 0.14); stroke(middle + 0.12, -0.25, 0.08); }
    if (c === 'X') { stroke(middle, 0.46, 0.14); stroke(middle, -0.46, 0.08); }
    x += widths[i]!;
  });
  for (const side of [-0.5, 0.5]) pieces.push(part(new BoxGeometry(size * total * 0.96, size * 0.07, depth), PALETTE.brass, { ...BRASS, at: [0, side * size, 0] }));
  return pieces;
}

/** Posição de uma hora no mostrador: as doze em cima, a andar no sentido dos ponteiros. */
const hourAngle = (hour: number): number => Math.PI / 2 - (hour / 12) * TURN;

/** Horas do mostrador monumental que se soltaram e ficaram a pairar. */
const LOST_HOURS = [1, 2];

/** Mostrador da antiga torre, partido ou, nas memórias, inteiro. Ponteiros e engrenagens são malhas à parte, para poderem andar. */
export function clockFaceGeometry(radius: number, random: Random, whole = false): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  const lostHours = whole ? [] : LOST_HOURS;
  const stones = 24;
  for (let i = 0; i < stones; i++) {
    const hour = (i / stones) * 12;
    const lost = !whole && hour > 0.4 && hour < 2.8;
    const near = Math.min(Math.abs(hour - 0.4), Math.abs(hour - 2.8)) < 0.5;
    if (lost && !near && i % 2) continue;
    const a = hourAngle(hour);
    const away = lost ? radius * (0.12 + random() * 0.16) : 0;
    const half = TURN / stones / 2 - 0.006;
    pieces.push(
      part(bevelPrism(arcOutline(radius * 0.86, radius, a - half, a + half, 2), radius * 0.09, radius * 0.014), pick(PALETTE.stone, random), {
        at: [Math.cos(a) * away, Math.sin(a) * away, lost ? jitter(random, 0.8) : jitter(random, 0.05)],
        rotate: lost ? [jitter(random, 0.5), jitter(random, 0.5), jitter(random, 0.2)] : [0, 0, 0],
      }),
    );
  }
  for (let i = whole ? 0 : 1; i < 12; i++) {
    if (lostHours.includes(i)) continue;
    const a = hourAngle(i + 0.5);
    for (const [inner, outer] of [[0.8, 0.83], [0.5, 0.525]] as const) {
      pieces.push(part(bevelPrism(arcOutline(radius * inner, radius * outer, a - TURN / 24, a + TURN / 24, 4), radius * 0.05, radius * 0.006), PALETTE.brass, BRASS));
    }
  }
  for (let hour = 0; hour < 12; hour++) {
    const lost = lostHours.includes(hour);
    const a = hourAngle(hour);
    const d = radius * (lost ? 0.86 + hour * 0.09 : 0.665);
    for (const piece of numeral(hour, radius * 0.2, radius * 0.035)) {
      if (lost) piece.rotateX(0.35).rotateY(-0.4);
      pieces.push(piece.rotateZ(a - Math.PI / 2).translate(Math.cos(a) * d, Math.sin(a) * d, lost ? 0.6 : 0.06));
    }
  }
  for (let i = 0; i < 12; i += 3) {
    const a = hourAngle(i + 1.5);
    pieces.push(part(new BoxGeometry(radius * 0.42, radius * 0.035, radius * 0.05), PALETTE.brass, { ...BRASS, at: [Math.cos(a) * radius * 0.31, Math.sin(a) * radius * 0.31, 0], rotate: [0, 0, a] }));
  }
  return merge(pieces);
}

/** Ponteiro em lança, com o anel dos relógios antigos. */
export function clockHandGeometry(length: number, width: number): BufferGeometry {
  const blade: Outline = [[-width * 0.4, -length * 0.16], [width * 0.4, -length * 0.16], [width * 0.3, length * 0.58], [width * 1.3, length * 0.72], [0, length], [-width * 1.3, length * 0.72], [-width * 0.3, length * 0.58]];
  const bright = { metal: 0.6, top: 0xffffff, glow: 0.12 };
  return merge([
    part(bevelPrism(blade, width * 0.5, width * 0.12), 0xfff0c8, bright),
    part(new TorusGeometry(width * 1.15, width * 0.3, 5, 14), 0xfff0c8, { ...bright, at: [0, length * 0.42, width * 0.2] }),
    part(new CylinderGeometry(width * 1.1, width * 1.3, width * 0.9, 12), 0xfff0c8, { ...bright, at: [0, 0, width * 0.3], rotate: [Math.PI / 2, 0, 0] }),
  ]);
}

/** Mostrador embutido no chão da praça: gasto e com pedras em falta. No plano do chão, com o topo em y ≈ 0,05. */
export function floorDialGeometry(radius: number, random: Random): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  const rows = [[0.985, 0.8, 24], [0.775, 0.5, 12], [0.475, 0.2, 8]] as const;
  for (const [row, [outer, inner, count]] of rows.entries()) {
    for (let i = 0; i < count; i++) {
      if (random() < 0.09) continue;
      const half = TURN / count / 2 - 0.008 / outer;
      const a = ((i + 0.5) / count) * TURN;
      const color = row === 1 ? pick([PALETTE.stoneDark, PALETTE.stoneDark, PALETTE.rock], random) : pick(PALETTE.stone, random);
      pieces.push(part(bevelPrism(arcOutline(radius * inner, radius * outer, a - half, a + half, 3), 0.14, 0.025), color, { at: [0, 0, -0.095 + jitter(random, 0.022)], rotate: [jitter(random, 0.012), jitter(random, 0.012), 0] }));
    }
  }
  const inlay = (inner: number, outer: number) => {
    for (let i = 0; i < 8; i++) {
      if (random() < 0.12) continue;
      pieces.push(part(bevelPrism(arcOutline(radius * inner, radius * outer, (i / 8) * TURN, ((i + 1) / 8) * TURN, 5), 0.12, 0.008), PALETTE.brass, { ...BRASS, at: [0, 0, -0.06] }));
    }
  };
  inlay(0.782, 0.796);
  inlay(0.48, 0.494);
  for (let hour = 0; hour < 12; hour++) {
    if (hour === 4 || hour === 9) continue;
    const a = hourAngle(hour);
    for (const piece of numeral(hour, radius * 0.17, 0.03)) pieces.push(piece.rotateZ(a - Math.PI / 2).translate(Math.cos(a) * radius * 0.64, Math.sin(a) * radius * 0.64, 0.05));
  }
  const star: [number, number][] = Array.from({ length: 16 }, (_, i) => {
    const d = radius * (i % 2 ? 0.055 : i % 4 ? 0.12 : 0.185);
    return [Math.cos((i / 16) * TURN) * d, Math.sin((i / 16) * TURN) * d];
  });
  pieces.push(part(bevelPrism(star, 0.1, 0.015), PALETTE.brass, { ...BRASS, at: [0, 0, -0.045] }));
  return merge(pieces).rotateX(-Math.PI / 2);
}

/** Laje da rua. Há várias, para nenhuma fiada se repetir. */
export const slabGeometry = (random: Random): BufferGeometry =>
  part(bevelBox(1, 0.13, 1, 0.035, 0.03, random), 0xffffff);

/** Estilhaço de vidro do tempo, à volta da Fratura. */
export const shardGeometry = (): BufferGeometry =>
  part(new IcosahedronGeometry(0.16, 0), 0xffffff, { scale: [0.5, 1.7, 0.34], flat: true });

/** Remate de latão no topo de uma torre. */
export const finialGeometry = (size: number): BufferGeometry =>
  merge([
    part(new ConeGeometry(size * 0.3, size, 6), PALETTE.brass, { ...BRASS, at: [0, size * 0.8, 0] }),
    part(new SphereGeometry(size * 0.3, 8, 6), PALETTE.brass, { ...BRASS, at: [0, size * 0.2, 0] }),
  ]);
