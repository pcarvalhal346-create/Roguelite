import type { Vec2 } from '../core/math.ts';

export interface PlayerConfig {
  radius: number;
  maxHealth: number;
  maxMana: number;
  moveSpeed: number;
  /** Rapidez com que a velocidade chega à desejada. Alto = resposta imediata. */
  acceleration: number;
  manaRegen: number;
  /** Fora de combate, a vida volta sozinha passado `delay`. */
  recovery: { delay: number; healthPerSecond: number };
  hitInvulnerability: number;
  dodge: {
    distance: number;
    duration: number;
    invulnerability: number;
    cooldown: number;
    manaCost: number;
    /** Um toque dado ligeiramente cedo ainda conta. */
    inputBuffer: number;
    /** Esquivar com um golpe a menos de `window` segundos de acertar abranda o mundo. */
    perfect: { window: number; slowDuration: number; slowScale: number; manaRefund: number };
  };
  rewind: { seconds: number; manaCost: number; cooldown: number; invulnerability: number };
}

export interface ProjectileConfig {
  speed: number;
  range: number;
  radius: number;
  damage: number;
  knockback: number;
}

export interface ProjectileAbility {
  name: string;
  windup: number;
  cooldown: number;
  /** Abrandamento de quem dispara: é o preço de atacar. */
  slow: { multiplier: number; duration: number };
  manaOnHit: number;
  projectile: ProjectileConfig;
}

export interface AbilitiesConfig {
  temporalBolt: ProjectileAbility;
}

interface AttackBase {
  id: string;
  minRange: number;
  maxRange: number;
  reach: number;
  windup: number;
  /** Parte da preparação em que ainda segue o alvo. Depois disso a direção fica presa. */
  trackFraction: number;
  recover: number;
  cooldown: number;
  damage: number;
}

export interface ConeAttack extends AttackBase {
  kind: 'cone';
  /** Abertura total, em graus. */
  angle: number;
}

export interface ChargeAttack extends AttackBase {
  kind: 'charge';
  width: number;
  speed: number;
  /** Tempo atordoado se bater em algo sólido. */
  wallStun: number;
}

/** Disparo à distância: a telegrafia é a linha por onde a flecha vai passar. */
export interface ShotAttack extends AttackBase {
  kind: 'shot';
  width: number;
  /** Velocidade da flecha. O dano é o do ataque. */
  speed: number;
}

export type AttackConfig = ConeAttack | ChargeAttack | ShotAttack;

export interface EnemyConfig {
  name: string;
  model: string;
  maxHealth: number;
  radius: number;
  height: number;
  patrolSpeed: number;
  chaseSpeed: number;
  turnSpeed: number;
  aggroRange: number;
  reactionTime: number;
  /** Distância a que espera a sua vez quando já há atacantes suficientes. */
  holdDistance: number;
  dyingTime: number;
  /** Quem luta à distância recua quando Lucius está mais perto do que isto. */
  keepAway?: number;
  attacks: AttackConfig[];
}

/** Segmento com espessura. Um círculo é uma cápsula com `a` igual a `b`. */
export interface Capsule {
  a: Vec2;
  b: Vec2;
  radius: number;
}

export interface ObstacleConfig {
  model: string;
  a: Vec2;
  b?: Vec2;
  radius: number;
  height: number;
}

export interface SpawnConfig {
  type: string;
  group: number;
  at: Vec2;
  patrol: Vec2[];
}

/** Só visual: nada disto conta para as colisões, por isso fica fora do chão pisável. */
export interface SceneryConfig {
  groves: (Vec2 & { radius: number })[];
  lamps: Vec2[];
  ruins: (Vec2 & { model: string; y: number; yaw: number; tilt: number; scale: number })[];
  /** Mostrador monumental, de pé atrás da Fratura. */
  clock: Vec2 & { y: number; radius: number };
  /** Mostrador embutido no chão da última praça. */
  dial: Vec2 & { radius: number };
}

export interface ZoneConfig {
  name: string;
  seed: number;
  /** Quantos inimigos podem atacar ao mesmo tempo. */
  maxAttackers: number;
  playerStart: Vec2;
  exit: Vec2 & { radius: number };
  /** Linha da rua: só visual. */
  road: Vec2[];
  /** O chão é a união destas cápsulas; fora delas há vazio. */
  ground: Capsule[];
  obstacles: ObstacleConfig[];
  enemies: SpawnConfig[];
  scenery: SceneryConfig;
}

export interface GameConfig {
  player: PlayerConfig;
  abilities: AbilitiesConfig;
  enemies: Record<string, EnemyConfig>;
  zone: ZoneConfig;
}
