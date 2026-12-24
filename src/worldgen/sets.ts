import type { ObstacleConfig } from '../config/types.ts';
import { add, scale, type Vec2, vec } from '../core/math.ts';

/** Uma peça de um cenário desenhado à mão: metros para a direita e para o fundo do ecrã, a partir do meio dele. */
interface Prop {
  model: string;
  right: number;
  up: number;
  radius: number;
  height: number;
  /** Comprida: para onde vai a outra ponta. */
  to?: readonly [right: number, up: number];
  /** Quanto roda em relação à câmara, em graus. */
  turn?: number;
}

/** A câmara olha sempre do mesmo lado: o que tem frente fica virado para ela. */
const FRONT = 45;
const RIGHT = scale(vec(1, -1), Math.SQRT1_2);
const UP = scale(vec(-1, -1), Math.SQRT1_2);

/** Cenários pequenos, compostos à mão. O gerador só escolhe onde ficam. */
export const SETS = {
  altar: [{ model: 'cursed', right: 0, up: 0, radius: 0.85, height: 2.6 }],
  camp: [
    { model: 'fire', right: 0, up: 0, radius: 0.55, height: 0.6 },
    { model: 'tent', right: -3.1, up: 2.2, radius: 1.15, height: 1.9, turn: 28 },
    { model: 'tent', right: 2.9, up: 2.6, radius: 1.15, height: 1.9, turn: -26 },
  ],
  caravan: [
    { model: 'cart', right: 0, up: 1.7, radius: 1.05, height: 2.2, to: [1.5, 1.7] },
    { model: 'crates', right: -2.7, up: 1.5, radius: 0.65, height: 1 },
  ],
} satisfies Record<string, readonly Prop[]>;
export type SetName = keyof typeof SETS;

/** Põe um cenário no chão. `mirrored` troca a esquerda pela direita: o mesmo desenho parece outro. */
export function stage(name: SetName, at: Vec2, mirrored: boolean): ObstacleConfig[] {
  const side = mirrored ? -1 : 1;
  const place = (right: number, up: number): Vec2 => {
    const { x, z } = add(at, add(scale(RIGHT, right * side), scale(UP, up)));
    return vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);
  };
  return (SETS[name] as readonly Prop[]).map(({ model, right, up, radius, height, to, turn = 0 }) =>
    ({ model, a: place(right, up), ...(to ? { b: place(...to) } : {}), radius, height, facing: FRONT + turn * side }));
}
