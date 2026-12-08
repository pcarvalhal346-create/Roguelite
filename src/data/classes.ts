import type { ClassDef } from './types';

export const CLASSES: ClassDef[] = [
  { id: 'sineira', sprite: 'pl_sineira', portrait: 'portrait_sineira', startSkill: 'note', ultIcon: 'ult_sineira', glow: 0x6ef3e6, hp: 100, speed: 125, unlock: 'start' },
  { id: 'coveiro', sprite: 'pl_coveiro', portrait: 'portrait_coveiro', startSkill: 'shovel', ultIcon: 'ult_coveiro', glow: 0xc48bff, hp: 115, speed: 118, unlock: 'floor1' },
  { id: 'penitente', sprite: 'pl_penitente', portrait: 'portrait_penitente', startSkill: 'chain', ultIcon: 'ult_penitente', glow: 0xffb347, hp: 105, speed: 122, unlock: 'floor2' },
];

export const classDef = (id: string): ClassDef => CLASSES.find((c) => c.id === id)!;
