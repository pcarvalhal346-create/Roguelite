export type SkillId =
  | 'lance' | 'scythe' | 'note' | 'shovel' | 'chain' | 'spikes'
  | 'coldflame' | 'legion' | 'wax' | 'lightning' | 'skulls' | 'incense';

export type PassiveId =
  | 'forca' | 'pressa' | 'alcance' | 'quantidade' | 'duracao' | 'velocidade'
  | 'vida' | 'armadura' | 'ima' | 'sorte' | 'badalo' | 'eco';

export type ClassId = 'sineira' | 'coveiro' | 'penitente';

export type EnemyId =
  | 'acolito' | 'fiel' | 'morcego' | 'incensadora' | 'carnical'
  | 'rato' | 'flagelante' | 'sacerdote' | 'gargula' | 'brutamontes';

export type Behavior = 'chase' | 'tank' | 'sine' | 'ranged' | 'lunge' | 'swarm' | 'spin' | 'zone' | 'ambush' | 'brute';

export interface SkillLevel {
  damage: number;
  cooldown: number;
  count: number;
  area: number;
  duration: number;
  pierce: number;
  speed: number;
}

export interface SkillDef {
  id: SkillId;
  icon: string;
  sfx: string;
  /** níveis 1..5 */
  levels: SkillLevel[];
}

export interface PassiveDef {
  id: PassiveId;
  icon: string;
  max: number;
  /** valor por nível */
  per: number;
}

export interface EvolutionDef {
  id: string;
  skill: SkillId;
  passive: PassiveId;
  icon: string;
}

export interface ClassDef {
  id: ClassId;
  sprite: string;
  portrait: string;
  startSkill: SkillId;
  ultIcon: string;
  glow: number;
  hp: number;
  speed: number;
  unlock: 'start' | 'floor1' | 'floor2';
}

export interface EnemyDef {
  id: EnemyId;
  sprite: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  mass: number;
  behavior: Behavior;
  material: 'flesh' | 'bone' | 'stone';
  light?: number;
  scale?: number;
}

export type Affix = 'flamejante' | 'blindado' | 'veloz' | 'vampirico' | 'invocador' | 'explosivo';

export interface RelicDef {
  id: string;
  icon: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

export type ObjectiveKind = 'survive' | 'exterminate' | 'bells' | 'tombs' | 'braziers' | 'escort';

export interface RoomDef {
  id: string;
  floor: 1 | 2 | 3 | 0;
  kind: 'combat' | 'boss' | 'shop' | 'event' | 'hub' | 'stairs';
  objective?: ObjectiveKind;
  goal?: number;
  intensity?: number;
  map: string[];
}

export interface WaveEntry {
  enemy: EnemyId;
  weight: number;
  from: number;
  group?: number;
}

export interface FloorDef {
  id: 1 | 2 | 3;
  tiles: string;
  pillar: string;
  music: string;
  ambient: number;
  hpMul: number;
  dmgMul: number;
  spawnRate: number;
  table: WaveEntry[];
  eliteChance: number;
  boss: string;
  liquid: 'water' | 'lava' | 'void';
}

export interface BossAttack {
  kind: 'radial' | 'spiral' | 'summon' | 'slam' | 'jump' | 'counterBell' | 'teleport' | 'cross' | 'laser' | 'ringFire';
  weight: number;
  phase: 1 | 2 | 0;
  count?: number;
  speed?: number;
  waves?: number;
  spin?: number;
  duration?: number;
  enemy?: EnemyId;
  radius?: number;
}

export interface BossDef {
  id: string;
  sprite: string;
  hp: number;
  speed: number;
  radius: number;
  contact: number;
  bullet: number;
  attacks: BossAttack[];
  idleGap: [number, number];
  floats?: boolean;
}

export interface MetaUpgradeDef {
  id: string;
  icon: string;
  max: number;
  cost: number[];
  per: number;
}
