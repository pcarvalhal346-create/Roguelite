import type { FloorDef } from './types';
import { COLORS } from '../config';

export const FLOORS: FloorDef[] = [
  {
    id: 1, tiles: 'tiles_f1', pillar: 'p_pillar_f1', music: 'mus_f1', ambient: COLORS.ambient, hpMul: 1, dmgMul: 1,
    spawnRate: 1.5, eliteChance: 0.025, boss: 'abadessa', liquid: 'water',
    table: [
      { enemy: 'acolito', weight: 10, from: 0 },
      { enemy: 'rato', weight: 5, from: 5, group: 6 },
      { enemy: 'morcego', weight: 5, from: 12 },
      { enemy: 'carnical', weight: 4, from: 18 },
      { enemy: 'incensadora', weight: 2, from: 28 },
      { enemy: 'fiel', weight: 2, from: 38 },
    ],
  },
  {
    id: 2, tiles: 'tiles_f2', pillar: 'p_pillar_f2', music: 'mus_f2', ambient: 0x4c3a40, hpMul: 1.9, dmgMul: 1.35,
    spawnRate: 2.0, eliteChance: 0.04, boss: 'campanario', liquid: 'lava',
    table: [
      { enemy: 'acolito', weight: 7, from: 0 },
      { enemy: 'morcego', weight: 6, from: 0 },
      { enemy: 'incensadora', weight: 4, from: 8 },
      { enemy: 'fiel', weight: 4, from: 10 },
      { enemy: 'flagelante', weight: 4, from: 14 },
      { enemy: 'sacerdote', weight: 3, from: 20 },
      { enemy: 'rato', weight: 3, from: 0, group: 8 },
      { enemy: 'carnical', weight: 3, from: 5 },
      { enemy: 'gargula', weight: 2, from: 25 },
      { enemy: 'brutamontes', weight: 0.6, from: 40 },
    ],
  },
  {
    id: 3, tiles: 'tiles_f3', pillar: 'p_pillar_f3', music: 'mus_f3', ambient: 0x3c3650, hpMul: 3.1, dmgMul: 1.75,
    spawnRate: 2.5, eliteChance: 0.06, boss: 'arauto', liquid: 'void',
    table: [
      { enemy: 'acolito', weight: 4, from: 0 },
      { enemy: 'morcego', weight: 5, from: 0 },
      { enemy: 'incensadora', weight: 5, from: 0 },
      { enemy: 'fiel', weight: 5, from: 5 },
      { enemy: 'flagelante', weight: 5, from: 8 },
      { enemy: 'sacerdote', weight: 4, from: 10 },
      { enemy: 'carnical', weight: 4, from: 0 },
      { enemy: 'gargula', weight: 3, from: 12 },
      { enemy: 'rato', weight: 2, from: 0, group: 10 },
      { enemy: 'brutamontes', weight: 1.2, from: 25 },
    ],
  },
];

export const floorDef = (id: number): FloorDef => FLOORS[Math.max(0, Math.min(2, id - 1))];
