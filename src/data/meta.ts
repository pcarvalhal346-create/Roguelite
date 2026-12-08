import type { MetaUpgradeDef } from './types';

export const META_UPGRADES: MetaUpgradeDef[] = [
  { id: 'vida', icon: 'ps_vida', max: 5, cost: [30, 60, 100, 160, 240], per: 10 },
  { id: 'dano', icon: 'ps_forca', max: 5, cost: [40, 80, 130, 200, 300], per: 0.05 },
  { id: 'dash', icon: 'act_dash', max: 1, cost: [250], per: 1 },
  { id: 'pocao', icon: 'act_potion', max: 2, cost: [120, 260], per: 1 },
  { id: 'rerolagem', icon: 'ps_sorte', max: 3, cost: [60, 120, 200], per: 1 },
  { id: 'ouro', icon: 'ic_gold', max: 3, cost: [40, 90, 150], per: 40 },
  { id: 'velocidade', icon: 'ps_velocidade', max: 3, cost: [50, 110, 180], per: 0.03 },
  { id: 'badalada', icon: 'ps_badalo', max: 3, cost: [80, 160, 260], per: 0.25 },
];

/** Níveis de Penitência (dificuldade extra após a primeira vitória). */
export const PENANCE = [
  { hp: 0, dmg: 0, spawn: 0, extra: '' },
  { hp: 0.15, dmg: 0.05, spawn: 0.05, extra: 'p1' },
  { hp: 0.3, dmg: 0.1, spawn: 0.1, extra: 'p2' },
  { hp: 0.45, dmg: 0.15, spawn: 0.15, extra: 'p3' },
  { hp: 0.6, dmg: 0.2, spawn: 0.2, extra: 'p4' },
  { hp: 0.8, dmg: 0.25, spawn: 0.25, extra: 'p5' },
  { hp: 1.0, dmg: 0.3, spawn: 0.3, extra: 'p6' },
  { hp: 1.2, dmg: 0.4, spawn: 0.35, extra: 'p7' },
  { hp: 1.45, dmg: 0.5, spawn: 0.4, extra: 'p8' },
  { hp: 1.7, dmg: 0.6, spawn: 0.45, extra: 'p9' },
  { hp: 2.0, dmg: 0.75, spawn: 0.5, extra: 'p10' },
];

export const ACHIEVEMENTS = [
  'first_blood', 'abadessa', 'campanario', 'arauto', 'win_sineira', 'win_coveiro', 'win_penitente',
  'kills_1000', 'relics_10', 'penance_5', 'no_potion', 'evolution',
] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number];

export const RUN_EVENTS = ['altar', 'sino_rachado', 'tumulo_selado'] as const;
export type RunEventId = (typeof RUN_EVENTS)[number];
