import { Color } from 'three';
import { PALETTE } from '../assets/palette.ts';
import type { TreeKind } from '../assets/plants.ts';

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
  lamp: 'lamp' | 'mushroom';
  lampLight: number;
  motes: readonly [number, number];
  /** Folhas paradas no ar, à espera de que o tempo volte. */
  leaves?: readonly number[];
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
  lamp: 'lamp',
  lampLight: PALETTE.gold,
  motes: [PALETTE.gold, 0xb9c4ff],
};

const LOOKS: Record<string, LookSettings> = { street, woods, court };

export function lookOf(name: string): LookSettings {
  const look = LOOKS[name];
  if (!look) throw new Error(`Ambiente desconhecido: "${name}"`);
  return look;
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
