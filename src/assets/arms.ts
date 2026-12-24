import { BoxGeometry, type BufferGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import type { Item } from '../hero/items.ts';
import { arcOutline, bevelPrism, lathe, part, type PartOptions, taperedTube } from './geometry.ts';
import { METALS, PALETTE } from './palette.ts';

/** O que se vê de uma peça: não interessa o que ela dá. */
export type Look = Pick<Item, 'kind' | 'tier' | 'rarity' | 'legend'>;

type Outline = [number, number][];
type Piece = BufferGeometry[];

const TURN = Math.PI * 2;
const LEGENDARY = 4;

/** A luz que corre dentro da lâmina diz a raridade. O laranja continua a ser só perigo. */
export const LIGHTS = [0x6fa8d8, 0x74e0a0, PALETTE.time, 0xb07cff, PALETTE.gold] as const;

/** As lendárias não seguem o metal do tier: cada uma tem a sua cara. */
const LEGENDS: Record<string, { base: number; light: number; glow: number }> = {
  hand: { base: 0x4c3f9e, light: 0xc9bcff, glow: 0xc7a6ff },
  hands: { base: 0x2b2650, light: 0x8f86c8, glow: PALETTE.goldBright },
  pendulum: { base: 0x3d6f73, light: 0xb9ead9, glow: 0x9ff5dc },
  astrolabe: { base: 0x243a86, light: 0x9fc3ff, glow: 0xe8f4ff },
  // As segundas de cada forma: outra liga, outra luz.
  sip: { base: 0xc08f38, light: 0xffe9b0, glow: 0xbfe8ff },
  verdigris: { base: 0x7d5f3e, light: 0xd9b27c, glow: 0x5fd6b8 },
  toll: { base: 0x6b6350, light: 0xe8dcc0, glow: 0xffdf9a },
  compass: { base: 0x94702f, light: 0xf0d79c, glow: 0xf4f8ff },
};

interface Finish {
  base: number;
  light: number;
  glow: number;
  tier: number;
  rarity: number;
}

const finishOf = ({ kind, tier, rarity, legend: perk }: Look): Finish => {
  const legend = rarity === LEGENDARY ? (LEGENDS[perk ?? ''] ?? LEGENDS[kind]) : undefined;
  const [base, light] = METALS[tier - 1]!;
  return { base: legend?.base ?? base, light: legend?.light ?? light, glow: legend?.glow ?? LIGHTS[rarity]!, tier, rarity };
};

/** Lâmina com as duas faces biseladas, centrada em z = 0. */
function slab(outline: Outline, depth: number, bevel: number, color: number, options: PartOptions = {}): Piece {
  const back = outline.map(([x, y]): [number, number] => [-x, y]);
  return [
    part(bevelPrism(outline, depth / 2, bevel), color, options),
    part(bevelPrism(back, depth / 2, bevel).rotateY(Math.PI), color, options),
  ];
}

const mirrored = (half: Outline): Outline => [...half, ...[...half].reverse().map(([x, y]): [number, number] => [-x, y])];
const moved = (pieces: Piece, x: number, y: number, z = 0): Piece => pieces.map((g) => g.translate(x, y, z));

/** Punho enrolado em tecido, com o olhal do ponteiro no fundo. A mão agarra na origem. */
function grip({ light, glow, rarity }: Finish, length: number, low = -length * 0.42): Piece {
  const wraps = Math.round(length / 0.055);
  return [
    part(new CylinderGeometry(0.021, 0.024, length, 9), 0x2b2356, { at: [0, low + length / 2, 0] }),
    ...Array.from({ length: wraps }, (_, i) => part(new TorusGeometry(0.0255, 0.0085, 5, 10), i % 2 ? 0x4b3f8f : 0x5d50ad, { at: [0, low + ((i + 0.5) / wraps) * length, 0], rotate: [Math.PI / 2 + 0.25, 0, 0] })),
    part(new TorusGeometry(0.05, 0.014, 7, 18), light, { at: [0, low - 0.058, 0], metal: 1 }),
    part(new IcosahedronGeometry(0.022, 1), glow, { at: [0, low - 0.058, 0], glow: 0.5 + 0.12 * rarity }),
  ];
}

/** O eixo do relógio faz de guarda. Do bronze para cima ganha dentes; do aço para cima, asas. */
function hub({ base, light, glow, tier, rarity }: Finish, y: number, size: number): Piece {
  const pieces: Piece = [
    part(new CylinderGeometry(size, size, 0.07, 20), base, { at: [0, y, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    part(new TorusGeometry(size, 0.017, 7, 26), light, { at: [0, y, 0], metal: 1 }),
    part(new CylinderGeometry(size * 0.48, size * 0.48, 0.092, 16), glow, { at: [0, y, 0], rotate: [Math.PI / 2, 0, 0], glow: 0.45 + 0.13 * rarity }),
    part(new CylinderGeometry(size * 0.2, size * 0.2, 0.11, 10), light, { at: [0, y, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  ];
  if (tier >= 3) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TURN;
      pieces.push(part(new BoxGeometry(0.04, 0.034, 0.05), light, { at: [Math.cos(a) * (size + 0.024), y + Math.sin(a) * (size + 0.024), 0], rotate: [0, 0, a], metal: 1 }));
    }
  }
  if (tier >= 5) {
    for (const side of [1, -1]) {
      pieces.push(part(taperedTube([[side * size * 0.8, y - 0.01, 0], [side * (size + 0.13), y - 0.03, 0], [side * (size + 0.2), y + 0.09, 0]], (t) => 0.026 * (1 - t * 0.85), { segments: 8, sides: 6 }), light, { metal: 1 }));
    }
  }
  return pieces;
}

/**
 * Hour Hand: um ponteiro das horas do tamanho de um homem. A folha alarga até um olho aberto perto
 * da ponta, como nos relógios de torre.
 */
function hourHand(f: Finish): Piece {
  const { base, light, glow, tier, rarity } = f;
  const wide = 0.074 + tier * 0.0035;
  const eye = 0.94;
  const ring = 0.125;
  const pieces: Piece = [
    ...grip(f, 0.36),
    ...hub(f, 0.27, 0.088),
    ...slab(mirrored([[wide * 0.55, 0.34], [wide * 1.02, 0.42], [wide * 0.72, 0.6], [wide * 0.86, 0.74], [wide * 0.6, eye - ring + 0.015]]), 0.062, 0.018, base, { metal: 1, top: light }),
    // O fio aceso corre pela goteira, da guarda ao olho.
    part(new BoxGeometry(0.019, 0.42, 0.07), glow, { at: [0, 0.6, 0], glow: 0.5 + 0.12 * rarity }),
    part(new TorusGeometry(ring, 0.034, 8, 28), light, { at: [0, eye, 0], metal: 1 }),
    part(new TorusGeometry(ring - 0.028, 0.011, 6, 26), glow, { at: [0, eye, 0], glow: 0.55 + 0.11 * rarity }),
    ...slab(mirrored([[0.036, eye + ring - 0.015], [wide * 1.2, eye + ring + 0.085], [wide * 0.62, eye + ring + 0.17], [0.0005, eye + ring + 0.4]]), 0.056, 0.017, base, { metal: 1, top: light }),
  ];
  // Lâmina de estanho: já levou pancada. As melhores têm as marcas dos minutos.
  if (tier >= 2) for (let i = 0; i < 5; i++) pieces.push(part(new BoxGeometry(wide * 1.5, 0.009, 0.066), light, { at: [0, 0.45 + i * 0.07, 0], metal: 1 }));
  if (tier >= 4) for (const side of [1, -1]) pieces.push(...slab([[side * wide * 0.8, 0.47], [side * (wide + 0.1), 0.62], [side * (wide + 0.036), 0.62], [side * wide * 0.66, 0.6]], 0.036, 0.01, light, { metal: 1 }));
  if (tier >= 6) for (const side of [1, -1]) pieces.push(...moved(slab(arcOutline(ring + 0.07, ring + 0.115, side > 0 ? -0.8 : Math.PI - 0.8, side > 0 ? 0.95 : Math.PI + 0.95, 9), 0.034, 0.009, light, { metal: 1 }), 0, eye));
  if (tier >= 8 || rarity === LEGENDARY) pieces.push(part(new OctahedronGeometry(0.058).scale(0.6, 1.5, 0.6), glow, { at: [0, eye, 0], glow: 1, flat: true }));
  if (rarity === LEGENDARY) {
    // A segunda voz: outra ponta, de luz, que diz tudo outra vez.
    for (const side of [1, -1]) pieces.push(...slab([[side * 0.13, 0.4], [side * 0.185, 0.6], [side * 0.165, 0.98], [side * 0.21, 1.3], [side * 0.142, 1.02], [side * 0.15, 0.62]], 0.02, 0.006, glow, { glow: 0.85 }));
  }
  return pieces;
}

/** Twin Hands: o ponteiro dos minutos na direita, fino e comprido; o das horas na esquerda, em folha. */
function twinHand(f: Finish, minute: boolean): Piece {
  const { base, light, glow, tier, rarity } = f;
  const reach = minute ? 0.92 : 0.66;
  const wide = (minute ? 0.052 : 0.086) + tier * 0.002;
  const pieces: Piece = [
    ...grip(f, 0.22),
    ...hub(f, 0.17, 0.062),
    ...slab(mirrored(minute
      ? [[wide * 0.5, 0.22], [wide, 0.34], [wide * 0.62, 0.62], [0.0005, reach]]
      : [[wide * 0.3, 0.22], [wide * 0.36, 0.3], [wide, 0.42], [wide * 0.72, 0.52], [0.0005, reach]]), 0.044, 0.014, base, { metal: 1, top: light }),
    part(new BoxGeometry(0.013, reach * 0.42, 0.051), glow, { at: [0, 0.24 + reach * 0.2, 0], glow: 0.5 + 0.12 * rarity }),
  ];
  if (tier >= 4) pieces.push(...slab([[0.02, 0.23], [0.13, 0.31], [0.05, 0.31]], 0.03, 0.008, light, { metal: 1 }), ...slab([[-0.02, 0.23], [-0.13, 0.31], [-0.05, 0.31]], 0.03, 0.008, light, { metal: 1 }));
  if (tier >= 7) pieces.push(part(new TorusGeometry(0.05, 0.009, 6, 20), light, { at: [0, reach * 0.62, 0], metal: 1 }));
  // Eight O'Clock: pararam a meio, e a ponta que falta é luz.
  if (rarity === LEGENDARY) for (let i = 0; i < 3; i++) pieces.push(part(new OctahedronGeometry(0.034 - i * 0.007).scale(0.7, 1.6, 0.5), glow, { at: [i % 2 ? 0.02 : -0.012, reach + 0.05 + i * 0.075, 0], glow: 1, flat: true }));
  return pieces;
}

/** Pendulum: uma haste e uma lentilha de metal na ponta. Não corta: arrasta. */
function pendulum(f: Finish): Piece {
  const { base, light, glow, tier, rarity } = f;
  const bob = 1.12;
  const size = 0.205 + tier * 0.004;
  const rods = tier >= 5 ? [-0.045, 0, 0.045] : tier >= 3 ? [-0.03, 0.03] : [0];
  const pieces: Piece = [
    ...grip(f, 0.46),
    ...hub(f, 0.33, 0.066),
    ...rods.map((x) => part(new CylinderGeometry(0.017, 0.017, bob - 0.36, 8), x ? light : base, { at: [x, (bob + 0.36) / 2, 0], metal: 1 })),
    ...(rods.length > 1 ? [0.55, 0.75].map((y) => part(new BoxGeometry(0.13, 0.03, 0.05), light, { at: [0, y, 0], metal: 1 })) : []),
  ];
  if (rarity === LEGENDARY) {
    // Halloran's Regret: em vez da lentilha, um sino que ele nunca tocou.
    pieces.push(
      part(lathe([[0.0, 0.2], [0.09, 0.185], [0.125, 0.1], [0.14, -0.04], [0.19, -0.15], [0.245, -0.2], [0.225, -0.215], [0.14, -0.13], [0.0, -0.1]], 22), base, { at: [0, bob, 0], metal: 1, top: light }),
      ...[[-0.165, 0.2], [0.02, 0.146]].map(([y, r]) => part(new TorusGeometry(r!, 0.012, 6, 28), light, { at: [0, bob + y!, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
      part(new SphereGeometry(0.075, 14, 10), glow, { at: [0, bob - 0.23, 0], glow: 1 }),
    );
    return pieces;
  }
  pieces.push(
    part(new SphereGeometry(size, 24, 14), base, { at: [0, bob, 0], scale: [1, 1, 0.42], metal: 1, top: light }),
    part(new TorusGeometry(size, 0.024, 8, 32), light, { at: [0, bob, 0], metal: 1 }),
    ...[1, -1].flatMap((side) => [
      part(new TorusGeometry(size * 0.6, 0.012, 6, 26), glow, { at: [0, bob, side * size * 0.34], glow: 0.5 + 0.12 * rarity }),
      part(new OctahedronGeometry(size * 0.26).scale(1, 1, 0.5), glow, { at: [0, bob, side * size * 0.41], glow: 0.6 + 0.1 * rarity, flat: true }),
    ]),
    ...slab(mirrored([[0.06, bob + size - 0.01], [0.035, bob + size + 0.07], [0.0005, bob + size + 0.2]]), 0.05, 0.014, light, { metal: 1 }),
  );
  if (tier >= 6) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TURN;
    pieces.push(part(new BoxGeometry(0.05, 0.022, 0.04), light, { at: [Math.cos(a) * (size + 0.028), bob + Math.sin(a) * (size + 0.028), 0], rotate: [0, 0, a], metal: 1 }));
  }
  return pieces;
}

/** Astrolabe: um aro de gume, agarrado por dentro. Varre à volta toda. */
function astrolabe(f: Finish): Piece {
  const { base, light, glow, tier, rarity } = f;
  const size = 0.37 + tier * 0.006;
  const y = size - 0.035;
  const pieces: Piece = [
    part(new CylinderGeometry(0.026, 0.026, size * 1.05, 9), 0x3d3478, { at: [0, y - size * 0.46, 0], rotate: [0, 0, Math.PI / 2] }),
    ...moved(slab(arcOutline(size * 0.85, size, 0, TURN * 0.9999, 40), 0.05, 0.014, base, { metal: 1 }), 0, y),
    part(new TorusGeometry(size * 0.84, 0.012, 6, 40), glow, { at: [0, y, 0], glow: 0.5 + 0.12 * rarity }),
    // A aranha: um segundo aro, descentrado, com a estrela que se procura.
    part(new TorusGeometry(size * 0.46, 0.014, 6, 30), light, { at: [0, y + size * 0.32, 0], metal: 1 }),
    part(new OctahedronGeometry(0.058).scale(1, 1.5, 0.5), glow, { at: [0, y + size * 0.32, 0], glow: 0.8, flat: true }),
    part(new BoxGeometry(0.024, size * 1.6, 0.03), light, { at: [0, y, 0], rotate: [0, 0, 0.62], metal: 1 }),
  ];
  const points = tier >= 6 ? 12 : tier >= 3 ? 8 : 6;
  for (let i = 0; i < points; i++) {
    const a = ((i + 0.5) / points) * TURN - Math.PI / 2;
    const long = 0.12 + (i % 2 ? 0 : 0.05);
    const tooth: Outline = [[-0.05, 0], [0.05, 0], [0.028 + long * 0.35, long]];
    pieces.push(...slab(tooth, 0.036, 0.009, light, { metal: 1 }).map((g) => g.translate(0, size - 0.012, 0).rotateZ(a - Math.PI / 2).translate(0, y, 0)));
  }
  // Maren's Sky: as estrelas que ela marcou.
  if (rarity === LEGENDARY) for (let i = 0; i < 9; i++) {
    const [a, r] = [i * 2.4, size * (0.2 + 0.068 * i)];
    pieces.push(part(new OctahedronGeometry(0.02 + (i % 3) * 0.007), glow, { at: [Math.cos(a) * r, y + Math.sin(a) * r, (i % 2 ? 1 : -1) * 0.03], glow: 1, flat: true }));
  }
  return pieces;
}

/** As peças da arma, com o punho na origem e a ponta para cima. A segunda é a da mão esquerda. */
export function armsOf(look: Look): { right: Piece; left: Piece } {
  const f = finishOf(look);
  if (look.kind === 'hands') return { right: twinHand(f, true), left: twinHand(f, false) };
  const make = { hand: hourHand, pendulum, astrolabe }[look.kind as string] ?? hourHand;
  return { right: make(f), left: [] };
}

/** A cor da luz da arma, para o rasto do golpe. */
export const glowOf = (look: Look): number => finishOf(look).glow;
