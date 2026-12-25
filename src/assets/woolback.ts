import { type BufferGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry } from 'three';
import { type BeastFrame, BeastRig, beastBones, onPair, type Shearable } from './beast.ts';
import type { CharacterBlueprint } from './character-model.ts';
import { bevelPrism, part, taperedTube, type Triple } from './geometry.ts';
import { loft, type Slice } from './sculpt.ts';

/** Focinho escuro, lã de fio lilás, e cornos de latão enrolados como uma mola de relógio. */
const FACE = { low: 0x3b3350, high: 0x6d628c };
const SKIN = { low: 0xc9b6bd, high: 0xf4e6df };
const WOOL = { low: 0xb3a2dc, high: 0xfbf6ff };
const [BRASS, BRIGHT] = [0xa9732f, 0xf3c66a];

const FRAME: BeastFrame = {
  front: { at: [0.14, -0.1, 0.27], bones: [0.17, 0.16, 0.1], rest: [0.04, -0.03, -0.01] },
  back: { at: [0.15, -0.08, -0.28], bones: [0.18, 0.16, 0.12], rest: [-0.26, 0.5, -0.24] },
  neck: [0.08, 0.36],
  head: [0.16, 0.16],
  tail: [0.06, -0.46],
  cadence: 3.1,
};

const lying = (slices: readonly Slice[], { low, high }: { low: number; high: number }): BufferGeometry =>
  part(loft(slices, { sides: 16, rows: 14, square: 2.2 }), low, { rotate: [Math.PI / 2, 0, 0], top: high });
const limb = (points: readonly Triple[], radius: (t: number) => number, { low, high }: { low: number; high: number }): BufferGeometry =>
  part(taperedTube(points, radius, { segments: 5, sides: 7 }), low, { top: high });

let made: CharacterBlueprint | null = null;

function build(): CharacterBlueprint {
  const sheep = beastBones(FRAME);
  sheep.add('body', [lying([[-0.44, 0.06, 0.06, 0.08], [-0.34, 0.2, 0.17, 0.17], [0, 0.23, 0.21, 0.18], [0.32, 0.19, 0.18, 0.18], [0.42, 0.07, 0.08, 0.1]], SKIN)]);
  // A lã é uma nuvem de novelos, e sai toda de uma vez.
  sheep.bone('fleece', 'body', 0, 0.02, 0);
  const puffs: [number, number, number, number][] = [[0, 0.12, 0.02, 0.33]];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const [turn, along] = [((i + (row % 2) * 0.5) / 6) * Math.PI * 2, -0.36 + row * 0.24];
    const wide = 0.265 - 0.05 * Math.abs(row - 1.5);
    puffs.push([Math.sin(turn) * wide, Math.cos(turn) * wide * 0.82 + 0.05, along, 0.15 + 0.025 * ((i * 7 + row * 3) % 3)]);
  }
  sheep.add('fleece', puffs.map(([x, y, z, r]) => part(new IcosahedronGeometry(r, 2), WOOL.low, { at: [x, y, z], top: WOOL.high })));
  sheep.add('neck', [limb([[0, -0.1, -0.1], [0, 0.04, 0.02], [0, 0.18, 0.13]], (t) => 0.13 - 0.04 * t, FACE)]);
  const head: BufferGeometry[] = [
    lying([[-0.09, 0.05, 0.05, 0.05], [0, 0.095, 0.085, 0.09], [0.12, 0.075, 0.075, 0.06], [0.23, 0.05, 0.055, 0.025], [0.27, 0.02, 0.03, 0.01]], FACE),
    ...([[0, 0.13, -0.02, 0.1], [0.07, 0.11, -0.05, 0.075], [-0.07, 0.11, -0.05, 0.075]] as const).map(([x, y, z, r]) => part(new IcosahedronGeometry(r, 1), WOOL.low, { at: [x, y, z], top: WOOL.high })),
  ];
  for (const side of [-1, 1]) {
    const curl = Array.from({ length: 9 }, (_, i): Triple => {
      const [turn, r] = [i * 0.62, 0.105 - i * 0.0075];
      return [side * (0.085 + i * 0.011), 0.06 + Math.cos(turn) * r, -0.05 - Math.sin(turn) * r];
    });
    head.push(
      part(taperedTube(curl, (t) => 0.034 * (1 - 0.75 * t), { segments: 16, sides: 7 }), BRASS, { top: BRIGHT, metal: 0.8 }),
      part(new SphereGeometry(0.02, 8, 6), 0xfff6dc, { at: [side * 0.078, 0.03, 0.1] }),
      part(new SphereGeometry(0.012, 7, 5), 0x140f26, { at: [side * 0.089, 0.03, 0.111] }),
      part(bevelPrism([[0, 0], [0.04, 0.06], [0.02, 0.15], [-0.02, 0.15], [-0.035, 0.06]], 0.018, 0.006), FACE.low, { at: [side * 0.08, 0.02, 0], rotate: [0.2, 0, -side * 1.9], top: FACE.high }),
    );
  }
  sheep.add('head', head);
  sheep.add('tail', [part(new IcosahedronGeometry(0.085, 1), WOOL.low, { at: [0, 0, -0.03], top: WOOL.high })]);
  for (const pair of ['F', 'B'] as const) {
    onPair(sheep, pair, 'upper', () => [limb([[0, 0.06, 0], [0, -0.06, 0], [0, -0.18, 0]], (t) => 0.085 - 0.04 * t, SKIN)]);
    onPair(sheep, pair, 'lower', () => [limb([[0, 0.02, 0], [0, -0.08, 0], [0, -0.17, 0]], (t) => 0.046 - 0.01 * t, FACE)]);
    const drop = pair === 'F' ? 0.1 : 0.12;
    onPair(sheep, pair, 'hoof', () => [limb([[0, 0.02, 0], [0, -drop + 0.03, 0.005]], () => 0.034, FACE), part(new CylinderGeometry(0.036, 0.05, 0.05, 7), 0x1d1832, { at: [0, -drop + 0.025, 0.01] })]);
  }
  return sheep;
}

/** Uma ovelha de lã de fio. Tosquiada fica magra e contente. */
export class WoolbackRig extends BeastRig implements Shearable {
  constructor() {
    super(FRAME, (made ??= build()));
    this.root.scale.setScalar(1.12);
  }

  shear(gone: number): void {
    this.bones.fleece!.scale.setScalar(Math.max(0.001, 1 - gone));
  }
}
