import { type BufferGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { type BeastFrame, BeastRig, beastBones, onPair, type Shearable, standing } from './beast.ts';
import type { CharacterBlueprint } from './character-model.ts';
import { bevelPrism, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { gear } from './props.ts';
import type { CharacterPose } from './rig.ts';
import { loft, type Slice } from './sculpt.ts';

/** Marfim, latão velho e luz de tempo: claro, para se ver ao longe e não se confundir com quem vai em cima. */
interface Coat {
  hide: { low: number; high: number };
  /** Barriga, juba e cauda. */
  pale: { low: number; high: number };
  /** As meias das patas. */
  sock: { low: number; high: number };
  /** Nasceu assim: sem sela nem corda, e com olhos de bicho. */
  wild: boolean;
}
const TOCK: Coat = { hide: { low: 0xa294a8, high: 0xf6eedd }, pale: { low: 0xd9cfd6, high: 0xffffff }, sock: { low: 0x2f3270, high: 0x6a72c4 }, wild: false };
/** Os que andam pelos campos: castanhos de avelã, e só as hastes são de latão. */
const WILD: Coat = { hide: { low: 0x7d5a58, high: 0xd9ad7f }, pale: { low: 0xcdb9ac, high: 0xfff3dd }, sock: { low: 0x4a3648, high: 0x8a6a62 }, wild: true };
const [BRASS, BRIGHT] = [0xa9732f, 0xf3c66a];
const [CLOTH, HEM] = [0x3d2f73, 0xffcf6b];
const HORN = 0xe9d2a0;

const FRAME: BeastFrame = {
  front: { at: [0.17, -0.12, 0.5], bones: [0.42, 0.4, 0.2], rest: [0.06, -0.04, -0.02] },
  back: { at: [0.17, -0.02, -0.5], bones: [0.44, 0.4, 0.33], rest: [-0.42, 0.86, -0.44] },
  neck: [0.16, 0.6],
  head: [0.6, 0.3],
  tail: [0.16, -0.74],
  cadence: 2.3,
};
/** Do meio do corpo ao assento, e a altura do assento com ele parado. */
export const SADDLE = 0.34;
export const SEAT = standing(FRAME) + SADDLE;

/** Corpo deitado: as fatias são de trás para a frente, e a "frente" delas é a barriga. */
const lying = (slices: readonly Slice[], color: number, top: number, at: Triple = [0, 0, 0]): BufferGeometry =>
  part(loft(slices, { sides: 20, rows: 18, square: 2.2 }), color, { at, rotate: [Math.PI / 2, 0, 0], top });

const limb = (points: readonly Triple[], radius: (t: number) => number, color: number, top = color): BufferGeometry =>
  part(taperedTube(points, radius, { segments: 7, sides: 9 }), color, { top });

/** Coxa ou espádua: redonda em cima, para se perder no corpo, e fina no joelho. */
const haunch = (t: number, wide: number, thin: number): number => Math.max(0.004, (thin + (wide - thin) * (1 - t) ** 1.25) * Math.min(1, Math.sqrt(t * 4.5)));

const band = (radius: number, y: number, thick = 0.018): BufferGeometry =>
  part(new TorusGeometry(radius, thick, 6, 14), BRASS, { at: [0, y, 0], rotate: [Math.PI / 2, 0, 0], top: BRIGHT, metal: 0.8 });

const made: Partial<Record<'tock' | 'wild', CharacterBlueprint>> = {};

function build(coat: Coat): CharacterBlueprint {
  const { hide: HIDE, pale: PALE, sock: SOCK, wild } = coat;
  const stag = beastBones(FRAME);
  stag.add('body', [
    lying([[-0.8, 0.05, 0.04, 0.14], [-0.68, 0.19, 0.2, 0.22], [-0.45, 0.25, 0.26, 0.24], [-0.1, 0.24, 0.29, 0.2], [0.25, 0.26, 0.33, 0.21], [0.52, 0.23, 0.32, 0.24], [0.72, 0.13, 0.18, 0.2], [0.8, 0.05, 0.08, 0.1]], HIDE.low, HIDE.high),
    // Barriga clara, como nos veados.
    lying([[-0.5, 0.05, 0.24, -0.1], [-0.2, 0.15, 0.302, -0.16], [0.25, 0.17, 0.345, -0.18], [0.6, 0.07, 0.3, -0.1]], PALE.low, PALE.high),
    ...(wild ? [] : saddle()),
  ]);
  // O relógio que o faz andar vê-se dos dois lados, na anca.
  for (const [side, out] of wild ? [] : ([['L', 1], ['R', -1]] as const)) {
    stag.add(`upperB${side}`, [
      part(new CylinderGeometry(0.128, 0.14, 0.05, 22), 0x1b1a3c, { at: [out * 0.118, -0.02, 0], rotate: [0, 0, -out * Math.PI / 2] }),
      part(new TorusGeometry(0.134, 0.022, 7, 24), BRASS, { at: [out * 0.142, -0.02, 0], rotate: [0, Math.PI / 2, 0], top: BRIGHT, metal: 1 }),
      part(new CylinderGeometry(0.1, 0.1, 0.02, 18), PALETTE.time, { at: [out * 0.138, -0.02, 0], rotate: [0, 0, Math.PI / 2], glow: 0.75 }),
    ]);
    stag.bone(`gear${side}`, `upperB${side}`, out * 0.15, -0.02, 0);
    stag.add(`gear${side}`, gear(0.108, 0.022, 9, BRIGHT, { metal: 1 }).map((piece) => piece.rotateY(out * Math.PI / 2)));
  }

  stag.add('neck', [
    limb([[0, -0.3, -0.2], [0, -0.06, -0.06], [0, 0.2, 0.09], [0, 0.44, 0.2], [0, 0.64, 0.29]], (t) => 0.24 * Math.min(1, 0.3 + t * 5) * (1 - 0.6 * t), HIDE.low, HIDE.high),
    // Juba de peito, clara e em tufos.
    ...[-1, 0, 1].map((k) => part(taperedTube([[k * 0.09, 0.2 - Math.abs(k) * 0.04, 0.2], [k * 0.13, 0, 0.27], [k * 0.08, -0.24, 0.2]], (t) => 0.085 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) + 0.004, { segments: 6, sides: 6 }), PALE.low, { top: PALE.high })),
    ...(wild ? [] : [
      part(new TorusGeometry(0.155, 0.026, 7, 20), BRASS, { at: [0, 0.24, 0.11], rotate: [Math.PI / 2 + 0.55, 0, 0], top: BRIGHT, metal: 1 }),
      part(new IcosahedronGeometry(0.05, 0), PALETTE.time, { at: [0, 0.13, 0.25], glow: 1, top: PALETTE.timeBright, flat: true }),
    ]),
  ]);
  stag.add('head', head(coat));
  stag.bone('horns', 'head', 0, 0.1, 0);
  stag.add('horns', horns(wild));
  stag.add('tail', [part(taperedTube([[0, 0.02, 0.06], [0, 0.02, -0.08], [0, -0.13, -0.16], [0, -0.3, -0.14]], (t) => 0.065 * (1 - t) + 0.02 * Math.sin(t * 6) ** 2 + 0.006, { segments: 6, sides: 7 }), PALE.low, { top: PALE.high })]);

  const hoof = (y: number): BufferGeometry[] => [
    part(new CylinderGeometry(0.044, 0.068, 0.09, 8), 0x241d3d, { at: [0, y + 0.045, 0.012], top: 0x4a4070 }),
    ...(wild ? [] : [band(0.05, y + 0.095, 0.014)]),
  ];
  onPair(stag, 'F', 'upper', () => [limb([[0, 0.18, -0.03], [0, 0.02, 0], [0, -0.2, 0.01], [0, -0.42, 0]], (t) => haunch(t, 0.145, 0.052), HIDE.low, HIDE.high), ...(wild ? [] : [part(new SphereGeometry(0.062, 10, 8), BRASS, { at: [0, -0.42, 0], top: BRIGHT, metal: 0.8 })])]);
  onPair(stag, 'F', 'lower', () => [limb([[0, 0, 0], [0, -0.2, 0], [0, -0.4, 0]], (t) => 0.05 - 0.013 * t, SOCK.low, HIDE.high), ...(wild ? [] : [band(0.045, -0.36)])]);
  onPair(stag, 'F', 'hoof', () => [limb([[0, 0, 0], [0, -0.06, 0.01], [0, -0.12, 0.01]], () => 0.038, SOCK.low, SOCK.high), ...hoof(-0.2)]);
  onPair(stag, 'B', 'upper', () => [limb([[0, 0.22, 0], [0, 0.04, -0.01], [0, -0.18, -0.01], [0, -0.44, 0]], (t) => haunch(t, 0.2, 0.068), HIDE.low, HIDE.high)]);
  onPair(stag, 'B', 'lower', () => [limb([[0, 0.02, 0], [0, -0.2, 0], [0, -0.4, 0]], (t) => 0.068 - 0.024 * t, HIDE.low, HIDE.high), ...(wild ? [] : [part(new SphereGeometry(0.056, 10, 8), BRASS, { at: [0, -0.4, 0], top: BRIGHT, metal: 0.8 })])]);
  onPair(stag, 'B', 'hoof', () => [limb([[0, 0, 0], [0, -0.14, 0], [0, -0.26, 0.005]], (t) => 0.043 - 0.006 * t, SOCK.low, SOCK.high), ...hoof(-0.33)]);
  return stag;
}

/** Manta com bainha de ouro, sela e cilha. */
function saddle(): BufferGeometry[] {
  const cloth = (wide: number, y: number, long: number, color: number, top: number, lift: number) =>
    lying([[-long, 0.21 * wide, -0.02, 0.2 + lift], [-long * 0.5, 0.262 * wide, 0.06, 0.205 + lift], [long * 0.5, 0.272 * wide, 0.06, 0.21 + lift], [long, 0.25 * wide, -0.02, 0.21 + lift]], color, top, [0, y, -0.02]);
  return [
    cloth(1.05, 0.004, 0.36, HEM, HEM, 0.012),
    cloth(1.075, 0.01, 0.325, CLOTH, 0x6550b8, 0.018),
    // Assento, com o arção à frente e o encosto atrás.
    lying([[-0.26, 0.1, -0.16, 0.36], [-0.17, 0.17, -0.12, 0.29], [0, 0.16, -0.12, 0.262], [0.16, 0.14, -0.12, 0.285], [0.24, 0.05, -0.18, 0.37]], 0x5b3626, 0x9a6440),
    part(new TorusGeometry(0.285, 0.02, 6, 22), 0x5b3626, { at: [0, -0.045, 0.1], scale: [0.99, 1.06, 1], top: 0x8a5a3a }),
    ...[-1, 1].flatMap((side) => [
      part(new TorusGeometry(0.06, 0.014, 6, 12), BRASS, { at: [side * 0.33, -0.34, 0.1], rotate: [0, Math.PI / 2, 0], top: BRIGHT, metal: 1 }),
      part(new CylinderGeometry(0.012, 0.012, 0.3, 5), 0x5b3626, { at: [side * 0.31, -0.14, 0.1], rotate: [0, 0, side * 0.12] }),
    ]),
  ];
}

function head({ hide: HIDE, pale: PALE, wild }: Coat): BufferGeometry[] {
  const pieces: BufferGeometry[] = [
    // Crânio e focinho, com a testa clara.
    lying([[-0.13, 0.05, 0.05, 0.05], [-0.04, 0.105, 0.11, 0.1], [0.08, 0.1, 0.1, 0.085], [0.24, 0.062, 0.075, 0.04], [0.36, 0.05, 0.06, 0.022], [0.4, 0.025, 0.035, 0.01]], HIDE.low, HIDE.high, [0, 0.04, 0.05]),
    lying([[0.02, 0.02, -0.05, 0.094], [0.12, 0.045, -0.03, 0.078], [0.26, 0.036, -0.01, 0.046], [0.36, 0.02, 0, 0.026]], PALE.low, PALE.high, [0, 0.042, 0.05]),
    part(new SphereGeometry(0.036, 10, 8), 0x1a1530, { at: [0, 0.035, 0.445], scale: [1.15, 0.85, 0.7] }),
  ];
  for (const side of [-1, 1]) {
    pieces.push(
      part(new SphereGeometry(0.026, 10, 8), wild ? 0x1a1530 : PALETTE.timeBright, { at: [side * 0.094, 0.075, 0.12], glow: wild ? 0 : 1 }),
      ...(wild ? [] : [part(new TorusGeometry(0.03, 0.007, 5, 12), BRASS, { at: [side * 0.097, 0.075, 0.12], rotate: [0, Math.PI / 2 - side * 0.12, 0], metal: 1, top: BRIGHT })]),
      // Orelhas em folha.
      part(bevelPrism([[0, 0], [0.052, 0.09], [0.03, 0.2], [0, 0.235], [-0.03, 0.2], [-0.045, 0.09]], 0.02, 0.008), PALE.low, { at: [side * 0.085, 0.1, -0.03], rotate: [0.1, side * 0.5, -side * 1.12], top: PALE.high }),
    );
  }
  return pieces;
}

/** Hastes de latão, e em cada ponta uma gota de tempo. As dos outros são mais curtas, e não brilham. */
function horns(wild: boolean): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const horn = (points: readonly Triple[], thick: number) => part(taperedTube(points.map(([x, y, z]): Triple => [side * x, y, z]), (t) => thick * (1 - 0.72 * t), { segments: 8, sides: 6 }), BRASS, { top: HORN, metal: 0.7 });
    pieces.push(
      horn([[0.05, 0.12, 0], [0.14, 0.3, -0.1], [0.34, 0.48, -0.16], [0.44, 0.72, -0.06], [0.4, 0.94, 0.06]], 0.034),
      horn([[0.1, 0.24, -0.06], [0.13, 0.34, 0.08], [0.12, 0.44, 0.18]], 0.022),
      horn([[0.3, 0.45, -0.15], [0.3, 0.6, -0.04], [0.26, 0.72, 0.06]], 0.022),
      horn([[0.42, 0.64, -0.1], [0.55, 0.76, -0.14], [0.6, 0.9, -0.08]], 0.02),
      horn([[0.43, 0.78, -0.02], [0.36, 0.9, -0.12], [0.33, 1.0, -0.2]], 0.017),
    );
    if (!wild) for (const [x, y, z] of [[0.4, 0.95, 0.06], [0.12, 0.45, 0.185], [0.26, 0.73, 0.065], [0.6, 0.91, -0.08], [0.33, 1.01, -0.2]] as const) {
      pieces.push(part(new IcosahedronGeometry(0.02, 0), PALETTE.time, { at: [side * x, y, z], glow: 1, top: PALETTE.timeBright }));
    }
  }
  return pieces.map((piece) => piece.translate(0, -0.1, 0));
}

/** Tock. As rodas dos flancos andam com a passada: é corda, e não fôlego. */
export class StagRig extends BeastRig {
  constructor() {
    super(FRAME, (made.tock ??= build(TOCK)));
  }

  override update(pose: CharacterPose, dt: number): void {
    super.update(pose, dt);
    const turn = (0.5 + pose.speed * 9) * dt;
    this.bones.gearL!.rotation.x += turn;
    this.bones.gearR!.rotation.x += turn;
  }
}

/** Um veado dos campos. Deixa cair as hastes a quem lhes chega, e elas tornam a nascer. */
export class BrasshornRig extends BeastRig implements Shearable {
  constructor() {
    super(FRAME, (made.wild ??= build(WILD)));
    this.root.scale.setScalar(0.82);
  }

  shear(gone: number): void {
    this.bones.horns!.scale.setScalar(Math.max(0.001, 1 - gone));
  }
}
