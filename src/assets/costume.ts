import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '../core/math.ts';
import { CharacterBlueprint } from './character-model.ts';
import { along, hand } from './figure.ts';
import { faceDecal, lathe, part, type PartOptions, type Skull, stroke, taperedTube, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import type { LegSize } from './rig.ts';
import { blendOf, loft, measure, paint, type Slice } from './sculpt.ts';

/** O feitio do corpo: ombros largos de quem trabalha ou combate, esguio, ou de criança. */
export type Frame = 'broad' | 'slim' | 'small';

export interface Costume {
  frame?: Frame;
  girth?: number;
  lower: 'legs' | 'robe' | 'stilts';
  upper: 'coat' | 'robe' | 'apron' | 'plates' | 'ribs' | 'smock';
  /** Escuro, médio e claro do tecido. */
  cloth: readonly [number, number, number];
  skin: number;
  trim: number;
  glow: number;
  /** Camisa por baixo do avental, em escuro e claro, com as mangas arregaçadas. Sem ela, os braços vão nus. */
  shirt?: readonly [number, number];
  /** `false` deixa os ombros por fazer: quem os quer diferentes põe-nos depois. */
  pauldrons?: false;
}

const IRON = 0x4a4668;
const WOOD = 0x6b4a4e;
const HIDE = 0x4a2f2a;
const HIDE_LIGHT = 0x96683f;
const TURN = Math.PI * 2;

/** Medidas de um corpo de gente, antes do tamanho de cada um. */
const LEGS: LegSize = { drop: 0.04, thigh: 0.42, shin: 0.4, sole: 0.08 };
const STILTS: LegSize = { drop: 0.04, thigh: 0.78, shin: 0.86, sole: 0.06 };
/** Pernas compridas, para um corpo esguio. */
const LONG_LEGS: LegSize = { drop: 0.03, thigh: 0.475, shin: 0.455, sole: 0.07 };
export const legsOf = ({ lower, frame }: Pick<Costume, 'lower' | 'frame'>): LegSize => (lower === 'stilts' ? STILTS : frame === 'slim' ? LONG_LEGS : LEGS);

/** Troncos em fatias, medidos a partir do osso do peito: da anca ao pescoço. */
const TRUNKS: Record<Frame, readonly Slice[]> = {
  broad: [
    [-0.45, 0.158, 0.116, 0.126], [-0.36, 0.17, 0.122, 0.126], [-0.26, 0.157, 0.114, 0.108], [-0.17, 0.158, 0.116, 0.106], [-0.06, 0.196, 0.136, 0.122], [0.05, 0.234, 0.156, 0.138],
    [0.14, 0.254, 0.156, 0.144], [0.21, 0.246, 0.138, 0.138], [0.265, 0.196, 0.114, 0.122], [0.31, 0.126, 0.092, 0.1], [0.35, 0.088, 0.08, 0.084], [0.42, 0.08, 0.076, 0.078],
  ],
  slim: [
    [-0.45, 0.142, 0.1, 0.116], [-0.36, 0.152, 0.106, 0.12], [-0.26, 0.122, 0.09, 0.094], [-0.17, 0.103, 0.08, 0.08], [-0.06, 0.122, 0.096, 0.088], [0.05, 0.15, 0.121, 0.099],
    [0.14, 0.17, 0.115, 0.104], [0.21, 0.168, 0.099, 0.1], [0.265, 0.134, 0.082, 0.09], [0.31, 0.084, 0.067, 0.074], [0.35, 0.06, 0.057, 0.06], [0.42, 0.055, 0.054, 0.056],
  ],
  small: [
    [-0.45, 0.15, 0.118, 0.12], [-0.36, 0.158, 0.124, 0.124], [-0.26, 0.15, 0.12, 0.114], [-0.17, 0.152, 0.122, 0.112], [-0.06, 0.162, 0.126, 0.114], [0.05, 0.17, 0.126, 0.114],
    [0.14, 0.176, 0.12, 0.112], [0.21, 0.168, 0.104, 0.104], [0.265, 0.128, 0.088, 0.094], [0.31, 0.088, 0.074, 0.08], [0.35, 0.072, 0.068, 0.07], [0.42, 0.068, 0.066, 0.068],
  ],
};
const SHOULDERS: Record<Frame, number> = { broad: 0.288, slim: 0.198, small: 0.204 };
const ARM = [0.034, 0.08, 0.104, 0.113, 0.112, 0.105, 0.097, 0.088, 0.083, 0.085, 0.08, 0.073, 0.066];
const LEG = [0.1, 0.119, 0.116, 0.107, 0.097, 0.09, 0.086];
const LIMBS: Record<Frame, number> = { broad: 1, slim: 0.62, small: 0.78 };

export type Dye = readonly [dark: number, mid: number, light: number];
/** Tinta de pano: funda em baixo e atrás, clara onde lhe bate a luz, com pregas à volta se as tiver. */
export function dyed(piece: BufferGeometry, [dark, , light]: Dye, low: number, high: number, folds = 0, twist = 0): BufferGeometry {
  return paint(piece, (x, y, z, mix, up) => {
    const t = clamp((y - low) / (high - low), 0, 1);
    mix(dark, 0.78 * (1 - t) ** 1.3 + 0.18 * Number(z < 0));
    mix(light, 0.4 * t * clamp(up + 0.5, 0, 1));
    if (!folds) return;
    const f = 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * folds + twist);
    mix(blendOf(dark, 0x120e26, 0.35), 0.5 * (1 - f) ** 1.6 * (1 - 0.55 * t));
    mix(light, 0.2 * f * f * (1 - 0.4 * t));
  });
}

interface Wrap {
  /** Abertura à frente, em radianos para cada lado; ou um setor (`only`) para uma aba. */
  open?: number;
  only?: number;
  folds?: number;
  /** Quanto as pregas saem na bainha. */
  ripple?: number;
  lift?: number;
  sides?: number;
  deep?: number;
}
/** Pano à volta do corpo, de baixo para cima, com pregas a sério: mais fundas quanto mais longe da cintura. */
export function wrap(profile: readonly (readonly [number, number])[], { open = 0, only, folds = 0, ripple = 0, lift = 0, sides = 36, deep = 0.9 }: Wrap = {}): BufferGeometry {
  const [from, sweep] = only ? [-only, only * 2] : [open, TURN - open * 2];
  const [low, high] = [profile[0]![1], profile.at(-1)![1]];
  const cloth = lathe(profile, sides, from, sweep);
  const position = cloth.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const t = clamp((high - y) / Math.max(0.05, high - low), 0, 1);
    const r = Math.hypot(x, z) || 1;
    const out = 1 + (lift + ripple * t ** 1.4 * Math.cos(Math.atan2(x, z) * folds)) / r;
    position.setXYZ(i, x * out, y, z * out * deep);
  }
  cloth.computeVertexNormals();
  return cloth;
}

/** Um pano pendurado de uma linha, com pregas e a bainha rasgada se `torn`. Vê-se dos dois lados. */
export function drape([across, below]: readonly [number, number], length: number, { folds = 4, depth = 0.03, torn = 0, back = true, curve = 0.06 } = {}): BufferGeometry {
  const [columns, rows] = [16, 7];
  const at = (i: number, j: number): Triple => {
    const [u, t] = [(i / columns) * 2 - 1, j / rows];
    const rag = torn * (0.5 + 0.5 * Math.sin(i * 2.7) * Math.cos(i * 1.3 + 1));
    const z = depth * (0.3 + t) * Math.cos(u * folds * Math.PI) - curve * u * u;
    return [u * lerp(across, below, t ** 0.7), -length * t * (1 - rag * t ** 3), back ? -z - 0.02 * t : z];
  };
  const positions: number[] = [];
  for (const face of [1, -1]) for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
    for (const p of face > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]) positions.push(p[0], p[1], p[2] + face * 0.004);
  }
  const sheet = mergeVertices(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(positions), 3)));
  sheet.computeVertexNormals();
  return sheet;
}

/** Capuz fundo, com a abertura debruada e só escuro lá dentro. */
export const cowl = ([dark, mid, light]: Dye): BufferGeometry[] => [
  dyed(part(new SphereGeometry(0.2, 18, 11, Math.PI * 0.5 + 0.74, TURN - 1.48), mid, { at: [0, 0.14, -0.02], scale: [0.96, 1.2, 1.1] }), [dark, mid, light], -0.08, 0.38, 7),
  dyed(part(taperedTube([[0, 0.3, 0.02], [0, 0.38, -0.12], [0, 0.32, -0.29], [0, 0.18, -0.39]], (t) => 0.125 * (1 - t) ** 0.75 + 0.004, { segments: 10, sides: 11 }), mid), [dark, mid, light], 0.1, 0.42),
  part(new TorusGeometry(0.142, 0.03, 6, 20), mid, { at: [0, 0.13, 0.115], scale: [0.94, 1.3, 1], rotate: [-0.1, 0, 0], top: light }),
  part(new SphereGeometry(0.15, 14, 10), 0x07050f, { at: [0, 0.13, 0.02], scale: [0.95, 1.16, 0.86], line: 0 }),
];

/** Ombreira em lâminas, cada uma a sair de baixo da outra. */
export function pauldron(side: 1 | -1, size: number, layers: number, [dark, mid, light]: Dye, trim: number, metal = 0): BufferGeometry[] {
  const [from, to] = [[0, 0.29, 0.44, 0.57], [0.36, 0.5, 0.63, 0.75]];
  const [at, rotate, scale]: [Triple, Triple, Triple] = [[-side * 0.004, -0.022, 0], [0, 0, -side * 0.42], [1, 0.94, 1.1]];
  return Array.from({ length: layers }).flatMap((_, i) => {
    const r = size * (1 - i * 0.045);
    const [start, end] = [from[i]! * Math.PI, to[i]! * Math.PI];
    return [
      part(new SphereGeometry(r, 15, i ? 2 : 5, 0, TURN, start, end - start), i % 2 ? dark : mid, { at, rotate, scale, metal, top: blendOf(mid, light, 0.75 - i * 0.2) }),
      part(new TorusGeometry(r * Math.sin(end) + 0.001, size * 0.075, 4, 16).rotateX(Math.PI / 2).translate(0, r * Math.cos(end), 0), trim, { at, rotate, scale, metal: 0.9, line: 0.6 }),
    ];
  });
}

/** Um corpo vestido, sem cabeça nem ferramentas. */
export function dress(costume: Costume, held: { L: boolean; R: boolean }): CharacterBlueprint {
  const { frame = 'broad', girth = 1, lower, upper, cloth, skin, trim, glow, shirt } = costume;
  const [dark, mid, light] = cloth;
  const legs = legsOf(costume);
  const [w, deep] = [girth, 0.4 + 0.6 * girth];
  const thick = LIMBS[frame] * (0.62 + 0.38 * w);
  const shoulder = SHOULDERS[frame] * w;
  const hide = blendOf(HIDE, dark, 0.3);
  const worked = blendOf(HIDE_LIGHT, mid, 0.24);
  const bare = upper === 'apron' && !shirt;
  const top: Dye = shirt ? [blendOf(shirt[0], dark, 0.4), shirt[0], shirt[1]] : bare ? [blendOf(skin, 0x5a2a3a, 0.45), skin, blendOf(skin, 0xfff0d8, 0.4)] : upper === 'plates' ? [blendOf(IRON, dark, 0.5), blendOf(IRON, trim, 0.42), blendOf(trim, 0xffffff, 0.1)] : upper === 'ribs' ? [blendOf(dark, 0x0c0a18, 0.45), dark, mid] : cloth;

  const trunk: Slice[] = TRUNKS[frame].map(([y, wide, front, back]) => {
    const neck = clamp((y - 0.26) / 0.08, 0, 1);
    return [y, wide * lerp(w, 1, neck), front * lerp(deep, 1, neck), back * lerp(deep, 1, neck)];
  });
  const at = measure(trunk);
  const belly = Math.max(0, w - 1.18) * (frame === 'broad' ? 0.2 : 0);
  const relief = (x: number, y: number, back: boolean): number => {
    const side = Math.abs(x);
    const lump = (cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((side - cx * w) / sx) ** 2) - ((y - cy) / sy) ** 2);
    if (back) return 0.012 * lump(0.09, 0.13, 0.06, 0.08) - 0.01 * lump(0, 0.06, 0.024, 0.16);
    const round = belly * lump(0, -0.16, 0.16 * w, 0.17);
    if (frame === 'broad') return (bare ? 0.026 : 0.018) * lump(0.09, 0.115, 0.075, 0.05) - 0.009 * lump(0, 0.1, 0.022, 0.1) + round + (bare ? 0.005 * Math.cos(y * 62) * lump(0.045, -0.12, 0.045, 0.1) : 0);
    return frame === 'slim' ? 0.016 * lump(0.064, 0.07, 0.056, 0.05) - 0.004 * lump(0, 0.08, 0.02, 0.05) : 0;
  };
  /** O peito como coisa em que se desenha. */
  const front: Skull = {
    centre: [0, 0, 0], radii: [1, 1, 1],
    front: (x, y) => {
      const [wide, fore] = at(y);
      return fore * (1 - Math.min(0.999, Math.abs(x) / wide) ** 2.5) ** 0.4 + relief(x, y, false) * Math.min(1, (1 - (Math.abs(x) / wide) ** 2.5) * 1.8);
    },
  };
  const on = (x: number, y: number, lift = 0.006): Triple => [x, y, front.front!(x, y) + lift];
  const behind = (x: number, y: number, lift = 0.008): Triple => {
    const [wide, , back] = at(y);
    return [x, y, -back * (1 - Math.min(0.999, Math.abs(x) / wide) ** 2.5) ** 0.4 - lift];
  };
  const patch = (outline: readonly (readonly [number, number])[], color: number, lift = 0.004, options: PartOptions = {}) => part(faceDecal(outline, front, lift, 0.05), color, { line: 0, ...options });
  const cord = (points: Triple[], r: number, color: number, options: PartOptions = {}, squash = 1) => part(taperedTube(points, () => r, { segments: Math.min(10, 4 + points.length * 2), sides: 5, squash }), color, options);

  const model = new CharacterBlueprint()
    .bone('hips', null, 0, legs.drop + legs.thigh + legs.shin + legs.sole, 0)
    .bone('spine', 'hips', 0, 0.1, 0)
    .bone('chest', 'spine', 0, 0.24, 0)
    .bone('head', 'chest', 0, 0.4, 0.03)
    .bone('back', 'chest', 0, 0.1, 0)
    .bone('skirt', 'hips', 0, 0.06, 0)
    .bone('apron', 'hips', 0, 0.05, 0.04);
  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1;
    model.bone(`arm${side}`, 'chest', sign * shoulder, 0.19, 0).bone(`fore${side}`, `arm${side}`, 0, -0.33, 0).bone(`held${side}`, `fore${side}`, 0, -0.34, 0.03)
      .bone(`leg${side}`, 'hips', sign * (frame === 'slim' ? 0.092 : 0.108) * w, -legs.drop, 0).bone(`shin${side}`, `leg${side}`, 0, -legs.thigh, 0).bone(`foot${side}`, `shin${side}`, 0, -legs.shin, 0);
  }

  // Tronco esculpido, a dobrar pela cintura.
  const bend = { bone: 'hips', weight: (_x: number, y: number) => clamp((-y - 0.1) / 0.2, 0, 1) };
  model.add('chest', [dyed(part(loft(trunk, { relief, sides: 20, rows: 17, square: 2.45 }), top[1], { metal: upper === 'plates' ? 0.8 : 0, face: bare ? 0.35 : false }), top, -0.4, 0.26)], bend);
  if (bare || shirt) model.add('chest', [part(new CylinderGeometry(at(0.4)[0] * 1.02, at(0.34)[0] * 1.02, 0.1, 12), skin, { at: [0, 0.38, 0.002], face: 0.35 })]);

  const waist = (y: number, grow: number): Slice => {
    const [wide, fore, back] = at(y);
    return [y, wide + grow, fore + relief(0, y, false) + grow, back + grow];
  };
  // Cinto largo, com fivela, bolsa e a ponta caída.
  const [hoop, buckle] = [part(loft([waist(-0.285, 0.008), waist(-0.275, 0.014), waist(-0.215, 0.014), waist(-0.205, 0.008)], { rows: 3, sides: 18 }), hide, { top: worked }), on(0, -0.245, 0.02)];
  const girdle = [hoop, part(new BoxGeometry(0.085, 0.084, 0.026), trim, { at: buckle, metal: 1 }), part(new BoxGeometry(0.046, 0.044, 0.03), 0x241a22, { at: [0, buckle[1], buckle[2] + 0.002], line: 0 })];
  if (upper !== 'robe' && upper !== 'smock' && frame !== 'small') {
    const [px, , pz] = on(0.115 * w, -0.27, 0.02);
    girdle.push(
      part(new SphereGeometry(0.046, 10, 7), worked, { at: [px, -0.3, pz], scale: [1.05, 1.1, 0.62], rotate: [0, 0.5, 0], top: blendOf(worked, 0xffffff, 0.2) }),
      part(new SphereGeometry(0.0475, 10, 5, 0, TURN, 0, Math.PI * 0.5), hide, { at: [px, -0.294, pz + 0.002], scale: [1.08, 1, 0.68], rotate: [0.12, 0.5, 0] }),
      part(new SphereGeometry(0.009, 6, 5), trim, { at: [px + 0.012, -0.302, pz + 0.032], metal: 1, line: 0 }),
      cord([on(-0.05, -0.25, 0.02), on(-0.075, -0.32, 0.03), [-0.082, -0.42, on(-0.08, -0.4)[2] + 0.03]], 0.016, worked, { line: 0.6 }, 0.4),
    );
  }
  model.add('chest', girdle, { bone: 'hips', weight: () => 0.85 });

  const pieces: BufferGeometry[] = [];
  const edge = blendOf(trim, 0xffffff, 0.08);
  if (upper === 'coat') {
    // Colete claro à vista, bandas largas, colarinho alto e a correia da bolsa.
    pieces.push(
      dyed(patch([[-0.075 * w, 0.25], [0.075 * w, 0.25], [0.052 * w, 0.02], [0.05 * w, -0.2], [-0.05 * w, -0.2], [-0.052 * w, 0.02]], light, 0.005), [mid, light, 0xffffff], -0.3, 0.3),
      ...[1, -1].flatMap((side) => [
        patch(([[0.05, 0.29], [0.13, 0.262], [0.165, 0.15], [0.07, -0.04], [0.045, 0.05]] as const).map(([x, y]) => [side * x * w, y] as const), dark, 0.011, { top: blendOf(dark, mid, 0.5) }),
        cord([on(side * 0.046 * w, 0.272, 0.012), on(side * 0.048 * w, 0.08, 0.012), on(side * 0.06 * w, -0.05, 0.012), on(side * 0.05 * w, -0.2, 0.012)], 0.0095, edge, { metal: 0.7, line: 0.6 }),
        patch(stroke([[side * 0.132 * w, 0.258], [side * 0.163 * w, 0.15], [side * 0.072 * w, -0.035]], [0.008, 0.008, 0.008], 14), edge, 0.0135, { metal: 0.5 }),
      ]),
      ...[0.16, 0.08, 0, -0.08, -0.155].map((y) => part(new SphereGeometry(0.0145, 8, 6), trim, { at: on(0, y, 0.008), metal: 1, line: 0.5 })),
      part(lathe([[0.096, 0.29], [0.122, 0.33], [0.13, 0.395], [0.118, 0.4]], 18, 0.62, TURN - 1.24), dark, { top: mid }),
      part(lathe([[0.129, 0.382], [0.136, 0.392], [0.13, 0.404]], 18, 0.62, TURN - 1.24), trim, { metal: 0.8, line: 0.5 }),
    );
    if (frame === 'broad') pieces.push(cord([behind(0.13 * w, 0.18), [0.15 * w, 0.262, 0], on(0.15 * w, 0.2, 0.016), on(0, 0.0, 0.018), on(-0.15 * w, -0.2, 0.014)], 0.026, worked, { line: 0.7 }, 0.32), part(new BoxGeometry(0.052, 0.052, 0.02), trim, { at: on(0.052 * w, 0.07, 0.026), rotate: [0, 0.15, 0.75], metal: 1, line: 0.6 }));
  } else if (upper === 'robe') {
    // Uma sobrecapa pelos ombros, a estola a cair até ao cinto, e o fecho.
    const cowl: Slice[] = [[0.06, shoulder + 0.132 * thick, 0.182 * deep, 0.176 * deep], [0.15, shoulder + 0.118 * thick, 0.172 * deep, 0.168 * deep], [0.225, shoulder * 0.98, 0.146 * deep, 0.146 * deep], [0.285, 0.14, 0.112, 0.118], [0.33, 0.1, 0.092, 0.1]];
    const hem = (y: number, grow: number): Slice => { const [wide, fore, back] = measure(cowl)(y); return [y, wide + grow, fore + grow, back + grow]; };
    pieces.push(
      dyed(part(loft(cowl, { sides: 26, rows: 7, square: 2.1 }), blendOf(dark, mid, 0.45)), [dark, mid, light], 0.08, 0.34, 11),
      part(loft([hem(0.062, 0.0), hem(0.067, 0.008), hem(0.09, 0.008), hem(0.096, 0.0)], { rows: 4, sides: 26, square: 2.1 }), trim, { metal: 0.6, line: 0.6 }),
      part(new TorusGeometry(0.098, 0.03, 8, 20), mid, { at: [0, 0.32, -0.002], rotate: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 0.98, 1.1], top: light }),
      ...[1, -1].flatMap((side) => {
        const lane = ([[0.028, 0.12], [0.088, 0.12], [0.078, -0.2], [0.03, -0.2]] as const).map(([x, y]) => [side * x * w, y] as const);
        return [patch(lane, light, 0.006, { top: blendOf(light, 0xffffff, 0.2) }), ...[0.028, 0.084].map((x) => patch(stroke([[side * x * w, 0.12], [side * (x * 0.92 + 0.002) * w, -0.2]], [0.009, 0.009], 8), trim, 0.0085, { metal: 0.5 }))];
      }),
      cord([[-0.1 * w, 0.215, 0.14 * deep], [0, 0.14, 0.184 * deep], [0.1 * w, 0.215, 0.14 * deep]], 0.0085, trim, { metal: 1 }),
      part(new CylinderGeometry(0.036, 0.036, 0.022, 14), trim, { at: [0, 0.133, 0.186 * deep], rotate: [Math.PI / 2 - 0.15, 0, 0], metal: 1 }),
      part(new IcosahedronGeometry(0.023, 1), glow, { at: [0, 0.134, 0.198 * deep], glow: 0.9 }),
    );
  } else if (upper === 'apron') {
    // Avental de couro ou de pano grosso, com o peitilho debruado e as correias a cruzar atrás.
    const bib = [[-0.125 * w, 0.15], [0.125 * w, 0.15], [0.14 * w, 0.0], [0.16 * w, -0.21], [-0.16 * w, -0.21], [-0.14 * w, 0.0]] as const;
    const seam = blendOf(light, dark, 0.45);
    pieces.push(
      dyed(patch(bib, light, 0.012), [blendOf(light, dark, 0.55), light, blendOf(light, 0xffffff, 0.4)], -0.3, 0.2),
      patch(stroke([[-0.13 * w, 0.148], [0, 0.143], [0.13 * w, 0.148]], [0.02, 0.02, 0.02], 12), seam, 0.0165),
      ...[1, -1].flatMap((side) => [
        patch(stroke([[side * 0.123 * w, 0.15], [side * 0.138 * w, 0.0], [side * 0.158 * w, -0.21]], [0.012, 0.012, 0.012], 12), seam, 0.0155),
        cord([on(side * 0.112 * w, 0.15, 0.016), on(side * 0.128 * w, 0.215, 0.014), [side * 0.125 * w, 0.272, 0], behind(side * 0.06 * w, 0.14), behind(-side * 0.08 * w, -0.1), behind(-side * 0.12 * w, -0.22)], 0.019, seam, { line: 0.7 }, 0.4),
        part(new SphereGeometry(0.014, 8, 6), trim, { at: on(side * 0.112 * w, 0.14, 0.02), metal: 1, line: 0.5 }),
      ]),
      patch([[-0.06 * w, 0.06], [0.06 * w, 0.06], [0.055 * w, -0.05], [0, -0.065], [-0.055 * w, -0.05]], blendOf(light, seam, 0.35), 0.0175, { top: light }),
      patch(stroke([[-0.06 * w, 0.057], [0, 0.054], [0.06 * w, 0.057]], [0.01, 0.01, 0.01], 8), trim, 0.0195, { metal: 0.6 }),
    );
    if (shirt) pieces.push(part(lathe([[0.088, 0.28], [0.115, 0.315], [0.108, 0.355], [0.094, 0.35]], 16, 0.4, TURN - 0.8), shirt[1], { top: 0xffffff }));
  } else if (upper === 'plates') {
    // Couraça com quilha, gola e a brasa a ver-se por uma racha.
    const plate = (y: number, grow: number): Slice => waist(y, grow);
    pieces.push(
      ...[-0.17, -0.1, -0.03].map((y, i) => part(loft([plate(y - 0.045, 0.004), plate(y - 0.04, 0.014 + i * 0.002), plate(y + 0.03, 0.013 + i * 0.002), plate(y + 0.036, 0.003)], { rows: 3, sides: 18 }), top[1], { metal: 0.9, top: top[2] })),
      cord([on(0, 0.24, 0.004), on(0, 0.1, 0.018), on(0, -0.02, 0.022)], 0.012, trim, { metal: 1 }),
      ...[1, -1].map((side) => patch(stroke([[side * 0.04 * w, 0.235], [side * 0.15 * w, 0.2], [side * 0.2 * w, 0.09], [side * 0.12 * w, 0.01], [side * 0.01, -0.005]], [0.013, 0.013, 0.013, 0.013, 0.013], 20), PALETTE.brass, 0.009, { metal: 0.8 })),
      cord([on(0.11 * w, 0.19, 0.008), on(0.07 * w, 0.12, 0.012), on(0.12 * w, 0.07, 0.01), on(0.085 * w, 0.0, 0.012)], 0.0095, glow, { glow: 1, line: 0 }),
      cord([on(0.07 * w, 0.12, 0.012), on(0.02 * w, 0.09, 0.02)], 0.007, glow, { glow: 1, line: 0 }),
      part(lathe([[0.15, 0.255], [0.165, 0.28], [0.135, 0.37], [0.145, 0.39], [0.125, 0.395]], 18), top[1], { metal: 0.9, top: top[2] }),
      part(new TorusGeometry(0.142, 0.012, 6, 20), PALETTE.brass, { at: [0, 0.385, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    );
  } else if (upper === 'ribs') {
    // Costelas por fora, a apertar o que ainda arde lá dentro.
    pieces.push(
      patch([[0, 0.2], [0.062 * w, 0.09], [0.045 * w, -0.05], [0, -0.13], [-0.045 * w, -0.05], [-0.062 * w, 0.09]], glow, 0.006, { glow: 1 }),
      part(new IcosahedronGeometry(0.052, 1), blendOf(glow, 0xffffff, 0.45), { at: on(0, 0.06, 0.004), glow: 1, line: 0 }),
      ...[-0.11, -0.02, 0.07, 0.16].flatMap((y, i) => [1, -1].map((side) => {
        const [wide] = at(y);
        return part(taperedTube([behind(0, y + 0.03), behind(side * wide * 0.7, y + 0.02), [side * (wide + 0.012), y, 0], on(side * wide * 0.66, y - 0.025, 0.014), on(side * 0.022, y - 0.05 + i * 0.004, 0.022)], (t) => 0.023 - 0.009 * t, { segments: 12, sides: 6 }), blendOf(trim, dark, 0.2), { top: trim, line: 0.7 });
      })),
      ...[-0.18, -0.1, -0.02, 0.06, 0.14, 0.22].map((y) => part(new SphereGeometry(0.026, 7, 5), trim, { at: behind(0, y, 0.012), scale: [1.2, 0.8, 1], line: 0.6 })),
      // Um trapo pelos ombros, a sobrar de um casaco que já não existe.
      dyed(part(wrap([[shoulder + 0.09, 0.07], [shoulder + 0.05, 0.17], [0.16, 0.262], [0.1, 0.315]], { open: 0.95, folds: 9, ripple: 0.02, sides: 26, deep: 0.62 }), mid), cloth, 0.04, 0.32, 9),
    );
  } else {
    // Casaco de miúdo: gola redonda e botões grandes.
    pieces.push(
      ...[0.14, 0.02, -0.1].map((y) => part(new CylinderGeometry(0.026, 0.026, 0.016, 12), trim, { at: on(0.0, y, 0.006), rotate: [Math.PI / 2, 0, 0], metal: 0.7 })),
      cord([on(0.052 * w, 0.27, 0.006), on(0.052 * w, 0.02, 0.008), on(0.05 * w, -0.22, 0.008)], 0.008, blendOf(light, trim, 0.3), { line: 0.5 }),
      part(new TorusGeometry(0.105, 0.036, 8, 20), light, { at: [0, 0.29, 0], rotate: [Math.PI / 2 - 0.1, 0, 0], scale: [1.12, 0.98, 1] }),
    );
  }
  model.add('chest', pieces);

  const floor = legs.thigh + legs.shin + legs.sole + legs.drop + 0.06;
  const [hipWide] = at(-0.3);
  const r0 = hipWide + 0.012;
  const emblem = (z: number, y: number, tilt: number): BufferGeometry[] => [
    part(new TorusGeometry(0.042, 0.0055, 5, 20, Math.PI * 1.55), blendOf(dark, 0x120e26, 0.3), { at: [0, y, z], rotate: [tilt, 0, 0.3], line: 0 }),
    part(new BoxGeometry(0.007, 0.034, 0.005), blendOf(dark, 0x120e26, 0.3), { at: [0, y + 0.014, z], rotate: [tilt, 0, 0], line: 0 }),
  ];
  /** Aba da frente, no osso que segue as coxas. `down` é o comprimento. */
  const tabard = (width: number, down: number, color: number, rim: number, badge = true): void => {
    const profile = (grow: number) => [[r0 * 0.94 + 0.075 + grow, -down], [r0 * 0.94 + 0.035 + grow, -down * 0.5], [r0 * 0.94 + grow, 0]] as const;
    const z = profile(0);
    model.add('apron', [
      part(wrap(profile(0.012), { only: width + 0.055, sides: 8 }), rim, { at: [0, 0, -0.04], metal: 0.5 }),
      dyed(part(wrap(profile(0.018).map(([r, y]) => [r, y * 0.955] as const), { only: width, sides: 8 }), color, { at: [0, 0, -0.04], line: 0 }), [blendOf(color, dark, 0.6), color, blendOf(color, 0xffffff, 0.4)], -down, 0),
      ...(badge ? emblem((z[0][0] + 0.03) * 0.9 - 0.04 - 0.03, -down * 0.62, -0.1) : []),
    ]);
  };

  if (upper === 'smock') {
    const profile = [[0.33 * w, -0.4], [0.3 * w, -0.27], [0.215 * w, -0.08], [r0, 0.07]] as const;
    model.add('skirt', [
      dyed(part(wrap(profile, { folds: 8, ripple: 0.022, sides: 34, deep: 0.94 }), mid), cloth, -0.4, 0.1, 8),
      part(wrap([[0.329 * w, -0.41], [0.333 * w, -0.4], [0.322 * w, -0.352]], { folds: 8, ripple: 0.022, lift: 0.006, sides: 34, deep: 0.94 }), trim, { metal: 0.4 }),
    ]);
  } else if (lower === 'robe') {
    // Um manto fechado, com pregas até ao chão e a frente de outra cor.
    const flare = (frame === 'slim' ? 0.8 : 1) * w;
    const profile = [[0.4 * flare, -floor + 0.03], [0.345 * flare, -floor * 0.72], [0.27 * flare, -floor * 0.36], [r0 + 0.02, -0.08], [r0, 0.07]] as const;
    const slope = measure(profile.map(([r, y]) => [y, r, r, r] as const));
    const strip = (from: number, to: number, grow: number) => [0, 0.34, 0.67, 1].map((t) => { const y = lerp(from, to, t); return [slope(y)[0] + grow, y] as const; });
    model.add('skirt', [
      dyed(part(wrap(profile, { folds: 11, ripple: 0.03, sides: 55 }), mid), cloth, -floor, 0.1, 11),
      part(wrap(strip(-floor + 0.028, -floor + 0.085, 0.004), { folds: 11, ripple: 0.03, lift: 0.005, sides: 55 }), trim, { metal: 0.6, line: 0.7 }),
      part(wrap(strip(-floor + 0.1, 0.0, 0.03), { only: 0.42, sides: 8 }), trim, { metal: 0.5 }),
      dyed(part(wrap(strip(-floor + 0.13, 0.02, 0.036), { only: 0.355, sides: 8 }), light, { line: 0 }), [mid, light, blendOf(light, 0xffffff, 0.35)], -floor, 0.05),
      // As pontas da faixa.
      ...(upper === 'robe' ? [1, -1].map((side) => part(taperedTube([[side * 0.03, 0.0, r0 * 0.94 + 0.012], [side * 0.045, -0.16, slope(-0.16)[0] * 0.9 + 0.045], [side * 0.05, -0.36 - 0.05 * side, slope(-0.38)[0] * 0.9 + 0.05]], (t) => 0.015 + 0.008 * t, { segments: 6, sides: 6, squash: 0.35 }), blendOf(trim, dark, 0.45), { top: blendOf(trim, dark, 0.2), line: 0.6 })) : []),
    ]);
  } else if (upper === 'coat') {
    const long = lower === 'stilts' ? 0.86 : 0.64;
    const open = 0.55;
    const profile = [[0.305 * w, -long], [0.268 * w, -long * 0.62], [0.21 * w, -0.14], [r0, 0.06]] as const;
    model.add('skirt', [
      dyed(part(wrap(profile, { open, folds: 9, ripple: 0.026, sides: 36 }), mid), cloth, -long, 0.12, 9),
      part(wrap([[0.304 * w, -long - 0.012], [0.309 * w, -long], [0.299 * w, -long + 0.052]], { open, folds: 9, ripple: 0.026, lift: 0.005, sides: 36 }), trim, { metal: 0.5, line: 0.7 }),
    ]);
    if (frame !== 'small') tabard(0.4, lower === 'stilts' ? 0.7 : 0.5, light, trim, frame === 'broad');
  } else if (upper === 'apron') {
    const long = 0.52;
    const profile = (grow: number) => [[0.262 * w + grow, -long], [0.232 * w + grow, -long * 0.5], [r0 + belly * 0.4 + grow, 0.05]] as const;
    model.add('apron', [
      part(wrap(profile(0.004), { only: 1.12, sides: 18 }), blendOf(light, dark, 0.45), { at: [0, 0, -0.04] }),
      dyed(part(wrap(profile(0.01).map(([r, y]) => [r, y * 0.95] as const), { only: 1.05, sides: 18, folds: 7, ripple: 0.008 }), light, { at: [0, 0, -0.04], line: 0 }), [blendOf(light, dark, 0.55), light, blendOf(light, 0xffffff, 0.4)], -long, 0.1, 7),
    ]);
  } else if (upper === 'plates') {
    // Saiote de lâminas, e a aba de pano com as cores dele.
    model.add('skirt', [
      ...[0, 1, 2].flatMap((i) => {
        const [y, r] = [0.03 - i * 0.085, r0 + 0.012 + i * 0.026];
        return [
          part(wrap([[r + 0.03, y - 0.1], [r + 0.026, y - 0.06], [r, y + 0.012]], { open: 0.42, sides: 26 }), i % 2 ? top[0] : top[1], { metal: 0.9, top: top[2] }),
          part(wrap([[r + 0.028, y - 0.106], [r + 0.037, y - 0.1], [r + 0.031, y - 0.088]], { open: 0.42, sides: 26 }), PALETTE.brass, { metal: 1, line: 0.5 }),
        ];
      }),
    ]);
    tabard(0.42, 0.52, mid, PALETTE.brass);
  } else {
    // Trapos: um pano à frente e tiras para trás.
    model.add('skirt', Array.from({ length: 7 }, (_, i) => {
      const a = 1.1 + (i / 6) * (TURN - 2.2);
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const down = 0.4 + 0.12 * Math.abs(Math.sin(i * 2.3));
      return dyed(part(taperedTube([[s * r0, 0.05, c * r0 * 0.85], [s * r0 * 1.18, -down * 0.5, c * r0 * 1.1], [s * r0 * 1.36, -down, c * r0 * 1.3]], (t) => 0.082 * w * (1 - t ** 2.4 * 0.86), { segments: 6, sides: 6, squash: 0.22 }), i % 2 ? mid : dark), cloth, -down, 0.05);
    }));
    tabard(0.4, 0.44, mid, blendOf(trim, dark, 0.35), false);
  }

  const robed = lower === 'robe' && upper !== 'plates';
  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1;
    const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.25) / 0.14, 0, 1) };
    const rolled = shirt !== undefined;
    model.add(`arm${side}`, [
      paint(dyed(part(taperedTube([[-sign * 0.07, 0.052, 0], [-sign * 0.008, 0.012, 0], [sign * 0.01, -0.14, 0.004], [0, -0.33, -0.004], [0, -0.48, 0.004], [0, -0.56, 0.004]], along(ARM, thick), { segments: 13, sides: 10, squash: 0.95 }), top[1], { metal: upper === 'plates' ? 0.25 : 0, face: bare ? 0.35 : false }), upper === 'plates' ? [hide, blendOf(dark, IRON, 0.4), IRON] : top, -0.5, 0.1), (_x, y, _z, mix) => {
        if (rolled) mix(skin, Number(y < -0.3));
        else mix(top[0], 0.35 * Math.max(0, Math.sin(y * 62)) * clamp(1 - Math.abs(y + 0.33) / 0.1, 0, 1));
      }),
      ...(rolled ? [part(lathe([[0.085, -0.335], [0.103, -0.32], [0.106, -0.275], [0.092, -0.262]], 14), shirt[1], { scale: [thick, 1, thick], top: 0xffffff })] : []),
    ], elbow);
    if (costume.pauldrons === false) { /* ficam para quem chama */ } else if (upper === 'plates') model.add(`arm${side}`, pauldron(sign, 0.158 * (0.6 + 0.4 * w), 4, top, PALETTE.brass, 1));
    else if (upper === 'coat' && frame === 'broad') model.add(`arm${side}`, pauldron(sign, 0.136 * (0.55 + 0.45 * w), 2, [hide, blendOf(hide, worked, 0.45), worked], trim));
    else if (bare && sign > 0) model.add(`arm${side}`, pauldron(sign, 0.15 * (0.6 + 0.4 * w), 3, [hide, blendOf(hide, worked, 0.5), worked], trim));
    else if (upper === 'smock') model.add(`arm${side}`, [dyed(part(new SphereGeometry(0.112 * thick * (frame === 'small' ? 1.06 : 1), 14, 10), mid, { at: [0, -0.024, 0], scale: [1, 1.06, 1] }), cloth, -0.12, 0.1)]);

    // Antebraços: manga larga de manto, punho de couro com debrum, ou manopla.
    const wrist = thick * (frame === 'slim' ? 1.06 : 1);
    if (robed && upper === 'robe') {
      model.add(`fore${side}`, [
        dyed(part(wrap([[0.15, -0.245], [0.128, -0.19], [0.1, -0.06], [0.082, 0.02]], { folds: 6, ripple: 0.012, sides: 20, deep: 1 }), mid, { scale: [0.55 + 0.45 * thick, 1, 0.55 + 0.45 * thick] }), cloth, -0.26, 0.04, 6),
        part(lathe([[0.148, -0.252], [0.156, -0.246], [0.145, -0.212]], 20), trim, { scale: [0.55 + 0.45 * thick, 1, 0.55 + 0.45 * thick], metal: 0.6, line: 0.6 }),
        part(new CylinderGeometry(0.052 * wrist, 0.05 * wrist, 0.08, 10), blendOf(skin, 0x5a2a3a, 0.3), { at: [0, -0.235, 0] }),
      ]);
    } else {
      const [a, b, metal] = upper === 'plates' ? [top[1], top[2], 0.9] : rolled ? [hide, worked, 0] : [hide, worked, 0];
      const cuff = rolled ? [[0.062, -0.245], [0.075, -0.235], [0.078, -0.185], [0.07, -0.175]] as const : [[0.068, -0.25], [0.082, -0.24], [0.1, -0.16], [0.108, -0.08], [0.09, -0.045]] as const;
      model.add(`fore${side}`, [
        part(lathe(cuff, 14), a, { top: b, metal, scale: [wrist, 1, wrist] }),
        ...(rolled ? [] : [-0.215, -0.09].map((y) => part(lathe([[0.084 - y * 0.02, y - 0.012], [0.104 + (y + 0.215) * 0.09, y - 0.006], [0.104 + (y + 0.215) * 0.09, y + 0.006], [0.084 - y * 0.02, y + 0.012]], 12), upper === 'plates' ? PALETTE.brass : trim, { scale: [wrist, 1, wrist], metal: 0.9, line: 0.5 }))),
      ]);
    }
    const palm = frame === 'broad' ? 1.24 * (0.72 + 0.28 * w) : frame === 'slim' ? 0.86 : 0.92;
    model.add(`fore${side}`, hand(sign, held[side], upper === 'plates' ? hide : skin).map((piece) => piece.translate(0, 0.21, 0).scale(palm, palm, palm).translate(0, -0.245, 0.004)));

    const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - legs.thigh + 0.07) / 0.13, 0, 1) };
    if (lower === 'stilts') {
      model.add(`leg${side}`, [dyed(part(taperedTube([[0, 0.04, 0], [0, -0.3, 0.01], [0, -0.78, 0], [0, -0.92, 0]], (t) => (0.112 - 0.05 * t) * (0.6 + 0.4 * w), { segments: 12, sides: 10 }), sign > 0 ? mid : light), sign > 0 ? cloth : [mid, light, 0xffffff], -0.9, 0.05)], knee);
      model.add(`shin${side}`, [part(new CylinderGeometry(0.05, 0.036, 0.86, 9), WOOD, { at: [0, -0.43, 0], top: worked }), ...[0, -0.3, -0.6].map((y) => part(lathe([[0.048, y - 0.03], [0.062, y - 0.022], [0.062, y + 0.022], [0.048, y + 0.03]], 12), trim, { metal: 1, line: 0.6 }))]);
      model.add(`foot${side}`, [part(lathe([[0.086, -0.055], [0.082, -0.02], [0.05, 0.02]], 12), IRON, { metal: 0.6 })]);
      continue;
    }
    if (lower === 'robe') {
      // Por baixo do manto só se veem as pontas dos sapatos.
      model.add(`foot${side}`, [part(new SphereGeometry(0.076, 10, 7), hide, { at: [0, -0.02, 0.06], scale: [thick * 0.9 + 0.1, 0.72, 1.75], top: worked })]);
      continue;
    }
    const calf = frame === 'broad' ? 0.55 + 0.45 * w : frame === 'slim' ? 0.74 : 0.8;
    const trouser: Dye = upper === 'ribs' ? [0x120e26, blendOf(dark, 0x120e26, 0.3), dark] : [blendOf(dark, 0x120e26, 0.45), blendOf(dark, hide, 0.35), blendOf(mid, hide, 0.4)];
    model.add(`leg${side}`, [dyed(part(taperedTube([[0, 0.05, 0], [0, -0.18, 0.012], [0, -legs.thigh, 0.002], [0, -legs.thigh - 0.16, 0]], along(LEG, calf), { segments: 9, sides: 10 }), trouser[1]), trouser, -0.5, 0.0)], knee);
    const shank: BufferGeometry[] = [];
    if (upper === 'plates') {
      model.add(`leg${side}`, [part(lathe([[0.116, -0.3], [0.132, -0.2], [0.134, -0.08], [0.118, -0.03]], 14, -1.3, 2.6), top[1], { metal: 0.9, top: top[2], scale: [calf, 1, calf] })]);
      shank.push(
        part(lathe([[0.082, -0.4], [0.086, -0.3], [0.112, -0.14], [0.112, -0.02], [0.1, 0.0]], 16), top[1], { metal: 0.9, top: top[2], scale: [calf, 1, calf] }),
        part(new SphereGeometry(0.086, 14, 9), top[1], { at: [0, 0.015, 0.045 * calf], scale: [calf, 1.02 * calf, 0.8 * calf], metal: 1, top: top[2] }),
        part(new TorusGeometry(0.076, 0.01, 5, 18), PALETTE.brass, { at: [0, 0.01, 0.075 * calf], scale: calf, metal: 1, line: 0.5 }),
        ...[-0.38, -0.05].map((y) => part(lathe([[0.09, y - 0.012], [0.118 + y * 0.04, y - 0.006], [0.118 + y * 0.04, y + 0.006], [0.09, y + 0.012]], 13), PALETTE.brass, { scale: [calf, 1, calf], metal: 1, line: 0.5 })),
      );
    } else {
      const boot = upper === 'ribs' ? blendOf(hide, 0x120e26, 0.4) : hide;
      shank.push(
        part(lathe([[0.074, -0.41], [0.078, -0.33], [0.1, -0.2], [0.108, -0.1], [0.108, -0.03]], 12), boot, { top: worked, scale: [calf, 1, calf] }),
        part(lathe([[0.104, -0.13], [0.126, -0.12], [0.131, -0.05], [0.126, 0.02], [0.112, 0.03], [0.098, 0.022]], 12), blendOf(boot, worked, 0.65), { top: blendOf(worked, 0xffffff, 0.2), scale: [calf, 1, calf] }),
        part(lathe([[0.108, -0.137], [0.13, -0.131], [0.133, -0.112], [0.122, -0.106]], 12), trim, { metal: 0.6, line: 0.5, scale: [calf, 1, calf] }),
        ...(frame === 'small' ? [] : [
          part(lathe([[0.084, -0.266], [0.097, -0.26], [0.1, -0.236], [0.09, -0.23]], 12), blendOf(boot, 0x120e26, 0.35), { scale: [calf, 1, calf], line: 0.6 }),
          part(new BoxGeometry(0.036, 0.034, 0.016), trim, { at: [sign * 0.02, -0.248, 0.099 * calf], metal: 1, line: 0.5 }),
        ]),
      );
    }
    for (const piece of shank) piece.scale(1, legs.shin / 0.4, 1);
    model.add(`shin${side}`, shank);
    model.add(`foot${side}`, [
      part(new SphereGeometry(0.084, 11, 7), upper === 'plates' ? top[1] : hide, { at: [0, -0.012, 0.058], scale: [calf, 0.76, 1.78 * (0.6 + 0.4 * calf)], metal: upper === 'plates' ? 0.8 : 0, top: upper === 'plates' ? top[2] : worked }),
      part(new BoxGeometry(0.112 * calf, 0.03, 0.25 * (0.6 + 0.4 * calf)), 0x241c2c, { at: [0, -0.062, 0.052], line: 0.7 }),
    ]);
  }
  return model;
}
