import type { EnemyDef, Affix, BossDef } from './types';

export const ENEMIES: EnemyDef[] = [
  { id: 'acolito', sprite: 'e_acolito', hp: 14, speed: 58, damage: 8, radius: 10, xp: 1, mass: 1, behavior: 'chase', material: 'flesh', light: 0xff8a3a },
  { id: 'fiel', sprite: 'e_fiel', hp: 60, speed: 38, damage: 14, radius: 13, xp: 4, mass: 4, behavior: 'tank', material: 'flesh' },
  { id: 'morcego', sprite: 'e_morcego', hp: 8, speed: 105, damage: 6, radius: 9, xp: 1, mass: 0.5, behavior: 'sine', material: 'flesh', light: 0xff5a1a },
  { id: 'incensadora', sprite: 'e_incensadora', hp: 22, speed: 48, damage: 10, radius: 10, xp: 3, mass: 1, behavior: 'ranged', material: 'flesh' },
  { id: 'carnical', sprite: 'e_carnical', hp: 30, speed: 50, damage: 12, radius: 11, xp: 2, mass: 1.5, behavior: 'lunge', material: 'flesh' },
  { id: 'rato', sprite: 'e_rato', hp: 4, speed: 92, damage: 4, radius: 7, xp: 0.5, mass: 0.3, behavior: 'swarm', material: 'flesh' },
  { id: 'flagelante', sprite: 'e_flagelante', hp: 45, speed: 52, damage: 14, radius: 12, xp: 4, mass: 2, behavior: 'spin', material: 'flesh' },
  { id: 'sacerdote', sprite: 'e_sacerdote', hp: 40, speed: 40, damage: 12, radius: 11, xp: 5, mass: 1.5, behavior: 'zone', material: 'flesh', light: 0xff6a2a },
  { id: 'gargula', sprite: 'e_gargula', hp: 55, speed: 70, damage: 18, radius: 12, xp: 5, mass: 3, behavior: 'ambush', material: 'stone' },
  { id: 'brutamontes', sprite: 'e_brutamontes', hp: 260, speed: 42, damage: 25, radius: 22, xp: 20, mass: 10, behavior: 'brute', material: 'flesh', light: 0xff7a3a },
];

export const enemyDef = (id: string): EnemyDef => ENEMIES.find((e) => e.id === id)!;

export const AFFIXES: { id: Affix; color: number }[] = [
  { id: 'flamejante', color: 0xff6a2a },
  { id: 'blindado', color: 0xb8b8c8 },
  { id: 'veloz', color: 0xffe94a },
  { id: 'vampirico', color: 0xd0203a },
  { id: 'invocador', color: 0xc48bff },
  { id: 'explosivo', color: 0xff9a3a },
];

export const BOSSES: BossDef[] = [
  {
    id: 'abadessa', sprite: 'b_abadessa', hp: 1800, speed: 46, radius: 26, contact: 18, bullet: 12, idleGap: [1.1, 1.8], floats: true,
    attacks: [
      { kind: 'radial', weight: 4, phase: 0, count: 16, speed: 120, waves: 3, spin: 0.2 },
      { kind: 'summon', weight: 2, phase: 0, enemy: 'acolito', count: 6 },
      { kind: 'spiral', weight: 3, phase: 0, count: 3, speed: 115, duration: 3, spin: 2.4 },
      { kind: 'ringFire', weight: 3, phase: 2, radius: 150 },
      { kind: 'radial', weight: 3, phase: 2, count: 24, speed: 135, waves: 4, spin: 0.13 },
    ],
  },
  {
    id: 'campanario', sprite: 'b_campanario', hp: 3200, speed: 0, radius: 30, contact: 24, bullet: 14, idleGap: [0.9, 1.5],
    attacks: [
      { kind: 'jump', weight: 4, phase: 0, radius: 90, count: 18, speed: 140 },
      { kind: 'spiral', weight: 3, phase: 0, count: 4, speed: 125, duration: 3.5, spin: -2.0 },
      { kind: 'counterBell', weight: 2, phase: 0, radius: 260 },
      { kind: 'summon', weight: 1, phase: 0, enemy: 'morcego', count: 8 },
      { kind: 'jump', weight: 3, phase: 2, radius: 110, count: 26, speed: 150 },
      { kind: 'cross', weight: 3, phase: 2, count: 4, speed: 150, waves: 6, spin: 0.25 },
    ],
  },
  {
    id: 'arauto', sprite: 'b_arauto', hp: 5000, speed: 55, radius: 26, contact: 26, bullet: 16, idleGap: [0.8, 1.3],
    attacks: [
      { kind: 'teleport', weight: 3, phase: 0 },
      { kind: 'cross', weight: 3, phase: 0, count: 4, speed: 150, waves: 5, spin: 0.39 },
      { kind: 'laser', weight: 3, phase: 0, count: 3, duration: 1.6 },
      { kind: 'radial', weight: 2, phase: 0, count: 20, speed: 140, waves: 3, spin: 0.16 },
      { kind: 'summon', weight: 1, phase: 0, enemy: 'flagelante', count: 4 },
      { kind: 'laser', weight: 3, phase: 2, count: 5, duration: 1.8 },
      { kind: 'spiral', weight: 3, phase: 2, count: 5, speed: 135, duration: 4, spin: 2.8 },
    ],
  },
];

export const bossDef = (id: string): BossDef => BOSSES.find((b) => b.id === id)!;
