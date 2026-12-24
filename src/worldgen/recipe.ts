import type { OmenConfig, SkillId, ZoneConfig } from '../config/types.ts';

/** O que se decide sobre uma zona. O resto — onde ficam as salas, quem está em cada uma — sai da semente. */
export interface Recipe {
  id: string;
  chapter: string;
  name: string;
  objective: string;
  look: string;
  level: number;
  seed: number;
  skills: SkillId[];
  story: ZoneConfig['story'];
  /** Salas de combate no caminho, e salas laterais. */
  rooms: number;
  sides?: number;
  /** Quem lá está e em que proporção. */
  foes: Record<string, number>;
  /** Quanto pesa cada sala, em guardas. */
  weight?: number;
  /** De quantas vagas é cada sala, em média. */
  waves?: number;
  maxAttackers?: number;
  /** Sinos por tocar: cada um chama gente. */
  bells?: number;
  /** Parte das salas que são emboscadas. */
  ambush?: number;
  elites?: number;
  /** Passagens que só se fazem com o Time Shift. */
  gaps?: number;
  omen?: OmenConfig;
  /** Quem espera no fim, e quem se levanta com ele a meio. */
  boss?: string;
  summons?: string[];
  turnStory?: string;
  /** Um chefe de sala com nome próprio, na última. */
  champion?: readonly [type: string, name: string];
  /** Quantas vagas tem a última sala, quando é ela que se tem de aguentar. */
  siege?: number;
  birds?: string[];
  /** Coisas que alguém pediu, pela ordem em que se encontram: [nome, o que se vê]. */
  keepsakes?: readonly (readonly [name: string, text: string])[];
  /** Uma corrida: quanto tempo há a mais do que é preciso a andar sem parar. */
  rush?: number;
  /** Um passeio, e com quem. Não há ninguém contra quem lutar. */
  company?: string;
}

/** O que cada ambiente põe nas salas e à volta delas. */
export interface Dressing {
  obstacles: readonly (readonly [model: string, radius: number, height: number, length?: number])[];
  ruins: readonly string[];
  /** Quanta mata, de 0 a 1. */
  groves: number;
  lampEvery: number;
}

export const DRESSING: Record<string, Dressing> = {
  street: { obstacles: [['pillar', 0.85, 2.4], ['wall', 0.45, 1.1, 3]], ruins: ['house', 'arch', 'chimney', 'steps'], groves: 0.7, lampEvery: 9 },
  woods: { obstacles: [['stump', 0.9, 1], ['menhir', 0.8, 2.8], ['root', 0.45, 1, 3]], ruins: ['bell', 'arch', 'hand', 'steps', 'house', 'chimney'], groves: 1, lampEvery: 8 },
  court: { obstacles: [['pillar', 0.85, 3], ['tomb', 0.6, 1, 1.8]], ruins: ['bell', 'hand', 'arch', 'chimney', 'steps'], groves: 0.6, lampEvery: 8 },
  sanctuary: { obstacles: [['shelf', 0.5, 2.6, 3], ['pillar', 0.8, 3.2], ['books', 0.8, 1.1]], ruins: ['arch', 'steps', 'hand', 'books'], groves: 0.35, lampEvery: 7 },
  harbor: { obstacles: [['crates', 0.9, 1.5], ['bollard', 0.5, 1.2], ['boat', 0.75, 1.1, 3.2]], ruins: ['boat', 'house', 'steps', 'arch'], groves: 0.3, lampEvery: 8 },
  foundry: { obstacles: [['anvil', 0.8, 1.3], ['crucible', 0.95, 1.9], ['pipe', 0.45, 1, 3.4]], ruins: ['chimney', 'bell', 'gear', 'house'], groves: 0.2, lampEvery: 8 },
  winter: { obstacles: [['hedge', 0.6, 1.3, 3], ['stump', 0.9, 1], ['urn', 0.65, 1.5]], ruins: ['arch', 'hand', 'house', 'steps'], groves: 0.85, lampEvery: 9 },
  carnival: { obstacles: [['booth', 1, 2.4], ['drum', 0.8, 1.2], ['wall', 0.45, 1.1, 2.6]], ruins: ['tent', 'gear', 'house', 'arch'], groves: 0.35, lampEvery: 6 },
  paradox: { obstacles: [['shard', 0.8, 2.8], ['pillar', 0.8, 2.2], ['shard', 1.1, 3.6]], ruins: ['house', 'bell', 'arch', 'hand', 'chimney', 'steps'], groves: 0.25, lampEvery: 9 },
  evening: { obstacles: [['wall', 0.45, 1.1, 3], ['crates', 0.8, 1.3], ['pillar', 0.85, 2.6]], ruins: ['house', 'arch', 'chimney', 'house'], groves: 0.6, lampEvery: 6 },
};
