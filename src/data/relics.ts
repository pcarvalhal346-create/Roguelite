import type { RelicDef } from './types';

/** 20 relíquias; os efeitos estão em systems/relics.ts (ganchos) e nas stats. */
export const RELICS: RelicDef[] = [
  { id: 'osso_votivo', icon: 'rl_0', rarity: 'common' },
  { id: 'camafeu_azul', icon: 'rl_1', rarity: 'rare' },
  { id: 'camafeu_laranja', icon: 'rl_2', rarity: 'common' },
  { id: 'cruz_azul', icon: 'rl_3', rarity: 'rare' },
  { id: 'cruz_rubra', icon: 'rl_4', rarity: 'epic' },
  { id: 'cruz_dourada', icon: 'rl_5', rarity: 'common' },
  { id: 'cristal_verde', icon: 'rl_6', rarity: 'common' },
  { id: 'cristal_rubro', icon: 'rl_7', rarity: 'rare' },
  { id: 'cristal_branco', icon: 'rl_8', rarity: 'rare' },
  { id: 'cilindro', icon: 'rl_9', rarity: 'common' },
  { id: 'olho_ciano', icon: 'rl_10', rarity: 'rare' },
  { id: 'olho_verde', icon: 'rl_11', rarity: 'common' },
  { id: 'olho_magenta', icon: 'rl_12', rarity: 'epic' },
  { id: 'face_dourada', icon: 'rl_13', rarity: 'rare' },
  { id: 'face_partida', icon: 'rl_14', rarity: 'epic' },
  { id: 'penta_verde', icon: 'rl_15', rarity: 'rare' },
  { id: 'penta_laranja', icon: 'rl_16', rarity: 'epic' },
  { id: 'anel_ciano', icon: 'rl_17', rarity: 'legendary' },
  { id: 'anel_verde', icon: 'rl_18', rarity: 'common' },
  { id: 'anel_rubro', icon: 'rl_19', rarity: 'legendary' },
];

export const relicDef = (id: string): RelicDef => RELICS.find((r) => r.id === id)!;
