import type { SkillDef, SkillLevel, PassiveDef, EvolutionDef } from './types';

const L = (damage: number, cooldown: number, count: number, area: number, duration: number, pierce: number, speed: number): SkillLevel =>
  ({ damage, cooldown, count, area, duration, pierce, speed });

export const SKILLS: SkillDef[] = [
  { id: 'lance', icon: 'sk_lance', sfx: 'sk_lance', levels: [
    L(12, 1.2, 1, 1, 0, 1, 360), L(15, 1.1, 1, 1, 0, 2, 380), L(18, 1.0, 2, 1, 0, 2, 400), L(22, 0.95, 2, 1.1, 0, 3, 420), L(28, 0.85, 3, 1.15, 0, 4, 440)] },
  { id: 'scythe', icon: 'sk_scythe', sfx: 'sk_scythe', levels: [
    L(8, 0, 2, 1, 0, 99, 3.2), L(10, 0, 2, 1.1, 0, 99, 3.4), L(12, 0, 3, 1.15, 0, 99, 3.6), L(14, 0, 3, 1.25, 0, 99, 3.8), L(18, 0, 4, 1.35, 0, 99, 4.2)] },
  { id: 'note', icon: 'sk_note', sfx: 'sk_note', levels: [
    L(10, 1.5, 1, 1, 1.6, 99, 210), L(13, 1.4, 1, 1.1, 1.7, 99, 220), L(16, 1.3, 2, 1.15, 1.8, 99, 230), L(19, 1.2, 2, 1.25, 1.9, 99, 240), L(24, 1.1, 3, 1.35, 2.0, 99, 250)] },
  { id: 'shovel', icon: 'sk_shovel', sfx: 'sk_shovel', levels: [
    L(18, 1.4, 1, 1, 0, 99, 0), L(23, 1.3, 1, 1.1, 0, 99, 0), L(28, 1.2, 1, 1.2, 0, 99, 0), L(34, 1.1, 2, 1.3, 0, 99, 0), L(42, 1.0, 2, 1.45, 0, 99, 0)] },
  { id: 'chain', icon: 'sk_chain', sfx: 'sk_chain', levels: [
    L(14, 2.0, 1, 1, 0.5, 99, 0), L(17, 1.9, 1, 1.1, 0.6, 99, 0), L(21, 1.8, 2, 1.15, 0.7, 99, 0), L(25, 1.7, 2, 1.25, 0.8, 99, 0), L(31, 1.5, 3, 1.35, 1.0, 99, 0)] },
  { id: 'spikes', icon: 'sk_spikes', sfx: 'sk_spikes', levels: [
    L(6, 2.6, 2, 1, 1.4, 99, 0), L(8, 2.5, 2, 1.1, 1.5, 99, 0), L(10, 2.4, 3, 1.15, 1.6, 99, 0), L(12, 2.3, 3, 1.25, 1.8, 99, 0), L(15, 2.1, 4, 1.35, 2.0, 99, 0)] },
  { id: 'coldflame', icon: 'sk_coldflame', sfx: 'sk_coldflame', levels: [
    L(4, 3.0, 1, 1, 3.0, 99, 0), L(5, 2.9, 1, 1.1, 3.3, 99, 0), L(6, 2.8, 2, 1.15, 3.6, 99, 0), L(8, 2.6, 2, 1.25, 4.0, 99, 0), L(10, 2.4, 3, 1.35, 4.5, 99, 0)] },
  { id: 'legion', icon: 'sk_legion', sfx: 'sk_legion', levels: [
    L(10, 9, 2, 1, 15, 99, 0), L(12, 8.5, 2, 1, 16, 99, 0), L(14, 8, 3, 1, 17, 99, 0), L(17, 7.5, 3, 1, 18, 99, 0), L(21, 7, 4, 1, 20, 99, 0)] },
  { id: 'wax', icon: 'sk_wax', sfx: 'sk_wax', levels: [
    L(25, 2.2, 2, 1, 0.7, 99, 0), L(30, 2.1, 2, 1.1, 0.7, 99, 0), L(36, 2.0, 3, 1.15, 0.65, 99, 0), L(42, 1.9, 3, 1.25, 0.6, 99, 0), L(52, 1.7, 4, 1.35, 0.55, 99, 0)] },
  { id: 'lightning', icon: 'sk_lightning', sfx: 'sk_lightning', levels: [
    L(15, 1.9, 3, 1, 0, 99, 0), L(18, 1.8, 3, 1.1, 0, 99, 0), L(22, 1.7, 4, 1.15, 0, 99, 0), L(26, 1.6, 4, 1.25, 0, 99, 0), L(32, 1.4, 5, 1.35, 0, 99, 0)] },
  { id: 'skulls', icon: 'sk_skulls', sfx: 'sk_skulls', levels: [
    L(9, 1.8, 3, 1, 3, 1, 170), L(11, 1.7, 3, 1, 3, 1, 180), L(13, 1.6, 4, 1.1, 3.2, 1, 190), L(16, 1.5, 4, 1.15, 3.4, 2, 200), L(20, 1.4, 5, 1.2, 3.6, 2, 210)] },
  { id: 'incense', icon: 'sk_incense', sfx: 'sk_incense', levels: [
    L(5, 0.5, 1, 1, 0, 99, 0), L(6, 0.5, 1, 1.12, 0, 99, 0), L(7, 0.45, 1, 1.24, 0, 99, 0), L(9, 0.45, 1, 1.36, 0, 99, 0), L(11, 0.4, 1, 1.5, 0, 99, 0)] },
];

export const PASSIVES: PassiveDef[] = [
  { id: 'forca', icon: 'ps_forca', max: 5, per: 0.1 },
  { id: 'pressa', icon: 'ps_pressa', max: 5, per: 0.08 },
  { id: 'alcance', icon: 'ps_alcance', max: 5, per: 0.15 },
  { id: 'quantidade', icon: 'ps_quantidade', max: 2, per: 1 },
  { id: 'duracao', icon: 'ps_duracao', max: 5, per: 0.12 },
  { id: 'velocidade', icon: 'ps_velocidade', max: 5, per: 0.08 },
  { id: 'vida', icon: 'ps_vida', max: 5, per: 20 },
  { id: 'armadura', icon: 'ps_armadura', max: 5, per: 1 },
  { id: 'ima', icon: 'ps_ima', max: 5, per: 0.3 },
  { id: 'sorte', icon: 'ps_sorte', max: 5, per: 0.1 },
  { id: 'badalo', icon: 'ps_badalo', max: 5, per: 0.5 },
  { id: 'eco', icon: 'ps_eco', max: 3, per: 0.5 },
];

export const EVOLUTIONS: EvolutionDef[] = [
  { id: 'chuva', skill: 'lance', passive: 'quantidade', icon: 'ev_lance' },
  { id: 'exercito', skill: 'legion', passive: 'badalo', icon: 'ev_legion' },
  { id: 'ceifa', skill: 'scythe', passive: 'alcance', icon: 'ev_scythe' },
  { id: 'coral', skill: 'note', passive: 'eco', icon: 'ev_note' },
  { id: 'jardim', skill: 'spikes', passive: 'duracao', icon: 'ev_spikes' },
  { id: 'ira', skill: 'lightning', passive: 'pressa', icon: 'ev_lightning' },
];

export const skillDef = (id: string): SkillDef => SKILLS.find((s) => s.id === id)!;
export const passiveDef = (id: string): PassiveDef => PASSIVES.find((s) => s.id === id)!;
