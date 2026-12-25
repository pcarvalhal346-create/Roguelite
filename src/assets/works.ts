import { BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { bevelBox, bevelPrism, lathe, merge, part, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { birdPieces } from './paper-bird.ts';

/**
 * O que cada obra acrescenta a uma casa de Evenfall. Conta-se do meio da casa, com a fachada
 * virada para +Z a uns 1,8 m, a porta à esquerda e a janela à direita. O que fica à frente
 * cabe no metro que a casa já ocupa: nada disto muda por onde se anda.
 */
type Pieces = () => BufferGeometry[];

const WOOD = 0x8a6048;
const WOOD_LIGHT = 0xb98a62;
const PAPER = 0xfaf2e0;
const LEAF = 0x64914a;
const LEAF_LIGHT = 0xa9bc58;
const LEAF_DARK = 0x2c5a4a;

const box = (size: Triple, color: number, at: Triple, options = {}): BufferGeometry => part(bevelBox(...size, Math.min(...size) * 0.18), color, { at, ...options });
const ball = (radius: number, color: number, at: Triple, options = {}): BufferGeometry => part(new SphereGeometry(radius, 12, 9), color, { at, ...options });
const rod = (from: Triple, to: Triple, radius: number, color: number, options = {}): BufferGeometry =>
  part(taperedTube([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], () => radius, { segments: 2, sides: 6 }), color, options);

/** Folhagem em tufos: o miolo escuro e amolgado, e folhas fechadas por cima, mais claras quanto mais altas. */
function foliage(puffs: readonly (readonly [x: number, y: number, z: number, radius: number])[], leaves: number, long: number, flat = 1): BufferGeometry[] {
  const [low, high] = [Math.min(...puffs.map(([, y, , r]) => y - r)), Math.max(...puffs.map(([, y, , r]) => y + r * 0.8))];
  const shade = (y: number): number => {
    const t = Math.min(1, Math.max(0, (y - low) / (high - low)));
    return new Color(t < 0.55 ? LEAF_DARK : LEAF).lerp(new Color(t < 0.55 ? LEAF : LEAF_LIGHT), t < 0.55 ? t / 0.55 : (t - 0.55) / 0.45).getHex();
  };
  const [up, out] = [new Vector3(0, 1, 0), new Vector3()];
  return puffs.flatMap(([x, y, z, r], n) => [
    part(new IcosahedronGeometry(r * 0.94, 2), shade(y - r * 0.5), { at: [x, y, z], scale: [1, 0.82, flat], top: shade(y + r * 0.35), line: 0.5 }),
    ...Array.from({ length: Math.round(leaves * r) }, (_, i) => {
      // Espiral de girassol: espalha-as por igual, sem sorte nenhuma.
      const turn = i * 2.4 + n;
      const height = 1 - (1.55 * (i + 0.5)) / Math.round(leaves * r);
      const ring = Math.sqrt(1 - height * height);
      out.set(Math.cos(turn) * ring, height * 0.82, Math.sin(turn) * ring * flat);
      const at: Triple = [x + out.x * r, y + out.y * r, z + out.z * r];
      const lean = new Quaternion().setFromUnitVectors(up, out.clone().multiplyScalar(0.55).add(new Vector3(Math.cos(turn + 1.7), -0.35, Math.sin(turn + 1.7))).normalize());
      const { x: rx, y: ry, z: rz } = new Euler().setFromQuaternion(lean);
      return part(new ConeGeometry(long * 0.32, long * (0.85 + ((i * 7) % 5) * 0.08), 4), shade(at[1] - 0.05), { at, rotate: [rx, ry, rz], scale: [1, 1, 0.5], top: shade(at[1] + 0.22), line: 0.35 });
    }),
  ]);
}

const flower = (x: number, y: number, z: number, color: number, tall = 0.3): BufferGeometry[] => [
  rod([x, y, z], [x + 0.02, y + tall, z], 0.014, LEAF),
  part(new ConeGeometry(0.05, 0.16, 4), LEAF_LIGHT, { at: [x + 0.05, y + tall * 0.4, z], rotate: [0, 0, -0.9] }),
  ...[0, 1, 2, 3, 4].map((i) => part(new SphereGeometry(0.045, 7, 5), color, { at: [x + 0.02 + Math.cos(i * 1.257) * 0.05, y + tall, z + Math.sin(i * 1.257) * 0.05], scale: [1, 0.55, 1] })),
  ball(0.03, PALETTE.gold, [x + 0.02, y + tall + 0.02, z]),
];
const BLOOMS = [0xff9ac0, 0xfff0f4, 0xb79aff, 0xffd56b];

const lantern = (x: number, y: number, z: number, size = 1): BufferGeometry[] => [
  part(new CylinderGeometry(0.1 * size, 0.12 * size, 0.26 * size, 6), 0xffcf7a, { at: [x, y, z], glow: 0.95 }),
  part(new ConeGeometry(0.18 * size, 0.15 * size, 6), PALETTE.iron, { at: [x, y + 0.2 * size, z], metal: 0.7 }),
  part(new CylinderGeometry(0.14 * size, 0.14 * size, 0.04 * size, 6), PALETTE.brass, { at: [x, y - 0.15 * size, z], metal: 1 }),
];

/** Um toldo às riscas por cima da janela. */
const awning = (a: number, b: number): BufferGeometry[] => Array.from({ length: 7 }, (_, i) => part(new BoxGeometry(0.26, 0.05, 0.95), i % 2 ? b : a, { at: [0.02 + i * 0.255, 2.42, 2.22], rotate: [0.5, 0, 0] })).concat(
  Array.from({ length: 7 }, (_, i) => part(new SphereGeometry(0.13, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), i % 2 ? b : a, { at: [0.02 + i * 0.255, 2.2, 2.64], scale: [1, 0.8, 0.25] })),
);
const loaf = (at: Triple, turn = 0, size = 1): BufferGeometry => part(new SphereGeometry(0.13 * size, 10, 7), 0xd08a45, { at, rotate: [0, turn, 0], scale: [1.6, 0.8, 0.9], top: 0xf6cf8a });
const crate = (at: Triple, size = 0.5): BufferGeometry[] => [box([size, size * 0.7, size], WOOD, at, { top: WOOD_LIGHT }), box([size * 1.06, 0.06, size * 1.06], WOOD_LIGHT, [at[0], at[1] + size * 0.3, at[2]])];

/** Um pássaro dobrado, pousado ou pendurado. */
const paperBird = (at: Triple, turn: number, color?: number, size = 1): BufferGeometry[] =>
  birdPieces(color, color === undefined ? undefined : new Color(color).multiplyScalar(0.8).getHex()).map((piece) => piece.scale(size * 0.72, size * 0.72, size * 0.72).rotateY(turn).translate(...at));

const WORKS: Record<string, readonly [Pieces, Pieces, Pieces]> = {
  /** Uma bigorna, um fogo, e dois martelos no mesmo gancho. */
  tamsin: [
    () => [
      part(new CylinderGeometry(0.3, 0.34, 0.46, 11), PALETTE.bark, { at: [1.75, 0.23, 2.4], top: PALETTE.barkLight }),
      box([0.34, 0.14, 0.26], PALETTE.iron, [1.75, 0.53, 2.4], { metal: 0.9 }), box([0.72, 0.2, 0.3], PALETTE.iron, [1.75, 0.7, 2.4], { metal: 0.9, top: 0x8d88b4 }),
      part(new ConeGeometry(0.12, 0.34, 8), PALETTE.iron, { at: [1.24, 0.72, 2.4], rotate: [0, 0, Math.PI / 2], metal: 0.9 }),
      ...[0, 1, 2].map((i) => part(new TorusGeometry(0.12, 0.028, 6, 14, Math.PI * 1.4), 0x8d88b4, { at: [0.55 + i * 0.36, 2.55, 1.98], rotate: [0, 0, 2.1], metal: 1 })),
    ],
    () => [
      part(lathe([[0.36, 0], [0.42, 0.5], [0.5, 0.72], [0.4, 0.74], [0.34, 0.6]], 12), PALETTE.stoneDark, { at: [2.45, 0, 1.75], top: PALETTE.stone[0], flat: true }),
      ...[[0, 0.68, 0], [0.16, 0.64, 0.1], [-0.15, 0.65, 0.08], [0.04, 0.64, -0.16]].map(([x, y, z]) => ball(0.14, 0xffb84a, [2.45 + x!, y!, 1.75 + z!], { glow: 1 })),
      ...[0, 1, 2].map((i) => part(new ConeGeometry(0.13 - i * 0.02, 0.5 - i * 0.08, 6), i ? 0xffe3a0 : 0xffc860, { at: [2.45 + (i - 1) * 0.13, 0.96 - i * 0.03, 1.75 + (i % 2) * 0.06], glow: 1 })),
      part(lathe([[0.56, 0], [0.42, 0.34], [0.2, 0.62], [0.18, 1.9]], 10), PALETTE.iron, { at: [2.45, 1.85, 1.55], metal: 0.6 }),
      ...[0, 1, 2].flatMap((i) => [box([0.5, 0.09, 0.16], 0x9c98c4, [1.9 + (i % 2) * 0.06, 0.06 + i * 0.09, 1.95 - 0.02 * i], { metal: 1 })]),
    ],
    () => [
      box([1.5, 0.12, 0.1], WOOD, [0.75, 2.95, 2.05]),
      ...[0.4, 1.05].flatMap((x, i) => [
        rod([x, 2.92, 2.12], [x, 2.05, 2.16], 0.035, i ? WOOD_LIGHT : WOOD), box([0.42, 0.22, 0.2], i ? PALETTE.brass : PALETTE.iron, [x, 2.02, 2.16], { metal: 1 }),
        part(new TorusGeometry(0.06, 0.018, 6, 12), PALETTE.brass, { at: [x, 2.95, 2.13], metal: 1 }),
      ]),
      ...awning(0x3f8f9a, PAPER).map((piece) => piece.translate(0, 0.95, -0.12)),
      // Os patins, na parede.
      ...[0, 0.2].flatMap((x) => [box([0.12, 0.2, 0.26], 0xc23a4c, [-1.62 + x, 2.42, 2.02]), box([0.025, 0.07, 0.36], 0xd8f3ff, [-1.62 + x, 2.28, 2.04], { metal: 1 })]),
    ],
  ],
  /** Farinha, a janela do pão, e uma mesa com um lugar a mais. */
  almond: [
    () => [
      ...[[1.85, 2.15, 1], [2.3, 1.95, 1.12], [2.02, 2.55, 0.8]].flatMap(([x, z, s]) => [
        part(lathe([[0.24, 0], [0.29, 0.2], [0.25, 0.46], [0.1, 0.56], [0.15, 0.66]], 11), 0xe9dcc4, { at: [x!, 0, z!], scale: s!, top: PAPER }),
        part(new TorusGeometry(0.11, 0.022, 6, 12), WOOD, { at: [x!, 0.56 * s!, z!], rotate: [Math.PI / 2, 0, 0], scale: s! }),
      ]),
      part(lathe([[0.17, 0], [0.19, 0.5], [0.22, 0.52], [0.22, 0.64], [0.14, 0.64]], 12), PALETTE.stoneDark, { at: [0.9, 6.6, -0.4] }),
    ],
    () => [
      ...awning(0xf28aa0, PAPER),
      box([1.7, 0.1, 0.55], WOOD_LIGHT, [0.8, 0.92, 2.2]), ...[0.05, 1.55].map((x) => box([0.09, 0.9, 0.45], WOOD, [x, 0.45, 2.2])),
      ...[0.15, 0.5, 0.85, 1.2].map((x, i) => loaf([x, 1.05, 2.2 + (i % 2) * 0.07], i * 0.5)),
      ...[0.35, 0.72, 1.05].map((x) => loaf([x, 1.2, 2.16], 0.2, 0.8)),
      part(new CylinderGeometry(0.13, 0.13, 0.12, 14), 0x6b3f34, { at: [1.45, 1.03, 2.2], top: 0x8a5646 }), ball(0.035, 0xff9ac0, [1.45, 1.12, 2.2]),
    ],
    () => [
      box([0.75, 0.08, 2.1], WOOD_LIGHT, [-2.35, 0.72, 1.5], { top: 0xd9b088 }), ...[0.65, 2.35].map((z) => box([0.6, 0.7, 0.09], WOOD, [-2.35, 0.35, z])),
      part(new BoxGeometry(0.4, 0.012, 2.14), PAPER, { at: [-2.35, 0.77, 1.5] }),
      ...[0.75, 1.25, 1.75, 2.25].flatMap((z) => [-1, 1].flatMap((side) => [part(new CylinderGeometry(0.15, 0.13, 0.42, 9), WOOD, { at: [-2.35 + side * 0.66, 0.21, z], top: WOOD_LIGHT })])),
      // O nono lugar, à cabeceira, é mais pequeno.
      part(new CylinderGeometry(0.13, 0.11, 0.54, 9), 0xc23a4c, { at: [-2.35, 0.27, 2.86], top: 0xf5cf8a }),
      ...[0.8, 1.35, 1.95].map((z, i) => loaf([-2.35 + (i - 1) * 0.12, 0.86, z], i)), ...lantern(-2.35, 0.95, 1.62, 0.8), ball(0.07, 0xd08a45, [-2.35, 0.84, 2.42], { top: 0xf6cf8a }),
    ],
  ],
  /** Dois candeeiros à porta, um farol, e os fios de luz no beiral. */
  finch: [
    () => [-1.45, -0.05].flatMap((x) => [rod([x, 2.5, 1.9], [x, 2.62, 2.35], 0.03, PALETTE.iron, { metal: 0.8 }), rod([x, 2.62, 2.35], [x, 2.4, 2.35], 0.012, PALETTE.iron), ...lantern(x, 2.12, 2.35, 1.1)]),
    () => [
      part(lathe([[0.42, 0], [0.4, 0.3], [0.22, 0.42], [0.15, 0.8], [0.1, 4.4], [0.2, 4.55], [0.34, 4.62]], 12), PALETTE.iron, { at: [-2.45, 0, 2.5], metal: 0.7, top: 0x6a659c }),
      ...[1.5, 2.9].map((y) => part(new TorusGeometry(0.16, 0.035, 6, 16), PALETTE.brass, { at: [-2.45, y, 2.5], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
      part(new CylinderGeometry(0.3, 0.24, 0.62, 8), 0xffdc92, { at: [-2.45, 4.95, 2.5], glow: 1 }),
      ...Array.from({ length: 8 }, (_, i) => rod([-2.45 + Math.cos(i * 0.785) * 0.31, 4.62, 2.5 + Math.sin(i * 0.785) * 0.31], [-2.45 + Math.cos(i * 0.785) * 0.34, 5.28, 2.5 + Math.sin(i * 0.785) * 0.34], 0.018, PALETTE.brass, { metal: 1 })),
      part(lathe([[0.48, 0], [0.4, 0.12], [0.16, 0.42], [0.05, 0.5], [0.06, 0.62], [0, 0.72]], 12), PALETTE.iron, { at: [-2.45, 5.26, 2.5], metal: 0.7 }),
    ],
    () => Array.from({ length: 9 }, (_, i) => {
      const x = -2 + i * 0.5;
      const y = 4.12 - 0.34 * Math.sin((((i % 4) + 0.001) / 4) * Math.PI);
      return [rod([x, y + 0.02, 2.35], [Math.min(2, x + 0.5), 4.12 - 0.34 * Math.sin(((((i + 1) % 4) + 0.001) / 4) * Math.PI), 2.35], 0.012, PALETTE.iron), ...(i === 3 ? [] : [ball(0.09, 0xffd58a, [x, y - 0.1, 2.35], { glow: 1 })])];
    }).flat().concat(
      // Um só, à janela, que nunca se apaga.
      ...lantern(0.75, 1.32, 2.12, 1.25),
      box([1.3, 0.09, 0.4], WOOD, [0.75, 1.04, 2.1]),
    ),
  ],
  /** Um degrau limpo, flores à janela, e um banco virado para a escola. */
  pell: [
    () => [
      box([1.35, 0.16, 0.7], PALETTE.stone[2], [-0.75, 0.08, 2.15]), box([1.05, 0.16, 0.42], PALETTE.stone[2], [-0.75, 0.24, 2.02]),
      part(lathe([[0.24, 0], [0.32, 0.3], [0.3, 0.62], [0.26, 0.64], [0.26, 0.3]], 12), WOOD, { at: [2.0, 0, 2.15], top: WOOD_LIGHT }),
      ...[0.14, 0.5].map((y) => part(new TorusGeometry(0.305, 0.022, 6, 18), PALETTE.brass, { at: [2.0, y, 2.15], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
      ...[0, 1, 2].map((i) => rod([2.0 + (i - 1) * 0.08, 0.3, 2.15], [2.0 + (i - 1) * 0.3, 1.75, 2.0], 0.024, WOOD_LIGHT)), ...[0, 2].map((i) => part(new ConeGeometry(0.13, 0.36, 8), 0xd8b066, { at: [2.0 + (i - 1) * 0.33, 1.9, 1.99], rotate: [Math.PI, 0, (i - 1) * -0.2] })),
    ],
    () => [
      ...[[0.75, 0.98, 2.12], [-0.8, 3.0, 2.22], [0.8, 3.0, 2.22]].flatMap(([x, y, z], k) => [
        box([1.15, 0.26, 0.32], 0x7a4f6a, [x!, y!, z!], { top: 0xa87a92 }),
        ...[-0.42, -0.21, 0, 0.21, 0.42].flatMap((dx, i) => flower(x! + dx, y! + 0.1, z! + (i % 2) * 0.07, BLOOMS[(i + k) % 4]!, 0.24 + (i % 3) * 0.05)),
      ]),
    ],
    () => [
      box([1.7, 0.1, 0.42], WOOD_LIGHT, [-2.3, 0.5, 2.05]), box([1.7, 0.36, 0.08], WOOD_LIGHT, [-2.3, 0.86, 1.82], { rotate: [-0.16, 0, 0] }), ...[-3, -1.6].map((x) => box([0.1, 0.5, 0.4], PALETTE.iron, [x, 0.25, 2.03], { metal: 0.8 })),
      ...Array.from({ length: 11 }, (_, i) => box([0.52, 0.2, 0.46], PALETTE.stone[i % 3]!, [-2.6 + i * 0.53, 0.08, 2.95 - Math.abs(i - 5) * 0.03], { rotate: [0, (i % 3) * 0.06, 0] })),
      ...paperBird([-2.75, 0.66, 2.06], 0.8, 0xb8c4ff, 0.8),
    ],
  ],
  /** Terra lavrada, quarenta anos de sementes, e uma macieira de ramos baixos. */
  june: [
    () => [
      box([1.9, 0.24, 0.9], WOOD, [1.15, 0.12, 2.35]), box([1.7, 0.1, 0.72], 0x5a4048, [1.15, 0.24, 2.35], { top: 0x7a5a58 }),
      ...[0.5, 0.95, 1.4, 1.85].flatMap((x) => [part(new ConeGeometry(0.04, 0.14, 4), LEAF_LIGHT, { at: [x, 0.35, 2.28], rotate: [0, 0, 0.4] }), part(new ConeGeometry(0.04, 0.14, 4), LEAF_LIGHT, { at: [x + 0.05, 0.35, 2.28], rotate: [0, 0, -0.4] })]),
      rod([2.25, 0.05, 2.3], [2.35, 1.35, 1.95], 0.025, WOOD_LIGHT), box([0.24, 0.3, 0.04], 0x8d88b4, [2.25, 0.16, 2.33], { metal: 0.9 }),
    ],
    () => [
      ...Array.from({ length: 12 }, (_, i) => flower(0.42 + (i % 6) * 0.29, 0.26, 2.15 + Math.floor(i / 6) * 0.36, BLOOMS[(i * 3) % 4]!, 0.34 + ((i * 5) % 4) * 0.08)).flat(),
      ...foliage(Array.from({ length: 9 }, (_, i) => [-1.75 + Math.sin(i * 1.3) * 0.16, 0.5 + i * 0.36, 1.98, 0.21] as const), 52, 0.17, 0.5),
      ...[1, 3, 5, 7].map((i) => ball(0.07, BLOOMS[i % 4]!, [-1.75 + Math.sin(i * 1.3) * 0.2, 0.55 + i * 0.36, 2.1])),
    ],
    () => [
      part(taperedTube([[-2.55, 0, 1.9], [-2.5, 0.7, 1.95], [-2.62, 1.4, 1.85]], (t) => 0.2 - 0.07 * t, { sides: 8 }), PALETTE.bark, { top: PALETTE.barkLight }),
      ...[[-3.2, 1.75, 2.15], [-1.95, 1.8, 2.2], [-2.5, 2.1, 1.3]].map((to) => part(taperedTube([[-2.6, 1.05, 1.88], [(to[0]! - 2.6) / 2, 1.35, (to[2]! + 1.88) / 2], to as unknown as Triple], (t) => 0.1 - 0.05 * t, { sides: 7 }), PALETTE.bark)),
      ...foliage([[-2.55, 2.45, 1.8, 0.82], [-3.2, 2.1, 2.1, 0.62], [-1.95, 2.1, 2.2, 0.6], [-2.6, 2.95, 1.6, 0.56]], 62, 0.34),
      ...[[-2.2, 2.05, 2.55], [-2.85, 1.9, 2.62], [-3.35, 1.85, 2.6], [-1.65, 1.85, 2.66], [-2.5, 2.6, 2.5], [-3.5, 2.3, 2.45], [-1.6, 2.35, 2.62]].map(([x, y, z]) => ball(0.105, 0xe0485a, [x!, y!, z!], { top: 0xff8a78 })),
    ],
  ],
  /** Um caixote de tesouros, um baloiço, e a macaca desenhada até ao sete. */
  tick: [
    () => [
      ...crate([1.9, 0.18, 2.3], 0.62), part(new TorusGeometry(0.2, 0.04, 7, 18), 0xd8b98a, { at: [1.86, 0.44, 2.28], rotate: [Math.PI / 2, 0, 0] }), part(new TorusGeometry(0.17, 0.04, 7, 18), 0xd8b98a, { at: [1.9, 0.51, 2.32], rotate: [Math.PI / 2, 0, 0] }),
      ball(0.17, 0xf28aa0, [1.3, 0.17, 2.5], { top: PAPER }),
      // O papagaio, encostado à parede.
      part(bevelPrism([[0, 0.55], [0.36, 0.12], [0, -0.5], [-0.36, 0.12]], 0.03, 0.006), 0x6fc3ff, { at: [1.85, 1.55, 1.98], rotate: [-0.1, 0, 0.16], top: 0xb79aff }), ...[0, 1, 2, 3].map((i) => part(new ConeGeometry(0.07, 0.16, 3), BLOOMS[i]!, { at: [1.93 + i * 0.07, 0.95 - i * 0.14, 2.06], rotate: [0, 0, 1.5 + i] })),
    ],
    () => [
      ...[-3.3, -1.7].flatMap((x) => [rod([x, 0, 1.3], [x * 0.98 - 0.05, 2.5, 1.9], 0.07, WOOD), rod([x, 0, 2.6], [x * 0.98 - 0.05, 2.5, 1.95], 0.07, WOOD)]),
      rod([-3.55, 2.5, 1.92], [-1.45, 2.5, 1.92], 0.085, WOOD_LIGHT),
      ...[-2.78, -2.22].map((x) => rod([x, 2.48, 1.92], [x, 0.62, 2.1], 0.02, 0xd8b98a)), box([0.72, 0.07, 0.3], 0xc23a4c, [-2.5, 0.6, 2.1], { top: 0xf28aa0 }),
    ],
    () => {
      // Um, dois, três e quatro, cinco, seis e sete.
      const squares: [number, number][] = [[0, 0], [1, 0], [2, -0.5], [2, 0.5], [3, 0], [4, -0.5], [4, 0.5]];
      const [size, x0, z0] = [0.44, -0.9, 2.75];
      const slabs = Array.from({ length: 5 }, (_, i) => box([0.5, 0.2, i % 2 ? 1.02 : 1.08], PALETTE.stone[i % 3]!, [x0 + i * 0.5 - 0.06, 0.1, z0]));
      return slabs.concat(squares.flatMap(([a, b], i) => {
        const [x, z] = [x0 + a * size, z0 + b * size];
        const color = [0xfff4e0, 0xffc4d8, 0xc4d8ff][i % 3]!;
        return [
          ...[-1, 1].flatMap((s) => [part(new BoxGeometry(size, 0.02, 0.035), color, { at: [x, 0.215, z + (s * size) / 2], glow: 0.25 }), part(new BoxGeometry(0.035, 0.02, size), color, { at: [x + (s * size) / 2, 0.215, z], glow: 0.25 })]),
          ...Array.from({ length: i + 1 }, (_, n) => part(new CylinderGeometry(0.022, 0.022, 0.02, 7), color, { at: [x + ((n % 3) - 1) * 0.1, 0.215, z + (Math.floor(n / 3) - 1) * 0.1], glow: 0.25 })),
        ];
      }), ball(0.055, 0x6fc3ff, [0.86, 0.26, 2.98], { glow: 0.4 }));
    },
  ],
  /** Um quadro, um sino pequeno, e vinte e duas carteiras. */
  oriole: [
    () => [
      ...[-0.5, 0.5].map((x) => rod([1.85 + x, 0, 2.5], [1.85 + x * 0.8, 1.75, 2.12], 0.04, WOOD_LIGHT)), box([1.2, 0.86, 0.07], WOOD_LIGHT, [1.85, 1.15, 2.28], { rotate: [-0.21, 0, 0] }), box([1.06, 0.72, 0.05], 0x2f5a52, [1.85, 1.155, 2.315], { rotate: [-0.21, 0, 0] }),
      ...[[-0.32, 0.14, 0.28], [-0.2, 0, 0.5], [-0.28, -0.14, 0.36]].map(([x, y, w]) => part(new BoxGeometry(w!, 0.03, 0.02), PAPER, { at: [1.85 + x! + w! / 2, 1.17 + y!, 2.345 - y! * 0.21], rotate: [-0.21, 0, 0], glow: 0.2 })),
    ],
    () => [
      ...[-0.42, 0.42].map((x) => rod([-2.45 + x, 0, 2.05], [-2.45 + x, 2.3, 2.05], 0.07, PALETTE.timber)), box([1.2, 0.12, 0.2], PALETTE.timber, [-2.45, 2.3, 2.05]),
      ...[-1, 1].map((side) => box([0.86, 0.08, 0.72], PALETTE.roof, [-2.45 + side * 0.33, 2.62, 2.05], { rotate: [0, 0, side * -0.6], top: PALETTE.roofLight })),
      part(lathe([[0.26, 0], [0.22, 0.08], [0.16, 0.24], [0.13, 0.36], [0, 0.42]], 16), PALETTE.brass, { at: [-2.45, 1.78, 2.05], metal: 1 }), ball(0.055, PALETTE.goldBright, [-2.45, 1.77, 2.05], { metal: 1 }), rod([-2.45, 1.75, 2.05], [-2.42, 1.15, 2.08], 0.014, 0xd8b98a),
    ],
    () => [0, 1, 2, 3, 4].flatMap((i) => {
      const [x, z] = [0.35 + (i % 3) * 0.72, 2.15 + Math.floor(i / 3) * 0.62];
      return [box([0.5, 0.05, 0.34], WOOD_LIGHT, [x, 0.5, z], { rotate: [0.14, 0, 0] }), ...[-0.2, 0.2].map((dx) => box([0.05, 0.48, 0.28], PALETTE.iron, [x + dx, 0.24, z])), i === 4 ? box([0.22, 0.03, 0.16], 0xc23a4c, [x, 0.55, z]) : part(new BoxGeometry(0.2, 0.015, 0.15), PAPER, { at: [x, 0.545, z], rotate: [0.14, 0.2 * i, 0] })];
    }).concat(...paperBird([1.79, 0.68, 2.77], 0.5, 0xffd56b, 0.7)),
  ],
  /** Portadas abertas, relógios a andar, e pássaros de papel de telhado a telhado. */
  maren: [
    () => [
      ...[-1, 1].flatMap((side) => [box([0.5, 1.15, 0.07], 0x4a5a9a, [0.8 + side * 0.88, 1.55, 2.02], { rotate: [0, side * -0.35, 0], top: 0x7a8ad0 }), ...[-0.3, 0, 0.3].map((y) => box([0.36, 0.05, 0.05], 0x9aa8e8, [0.8 + side * 0.88, 1.55 + y, 2.07], { rotate: [0, side * -0.35, 0] }))]),
      box([1.5, 0.09, 0.36], WOOD_LIGHT, [0.8, 0.98, 2.1]), ...[0.35, 0.8, 1.25].flatMap((x, i) => [part(new CylinderGeometry(0.15 + (i % 2) * 0.04, 0.15 + (i % 2) * 0.04, 0.09, 16), PAPER, { at: [x, 1.2 + (i % 2) * 0.04, 2.14], rotate: [Math.PI / 2, 0, 0], glow: 0.3 }), part(new TorusGeometry(0.16 + (i % 2) * 0.04, 0.03, 6, 18), PALETTE.brass, { at: [x, 1.2 + (i % 2) * 0.04, 2.19], metal: 1 })]),
    ],
    () => [
      rod([1.9, 3.3, 1.8], [1.9, 3.36, 2.9], 0.045, PALETTE.iron, { metal: 0.8 }), ...[2.35, 2.8].map((z) => rod([1.9, 3.34, z], [1.9, 3.05, z], 0.014, PALETTE.brass)),
      part(new CylinderGeometry(0.46, 0.46, 0.14, 24), PAPER, { at: [1.9, 2.6, 2.58], rotate: [0, 0, Math.PI / 2], glow: 0.55 }),
      ...[-1, 1].flatMap((side) => [part(new TorusGeometry(0.47, 0.05, 7, 26), PALETTE.brass, { at: [1.9 + side * 0.06, 2.6, 2.58], rotate: [0, Math.PI / 2, 0], metal: 1 }), box([0.02, 0.32, 0.045], PALETTE.iron, [1.9 + side * 0.085, 2.74, 2.58]), box([0.02, 0.045, 0.24], PALETTE.iron, [1.9 + side * 0.085, 2.6, 2.58 + side * 0.1])]),
      box([0.62, 1.7, 0.44], WOOD, [-1.95, 0.85, 2.05], { top: WOOD_LIGHT }), part(bevelPrism([[-0.36, 0], [0.36, 0], [0, 0.34]], 0.44, 0.02), WOOD_LIGHT, { at: [-1.95, 1.7, 1.83] }),
      part(new CylinderGeometry(0.21, 0.21, 0.05, 18), PAPER, { at: [-1.95, 1.4, 2.28], rotate: [Math.PI / 2, 0, 0], glow: 0.5 }), part(new TorusGeometry(0.22, 0.03, 6, 20), PALETTE.brass, { at: [-1.95, 1.4, 2.3], metal: 1 }),
      box([0.34, 0.8, 0.03], 0x2a2a5a, [-1.95, 0.62, 2.275]), rod([-1.95, 1, 2.3], [-1.88, 0.45, 2.3], 0.014, PALETTE.brass), ball(0.09, PALETTE.goldBright, [-1.87, 0.42, 2.31], { metal: 1 }),
    ],
    // Vinte e um, do telhado dela ao outro lado da praça.
    () => {
      const at = (t: number): Triple => [Math.sin(t * Math.PI) * 1.2, 6.2 - 1.3 * Math.sin(t * Math.PI), 1.9 + t * 24];
      const cord = part(taperedTube(Array.from({ length: 13 }, (_, i) => at(i / 12)), () => 0.014, { segments: 36, sides: 4 }), 0xd8b98a);
      return [cord, ...Array.from({ length: 21 }, (_, i) => {
        const [x, y, z] = at((i + 1) / 22);
        return [rod([x, y, z], [x, y - 0.42, z], 0.008, 0xd8b98a), ...paperBird([x, y - 0.5, z], (i % 2 ? 1 : -1) * 1.1 + i * 0.13, [undefined, 0xb8c4ff, 0xffc4d8, 0xffe08a][i % 4], 1)];
      }).flat()];
    },
  ],
};

/** Tábuas pregadas à porta e à janela, de quem ainda não voltou a abrir. */
const boards = (): BufferGeometry[] => [
  ...[[-0.75, 1.0, 0.2], [-0.75, 1.55, -0.24], [0.75, 1.35, 0.3], [0.75, 1.72, -0.16]].map(([x, y, lean]) => box([1.5, 0.2, 0.07], WOOD, [x!, y!, 1.99], { rotate: [0, 0, lean!], top: WOOD_LIGHT })),
  ...[[-1.85, 0.14, 2.3, 0.4], [-1.55, 0.1, 2.6, -0.5], [2.0, 0.16, 2.2, 0.9]].map(([x, y, z, turn]) => box([0.5, 0.26, 0.36], PALETTE.stoneDark, [x!, y!, z!], { rotate: [0.1, turn!, 0.12] })),
  rod([1.7, 0.05, 2.5], [2.5, 0.5, 2.0], 0.06, PALETTE.timber),
];

/** As peças de um degrau de uma obra; antes do primeiro, o que lhe falta. */
export const workPieces = (who: string, stage: number): BufferGeometry => merge(stage > 0 ? WORKS[who]![stage - 1]!() : boards());
