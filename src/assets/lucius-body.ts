import {
  BoxGeometry, type BufferGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry,
} from 'three';
import { clamp } from '../core/math.ts';
import type { Slot } from '../hero/items.ts';
import { armsOf, LIGHTS, type Look, METALS } from './arms.ts';
import type { CapeOptions } from './cape.ts';
import { CharacterBlueprint } from './character-model.ts';
import { ellipse, faceDecal, lathe, part, type PartOptions, taperedTube, type Triple } from './geometry.ts';
import { gear } from './props.ts';

/** O que Lucius tem vestido e na mão, só com o que se vê. */
export type Wardrobe = Partial<Record<Slot, Look>>;

const SKIN = 0xffd9bd;
const HAIR = 0xf7c948;
const HAIR_LIGHT = 0xffdd77;
/** A madeixa que a Fratura lhe deixou branca. */
const HAIR_MARKED = 0xf4f2ff;
const LEGENDARY = 4;

const HEAD: { centre: Triple; radii: Triple } = { centre: [0, 0.2, 0.005], radii: [0.166, 0.2, 0.178] };

interface Cloth {
  coat: number;
  coatDark: number;
  boot: number;
  collar: number;
  gem: number;
  /** O metal dos botões, dos fios e das bainhas. */
  trim: number;
  cape: CapeOptions['colors'];
}

/** Casacos por família. O primeiro é o que ele traz vestido desde que acordou. */
const COATS: Record<string, Pick<Cloth, 'coat' | 'coatDark'> & { cape: Omit<CapeOptions['colors'], 'hem'> }> = {
  own: { coat: 0x35419c, coatDark: 0x272f78, cape: { outer: 0x5a3fd0, lining: 0xa8c4ff } },
  scholar: { coat: 0x2b3fae, coatDark: 0x1d2b80, cape: { outer: 0x3556d6, lining: 0xd2e4ff } },
  sentinel: { coat: 0x2f6478, coatDark: 0x1f4558, cape: { outer: 0x22707f, lining: 0xbdeee6 } },
  wanderer: { coat: 0x5c3a8c, coatDark: 0x40276a, cape: { outer: 0x3a2678, lining: 0xe3b4ff } },
  // Father's Coat: castanho, gasto, com um pássaro de papel no bolso esquerdo.
  legend: { coat: 0x6d5142, coatDark: 0x4d382f, cape: { outer: 0x4f3d66, lining: 0xffe9c4 } },
};
const BOOTS: Record<string, number> = { own: 0x3a2f66, scholar: 0x2a3570, sentinel: 0x274a57, wanderer: 0x4a2f5e, legend: 0x7a5c48 };
const GEMS: Record<string, number> = { own: 0x8fd4ff, scholar: 0x7cc7ff, sentinel: 0x9ff0d8, wanderer: 0xd0a0ff, legend: 0xffe28a };

const styleOf = (look: Look | undefined): string => (!look ? 'own' : look.rarity === LEGENDARY ? 'legend' : look.kind);

function clothOf({ coat, boots, amulet }: Wardrobe): Cloth {
  const made = COATS[styleOf(coat)]!;
  const trim = coat ? METALS[coat.tier - 1]![1] : 0xf3bf55;
  // Uma peça boa vê-se na bainha: a luz da raridade corre por ela.
  const hem = coat && coat.rarity >= 2 ? LIGHTS[coat.rarity]! : trim;
  return { ...made, trim, boot: BOOTS[styleOf(boots)]!, collar: 0xfbf7ff, gem: GEMS[styleOf(amulet)]!, cape: { ...made.cape, hem } };
}

/** As cores da capa que combinam com o casaco. */
export const capeOf = (worn: Wardrobe): CapeOptions['colors'] => clothOf(worn).cape;

/**
 * Lucius: mago do tempo, loiro e sereno, manto real com gola de pelo e um mostrador partido
 * a pairar atrás da cabeça como uma auréola. Um olho azul, outro dourado.
 */
const skeletonOf = (): CharacterBlueprint => new CharacterBlueprint()
  .bone('hips', null, 0, 0.92, 0)
  .bone('spine', 'hips', 0, 0.06, 0)
  .bone('chest', 'spine', 0, 0.2, 0)
  .bone('head', 'chest', 0, 0.31, 0.01)
  .bone('dial', 'chest', 0, 0.42, -0.3)
  .bone('skirt', 'hips', 0, 0.05, 0)
  .bone('armL', 'chest', 0.2, 0.2, 0)
  .bone('browL', 'head', 0.07, HEAD.centre[1] + 0.06, HEAD.centre[2] + 0.16)
  .bone('browR', 'head', -0.07, HEAD.centre[1] + 0.06, HEAD.centre[2] + 0.16)
  .bone('lids', 'head', 0, HEAD.centre[1] + 0.024, HEAD.centre[2])
  .bone('smile', 'head', 0, HEAD.centre[1] - 0.104, HEAD.centre[2] + 0.15)
  .bone('grave', 'head', 0, HEAD.centre[1] - 0.106, HEAD.centre[2] + 0.15)
  .bone('foreL', 'armL', 0, -0.26, 0)
  .bone('armR', 'chest', -0.2, 0.2, 0)
  .bone('foreR', 'armR', 0, -0.26, 0)
  // A arma tem ossos só dela, para aparecer também no holograma e nos rastos.
  .bone('weapon', 'foreR', 0, -0.262, 0.012)
  .bone('offhand', 'foreL', 0, -0.262, 0.012)
  .bone('legL', 'hips', 0.095, -0.02, 0)
  .bone('shinL', 'legL', 0, -0.42, 0)
  .bone('footL', 'shinL', 0, -0.42, 0)
  .bone('legR', 'hips', -0.095, -0.02, 0)
  .bone('shinR', 'legR', 0, -0.42, 0)
  .bone('footR', 'shinR', 0, -0.42, 0);

const skeleton = skeletonOf();
/** O rosto e o cabelo não mudam com a roupa: fazem-se uma vez. */
const face: [bone: string, parts: BufferGeometry[]][] = [];

// Cabeça e rosto. Os traços são formas coladas ao crânio, nítidas a qualquer distância.
const feature = (geometry: BufferGeometry, color: number, options: PartOptions = {}) => part(geometry, color, { face: true, ...options });
const eye = (side: 1 | -1, iris: number, irisDark: number) => {
  const x = 0.069 * side;
  const y = -0.022;
  return [
    feature(faceDecal(ellipse(x, y, 0.036, 0.04), HEAD, 0.003), 0xffffff),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.002, 0.024, 0.036), HEAD, 0.005), irisDark),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.011, 0.019, 0.022), HEAD, 0.007), iris, { glow: 0.35 }),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.002, 0.009, 0.015), HEAD, 0.009), 0x1b1533),
    feature(faceDecal(ellipse(x + 0.007, y + 0.015, 0.0075, 0.009, 10), HEAD, 0.011), 0xffffff, { glow: 0.3 }),
    // A sobrancelha está à parte, para se poder mexer.
    feature(faceDecal([[x - 0.044 * side, y + 0.026], [x - 0.012 * side, y + 0.047], [x + 0.036 * side, y + 0.036], [x + 0.052 * side, y + 0.014], [x + 0.036 * side, y + 0.027], [x - 0.012 * side, y + 0.036]], HEAD, 0.01), 0x4a2e2c),
  ];
};
/** Traço colado ao crânio, mas preso a um osso só dele. */
const onBone = (bone: string, outline: readonly (readonly [number, number])[], lift: number, color: number) => {
  const [at, head] = [skeleton.restPosition(bone), skeleton.restPosition('head')];
  const centre: Triple = [HEAD.centre[0] - at.x + head.x, HEAD.centre[1] - at.y + head.y, HEAD.centre[2] - at.z + head.z];
  face.push([bone, [feature(faceDecal(outline, { centre, radii: HEAD.radii }, lift), color)]]);
};
for (const side of [1, -1]) {
  const [x, y] = [0.069 * side, -0.022];
  onBone(side > 0 ? 'browL' : 'browR', [[x - 0.04 * side, y + 0.076], [x + 0.012 * side, y + 0.094], [x + 0.052 * side, y + 0.074], [x + 0.012 * side, y + 0.083]], 0.008, 0xc08a2e);
  onBone('lids', ellipse(x, y, 0.043, 0.046), 0.019, SKIN);
  onBone('lids', [[x - 0.04, y - 0.02], [x, y - 0.034], [x + 0.04, y - 0.02], [x, y - 0.046]], 0.021, 0x4a2e2c);
}
onBone('smile', [[-0.034, -0.1], [-0.002, -0.109], [0.04, -0.092], [0.002, -0.119]], 0.006, 0x9c4a42);
onBone('grave', [[-0.03, -0.109], [0.002, -0.101], [0.032, -0.108], [0.002, -0.109]], 0.006, 0x9c4a42);
face.push(['head', [
  part(new CylinderGeometry(0.052, 0.058, 0.13, 12), SKIN, { at: [0, 0.0, -0.005] }),
  part(new SphereGeometry(1, 26, 20), SKIN, { face: true, at: HEAD.centre, scale: HEAD.radii }),
  part(new SphereGeometry(0.09, 14, 10), SKIN, { face: true, at: [0, 0.075, 0.062], scale: [1, 0.8, 1] }),
  part(new SphereGeometry(0.034, 10, 8), SKIN, { at: [0.166, 0.17, -0.01], scale: [0.5, 1.15, 0.85] }),
  part(new SphereGeometry(0.034, 10, 8), SKIN, { at: [-0.166, 0.17, -0.01], scale: [0.5, 1.15, 0.85] }),
  feature(faceDecal([[-0.004, -0.062], [0.013, -0.06], [0.004, -0.042]], HEAD, 0.004), 0xd99a7c),
  part(new SphereGeometry(0.014, 8, 6), 0xf3bf55, { at: [0.176, 0.12, -0.005], metal: 1, glow: 0.3 }),
  ...eye(1, 0x67b8ff, 0x2a4fb0),
  ...eye(-1, 0xffc857, 0xa8661c),
]]);

// Cabelo: calota e madeixas penteadas para trás, com uma franja caída para o lado.
const lock = (points: Triple[], width: number, color: number) =>
  part(taperedTube(points, (t) => width * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.5 + 0.18) * Math.PI * 0.62)) * (1 - t ** 2.6), { segments: 10, sides: 8, squash: 0.62 }), color);
const hair: ReturnType<typeof part>[] = [
  part(new SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), HAIR, { at: [0, 0.225, -0.02], scale: [0.18, 0.2, 0.19], rotate: [-0.38, 0, 0] }),
];
// Madeixas em cúpula: cada uma segue o crânio da testa à nuca e solta a ponta.
const COMB = [
  { z: 0.125, x: 0.105, y: 0.115 },
  { z: 0.04, x: 0.17, y: 0.2 },
  { z: -0.09, x: 0.188, y: 0.2 },
  { z: -0.185, x: 0.17, y: 0.125 },
  { z: -0.255, x: 0.2, y: 0.05 },
];
for (let i = 0; i < 11; i++) {
  const across = ((i - 5) / 5) * 1.3 + 0.08;
  const wave = Math.sin(i * 2.4);
  const points = COMB.map(({ z, x, y }, k): Triple => {
    const loose = k === 4 ? 1 : 0;
    return [
      Math.sin(across + (k === 1 ? 0.12 : 0)) * x + wave * 0.022 * loose,
      0.235 + Math.cos(across) * y + (k === 1 ? 0.02 * Math.cos(i * 1.7) : 0) + wave * 0.035 * loose,
      z - 0.03 * loose * Math.cos(i),
    ];
  });
  hair.push(lock(points, 0.054, i % 3 === 1 ? HAIR_LIGHT : HAIR));
}
for (const side of [1, -1] as const) {
  hair.push(
    lock([[0.15 * side, 0.3, 0.06], [0.198 * side, 0.2, 0.0], [0.2 * side, 0.1, -0.06], [0.235 * side, 0.0, -0.13]], 0.05, HAIR),
    lock([[0.14 * side, 0.25, -0.08], [0.19 * side, 0.13, -0.13], [0.15 * side, 0.0, -0.19], [0.2 * side, -0.09, -0.27]], 0.058, HAIR_LIGHT),
    lock([[0.06 * side, 0.22, -0.15], [0.09 * side, 0.08, -0.2], [0.05 * side, -0.04, -0.22], [0.1 * side, -0.13, -0.3]], 0.06, HAIR),
    lock([[0.128 * side, 0.34, 0.12], [0.172 * side, 0.27, 0.135], [0.176 * side, 0.17, 0.118], [0.158 * side, 0.09, 0.125]], 0.032, HAIR_LIGHT),
  );
}
hair.push(
  lock([[0.03, 0.385, 0.09], [-0.045, 0.385, 0.16], [-0.11, 0.31, 0.175], [-0.135, 0.23, 0.15]], 0.04, HAIR_MARKED),
  lock([[0.05, 0.39, 0.09], [0.02, 0.385, 0.17], [-0.025, 0.325, 0.2], [-0.05, 0.275, 0.195]], 0.03, HAIR),
  lock([[0.06, 0.385, 0.08], [0.1, 0.385, 0.145], [0.13, 0.31, 0.16], [0.15, 0.235, 0.135]], 0.036, HAIR_LIGHT),
);
face.push(['head', hair]);

const cut = new Map<string, CharacterBlueprint>();
const WARDROBE: readonly Slot[] = ['weapon', 'coat', 'hood', 'boots', 'amulet', 'ring'];

export const keyOf = (worn: Wardrobe): string =>
  WARDROBE.map((slot) => { const look = worn[slot]; return look ? `${look.kind}${look.tier}${look.rarity}` : '-'; }).join('|');

/** Lucius à medida: o mesmo corpo com o que tem vestido. As últimas roupas ficam feitas. */
export function tailor(worn: Wardrobe): CharacterBlueprint {
  const key = keyOf(worn);
  let blueprint = cut.get(key);
  if (blueprint) return blueprint;
  if (cut.size >= 6) {
    const [oldest] = cut.keys();
    cut.get(oldest!)!.dispose();
    cut.delete(oldest!);
  }
  cut.set(key, (blueprint = sew(worn)));
  return blueprint;
}

function sew(worn: Wardrobe): CharacterBlueprint {
  const cloth = clothOf(worn);
  const { trim } = cloth;
  const blueprint = skeletonOf();
  for (const [bone, parts] of face) blueprint.add(bone, parts);

  // Tronco: colete justo com botões, camisa branca no peito e cinto.
  blueprint.add('spine', [
    part(lathe([[0.15, -0.12], [0.142, -0.04], [0.124, 0.06], [0.13, 0.16], [0.158, 0.28], [0.165, 0.36], [0.14, 0.43], [0.062, 0.47], [0.052, 0.53]], 20), cloth.coat, { scale: [1, 1, 0.78] }),
    part(lathe([[0.146, -0.02], [0.15, 0.0], [0.146, 0.05], [0.138, 0.06]], 20), trim, { scale: [1.02, 1, 0.82], metal: 0.7 }),
    part(new BoxGeometry(0.075, 0.07, 0.03), trim, { at: [0, 0.022, 0.122], metal: 1 }),
    part(new SphereGeometry(0.1, 12, 10), 0xf6f1ff, { at: [0, 0.35, 0.055], scale: [0.72, 1.25, 0.72] }),
    part(taperedTube([[-0.1, 0.42, 0.06], [-0.06, 0.28, 0.128], [0, 0.1, 0.112]], () => 0.011, { sides: 5 }), trim, { metal: 0.6 }),
    part(taperedTube([[0.1, 0.42, 0.06], [0.06, 0.28, 0.128], [0, 0.1, 0.112]], () => 0.011, { sides: 5 }), trim, { metal: 0.6 }),
    ...[0.09, 0.15, 0.21].map((y) => part(new SphereGeometry(0.013, 8, 6), trim, { at: [0.035, y, 0.112], metal: 1 })),
  ]);

  // Casaca aberta à frente, até ao joelho.
  blueprint.add('skirt', [
    part(lathe([[0.27, -0.56], [0.262, -0.5], [0.222, -0.26], [0.15, 0.02]], 22, 0.62, Math.PI * 2 - 1.24), cloth.coatDark, { scale: [1, 1, 0.92] }),
    part(lathe([[0.276, -0.575], [0.278, -0.55], [0.268, -0.505]], 22, 0.62, Math.PI * 2 - 1.24), trim, { scale: [1, 1, 0.92], metal: 0.4 }),
  ]);

  // Gola de pelo: muitas bolas pequenas em duas camadas, com fecho e joia.
  const fluff: ReturnType<typeof part>[] = [];
  for (let i = 0; i < 46; i++) {
    const upper = i % 2 === 0;
    const angle = (i / 46) * Math.PI * 2;
    const front = Math.max(0, Math.cos(angle));
    const wobble = Math.sin(i * 12.9898) * 0.5 + 0.5;
    const reachOut = (upper ? 0.145 : 0.2) + wobble * 0.02;
    fluff.push(
      part(new IcosahedronGeometry(0.052 + wobble * 0.016, 1), cloth.collar, {
        at: [Math.sin(angle) * reachOut * 1.12, (upper ? 0.245 : 0.19) - front * 0.05 + wobble * 0.012, Math.cos(angle) * reachOut * 0.86],
        scale: [1, 0.85, 1],
      }),
    );
  }
  blueprint.add('chest', [
    ...fluff,
    part(new CylinderGeometry(0.045, 0.045, 0.03, 12), trim, { at: [0, 0.135, 0.212], rotate: [Math.PI / 2 - 0.15, 0, 0], metal: 1 }),
    part(new IcosahedronGeometry(0.027, 1), cloth.gem, { at: [0, 0.135, 0.232], scale: worn.amulet ? 1.35 : 1, glow: 0.8 }),
    part(taperedTube([[-0.14, 0.17, 0.18], [-0.08, 0.13, 0.208], [0, 0.135, 0.22]], () => 0.009, { sides: 5 }), trim, { metal: 1 }),
    part(taperedTube([[0.14, 0.17, 0.18], [0.08, 0.13, 0.208], [0, 0.135, 0.22]], () => 0.009, { sides: 5 }), trim, { metal: 1 }),
  ]);

  for (const side of ['L', 'R'] as const) {
    const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.2) / 0.12, 0, 1) };
    blueprint.add(`arm${side}`, [part(taperedTube([[0, 0.03, 0], [0, -0.13, 0], [0, -0.26, 0], [0, -0.4, 0], [0, -0.45, 0]], (t) => 0.068 - 0.018 * t, { segments: 12, sides: 10 }), cloth.coat)], elbow);
    blueprint.add(`fore${side}`, [
      part(lathe([[0.052, -0.21], [0.075, -0.2], [0.078, -0.13], [0.058, -0.1]], 14), 0xf6f1ff),
      part(lathe([[0.066, -0.13], [0.07, -0.115], [0.062, -0.09]], 14), trim, { metal: 0.8 }),
      part(new SphereGeometry(0.047, 12, 10), SKIN, { at: [0, -0.255, 0.004], scale: [0.72, 1.15, 1] }),
      part(taperedTube([[0, -0.27, 0.03], [0, -0.31, 0.035], [0, -0.335, 0.025]], (t) => 0.018 * (1 - t * 0.5), { segments: 4, sides: 6 }), SKIN),
    ]);
    const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - 0.36) / 0.12, 0, 1) };
    blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.05, 0], [0, -0.2, 0.008], [0, -0.42, 0.004], [0, -0.56, 0]], (t) => 0.094 - 0.034 * t, { segments: 12, sides: 11 }), 0xe6def2)], knee);
    blueprint.add(`shin${side}`, [
      part(lathe([[0.052, -0.44], [0.058, -0.34], [0.074, -0.18], [0.082, -0.03], [0.09, 0.01]], 14), cloth.boot),
      part(lathe([[0.084, -0.045], [0.097, -0.015], [0.095, 0.022], [0.082, 0.026]], 14), trim, { metal: 0.8 }),
    ]);
    blueprint.add(`foot${side}`, [
      part(new SphereGeometry(0.06, 12, 9), cloth.boot, { at: [0, -0.025, 0.045], scale: [0.92, 0.62, 1.75] }),
      part(new BoxGeometry(0.075, 0.03, 0.18), 0x241c45, { at: [0, -0.055, 0.04] }),
    ]);
  }

  // Mostrador partido: aro incompleto, marcas das horas e dois ponteiros parados.
  const dialParts = [
    part(new TorusGeometry(0.4, 0.013, 6, 44, Math.PI * 1.6), trim, { rotate: [0, 0, 0.35], glow: 0.62 }),
    part(new TorusGeometry(0.33, 0.007, 5, 36, Math.PI * 1.45), trim, { rotate: [0, 0, 0.75], glow: 0.55 }),
  ];
  for (let i = 0; i < 12; i++) {
    if (i === 10 || i === 11) continue;
    const a = 0.36 + (i / 12) * Math.PI * 2;
    const long = i % 3 === 0;
    dialParts.push(
      part(new BoxGeometry(0.018, long ? 0.12 : 0.055, 0.014), trim, { at: [Math.cos(a) * 0.365, Math.sin(a) * 0.365, 0], rotate: [0, 0, a - Math.PI / 2], glow: long ? 0.8 : 0.5 }),
    );
  }
  blueprint.add('dial', dialParts);

  addCoat(blueprint, worn.coat);
  addHood(blueprint, worn.hood);
  addBoots(blueprint, worn.boots);
  if (worn.ring) {
    const glow = worn.ring.rarity === LEGENDARY ? 0xfff0b8 : LIGHTS[worn.ring.rarity]!;
    blueprint.add('foreL', [
      part(new TorusGeometry(0.052, 0.01, 6, 16), METALS[worn.ring.tier - 1]![1], { at: [0, -0.252, 0.004], rotate: [Math.PI / 2, 0, 0], scale: [0.8, 1, 1], metal: 1 }),
      part(new OctahedronGeometry(0.022), glow, { at: [0.045, -0.252, 0.012], glow: 0.7, flat: true }),
    ]);
  }
  if (worn.weapon) {
    const { right, left } = armsOf(worn.weapon);
    blueprint.add('weapon', right);
    if (left.length > 0) blueprint.add('offhand', left);
  }
  return blueprint;
}

/** Cada família tem o seu corte: estrelas na gola, ombreiras de roda dentada ou correias cruzadas. */
function addCoat(blueprint: CharacterBlueprint, coat: Look | undefined): void {
  if (!coat) return;
  const [base, light] = METALS[coat.tier - 1]!;
  const glow = LIGHTS[coat.rarity]!;
  if (coat.rarity === LEGENDARY) {
    // O pássaro de papel da Wren.
    blueprint.add('spine', [
      part(new OctahedronGeometry(0.036).scale(1.2, 0.5, 0.4), 0xffffff, { at: [0.088, 0.275, 0.118], rotate: [0, 0, 0.5], glow: 0.55, flat: true }),
      part(new OctahedronGeometry(0.03).scale(0.45, 1.3, 0.3), 0xe8ecff, { at: [0.082, 0.308, 0.118], rotate: [0, 0, -0.35], glow: 0.55, flat: true }),
    ]);
  } else if (coat.kind === 'sentinel') {
    const size = 0.105 + coat.tier * 0.003;
    for (const side of [1, -1]) {
      blueprint.add(side > 0 ? 'armL' : 'armR', [
        part(new SphereGeometry(size, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), base, { at: [side * 0.012, 0.005, 0], rotate: [0, 0, -side * 0.5], metal: 1, top: light }),
        part(new TorusGeometry(size, 0.013, 6, 22), light, { at: [side * 0.016, 0, 0], rotate: [Math.PI / 2, side * 0.5, 0], metal: 1 }),
        ...(coat.tier >= 3 ? gear(0.075, 0.03, 9, light, { metal: 1 }).map((g) => g.rotateY((side * Math.PI) / 2).translate(side * (size - 0.012), 0.02, 0)) : []),
      ]);
    }
  } else if (coat.kind === 'wanderer') {
    for (const side of [1, -1]) {
      blueprint.add('spine', [part(taperedTube([[side * 0.12, 0.38, 0.05], [side * 0.03, 0.22, 0.135], [-side * 0.1, 0.05, 0.1]], () => 0.019, { sides: 6, squash: 0.5 }), 0x2a1b48)]);
    }
    blueprint.add('spine', [part(new CylinderGeometry(0.036, 0.036, 0.02, 14), light, { at: [0, 0.18, 0.146], rotate: [Math.PI / 2, 0, 0], metal: 1 })]);
  } else {
    // Botões que são estrelas, e a constelação sobe com o tier.
    blueprint.add('spine', Array.from({ length: 2 + Math.ceil(coat.tier / 2) }, (_, i) => part(new OctahedronGeometry(0.014 + (i % 2) * 0.005), light, { at: [-0.05 - (i % 3) * 0.024, 0.08 + i * 0.05, 0.106 - (i % 3) * 0.012], glow: 0.6, flat: true })));
  }
  if (coat.rarity >= 3) blueprint.add('skirt', [part(lathe([[0.281, -0.545], [0.283, -0.53], [0.278, -0.515]], 22, 0.62, Math.PI * 2 - 1.24), glow, { scale: [1, 1, 0.92], glow: 0.9 })]);
}

/** O capuz anda caído nas costas: a cara dele tem de se ver. */
function addHood(blueprint: CharacterBlueprint, hood: Look | undefined): void {
  if (!hood) return;
  const [base, light] = METALS[hood.tier - 1]!;
  const legend = hood.rarity === LEGENDARY;
  const fabric = legend ? 0x1f1b3d : ({ scholar: 0x24358f, sentinel: 0x27556a, wanderer: 0x4b2d78 }[hood.kind as string] ?? 0x24358f);
  const folds: Triple[] = [[-0.21, 0.23, 0.05], [-0.2, 0.25, -0.13], [0, 0.2, -0.235], [0.2, 0.25, -0.13], [0.21, 0.23, 0.05]];
  blueprint.add('chest', [
    part(taperedTube(folds, (t) => 0.045 + 0.05 * Math.sin(t * Math.PI), { segments: 18, sides: 9, squash: 0.72 }), fabric),
    part(taperedTube(folds.map(([x, y, z]): Triple => [x * 1.02, y + 0.052 + 0.02 * Number(z < -0.2), z * 1.02]), () => 0.011, { segments: 18, sides: 6 }), hood.rarity >= 2 ? LIGHTS[hood.rarity]! : light, hood.rarity >= 2 ? { glow: 0.55 } : { metal: 1 }),
  ]);
  if (hood.kind === 'sentinel' && !legend) blueprint.add('chest', [part(lathe([[0.125, 0.2], [0.14, 0.27], [0.118, 0.34], [0.11, 0.335], [0.128, 0.27], [0.115, 0.2]], 20, 2.1, Math.PI * 2 - 1.4), base, { metal: 1, top: light })]);
  // Doze silêncios, um por hora, cosidos na borda.
  if (legend) blueprint.add('chest', Array.from({ length: 12 }, (_, i) => {
    const a = -Math.PI / 2 + ((i - 5.5) / 11) * 2.9;
    return part(new BoxGeometry(0.012, 0.05, 0.012), 0xffe28a, { at: [Math.cos(a) * 0.235, 0.27, Math.sin(a) * 0.225], glow: 0.8 });
  }));
}

function addBoots(blueprint: CharacterBlueprint, boots: Look | undefined): void {
  if (!boots) return;
  const [base, light] = METALS[boots.tier - 1]!;
  const legend = boots.rarity === LEGENDARY;
  for (const side of [1, -1]) {
    const pieces = [part(lathe([[0.066, -0.36], [0.072, -0.335], [0.074, -0.31], [0.066, -0.29]], 14), light, { metal: 1 })];
    if (boots.kind === 'sentinel' && !legend) pieces.push(part(new SphereGeometry(0.07, 12, 8, 0, Math.PI, 0.35, Math.PI * 0.62), base, { at: [0, -0.16, 0.022], scale: [1, 2, 0.95], metal: 1, top: light }));
    if (boots.kind === 'wanderer' || legend) {
      // Asas de papel nos tornozelos: alguém pequeno chegava sempre primeiro.
      for (let i = 0; i < 3; i++) pieces.push(part(new OctahedronGeometry(0.07 - i * 0.012).scale(0.16, 0.4, 1.3), legend ? 0xffffff : light, { at: [side * (0.075 + i * 0.012), -0.3 + i * 0.05, -0.07 - i * 0.012], rotate: [0.5 + i * 0.25, side * 0.35, 0], flat: true, glow: legend ? 0.6 : 0.15 }));
    }
    if (boots.rarity >= 3) pieces.push(part(new TorusGeometry(0.075, 0.008, 5, 18), LIGHTS[boots.rarity]!, { at: [0, -0.27, 0], rotate: [Math.PI / 2, 0, 0], glow: 0.9 }));
    blueprint.add(side > 0 ? 'shinL' : 'shinR', pieces);
  }
}
