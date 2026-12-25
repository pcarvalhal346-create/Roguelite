import type { Capsule, GatherConfig } from '../config/types.ts';
import data from '../data/harvest.json' with { type: 'json' };
import type { Grazer } from '../entities/grazer.ts';

/** Os quatro ofícios de quem recolhe. Cada um tem a sua ferramenta, e aprende-se a fazer. */
export type Trade = keyof typeof data.trades;
/** De onde vem a matéria: do chão, de uma árvore, ou de um bicho. */
export type Source = keyof typeof data.sources;

export const TRADES = data.trades as Record<Trade, { name: string; doing: string; tool: string }>;
export const SOURCES = data.sources as Record<Source, { name: string; kind: string; trade: Trade; swings: number }>;
export const SWING = data.swing;
/** O que Lucius diz da primeira vez, e os nomes que ela lhes deu, depois de se lembrar dela. */
export const FIRST = data.first as Record<Trade, string>;
export const NAMED: readonly string[] = data.named;
const { level: LEVEL } = data;
export const MOST = LEVEL.most;

/** Quantos trabalhos feitos pede cada nível: 3, 9, 18, 30… */
export const workFor = (level: number): number => (LEVEL.step * level * (level + 1)) / 2;
export function levelOf(done = 0): number {
  let level = 0;
  while (level < MOST && done >= workFor(level + 1)) level++;
  return level;
}
/** Quanto mais depressa trabalha, e a sorte de trazer o dobro. */
export const paceOf = (level: number): number => 1 + level * LEVEL.pace;
export const bountyOf = (level: number): number => level * LEVEL.luck;

export interface GatherNode {
  config: GatherConfig;
  source: Source;
  progress: number;
  /** O que lá está enquanto não se recolhe. */
  body: Capsule;
  /** Quando é um bicho: tosquia-se, e fica a pastar. */
  grazer: Grazer | null;
}

const USUAL: Record<string, Source> = { metal: 'vein', cloth: 'bloom', glass: 'shard' };

/** Um mapa só diz a matéria; a céu aberto, metade do vidro cresce em árvores. Sai sempre igual no mesmo sítio. */
export const sourceAt = ({ kind, from, at }: GatherConfig, roofed: boolean): Source =>
  from ?? (kind === 'glass' && !roofed && Math.abs(Math.round(at.x * 7 + at.z * 13)) % 2 === 0 ? 'tree' : USUAL[kind]!);

/** Um passo atrás: o golpe a meio perde-se, os que já deu ficam dados. */
export const settled = ({ progress, source }: GatherNode): number => {
  const { swings } = SOURCES[source];
  return Math.floor(progress * swings + 1e-6) / swings;
};

/** O que fica entre o fim de um golpe e o seguinte, de 0 a 1. */
export const strokeAt = ({ progress, source }: GatherNode): number => (progress * SOURCES[source].swings) % 1;

