import { Color } from 'three';
import { PALETTE } from '../assets/palette.ts';
import type { CaveKind, CaveTones } from '../assets/cavern.ts';
import type { TreeKind } from '../assets/plants.ts';
import type { Hour } from '../worldgen/recipe.ts';
import { inAir } from './airs.ts';

/** O ambiente de uma zona: tudo o que faz um sítio parecer outro sem mexer nas regras. */
export interface Look {
  /** Névoa, céu e horizonte. */
  mistDeep: number;
  mistLight: number;
  mistWarm: number;
  horizon: number;
  skyLow: number;
  skyMid: number;
  skyTop: number;
  cloud: number;
  /** Chão e falésias. */
  grassDeep: number;
  grassMid: number;
  grassLight: number;
  grassTip: number;
  dirt: number;
  dirtLight: number;
  pebble: number;
  faded: number;
  fadedLight: number;
  rockDark: number;
  rock: number;
  rockLight: number;
}

export interface LookSettings {
  colors: Look;
  sun: { color: number; strength: number };
  sky: { above: number; below: number; strength: number };
  /** Que árvores nascem, com que frequência, e quais junto à saída. */
  trees: readonly (readonly [TreeKind, number])[];
  nearExit: readonly (readonly [TreeKind, number])[];
  treeSize: readonly [from: number, to: number];
  /** Quanta relva e quantas flores, em relação à rua. */
  grass: number;
  flowers: number;
  /** `street`: rua calcetada. `trail`: meia dúzia de lajes num trilho. `court`: anéis de laje à volta do mostrador. */
  floor: 'street' | 'trail' | 'court';
  slabs: readonly number[];
  slabShade: number;
  /** Telhados das casas que se soltaram. */
  roofs: readonly [number, number];
  lamp: 'lamp' | 'mushroom';
  lampLight: number;
  motes: readonly [number, number];
  /** Folhas paradas no ar, à espera de que o tempo volte. */
  leaves?: readonly number[];
  /** Chuva parada a meio da queda. */
  rain?: true;
  /** Debaixo de terra: o que lá nasce, que altura têm as paredes, e a cor da luz que Lucius leva. */
  cave?: Cave;
}

export interface Cave {
  kinds: readonly (readonly [CaveKind, number])[];
  tones: CaveTones;
  wall: number;
  lantern: number;
  /** A claridade que entra pelo buraco da entrada. */
  day: number;
}

const street: LookSettings = {
  colors: {
    mistDeep: PALETTE.mistDeep, mistLight: PALETTE.mistLight, mistWarm: PALETTE.mistWarm,
    horizon: 0x3a2f78, skyLow: 0x7a56ad, skyMid: 0x2b2468, skyTop: 0x110e30, cloud: 0x8d62b8,
    grassDeep: PALETTE.grassDeep, grassMid: PALETTE.grassMid, grassLight: PALETTE.grassLight, grassTip: PALETTE.grassTip,
    dirt: PALETTE.dirt, dirtLight: PALETTE.dirtLight, pebble: PALETTE.stone[1], faded: PALETTE.faded, fadedLight: PALETTE.fadedLight,
    rockDark: PALETTE.rockDark, rock: PALETTE.rock, rockLight: PALETTE.rockLight,
  },
  sun: { color: 0xffe0b0, strength: 2.9 },
  sky: { above: 0x9fb0ff, below: 0x5a4478, strength: 1.5 },
  trees: [['green', 0.5], ['teal', 0.32], ['gold', 0.18]],
  nearExit: [['violet', 0.7], ['teal', 0.3]],
  treeSize: [0.85, 1.3],
  grass: 1,
  flowers: 1,
  floor: 'street',
  slabs: PALETTE.stone,
  slabShade: PALETTE.stoneDark,
  roofs: [PALETTE.roof, PALETTE.roofLight],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [PALETTE.gold, PALETTE.time],
};

/** Um fim de tarde de outono que nunca chegou a anoitecer. */
const woods: LookSettings = {
  colors: {
    mistDeep: 0x0f2f4a, mistLight: 0x2f7a8c, mistWarm: 0xd9b27a,
    horizon: 0x1c4a63, skyLow: 0x4f9a9c, skyMid: 0x1d4668, skyTop: 0x0b1a33, cloud: 0xe0b988,
    grassDeep: 0x1f5e63, grassMid: 0x3b8a70, grassLight: 0x9fb457, grassTip: 0xe6d47a,
    dirt: 0x7d6a68, dirtLight: 0xa88f78, pebble: 0xb9b2b4, faded: 0x57659a, fadedLight: 0x8aa0cc,
    rockDark: 0x3c4a70, rock: 0x5c7092, rockLight: 0x9db0be,
  },
  sun: { color: 0xffd9a0, strength: 2.7 },
  sky: { above: 0x8fd0e6, below: 0x3d4a72, strength: 1.45 },
  trees: [['elder', 0.42], ['amber', 0.36], ['dusk', 0.22]],
  nearExit: [['silver', 0.6], ['violet', 0.4]],
  treeSize: [0.95, 1.5],
  grass: 1.15,
  flowers: 0.55,
  floor: 'trail',
  slabs: [0xb9c0c4, 0xa3adbb, 0xccccc2],
  slabShade: 0x5f7488,
  roofs: [PALETTE.roof, PALETTE.roofLight],
  lamp: 'mushroom',
  lampLight: 0x7fe3ff,
  motes: [0xffd27a, 0xa6f0e0],
  leaves: [0xf0a83c, 0xffd36a, 0xd98a4a, 0xbfd06a],
};

/** Meia-noite, sempre. */
const court: LookSettings = {
  colors: {
    mistDeep: 0x0c0f30, mistLight: 0x232a66, mistWarm: 0x4b4790,
    horizon: 0x232a6a, skyLow: 0x4c56b8, skyMid: 0x1a1f58, skyTop: 0x080a22, cloud: 0x6d6fd6,
    grassDeep: 0x1c3a4c, grassMid: 0x2c5a5e, grassLight: 0x5a8a7e, grassTip: 0xa4c9b4,
    dirt: 0x5a5470, dirtLight: 0x7c748c, pebble: 0xaea6b8, faded: 0x4c4a7c, fadedLight: 0x7f7cb0,
    rockDark: 0x343668, rock: 0x53558c, rockLight: 0x8b8dbd,
  },
  sun: { color: 0xeae6ff, strength: 2.7 },
  sky: { above: 0x9aa0e0, below: 0x4a3d6a, strength: 1.15 },
  trees: [['silver', 0.55], ['dusk', 0.45]],
  nearExit: [['silver', 0.5], ['violet', 0.5]],
  treeSize: [0.9, 1.35],
  grass: 0.5,
  flowers: 0.35,
  floor: 'court',
  slabs: [0xc9c2c8, 0xb3adbd, 0xdbd3d2],
  slabShade: 0x6c6684,
  roofs: [PALETTE.roof, PALETTE.roofLight],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [PALETTE.gold, 0xb9c4ff],
};

/** A biblioteca onde a noite cheira a papel. */
const sanctuary: LookSettings = {
  colors: {
    mistDeep: 0x1b1740, mistLight: 0x4a4794, mistWarm: 0xb39ae0,
    horizon: 0x332c6e, skyLow: 0x8a78c8, skyMid: 0x37307a, skyTop: 0x141032, cloud: 0xb6a4ea,
    grassDeep: 0x2c4468, grassMid: 0x466a86, grassLight: 0x8aa2a8, grassTip: 0xd6d2c0,
    dirt: 0x6d6484, dirtLight: 0x938aa4, pebble: 0xc6bed0, faded: 0x5a5496, fadedLight: 0x928cc8,
    rockDark: 0x3c3870, rock: 0x625c98, rockLight: 0xa29cc8,
  },
  sun: { color: 0xf6e4ff, strength: 2.8 },
  sky: { above: 0xaaa4f0, below: 0x54447c, strength: 1.4 },
  trees: [['silver', 0.6], ['violet', 0.4]],
  nearExit: [['violet', 0.7], ['silver', 0.3]],
  treeSize: [0.8, 1.2],
  grass: 0.55,
  flowers: 0.5,
  floor: 'street',
  slabs: [0xd6cede, 0xbdb4cc, 0xe8e0e2],
  slabShade: 0x716a96,
  roofs: [0x7a5aa8, 0xb090d8],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [0xf6ead0, 0xb9a6ff],
  leaves: [0xf2e8d2, 0xe2d4ba, 0xd0c6da, 0xfff6e0],
};

/** Uma onda que nunca chegou a cair. */
const harbor: LookSettings = {
  colors: {
    mistDeep: 0x0a2c44, mistLight: 0x2a7d92, mistWarm: 0x9fd8d0,
    horizon: 0x15506a, skyLow: 0x58b0b4, skyMid: 0x1b5272, skyTop: 0x081c34, cloud: 0xb0e2dc,
    grassDeep: 0x1d5566, grassMid: 0x357f7e, grassLight: 0x8ab590, grassTip: 0xd8e2a8,
    dirt: 0x71706f, dirtLight: 0xa8a08a, pebble: 0xc2c4bc, faded: 0x3f6a90, fadedLight: 0x7fb2c8,
    rockDark: 0x26485e, rock: 0x457284, rockLight: 0x95bcbc,
  },
  sun: { color: 0xe6fbf0, strength: 2.75 },
  sky: { above: 0x92e0e6, below: 0x34506e, strength: 1.5 },
  trees: [['sea', 0.7], ['teal', 0.3]],
  nearExit: [['silver', 0.5], ['sea', 0.5]],
  treeSize: [0.75, 1.15],
  grass: 0.7,
  flowers: 0.3,
  floor: 'street',
  slabs: [0xb4beb8, 0x9aa9aa, 0xc8ccba],
  slabShade: 0x54707c,
  roofs: [0x2f7a92, 0x74bccc],
  lamp: 'lamp',
  lampLight: 0xffe0a0,
  motes: [0xc8fff2, 0x8fd8ff],
};

/** O calor de uma fundição que gasta dias em vez de carvão. */
const foundry: LookSettings = {
  colors: {
    mistDeep: 0x38203a, mistLight: 0x8c5060, mistWarm: 0xecb084,
    horizon: 0x4a2440, skyLow: 0xa86460, skyMid: 0x44264e, skyTop: 0x170e24, cloud: 0xc88a78,
    grassDeep: 0x5a4a66, grassMid: 0x866c78, grassLight: 0xb89a88, grassTip: 0xf0d0a4,
    dirt: 0x86687a, dirtLight: 0xb08c88, pebble: 0xc0b0ba, faded: 0x6e568c, fadedLight: 0xa488b8,
    rockDark: 0x4a3860, rock: 0x745c80, rockLight: 0xbca4b0,
  },
  sun: { color: 0xffdcb8, strength: 3.2 },
  sky: { above: 0xd8b4d4, below: 0x6e4a68, strength: 1.65 },
  trees: [['rust', 0.75], ['dusk', 0.25]],
  nearExit: [['violet', 0.5], ['rust', 0.5]],
  treeSize: [0.7, 1.1],
  grass: 0.4,
  flowers: 0.1,
  floor: 'street',
  slabs: [0xa89ca4, 0x8f8494, 0xbcaea8],
  slabShade: 0x5c4c62,
  roofs: [0x96584c, 0xd08a68],
  lamp: 'lamp',
  lampLight: 0xffd08a,
  motes: [0xe8c8a0, 0xb8a0d8],
};

/** Neve que ficou a meio da queda. */
const winter: LookSettings = {
  colors: {
    mistDeep: 0x23406e, mistLight: 0x7aa2cc, mistWarm: 0xe8dcec,
    horizon: 0x4a70a2, skyLow: 0xb8cce8, skyMid: 0x5478ae, skyTop: 0x1e3668, cloud: 0xf4f0fa,
    grassDeep: 0x7494b8, grassMid: 0xa8c0d8, grassLight: 0xdce8f2, grassTip: 0xffffff,
    dirt: 0x8794b4, dirtLight: 0xb8c4d8, pebble: 0xd8e0ec, faded: 0x6a86b8, fadedLight: 0xa8c0e0,
    rockDark: 0x445e90, rock: 0x7690ba, rockLight: 0xdae6f2,
  },
  sun: { color: 0xfff0e0, strength: 2.45 },
  sky: { above: 0xb8d4f8, below: 0x6a78a8, strength: 1.35 },
  trees: [['frost', 0.8], ['rose', 0.2]],
  nearExit: [['rose', 0.6], ['frost', 0.4]],
  treeSize: [0.9, 1.4],
  grass: 0.35,
  flowers: 0.15,
  floor: 'trail',
  slabs: [0xd8e0ea, 0xbcc8da, 0xeaeef4],
  slabShade: 0x8098c0,
  roofs: [0xc4d6ea, 0xffffff],
  lamp: 'lamp',
  lampLight: 0xffd890,
  motes: [0xffffff, 0xcfe4ff],
  leaves: [0xffffff, 0xeaf4ff, 0xd8e8fa, 0xffffff],
};

/** Uma noite de feira que repete sempre a mesma hora. */
const carnival: LookSettings = {
  colors: {
    mistDeep: 0x24124a, mistLight: 0x6a3a96, mistWarm: 0xe6a0b8,
    horizon: 0x4a2478, skyLow: 0xb868b0, skyMid: 0x442070, skyTop: 0x160a30, cloud: 0xf0a8c0,
    grassDeep: 0x2c4a68, grassMid: 0x4a7a78, grassLight: 0xa0a870, grassTip: 0xf0d890,
    dirt: 0x7a5e7c, dirtLight: 0xa88898, pebble: 0xc8b0c0, faded: 0x6a4a9c, fadedLight: 0xa880cc,
    rockDark: 0x442e6e, rock: 0x6e5094, rockLight: 0xb898c8,
  },
  sun: { color: 0xffd8d0, strength: 2.7 },
  sky: { above: 0xc0a0f0, below: 0x603c78, strength: 1.45 },
  trees: [['paper', 0.45], ['violet', 0.3], ['rose', 0.25]],
  nearExit: [['paper', 0.6], ['violet', 0.4]],
  treeSize: [0.8, 1.2],
  grass: 0.7,
  flowers: 1.2,
  floor: 'street',
  slabs: [0xd0bccc, 0xb8a0bc, 0xe4d0cc],
  slabShade: 0x7a5c90,
  roofs: [0x9a4a92, 0xe08ab8],
  lamp: 'lamp',
  lampLight: 0xffd890,
  motes: [0xffe0a0, 0xff9ad8],
  leaves: [0xffd86a, 0xff9ac8, 0x8fd8ff, 0xc8a0ff, 0xffffff],
};

/** O avesso das coisas: tudo existe duas vezes e nenhuma está certa. */
const paradox: LookSettings = {
  colors: {
    mistDeep: 0x16123e, mistLight: 0x5246a8, mistWarm: 0xa088f4,
    horizon: 0x2a1f78, skyLow: 0x6a4ce0, skyMid: 0x241a68, skyTop: 0x06051a, cloud: 0x8a7cf0,
    grassDeep: 0x4a4488, grassMid: 0x6e66b0, grassLight: 0xa49cd8, grassTip: 0xdcd4ff,
    dirt: 0x6c6496, dirtLight: 0x9088bc, pebble: 0xbcb4dc, faded: 0x544a9c, fadedLight: 0x968ae0,
    rockDark: 0x3a3278, rock: 0x6056a4, rockLight: 0xa89ee0,
  },
  sun: { color: 0xf0e8ff, strength: 3 },
  sky: { above: 0xb8b0f8, below: 0x5a4698, strength: 1.5 },
  trees: [['silver', 0.5], ['violet', 0.5]],
  nearExit: [['silver', 1]],
  treeSize: [0.8, 1.3],
  grass: 0.6,
  flowers: 0.5,
  floor: 'court',
  slabs: [0xb0a8d8, 0x968cc4, 0xc8c0e8],
  slabShade: 0x4c4490,
  roofs: [0x5a4cc0, 0xa098f0],
  lamp: 'lamp',
  lampLight: 0x9fd0ff,
  motes: [0x9fd0ff, 0xc8a0ff],
  leaves: [0xb0a0ff, 0x8fd0ff, 0xffffff],
};

/** Evenfall de volta: um fim de dia que desta vez vai mesmo acabar. */
const evening: LookSettings = {
  ...street,
  floor: 'court',
  colors: {
    ...street.colors,
    mistDeep: 0x3a2a6a, mistLight: 0x9a6aa8, mistWarm: 0xffc890,
    horizon: 0x7a4a8c, skyLow: 0xf0a088, skyMid: 0x6a4a9c, skyTop: 0x241c54, cloud: 0xffd0a8,
    grassDeep: 0x2f6a5c, grassMid: 0x559a64, grassLight: 0xb0cc74, grassTip: 0xf4e69a,
  },
  sun: { color: 0xffd8a0, strength: 3 },
  sky: { above: 0xc0b4ff, below: 0x7a5478, strength: 1.5 },
  trees: [['green', 0.6], ['gold', 0.4]],
  nearExit: [['gold', 0.6], ['green', 0.4]],
  flowers: 1.6,
  motes: [PALETTE.gold, 0xffe8c0],
};

const LOOKS: Record<string, LookSettings> = { street, woods, court, sanctuary, harbor, foundry, winter, carnival, paradox, evening };

/** Cada masmorra: três tons de rocha, o que lá brilha e o que lá nasce. */
interface Depth {
  rock: readonly [dark: number, middle: number, light: number];
  floor: readonly [dark: number, middle: number, light: number];
  gem: readonly [low: number, high: number];
  kinds: Cave['kinds'];
  lamp: number;
  /** A luz que desce sabe-se lá de onde, e a que o chão devolve. */
  air: readonly [above: number, below: number];
  wall?: number;
}

const DEPTHS: Record<string, Depth> = {
  /** Terra preta, raízes e cogumelos que dão luz. */
  woods: { rock: [0x2a2740, 0x4a4258, 0x7a6a72], floor: [0x3a3a4e, 0x55505c, 0x7d7068], gem: [0x2f9fc0, 0xb8f4ff], kinds: [['root', 0.4], ['fungus', 0.35], ['spire', 0.25]], lamp: 0x7fe3ff, air: [0x86b4d8, 0x3c3450] },
  /** Uma cripta de pedra violeta. */
  sanctuary: { rock: [0x2a2550, 0x4c4480, 0x8478b0], floor: [0x3c3866, 0x5a5484, 0x8a82ac], gem: [0x7a5ae0, 0xe0d0ff], kinds: [['crystal', 0.55], ['spire', 0.45]], lamp: 0xffd38a, air: [0xa49cf0, 0x40346a] },
  /** Uma gruta de mar, com a água a escorrer das paredes. */
  harbor: { rock: [0x14303e, 0x2a5664, 0x5c9498], floor: [0x1f4252, 0x36646c, 0x6a9690], gem: [0x2ab4b8, 0xc8fff0], kinds: [['spire', 0.6], ['crystal', 0.4]], lamp: 0xffe0a0, air: [0x84dcea, 0x2a405c] },
  /** Rocha queimada, com veios de quartzo. */
  foundry: { rock: [0x2c2036, 0x54405e, 0x8c7088], floor: [0x40304a, 0x64506a, 0x937c8c], gem: [0xb088d8, 0xf6e4ff], kinds: [['spire', 0.65], ['crystal', 0.35]], lamp: 0xffe2b0, air: [0xc8a4d8, 0x503850] },
  /** Gelo por dentro. */
  winter: { rock: [0x2c4a7c, 0x5a86b8, 0xbcdcf2], floor: [0x42598a, 0x6282ac, 0x92aecb], gem: [0x6ac0f0, 0xffffff], kinds: [['crystal', 0.65], ['spire', 0.35]], lamp: 0xffe6b4, air: [0xa8d0ff, 0x4a5c90] },
  /** Por baixo do palco há outro palco. */
  carnival: { rock: [0x2c1a4c, 0x583a7c, 0x9c74b0], floor: [0x40285e, 0x684a80, 0x9c7c9c], gem: [0xd060b8, 0xffd0f0], kinds: [['crystal', 0.45], ['fungus', 0.25], ['spire', 0.3]], lamp: 0xffd890, air: [0xc49cf4, 0x4c2f68] },
  /** Escadas que ninguém acabou de fazer. */
  paradox: { rock: [0x221e4a, 0x48427e, 0x8a84bc], floor: [0x3e3a62, 0x5e5884, 0x9690b2], gem: [0x4aa0ff, 0xd0f0ff], kinds: [['crystal', 0.8], ['spire', 0.2]], lamp: 0xcfe4ff, air: [0xb4b0ee, 0x443c74] },
};

const cache = new Map<string, LookSettings>();
/** O preto de lá de baixo ainda tem um resto da cor da rocha. */
const DARK = 0.16;

/** O mesmo lugar, visto por baixo. */
function depthOf(name: string, above: LookSettings): LookSettings {
  const depth = DEPTHS[name] ?? DEPTHS.woods!;
  const { rock, floor, gem, kinds, lamp, air, wall = 5.4 } = depth;
  const dark = new Color(rock[0]).multiplyScalar(DARK);
  const shade = (amount: number) => dark.clone().multiplyScalar(amount).getHex();
  const { leaves: _, ...rest } = above;
  return {
    ...rest,
    colors: {
      mistDeep: shade(0.8), mistLight: shade(1), mistWarm: shade(1.25), horizon: shade(0.8), skyLow: shade(0.8), skyMid: shade(0.6), skyTop: shade(0.4), cloud: shade(1),
      grassDeep: floor[0], grassMid: floor[1], grassLight: floor[2], grassTip: floor[2],
      dirt: above.colors.dirt, dirtLight: above.colors.dirtLight, pebble: above.colors.pebble, faded: floor[0], fadedLight: floor[1],
      rockDark: rock[0], rock: rock[1], rockLight: rock[2],
    },
    sun: { color: air[0], strength: 1.05 },
    sky: { above: air[0], below: air[1], strength: 0.95 },
    grass: 0, flowers: 0, treeSize: [0.75, 1.35], lampLight: lamp,
    cave: { kinds, tones: { rock: rock[1], rockTop: rock[2], gem: gem[0], gemTop: gem[1] }, wall, lantern: 0xdfe6ff, day: new Color(air[0]).lerp(new Color(0xffffff), 0.3).getHex() },
  };
}

export function lookOf(name: string, below = false, air: Hour = ''): LookSettings {
  const look = LOOKS[name];
  if (!look) throw new Error(`Ambiente desconhecido: "${name}"`);
  if (!below && !air) return look;
  const key = `${name}/${below ? 'below' : air}`;
  let made = cache.get(key);
  if (!made) cache.set(key, (made = below || !air ? depthOf(name, look) : inAir(look, air)));
  return made;
}

const NAMES = Object.keys(street.colors) as (keyof Look)[];
const uniformName = (name: keyof Look) => `u${name[0]!.toUpperCase()}${name.slice(1)}`;

/**
 * As cores do ambiente, partilhadas por todos os materiais do cenário. Mudar de zona muda só
 * estes valores: nenhum shader volta a ser compilado.
 */
export const lookUniforms: Record<string, { value: Color }> = Object.fromEntries(NAMES.map((name) => [uniformName(name), { value: new Color(street.colors[name]) }]));

/** Declaração destas cores para dentro de um shader. Só as que ele usa: não se podem declarar duas vezes. */
export const lookGlsl = (...names: (keyof Look)[]): string => `uniform vec3 ${names.map(uniformName).join(', ')};`;

export function applyLook({ colors }: LookSettings): void {
  for (const name of NAMES) lookUniforms[uniformName(name)]!.value.set(colors[name]);
}
