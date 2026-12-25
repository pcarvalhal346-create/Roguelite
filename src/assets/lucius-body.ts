import {
  BoxGeometry, type BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry,
} from 'three';
import { clamp, lerp } from '../core/math.ts';
import type { Slot } from '../hero/items.ts';
import { armsOf, LIGHTS, type Look } from './arms.ts';
import type { CapeOptions } from './cape.ts';
import { CharacterBlueprint } from './character-model.ts';
import { bareFace, BLUE, browLine, eye, feature, GOLD, HEAD, HEAD_SIZE, lock, mouthLine } from './face.ts';
import { bevelPrism, ellipse, faceDecal, lathe, part, strand, stroke, taperedTube, type Triple } from './geometry.ts';
import { METALS } from './palette.ts';
import { hand, LEGS, LONG, muscle, onChest, SHOULDER, stretched, TORSO } from './figure.ts';
import { gear } from './props.ts';
import journal from '../data/journal.json' with { type: 'json' };
import { blendOf, FACE, loft, paint } from './sculpt.ts';
import { type Guise, GUISES, sewUnbound } from './unbound.ts';

/** O que Lucius tem vestido e na mão, só com o que se vê. */
export type Wardrobe = Partial<Record<Slot, Look>> & { dye?: Dye };

const SKIN = 0xf0b48c;
const HAIR = 0xf0b93c;
const HAIR_LIGHT = 0xffd970;
/** A madeixa que a Fratura lhe deixou branca. */
const HAIR_MARKED = 0xf4f2ff;
const LEGENDARY = 4;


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

/** Uma cor para a capa, ganha por ter feito alguma coisa. Vale para qualquer casaco. */
type Dye = keyof typeof journal.dyes;
const tint = (color: string): number => Number.parseInt(color.slice(1), 16);

function clothOf({ coat, boots, amulet, dye }: Wardrobe): Cloth {
  const made = COATS[styleOf(coat)]!;
  const trim = coat ? METALS[coat.tier - 1]![1] : 0xf3bf55;
  // Uma peça boa vê-se na bainha: a luz da raridade corre por ela.
  const hem = coat && coat.rarity >= 2 ? LIGHTS[coat.rarity]! : trim;
  const cape = dye ? { outer: tint(journal.dyes[dye].outer), lining: tint(journal.dyes[dye].lining) } : made.cape;
  return { ...made, trim, boot: BOOTS[styleOf(boots)]!, collar: 0xfbf7ff, gem: GEMS[styleOf(amulet)]!, cape: { ...cape, hem } };
}

/** As cores da capa que combinam com o casaco. */
export const capeOf = (worn: Wardrobe, guise?: Guise): CapeOptions['colors'] => (guise ? GUISES[guise].cape : clothOf(worn).cape);

/**
 * Lucius: mago do tempo, loiro e sereno, manto real com gola de pelo e um mostrador partido
 * a pairar atrás da cabeça como uma auréola. Um olho azul, outro dourado.
 */
/** Onde fica um ponto da cara, já com a cabeça do tamanho dela, a partir do osso. */
const onFace = (x: number, y: number, z = 0.16): Triple => [x * HEAD_SIZE, (HEAD.centre[1] + y) * HEAD_SIZE, (HEAD.centre[2] + z) * HEAD_SIZE];

const skeletonOf = (): CharacterBlueprint => new CharacterBlueprint()
  .bone('hips', null, 0, LEGS.hips, 0)
  .bone('spine', 'hips', 0, 0.06, 0)
  .bone('chest', 'spine', 0, 0.2, 0)
  .bone('head', 'chest', 0, 0.325, 0.02)
  .bone('dial', 'chest', 0, 0.42, -0.3)
  .bone('skirt', 'hips', 0, 0.05, 0)
  // A aba da frente tem osso só dela: levanta-se com a coxa que vai à frente.
  .bone('apron', 'hips', 0, 0.03, 0.06)
  .bone('armL', 'chest', SHOULDER, 0.2, -0.005)
  .bone('browL', 'head', ...onFace(0.055, FACE.brow))
  .bone('browR', 'head', ...onFace(-0.055, FACE.brow))
  .bone('lids', 'head', ...onFace(0, FACE.eye[1] + 0.02, 0))
  .bone('smile', 'head', ...onFace(0, FACE.mouth))
  .bone('grave', 'head', ...onFace(0, FACE.mouth))
  .bone('foreL', 'armL', 0, -0.26, 0)
  .bone('armR', 'chest', -SHOULDER, 0.2, -0.005)
  .bone('foreR', 'armR', 0, -0.26, 0)
  // A arma tem ossos só dela, para aparecer também no holograma e nos rastos.
  .bone('weapon', 'foreR', 0, -0.262, 0.012)
  .bone('offhand', 'foreL', 0, -0.262, 0.012)
  .bone('legL', 'hips', 0.092, -0.02, 0)
  .bone('shinL', 'legL', 0, -LEGS.thigh, 0)
  .bone('footL', 'shinL', 0, -LEGS.thigh, 0)
  .bone('legR', 'hips', -0.092, -0.02, 0)
  .bone('shinR', 'legR', 0, -LEGS.thigh, 0)
  .bone('footR', 'shinR', 0, -LEGS.thigh, 0);

const skeleton = skeletonOf();
/** O rosto e o cabelo não mudam com a roupa: fazem-se uma vez. */
const face: [bone: string, parts: BufferGeometry[]][] = [];

/** Encolhe à medida do corpo o que se desenhou à volta do crânio. */
const sized = (pieces: BufferGeometry[]): BufferGeometry[] => pieces.map((piece) => piece.scale(HEAD_SIZE, HEAD_SIZE, HEAD_SIZE));

/** Traço colado ao crânio, mas preso a um osso só dele. */
const onBone = (bone: string, outline: readonly (readonly [number, number])[], lift: number, color: number) => {
  const [at, head] = [skeleton.restPosition(bone), skeleton.restPosition('head')];
  const [piece] = sized([feature(faceDecal(outline, HEAD, lift), color)]);
  face.push([bone, [piece!.translate(head.x - at.x, head.y - at.y, head.z - at.z)]]);
};
for (const side of [1, -1] as const) {
  const [x, y] = [FACE.eye[0] * side, FACE.eye[1]];
  onBone(side > 0 ? 'browL' : 'browR', browLine(side), 0.0045, 0x9a5a1c);
  onBone('lids', ellipse(x + 0.002 * side, y + 0.001, 0.038, 0.0215, 22), 0.0092, blendOf(SKIN, 0x5a2a3a, 0.2));
  onBone('lids', stroke([[x - 0.034 * side, y - 0.008], [x, y - 0.0155], [x + 0.037 * side, y - 0.006]], [0.0015, 0.006, 0.0055, 0.0008], 12), 0.0105, 0x2a1820);
}
onBone('smile', mouthLine(0.0062), 0.0042, 0x4a1a22);
onBone('grave', mouthLine(-0.0034), 0.0042, 0x4a1a22);
face.push(['head', sized([
  // Pescoço grosso, a abrir para os trapézios.
  paint(part(loft([[-0.12, 0.1, 0.074, 0.09], [-0.05, 0.074, 0.062, 0.074], [0.02, 0.068, 0.06, 0.07], [0.1, 0.076, 0.058, 0.084]], { sides: 16, rows: 8, square: 2 }), SKIN, { at: [0, 0, -0.012], face: 0.35 }), (_x, y, _z, mix) => mix(0x7a3a3c, 0.55 * clamp((y + 0.06) / 0.1, 0, 1))),
  ...bareFace(SKIN),
  part(new SphereGeometry(0.0125, 9, 7), 0xf3bf55, { at: [0.162, 0.152, -0.008], metal: 1, glow: 0.3, line: 0.5 }),
  ...eye(1, BLUE),
  ...eye(-1, GOLD),
])]);

/** Cabelo penteado para trás em três camadas, comprido na nuca, com a franja caída para o lado. */
const hair: BufferGeometry[] = [
  part(new SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), 0xc07f28, { at: [0, 0.222, -0.018], scale: [0.176, 0.196, 0.184], rotate: [-0.4, 0, 0], line: 0.7 }),
];
const tones = [HAIR, HAIR_LIGHT, HAIR, 0xeeb236] as const;
/** Da testa para trás, colada à cabeça; larga-a em `end` e a ponta levanta. */
const combed = (across: number, end: readonly [y: number, z: number], width: number, high: number, tone: number, i: number): void => {
  const [sin, cos] = [Math.sin(across), Math.cos(across)];
  const flick = Math.sin(i * 2.4);
  const [y, z] = [end[0] + 0.018 * flick, end[1] - 0.022 * Math.cos(i * 1.7)];
  hair.push(lock([
    [sin * 0.108, 0.24 + cos * 0.13, 0.126 - 0.03 * (1 - cos)],
    [sin * 0.168, 0.25 + cos * (0.192 + high), 0.045],
    [sin * 0.196, 0.238 + cos * (0.196 + high), -0.08],
    [sin * 0.196, (0.226 + cos * (0.13 + high)) * 0.55 + (y + 0.02) * 0.45, -0.188],
    [sin * 0.226 + flick * 0.02, y, z],
  ], width, tone, { segments: 11 }));
};
// De baixo para cima, para as de cima taparem as raízes das outras.
for (let i = 0; i < 8; i++) combed(((i - 3.5) / 3.5) * 1.5, [0.045 + 0.02 * Math.cos(i * 1.3), -0.262], 0.06, 0, tones[(i + 2) % 4]!, i);
for (let i = 0; i < 9; i++) combed(((i - 4) / 4) * 1.32, [0.15, -0.292], 0.055, 0.014, tones[i % 4]!, i + 3);
for (let i = 0; i < 6; i++) combed(((i - 2.5) / 2.5) * 0.92 + 0.04, [0.29, -0.286], 0.047, 0.032, tones[(i + 1) % 4]!, i + 6);
for (const side of [1, -1] as const) {
  hair.push(
    // Por cima das orelhas, e a nuca por baixo de tudo.
    lock([[0.146 * side, 0.32, 0.065], [0.19 * side, 0.25, 0.01], [0.203 * side, 0.165, -0.065], [0.246 * side, 0.1, -0.145]], 0.05, HAIR),
    lock([[0.15 * side, 0.25, 0.0], [0.186 * side, 0.165, -0.055], [0.188 * side, 0.085, -0.11], [0.226 * side, 0.022, -0.17]], 0.046, HAIR_LIGHT),
    lock([[0.12 * side, 0.2, -0.11], [0.146 * side, 0.1, -0.15], [0.128 * side, 0.02, -0.175], [0.166 * side, -0.045, -0.215]], 0.05, tones[side > 0 ? 3 : 0]!),
    lock([[0.045 * side, 0.18, -0.15], [0.056 * side, 0.07, -0.185], [0.04 * side, -0.012, -0.2], [0.062 * side, -0.075, -0.232]], 0.052, tones[side > 0 ? 0 : 1]!),
    // Patilhas, a emoldurar a cara.
    lock([[0.122 * side, 0.352, 0.105], [0.172 * side, 0.295, 0.128], [0.179 * side, 0.2, 0.114], [0.162 * side, 0.118, 0.126]], 0.03, HAIR_LIGHT),
    lock([[0.132 * side, 0.335, 0.075], [0.184 * side, 0.27, 0.08], [0.193 * side, 0.185, 0.058], [0.183 * side, 0.125, 0.056]], 0.028, HAIR),
  );
}
hair.push(
  lock([[0.045, 0.385, 0.07], [-0.035, 0.432, 0.146], [-0.108, 0.385, 0.196], [-0.146, 0.3, 0.182], [-0.142, 0.228, 0.168]], 0.041, HAIR),
  lock([[0.05, 0.39, 0.075], [-0.012, 0.44, 0.16], [-0.07, 0.392, 0.214], [-0.1, 0.312, 0.208], [-0.106, 0.246, 0.19]], 0.034, HAIR_MARKED),
  lock([[0.055, 0.392, 0.075], [0.026, 0.438, 0.162], [-0.014, 0.398, 0.216], [-0.034, 0.33, 0.214], [-0.034, 0.282, 0.206]], 0.028, HAIR_LIGHT),
  lock([[0.06, 0.388, 0.07], [0.092, 0.424, 0.136], [0.134, 0.374, 0.176], [0.154, 0.295, 0.164], [0.15, 0.232, 0.154]], 0.036, HAIR),
  lock([[0.055, 0.39, 0.075], [0.068, 0.434, 0.152], [0.09, 0.386, 0.198], [0.108, 0.32, 0.19]], 0.026, HAIR_LIGHT),
  // Do outro lado da risca, para trás: tapam as raízes na têmpora.
  lock([[0.062, 0.388, 0.09], [0.126, 0.386, 0.118], [0.18, 0.32, 0.086], [0.205, 0.236, 0.004], [0.232, 0.18, -0.07]], 0.046, HAIR),
  lock([[0.09, 0.372, 0.105], [0.152, 0.34, 0.118], [0.188, 0.262, 0.074], [0.2, 0.19, 0.01]], 0.034, 0xeeb236),
  lock([[-0.07, 0.38, 0.1], [-0.138, 0.36, 0.112], [-0.186, 0.29, 0.07], [-0.206, 0.2, -0.01]], 0.04, HAIR),
  // Pontas que nunca obedeceram ao pente.
  lock([[0.03, 0.405, 0.02], [0.05, 0.468, -0.02], [0.098, 0.49, -0.08]], 0.024, HAIR_LIGHT, { segments: 8 }),
  lock([[-0.03, 0.41, 0.0], [-0.066, 0.46, -0.05], [-0.13, 0.468, -0.11]], 0.025, HAIR, { segments: 8 }),
  lock([[0.0, 0.41, -0.05], [0.012, 0.448, -0.12], [0.004, 0.452, -0.195]], 0.026, 0xeeb236, { segments: 8 }),
);
face.push(['head', sized(hair)]);

const cut = new Map<string, CharacterBlueprint>();
const WARDROBE: readonly Slot[] = ['weapon', 'coat', 'hood', 'boots', 'amulet', 'ring'];

export const keyOf = (worn: Wardrobe): string =>
  WARDROBE.map((slot) => { const look = worn[slot]; return look ? `${look.kind}${look.tier}${look.rarity}${look.legend ?? ''}` : '-'; }).join('|') + (worn.dye ? ` ${worn.dye}` : '');

/** Lucius à medida: o mesmo corpo com o que tem vestido, ou o outro. As últimas roupas ficam feitas. */
export function tailor(worn: Wardrobe, guise?: Guise): CharacterBlueprint {
  // Do outro só muda a arma: o resto da roupa fica por baixo.
  const key = guise ? `${guise} ${keyOf({ ...(worn.weapon ? { weapon: worn.weapon } : {}) })}` : keyOf(worn);
  let blueprint = cut.get(key);
  if (blueprint) return blueprint;
  if (cut.size >= 6) {
    const [oldest] = cut.keys();
    cut.get(oldest!)!.dispose();
    cut.delete(oldest!);
  }
  cut.set(key, (blueprint = guise ? sewUnbound(skeletonOf(), guise, worn.weapon) : sew(worn)));
  return blueprint;
}

/** Três lâminas no ombro, cada uma a sair de baixo da outra, debruadas a metal. */
function spaulder(side: 1 | -1, { coat, coatDark, trim }: Cloth): BufferGeometry[] {
  const [from, to] = [[0, 0.3, 0.45], [0.36, 0.52, 0.68]];
  const [at, rotate, scale]: [Triple, Triple, Triple] = [[side * 0.002, 0.004, 0], [0, 0, -side * 0.5], [1, 0.96, 1.06]];
  return [0, 1, 2].flatMap((i) => {
    const size = 0.114 - i * 0.0062;
    const [start, end] = [from![i]! * Math.PI, to![i]! * Math.PI];
    return [
      part(new SphereGeometry(size, 22, 6, 0, Math.PI * 2, start, end - start), i === 1 ? coat : blendOf(coatDark, coat, 0.35), { at, rotate, scale, top: blendOf(coat, 0xe8ecff, 0.26 - i * 0.07) }),
      part(new TorusGeometry(size * Math.sin(end) + 0.001, 0.0085, 6, 28).rotateX(Math.PI / 2).translate(0, size * Math.cos(end), 0), trim, { at, rotate, scale, metal: 0.9, line: 0.6 }),
    ];
  });
}

/** A aba da frente: pano claro com debrum e o mostrador partido, bordado. */
function apron({ coat, trim, collar }: Cloth): BufferGeometry[] {
  const panel = (grow: number, z: number, color: number, options = {}) => {
    const outline = [[-0.072 - grow, 0.03], [0.072 + grow, 0.03], [0.108 + grow, -0.36 - grow * 0.5], [0, -0.48 - grow * 1.6], [-0.108 - grow, -0.36 - grow * 0.5]] as const;
    return [0, Math.PI].map((turn) => part(bevelPrism(outline.map(([x, y]) => [turn ? -x : x, y] as const), 0.008, 0.003).rotateY(turn), color, { at: [0, 0, z], rotate: [-0.1, 0, 0], ...options }));
  };
  const cloth = blendOf(collar, 0xb8c0e0, 0.4);
  const [ink, at] = [blendOf(coat, 0x1a1440, 0.2), [0, -0.27, 0.1245] as const];
  return [
    ...panel(0.016, 0.08, trim, { metal: 0.5 }),
    ...panel(0, 0.088, cloth, { top: blendOf(cloth, 0x5a5f98, 0.5), line: 0 }),
    part(new TorusGeometry(0.046, 0.0055, 5, 24, Math.PI * 1.6), ink, { at, rotate: [-0.1, 0, 0.4], line: 0 }),
    part(new BoxGeometry(0.008, 0.036, 0.006), ink, { at: [0, -0.255, 0.1235], rotate: [-0.1, 0, 0], line: 0 }),
    part(new BoxGeometry(0.008, 0.026, 0.006), ink, { at: [0.011, -0.274, 0.1255], rotate: [-0.1, 0, -1.9], line: 0 }),
  ];
}

function sew(worn: Wardrobe): CharacterBlueprint {
  const cloth = clothOf(worn);
  const { trim } = cloth;
  const { coat } = worn;
  const blueprint = skeletonOf();
  for (const [bone, parts] of face) blueprint.add(bone, parts);

  // Tronco: casaco justo ao corpo, com a banda de cima a trespassar e o cinto largo.
  const cloak = (piece: BufferGeometry, low: number, high: number) => paint(piece, (_x, y, z, mix, up) => {
    mix(cloth.coatDark, 0.75 * clamp((high - y) / (high - low), 0, 1) + 0.25 * Number(z < 0));
    mix(blendOf(cloth.coat, 0xdfe6ff, 0.45), 0.4 * clamp((y - low) / (high - low), 0, 1) * clamp(up + 0.35, 0, 1) * Number(y < high));
    mix(cloth.coatDark, 0.55 * clamp((y - high + 0.02) / 0.04, 0, 1));
  });
  blueprint.add('spine', [
    cloak(part(loft(TORSO, { relief: muscle }), cloth.coat), -0.13, 0.44),
    part(loft([[0.518, 0.08, 0.074, 0.076], [0.53, 0.084, 0.079, 0.08], [0.545, 0.081, 0.076, 0.077]], { rows: 4, square: 2.2 }), trim, { metal: 0.6, line: 0.5 }),
    part(loft([[-0.055, 0.147, 0.109, 0.108], [-0.045, 0.152, 0.114, 0.113], [0.025, 0.145, 0.109, 0.107], [0.035, 0.138, 0.103, 0.101]], { rows: 6 }), 0x5a3a2a, { top: 0x8a5a38 }),
    part(new BoxGeometry(0.092, 0.092, 0.03), trim, { at: [0, -0.008, 0.115], metal: 1 }),
    part(new BoxGeometry(0.052, 0.05, 0.036), 0x2a1d24, { at: [0, -0.008, 0.117], line: 0 }),
    ...[1, -1].map((side) => part(taperedTube([[0.13, 0.405], [0.09, 0.3], [0.048, 0.17], [0.011, 0.045]].map(([x, y]) => onChest(side * x!, y!, 0.002)), () => 0.0105, { segments: 14, sides: 6 }), trim, { metal: 0.7 })),
    ...[0.09, 0.15, 0.21, 0.27].map((y) => part(new SphereGeometry(0.0125, 8, 6), trim, { at: onChest(0, y, 0.003), metal: 1, line: 0.5 })),
  ]);

  // Casaca aberta à frente, até ao joelho, com pregas.
  const tails = lathe([[0.27, -0.6], [0.262, -0.52], [0.224, -0.3], [0.174, -0.1], [0.146, 0.02]], 30, 0.62, Math.PI * 2 - 1.24);
  blueprint.add('skirt', [
    paint(part(tails, cloth.coatDark, { scale: [1, 1, 0.9] }), (x, y, z, mix) => {
      const fold = Math.sin(Math.atan2(x, z) * 9) * 0.5 + 0.5;
      mix(cloth.coat, 0.55 * fold + 0.3 * clamp((y + 0.3) / 0.3, 0, 1));
      mix(0x120e26, 0.35 * (1 - fold) * clamp((-y - 0.05) / 0.4, 0, 1));
    }),
    part(lathe([[0.276, -0.618], [0.278, -0.59], [0.268, -0.545]], 30, 0.62, Math.PI * 2 - 1.24), trim, { scale: [1, 1, 0.9], metal: 0.4 }),
  ]);

  // Gola de pelo: três voltas de tufos cheios, que se tapam como telhas, de fora para dentro.
  const shade = new Color(cloth.collar).lerp(new Color(0x7078c8), 0.46).getHex();
  const mixture = new Color(cloth.collar).lerp(new Color(shade), 0.4).getHex();
  const fluff: BufferGeometry[] = [part(new TorusGeometry(0.15, 0.058, 10, 30), shade, { at: [0, 0.186, 0.0], rotate: [Math.PI / 2 + 0.15, 0, 0], scale: [1.24, 0.92, 0.9], line: 0 })];
  const ROWS = [
    // Raio e altura de onde nasce, e para onde vai: até onde sai, a meio e na ponta.
    { count: 25, from: [0.158, 0.206], to: [0.074, -0.006, -0.088], width: 0.031 },
    { count: 24, from: [0.15, 0.234], to: [0.076, 0.012, -0.046], width: 0.031 },
    { count: 21, from: [0.12, 0.246], to: [0.07, 0.036, 0.006], width: 0.029 },
  ] as const;
  for (const [row, { count, from: [r, y], to: [out, rise, drop], width }] of ROWS.entries()) {
    for (let i = 0; i < count; i++) {
      const angle = ((i + row * 0.5) / count) * Math.PI * 2;
      const wobble = Math.sin(i * 12.9898 + row * 7.1) * 0.5 + 0.5;
      const turn = angle + (wobble - 0.5) * 0.34;
      const front = Math.cos(angle) * 0.026 + 0.018 * Math.max(0, Math.cos(angle));
      const at = (radius: number, height: number, a: number): Triple => [Math.sin(a) * radius * 1.24, height - front - 0.034 * Math.abs(Math.sin(a)), Math.cos(a) * radius * 0.92];
      const long = 0.84 + 0.32 * wobble;
      fluff.push(part(
        strand([at(r - 0.03, y - 0.012, angle), at(r + out * 0.45, y + rise, angle), at(r + out * 0.86 * long, y + (rise + drop) * 0.5 * long, (angle + turn) / 2), at(r + out * long, y + drop * long, turn)],
          (t) => width * (0.8 + 0.42 * Math.sin(t * Math.PI * 0.85)) * (1 - t ** 2.2) ** 0.8, { segments: 7, thick: 0.62, around: [0, 0.1, 0] }),
        cloth.collar, { along: [shade, shade, mixture, cloth.collar, cloth.collar], line: 0.55, face: 0.35 },
      ));
    }
  }
  blueprint.add('chest', [
    ...fluff,
    part(new CylinderGeometry(0.045, 0.045, 0.03, 12), trim, { at: [0, 0.135, 0.236], rotate: [Math.PI / 2 - 0.15, 0, 0], metal: 1 }),
    part(new IcosahedronGeometry(0.027, 1), cloth.gem, { at: [0, 0.135, 0.256], scale: worn.amulet ? 1.35 : 1, glow: 0.8 }),
    part(taperedTube([[-0.2, 0.2, 0.09], [-0.15, 0.158, 0.178], [-0.08, 0.128, 0.22], [0, 0.135, 0.236]], () => 0.009, { sides: 5 }), trim, { metal: 1 }),
    part(taperedTube([[0.2, 0.2, 0.09], [0.15, 0.158, 0.178], [0.08, 0.128, 0.22], [0, 0.135, 0.236]], () => 0.009, { sides: 5 }), trim, { metal: 1 }),
  ]);

  for (const side of ['L', 'R'] as const) {
    const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.2) / 0.12, 0, 1) };
    // Ombro cheio, bíceps, cotovelo e antebraço: a manga segue o braço.
    const arm = [0.02, 0.068, 0.083, 0.084, 0.079, 0.075, 0.07, 0.063, 0.058, 0.059, 0.057, 0.053, 0.049] as const;
    const out = side === 'L' ? 1 : -1;
    blueprint.add(`arm${side}`, [
      paint(part(taperedTube([[-out * 0.03, 0.082, 0], [out * 0.002, 0.03, 0], [out * 0.008, -0.12, 0.004], [0, -0.26, -0.004], [0, -0.4, 0.004], [0, -0.46, 0.004]], (t) => {
        const at = t * (arm.length - 1);
        return lerp(arm[Math.floor(at)]!, arm[Math.min(arm.length - 1, Math.floor(at) + 1)]!, at % 1);
      }, { segments: 24, sides: 14, squash: 0.94 }), cloth.coat), (_x, y, _z, mix, up) => {
        mix(blendOf(cloth.coat, 0xdfe6ff, 0.45), 0.5 * clamp(up, 0, 1));
        mix(cloth.coatDark, 0.7 * clamp((-0.04 - y) / 0.3, 0, 1) + 0.35 * Math.max(0, Math.sin(y * 70)) * clamp(1 - Math.abs(y + 0.26) / 0.1, 0, 1));
      }),
    ], elbow);
    blueprint.add(`fore${side}`, [
      part(lathe([[0.052, -0.222], [0.066, -0.214], [0.077, -0.16], [0.081, -0.1], [0.07, -0.06]], 18), 0x6a432e, { top: 0x9a6a42 }),
      ...[-0.196, -0.09].map((y) => part(lathe([[0.07, y - 0.012], [0.081, y - 0.007], [0.082, y + 0.007], [0.07, y + 0.012]], 18), trim, { metal: 0.9 })),
      ...hand(side === 'L' ? 1 : -1, side === 'R' ? worn.weapon !== undefined : worn.weapon?.kind === 'hands', SKIN),
    ]);
    const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y / LONG - 0.36) / 0.12, 0, 1) };
    const leg = [0.094, 0.102, 0.098, 0.09, 0.081, 0.074, 0.071] as const;
    blueprint.add(`leg${side}`, stretched([
      paint(part(taperedTube([[0, 0.05, 0], [0, -0.2, 0.012], [0, -0.42, 0.004], [0, -0.56, 0]], (t) => {
        const at = t * (leg.length - 1);
        return lerp(leg[Math.floor(at)]!, leg[Math.min(leg.length - 1, Math.floor(at) + 1)]!, at % 1);
      }, { segments: 14, sides: 13 }), 0x5d5470), (x, y, _z, mix) => mix(0x2a2340, 0.6 * clamp((y + 0.22) / 0.22, 0, 1) + 0.3 * clamp(-x * out * 12, 0, 1))),
    ]), knee);
    const [hide, worked] = [blendOf(cloth.boot, 0x0f0a18, 0.3), blendOf(cloth.boot, 0xffe0c0, 0.2)];
    blueprint.add(`shin${side}`, stretched([
      part(lathe([[0.058, -0.44], [0.062, -0.36], [0.08, -0.24], [0.09, -0.13], [0.092, -0.04]], 18), hide, { top: worked }),
      // Canhão virado para fora, com debrum de metal e uma joelheira de couro.
      part(lathe([[0.09, -0.13], [0.108, -0.118], [0.113, -0.04], [0.11, 0.03], [0.1, 0.04], [0.086, 0.036]], 18), worked, { top: blendOf(worked, 0xffffff, 0.12) }),
      part(lathe([[0.094, -0.136], [0.112, -0.129], [0.115, -0.108], [0.105, -0.102]], 18), trim, { metal: 0.7, line: 0.6 }),
      ...[-0.31, -0.225].map((y, i) => part(lathe([[0.064 + i * 0.012, y - 0.014], [0.076 + i * 0.013, y - 0.009], [0.078 + i * 0.013, y + 0.01], [0.068 + i * 0.012, y + 0.015]], 18), 0x5a3a2a, { top: 0x9a6a42, line: 0.6 })),
      ...[-0.31, -0.225].map((y, i) => part(new BoxGeometry(0.036, 0.036, 0.016), trim, { at: [out * 0.026, y, 0.074 + i * 0.012], metal: 1, line: 0.4 })),
    ]));
    blueprint.add(`foot${side}`, [
      part(new SphereGeometry(0.066, 16, 11), hide, { at: [0, -0.02, 0.052], scale: [0.96, 0.76, 1.86], top: worked }),
      part(new BoxGeometry(0.086, 0.03, 0.21), 0x241c2c, { at: [0, -0.054, 0.046], line: 0.7 }),
    ]);
  }
  if (coat?.kind !== 'sentinel' || coat.rarity === LEGENDARY) blueprint.add('armL', spaulder(1, cloth)).add('armR', spaulder(-1, cloth));
  blueprint.add('apron', apron(cloth));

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
      part(new TorusGeometry(0.06, 0.011, 6, 16), METALS[worn.ring.tier - 1]![1], { at: [0, -0.252, 0.004], rotate: [Math.PI / 2, 0, 0], scale: [0.8, 1, 1], metal: 1 }),
      part(new OctahedronGeometry(0.022), glow, { at: [0.05, -0.262, 0.012], glow: 0.7, flat: true }),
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
      part(new OctahedronGeometry(0.036).scale(1.2, 0.5, 0.4), 0xffffff, { at: onChest(0.11, 0.285, 0.012), rotate: [0, 0, 0.5], glow: 0.55, flat: true }),
      part(new OctahedronGeometry(0.03).scale(0.45, 1.3, 0.3), 0xe8ecff, { at: onChest(0.104, 0.318, 0.012), rotate: [0, 0, -0.35], glow: 0.55, flat: true }),
    ]);
  } else if (coat.kind === 'sentinel') {
    const size = 0.108 + coat.tier * 0.003;
    for (const side of [1, -1]) {
      blueprint.add(side > 0 ? 'armL' : 'armR', [
        part(new SphereGeometry(size, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), base, { at: [side * 0.012, 0.005, 0], rotate: [0, 0, -side * 0.5], metal: 1, top: light }),
        part(new TorusGeometry(size, 0.013, 6, 22), light, { at: [side * 0.016, 0, 0], rotate: [Math.PI / 2, side * 0.5, 0], metal: 1 }),
        ...(coat.tier >= 3 ? gear(0.075, 0.03, 9, light, { metal: 1 }).map((g) => g.rotateY((side * Math.PI) / 2).translate(side * (size - 0.012), 0.02, 0)) : []),
      ]);
    }
  } else if (coat.kind === 'wanderer') {
    for (const side of [1, -1]) {
      blueprint.add('spine', [part(taperedTube([[side * 0.17, 0.4], [side * 0.05, 0.24], [-side * 0.12, 0.06]].map(([x, y]) => onChest(x!, y!, 0.006)), () => 0.02, { sides: 6, squash: 0.5 }), 0x2a1b48)]);
    }
    blueprint.add('spine', [part(new CylinderGeometry(0.036, 0.036, 0.02, 14), light, { at: onChest(0, 0.18, 0.02), rotate: [Math.PI / 2, 0, 0], metal: 1 })]);
  } else {
    // Botões que são estrelas, e a constelação sobe com o tier.
    blueprint.add('spine', Array.from({ length: 2 + Math.ceil(coat.tier / 2) }, (_, i) => part(new OctahedronGeometry(0.014 + (i % 2) * 0.005), light, { at: onChest(-0.06 - (i % 3) * 0.026, 0.08 + i * 0.05, 0.006), glow: 0.6, flat: true })));
  }
  if (coat.rarity >= 3) blueprint.add('skirt', [part(lathe([[0.281, -0.585], [0.283, -0.57], [0.277, -0.555]], 22, 0.62, Math.PI * 2 - 1.24), glow, { scale: [1, 1, 0.9], glow: 0.9 })]);
}

/** O capuz anda caído nas costas: a cara dele tem de se ver. */
function addHood(blueprint: CharacterBlueprint, hood: Look | undefined): void {
  if (!hood) return;
  const [base, light] = METALS[hood.tier - 1]!;
  const legend = hood.rarity === LEGENDARY;
  const fabric = legend ? 0x1f1b3d : ({ scholar: 0x24358f, sentinel: 0x27556a, wanderer: 0x4b2d78 }[hood.kind as string] ?? 0x24358f);
  const folds: Triple[] = [[-0.235, 0.225, 0.04], [-0.22, 0.25, -0.13], [0, 0.2, -0.245], [0.22, 0.25, -0.13], [0.235, 0.225, 0.04]];
  blueprint.add('chest', [
    part(taperedTube(folds, (t) => 0.045 + 0.05 * Math.sin(t * Math.PI), { segments: 18, sides: 9, squash: 0.72 }), fabric),
    part(taperedTube(folds.map(([x, y, z]): Triple => [x * 1.02, y + 0.052 + 0.02 * Number(z < -0.2), z * 1.02]), () => 0.011, { segments: 18, sides: 6 }), hood.rarity >= 2 ? LIGHTS[hood.rarity]! : light, hood.rarity >= 2 ? { glow: 0.55 } : { metal: 1 }),
  ]);
  if (hood.kind === 'sentinel' && !legend) blueprint.add('chest', [part(lathe([[0.125, 0.2], [0.14, 0.27], [0.118, 0.34], [0.11, 0.335], [0.128, 0.27], [0.115, 0.2]], 20, 2.1, Math.PI * 2 - 1.4), base, { metal: 1, top: light })]);
  // Doze silêncios, um por hora, cosidos na borda.
  if (legend) blueprint.add('chest', Array.from({ length: 12 }, (_, i) => {
    const a = -Math.PI / 2 + ((i - 5.5) / 11) * 2.9;
    return part(new BoxGeometry(0.012, 0.05, 0.012), 0xffe28a, { at: [Math.cos(a) * 0.255, 0.27, Math.sin(a) * 0.235], glow: 0.8 });
  }));
}

function addBoots(blueprint: CharacterBlueprint, boots: Look | undefined): void {
  if (!boots) return;
  const [base, light] = METALS[boots.tier - 1]!;
  const legend = boots.rarity === LEGENDARY;
  for (const side of [1, -1]) {
    const pieces = [part(lathe([[0.076, -0.36], [0.083, -0.335], [0.085, -0.31], [0.076, -0.29]], 14), light, { metal: 1 })];
    if (boots.kind === 'sentinel' && !legend) pieces.push(part(new SphereGeometry(0.082, 12, 8, 0, Math.PI, 0.35, Math.PI * 0.62), base, { at: [0, -0.16, 0.024], scale: [1, 2, 0.95], metal: 1, top: light }));
    if (boots.kind === 'wanderer' || legend) {
      // Asas de papel nos tornozelos: alguém pequeno chegava sempre primeiro.
      for (let i = 0; i < 3; i++) pieces.push(part(new OctahedronGeometry(0.07 - i * 0.012).scale(0.16, 0.4, 1.3), legend ? 0xffffff : light, { at: [side * (0.088 + i * 0.012), -0.3 + i * 0.05, -0.07 - i * 0.012], rotate: [0.5 + i * 0.25, side * 0.35, 0], flat: true, glow: legend ? 0.6 : 0.15 }));
    }
    if (boots.rarity >= 3) pieces.push(part(new TorusGeometry(0.087, 0.009, 5, 18), LIGHTS[boots.rarity]!, { at: [0, -0.27, 0], rotate: [Math.PI / 2, 0, 0], glow: 0.9 }));
    blueprint.add(side > 0 ? 'shinL' : 'shinR', stretched(pieces));
  }
}
