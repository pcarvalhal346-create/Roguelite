import { Color } from 'three';
import type { TreeKind } from '../assets/plants.ts';
import type { Look, LookSettings } from './looks.ts';
import type { Hour } from '../worldgen/recipe.ts';

/** Que hora é e que tempo faz: o que muda num ambiente para dois mapas seguidos não parecerem o mesmo. */
interface Air {
  /** Névoa e céu puxados para uma cor, com esta força. */
  mist: readonly [color: number, amount: number];
  /** O mesmo para o chão e a rocha, e quanto clareiam. */
  ground: readonly [color: number, amount: number, light: number];
  sun: readonly [color: number, strength: number];
  sky: readonly [color: number, amount: number, strength: number];
  /** Que árvore aparece no meio das outras. */
  tree: TreeKind;
  grass?: number;
  flowers?: number;
  /** Gotas paradas a meio da queda. */
  rain?: true;
}

const AIRS: Record<Exclude<Hour, ''>, Air> = {
  dawn: { mist: [0xb8b4d4, 0.3], ground: [0xe8c8a8, 0.08, 1.06], sun: [0xffd8b4, 0.98], sky: [0xd4d0f4, 0.45, 1.06], tree: 'rose', flowers: 1.5 },
  dusk: { mist: [0x2c2a68, 0.5], ground: [0x5c4c88, 0.17, 0.86], sun: [0xffbe90, 1.1], sky: [0x98a0ec, 0.45, 0.84], tree: 'violet' },
  night: { mist: [0x0a1434, 0.62], ground: [0x24447c, 0.3, 0.8], sun: [0xbdd2ff, 0.84], sky: [0x7f98ff, 0.55, 0.72], tree: 'silver', flowers: 0.6 },
  fog: { mist: [0xaab6ca, 0.5], ground: [0xb8bcc0, 0.2, 1], sun: [0xe9edf6, 0.62], sky: [0xd4dcf0, 0.55, 1.28], tree: 'silver', grass: 0.8, flowers: 0.5 },
  rain: { mist: [0x3a5670, 0.52], ground: [0x3c5c78, 0.18, 0.9], sun: [0xcfe2f4, 0.68], sky: [0x98c0dc, 0.5, 1.12], tree: 'teal', flowers: 0.7, rain: true },
  bloom: { mist: [0x7cb8b4, 0.2], ground: [0x9cbc60, 0.18, 1.1], sun: [0xfff2c8, 1.08], sky: [0xc8f0ff, 0.3, 1.05], tree: 'green', grass: 1.2, flowers: 2.8 },
};

const SKYWARD = new Set<keyof Look>(['mistDeep', 'mistLight', 'mistWarm', 'horizon', 'skyLow', 'skyMid', 'skyTop', 'cloud']);
/** O que perto da Fratura perdeu a cor já não muda com as horas. */
const KEPT = new Set<keyof Look>(['faded', 'fadedLight']);

const toward = (from: number, to: number, amount: number, light = 1): number => new Color(from).lerp(new Color(to), amount).multiplyScalar(light).getHex();

export function inAir(look: LookSettings, hour: Exclude<Hour, ''>): LookSettings {
  const { mist, ground, sun, sky, tree, grass = 1, flowers = 1, rain } = AIRS[hour];
  const colors = Object.fromEntries((Object.entries(look.colors) as [keyof Look, number][]).map(([key, color]) => {
    if (KEPT.has(key)) return [key, color];
    if (SKYWARD.has(key)) {
      // O fundo fica sempre mais escuro do que o chão: é contra ele que se lê a borda.
      const deep = key === 'mistDeep' || key === 'skyTop' || key === 'horizon' ? 0.55 : 1;
      return [key, toward(color, mist[0], mist[1] * deep)];
    }
    return [key, toward(color, ground[0], ground[1], ground[2])];
  })) as unknown as Look;
  return {
    ...look,
    colors,
    sun: { color: toward(look.sun.color, sun[0], 0.7), strength: look.sun.strength * sun[1] },
    sky: { above: toward(look.sky.above, sky[0], sky[1]), below: toward(look.sky.below, mist[0], 0.3), strength: look.sky.strength * sky[2] },
    trees: [...look.trees.map(([kind, share]) => [kind, share * 0.7] as const), [tree, 0.3]],
    grass: look.grass * grass,
    flowers: Math.min(2, look.flowers * flowers),
    ...(rain ? { rain } : {}),
  };
}
