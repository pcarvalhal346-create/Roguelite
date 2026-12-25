import { Color } from 'three';
import { PALETTE } from '../assets/palette.ts';
import type { CaveKind, CaveTones } from '../assets/cavern.ts';
import type { TreeKind } from '../assets/plants.ts';
import type { Hour } from '../worldgen/recipe.ts';
import type { Earth } from './relief.ts';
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
  /** A terra que há à volta do que se pisa. Sem isto, o sítio paira no vazio. */
  earth?: Earth;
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
  /** Cor dos avisos de golpe, onde a de sempre se perdia no chão. */
  danger?: number;
  /** O que se foi juntando no chão: duas cores, quanto, e se são folhas ou bocados de papel e pedra. */
  litter: readonly [one: number, other: number, amount: number, shape: 'leaf' | 'scrap'];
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
  sun: { color: 0xffdca8, strength: 3.05 },
  sky: { above: 0xa6b8f0, below: 0x544c60, strength: 1.5 },
  trees: [['green', 0.5], ['teal', 0.32], ['gold', 0.18]],
  nearExit: [['violet', 0.7], ['teal', 0.3]],
  treeSize: [0.85, 1.3],
  grass: 1,
  flowers: 1,
  litter: [0xc89a44, 0x8a8a3c, 0.45, 'leaf'],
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
    mistDeep: 0x3c4a86, mistLight: 0x8494c8, mistWarm: 0xc8bede,
    horizon: 0x1c4a63, skyLow: 0x4f9a9c, skyMid: 0x1d4668, skyTop: 0x0b1a33, cloud: 0xe0b988,
    grassDeep: 0x4a6a34, grassMid: 0x6f8f3e, grassLight: 0xa4b450, grassTip: 0xd8dc78,
    dirt: 0x8a6648, dirtLight: 0xb48c62, pebble: 0xc4b49c, faded: 0x57659a, fadedLight: 0x8aa0cc,
    rockDark: 0x4a4a68, rock: 0x7c7680, rockLight: 0xbcae9c,
  },
  earth: { rise: 6.4, low: 0.46, water: { deep: 0x2c5a94, shallow: 0x5a9cb8, foam: 0xe8f2f0 } },
  sun: { color: 0xffe0a4, strength: 3.3 },
  sky: { above: 0x8fd0e6, below: 0x4a4c62, strength: 1.45 },
  trees: [['elder', 0.3], ['green', 0.26], ['amber', 0.24], ['pine', 0.2]],
  nearExit: [['silver', 0.6], ['violet', 0.4]],
  treeSize: [0.95, 1.5],
  grass: 1.15,
  flowers: 0.55,
  litter: [0xd08030, 0xe0b040, 1, 'leaf'],
  floor: 'trail',
  slabs: [0xc6bba6, 0xa8a198, 0xd6cab0],
  slabShade: 0x746c74,
  roofs: [PALETTE.roof, PALETTE.roofLight],
  lamp: 'mushroom',
  lampLight: 0x7fe3ff,
  motes: [0xffd27a, 0xa6f0e0],
  leaves: [0xf0a83c, 0xffd36a, 0xd98a4a, 0xbfd06a],
};

/** O campo à volta de casa, numa tarde de verão: o único sítio onde o tempo anda como deve ser. */
const green: LookSettings = {
  ...woods,
  colors: {
    ...woods.colors,
    mistDeep: 0x4a62a4, mistLight: 0x98a8d8, mistWarm: 0xe0cce4,
    horizon: 0x3c6a94, skyLow: 0xa4c4dc, skyMid: 0x4a78ac, skyTop: 0x1c3468, cloud: 0xfff0dc,
    grassDeep: 0x46783a, grassMid: 0x6ea044, grassLight: 0xa8c456, grassTip: 0xe4e688,
    dirt: 0x9a7650, dirtLight: 0xc8a26e, pebble: 0xd8c8a8,
    rockDark: 0x54527c, rock: 0x8c8494, rockLight: 0xd0c0a8,
  },
  earth: { rise: 7, low: 0.45, water: { deep: 0x2a68a4, shallow: 0x66b0c4, foam: 0xf4fff8 } },
  sun: { color: 0xffe8b8, strength: 3.4 },
  sky: { above: 0xa8d4f4, below: 0x565468, strength: 1.5 },
  trees: [['green', 0.44], ['pine', 0.24], ['gold', 0.2], ['cherry', 0.12]],
  nearExit: [['green', 0.6], ['cherry', 0.4]],
  flowers: 1.5,
  litter: [0xc8b468, 0x9ab058, 0.4, 'leaf'],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  leaves: [0xfff0c8, 0xffd0e0],
};

/** Meia-noite, sempre. */
const court: LookSettings = {
  colors: {
    mistDeep: 0x1c2452, mistLight: 0x4c5a9c, mistWarm: 0x8088c4,
    horizon: 0x232a6a, skyLow: 0x4c56b8, skyMid: 0x1a1f58, skyTop: 0x080a22, cloud: 0x6d6fd6,
    grassDeep: 0x2e4a52, grassMid: 0x4a6c62, grassLight: 0x829472, grassTip: 0xbcc49c,
    dirt: 0x64585c, dirtLight: 0x887a72, pebble: 0xb4aaa0, faded: 0x4c4a7c, fadedLight: 0x7f7cb0,
    rockDark: 0x363c62, rock: 0x626484, rockLight: 0xa4a0aa,
  },
  earth: { rise: 6.8, low: 0.44, water: { deep: 0x1c2f66, shallow: 0x3e5c94, foam: 0xc4d0ec } },
  sun: { color: 0xf4ead8, strength: 2.8 },
  sky: { above: 0x9aa0e0, below: 0x403e62, strength: 1.15 },
  trees: [['silver', 0.45], ['pine', 0.35], ['dusk', 0.2]],
  nearExit: [['silver', 0.5], ['violet', 0.5]],
  treeSize: [0.9, 1.35],
  grass: 0.5,
  flowers: 0.35,
  litter: [0x9aa0a8, 0x6c7a70, 0.35, 'leaf'],
  floor: 'court',
  slabs: [0xcdc4b4, 0xb2aaa6, 0xded4c2],
  slabShade: 0x6a667c,
  roofs: [PALETTE.roof, PALETTE.roofLight],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [PALETTE.gold, 0xb9c4ff],
};

/** A biblioteca onde a noite cheira a papel. */
const sanctuary: LookSettings = {
  colors: {
    mistDeep: 0x3c3a84, mistLight: 0x8a84cc, mistWarm: 0xc4b8ec,
    horizon: 0x332c6e, skyLow: 0x8a78c8, skyMid: 0x37307a, skyTop: 0x141032, cloud: 0xb6a4ea,
    grassDeep: 0x3a6e66, grassMid: 0x5f9880, grassLight: 0x98c08c, grassTip: 0xe0ecb4,
    dirt: 0x86706e, dirtLight: 0xb09a8c, pebble: 0xd0c4b4, faded: 0x5a5496, fadedLight: 0x928cc8,
    rockDark: 0x44527c, rock: 0x6c84a4, rockLight: 0xb0c4cc,
  },
  earth: { rise: 8, low: 0.42, water: { deep: 0x3458a0, shallow: 0x6fa8c8, foam: 0xf0f4ff } },
  sun: { color: 0xffecc8, strength: 3.1 },
  sky: { above: 0xaaa4f0, below: 0x524a6c, strength: 1.4 },
  trees: [['pine', 0.42], ['silver', 0.34], ['violet', 0.24]],
  nearExit: [['violet', 0.7], ['silver', 0.3]],
  treeSize: [0.8, 1.2],
  grass: 0.55,
  flowers: 0.5,
  litter: [0xf2e8d2, 0xd8c8ac, 0.7, 'scrap'],
  floor: 'street',
  slabs: [0xe2d8c4, 0xc6baae, 0xf0e6d0],
  slabShade: 0x7a7084,
  roofs: [0x7a5aa8, 0xb090d8],
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [0xf6ead0, 0xb9a6ff],
  leaves: [0xf2e8d2, 0xe2d4ba, 0xd0c6da, 0xfff6e0],
};

/** Uma onda que nunca chegou a cair. */
const harbor: LookSettings = {
  colors: {
    mistDeep: 0x1c5478, mistLight: 0x64a8c0, mistWarm: 0xb8dcdc,
    horizon: 0x15506a, skyLow: 0x58b0b4, skyMid: 0x1b5272, skyTop: 0x081c34, cloud: 0xb0e2dc,
    grassDeep: 0x2f7052, grassMid: 0x55965a, grassLight: 0x9cbc68, grassTip: 0xe0e490,
    dirt: 0xa08a66, dirtLight: 0xd6be8c, pebble: 0xe4d8b8, faded: 0x3f6a90, fadedLight: 0x7fb2c8,
    rockDark: 0x3a5a72, rock: 0x748c94, rockLight: 0xc4c8b4,
  },
  earth: { rise: 5.4, low: 0.6, water: { deep: 0x146e9c, shallow: 0x4cc0c0, foam: 0xf4fff8 } },
  sun: { color: 0xfff0c8, strength: 3.3 },
  sky: { above: 0x92e0e6, below: 0x3e5064, strength: 1.5 },
  trees: [['palm', 0.46], ['green', 0.3], ['sea', 0.24]],
  nearExit: [['silver', 0.5], ['sea', 0.5]],
  treeSize: [0.75, 1.15],
  grass: 0.7,
  flowers: 0.3,
  litter: [0xe4dcc4, 0xb8b8a0, 0.35, 'scrap'],
  floor: 'street',
  slabs: [0xc2baa4, 0xa2a498, 0xd4cab0],
  slabShade: 0x5c6a70,
  roofs: [0x2f7a92, 0x74bccc],
  lamp: 'lamp',
  lampLight: 0xffe0a0,
  motes: [0xc8fff2, 0x8fd8ff],
};

/** O calor de uma fundição que gasta dias em vez de carvão. */
const foundry: LookSettings = {
  colors: {
    mistDeep: 0x583a70, mistLight: 0xb07ca4, mistWarm: 0xf0bca4,
    horizon: 0x4a2440, skyLow: 0xa86460, skyMid: 0x44264e, skyTop: 0x170e24, cloud: 0xc88a78,
    grassDeep: 0xa47c50, grassMid: 0xcba56c, grassLight: 0xe4c994, grassTip: 0xfaecb8,
    dirt: 0x9a6a50, dirtLight: 0xc29472, pebble: 0xd8b08c, faded: 0x7a5a94, fadedLight: 0xae90bc,
    rockDark: 0x6a3e4c, rock: 0xa4644e, rockLight: 0xe0a478,
  },
  earth: { rise: 7.6, low: 0.36, water: { deep: 0x3c6a94, shallow: 0x74aaa8, foam: 0xf6ecd8 } },
  sun: { color: 0xffecd0, strength: 3.1 },
  sky: { above: 0xd8b4d4, below: 0x5e4c5c, strength: 1.65 },
  trees: [['acacia', 0.62], ['rust', 0.24], ['palm', 0.14]],
  nearExit: [['violet', 0.5], ['rust', 0.5]],
  treeSize: [0.7, 1.1],
  grass: 0.4,
  flowers: 0.1,
  litter: [0x8a5038, 0xb88a5a, 0.55, 'scrap'],
  floor: 'street',
  slabs: [0xaa9e92, 0x8c8482, 0xbeb09e],
  slabShade: 0x5a4e58,
  roofs: [0x96584c, 0xd08a68],
  lamp: 'lamp',
  lampLight: 0xffd08a,
  motes: [0xe8c8a0, 0xb8a0d8],
  // Em chão dourado o perigo passa a carmim: laranja sobre ocre não se lia.
  danger: 0xe01038,
};

/** Neve que ficou a meio da queda. */
const winter: LookSettings = {
  colors: {
    mistDeep: 0x46569c, mistLight: 0x98a4dc, mistWarm: 0xdcd8f2,
    horizon: 0x4a70a2, skyLow: 0xb8cce8, skyMid: 0x5478ae, skyTop: 0x1e3668, cloud: 0xf4f0fa,
    grassDeep: 0x9cb0dc, grassMid: 0xccd8ee, grassLight: 0xf6f8fc, grassTip: 0xffffff,
    dirt: 0x8a7c86, dirtLight: 0xb4a69c, pebble: 0xd0ccc4, faded: 0x6a86b8, fadedLight: 0xa8c0e0,
    rockDark: 0x46568a, rock: 0x7486ac, rockLight: 0xd0dcec,
  },
  earth: { rise: 7.6, low: 0.44, water: { deep: 0x5a84c4, shallow: 0xa4cae8, foam: 0xffffff, still: true } },
  sun: { color: 0xffeedc, strength: 2.75 },
  sky: { above: 0xb8d4f8, below: 0x6a78a8, strength: 1.35 },
  trees: [['snowpine', 0.68], ['frost', 0.24], ['rose', 0.08]],
  nearExit: [['rose', 0.6], ['frost', 0.4]],
  treeSize: [0.9, 1.4],
  grass: 0.35,
  flowers: 0.15,
  litter: [0xb8865a, 0x9a7a68, 0.16, 'leaf'],
  floor: 'trail',
  slabs: [0xccc8c0, 0xaeb2b8, 0xe0dcd2],
  slabShade: 0x788098,
  roofs: [0xc4d6ea, 0xffffff],
  lamp: 'lamp',
  lampLight: 0xffd890,
  motes: [0xffffff, 0xcfe4ff],
  leaves: [0xffffff, 0xeaf4ff, 0xd8e8fa, 0xffffff],
};

/** Uma noite de feira que repete sempre a mesma hora. */
const carnival: LookSettings = {
  colors: {
    mistDeep: 0x3a2478, mistLight: 0x8a60c0, mistWarm: 0xe0a4dc,
    horizon: 0x4a2478, skyLow: 0xb868b0, skyMid: 0x442070, skyTop: 0x160a30, cloud: 0xf0a8c0,
    grassDeep: 0x5a4490, grassMid: 0x8464ae, grassLight: 0xc094c4, grassTip: 0xffd4e4,
    dirt: 0x8a6478, dirtLight: 0xbc969a, pebble: 0xc8b4a4, faded: 0x6a4a9c, fadedLight: 0xa880cc,
    rockDark: 0x40306c, rock: 0x6e5890, rockLight: 0xb89cc0,
  },
  earth: { rise: 6.6, low: 0.46, water: { deep: 0x3a2c92, shallow: 0x7a68d0, foam: 0xffe0f8 } },
  sun: { color: 0xffdcd8, strength: 3.0 },
  sky: { above: 0xc0a0f0, below: 0x54406a, strength: 1.45 },
  trees: [['cherry', 0.5], ['violet', 0.32], ['paper', 0.18]],
  nearExit: [['paper', 0.6], ['violet', 0.4]],
  treeSize: [0.8, 1.2],
  grass: 0.7,
  flowers: 1.2,
  litter: [0xf0c860, 0xd878a8, 0.75, 'scrap'],
  floor: 'street',
  slabs: [0xd8c4ac, 0xbaa698, 0xe8d8bc],
  slabShade: 0x74607c,
  roofs: [0x9a4a92, 0xe08ab8],
  lamp: 'lamp',
  lampLight: 0xffd890,
  motes: [0xffe0a0, 0xff9ad8],
  leaves: [0xffd86a, 0xff9ac8, 0x8fd8ff, 0xc8a0ff, 0xffffff],
};

/** O avesso das coisas: tudo existe duas vezes e nenhuma está certa. */
const paradox: LookSettings = {
  colors: {
    mistDeep: 0x16123e, mistLight: 0x4a46a6, mistWarm: 0x8c84ec,
    horizon: 0x2a1f78, skyLow: 0x6a4ce0, skyMid: 0x241a68, skyTop: 0x06051a, cloud: 0x8a7cf0,
    grassDeep: 0x54527a, grassMid: 0x847e94, grassLight: 0xbcb4b0, grassTip: 0xf0e8dc,
    dirt: 0x6a6074, dirtLight: 0x968a94, pebble: 0xc8c0c8, faded: 0x544a9c, fadedLight: 0x968ae0,
    rockDark: 0x38346a, rock: 0x686088, rockLight: 0xbcb2ba,
  },
  sun: { color: 0xfff0dc, strength: 3 },
  sky: { above: 0xb8b0f8, below: 0x504680, strength: 1.5 },
  trees: [['silver', 0.5], ['violet', 0.5]],
  nearExit: [['silver', 1]],
  treeSize: [0.8, 1.3],
  grass: 0.6,
  flowers: 0.5,
  litter: [0xe4dcf0, 0xa8a0e0, 0.4, 'scrap'],
  floor: 'court',
  slabs: [0xd8d0c8, 0xb6aeb8, 0xece4d8],
  slabShade: 0x5c5480,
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
    mistDeep: 0x54488c, mistLight: 0x9c8cc8, mistWarm: 0xf4c8b8,
    horizon: 0x7a4a8c, skyLow: 0xf0a088, skyMid: 0x6a4a9c, skyTop: 0x241c54, cloud: 0xffd0a8,
    grassDeep: 0x4c7040, grassMid: 0x76964a, grassLight: 0xb0be5c, grassTip: 0xecde88,
    dirt: 0x8c6a50,
    dirtLight: 0xba946c,
    pebble: 0xd0bea4,
    rockDark: 0x504c74,
    rock: 0x867e8c,
    rockLight: 0xc8b8a4,
  },
  earth: { rise: 5.8, low: 0.46, water: { deep: 0x34609c, shallow: 0x74a4bc, foam: 0xfff0e0 } },
  sun: { color: 0xffd8a0, strength: 3.3 },
  sky: { above: 0xc0b4ff, below: 0x6c5466, strength: 1.5 },
  trees: [['green', 0.42], ['gold', 0.34], ['cherry', 0.24]],
  nearExit: [['gold', 0.6], ['green', 0.4]],
  flowers: 1.6,
  motes: [PALETTE.gold, 0xffe8c0],
};

const LOOKS: Record<string, LookSettings> = { street, woods, green, court, sanctuary, harbor, foundry, winter, carnival, paradox, evening };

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
    litter: [floor[2], rock[2], 0.3, 'scrap'], grass: 0, flowers: 0, treeSize: [0.75, 1.35], lampLight: lamp,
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
