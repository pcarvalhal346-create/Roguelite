import type { AttackConfig, EnemyConfig, SpawnConfig } from '../config/index.ts';
import { copy, type Vec2, vec } from '../core/math.ts';

export type EnemyState = 'idle' | 'patrol' | 'chase' | 'attack' | 'stunned' | 'dead';

/** Ataque em curso: prepara (telegrafia) → executa → recupera (exposto). */
export interface ActiveAttack {
  config: AttackConfig;
  phase: 'windup' | 'strike' | 'recover';
  time: number;
  /** Posição no início do golpe. */
  origin: Vec2;
  dir: Vec2;
  travelled: number;
  /** Já tocou em Lucius? Cada golpe só conta uma vez. */
  touched: boolean;
  /** Fez mesmo dano? */
  landed: boolean;
  /** Já rendeu uma esquiva perfeita? Cada golpe só abranda o mundo uma vez. */
  outplayed: boolean;
}

export function startAttack(config: AttackConfig, origin: Vec2, dir: Vec2): ActiveAttack {
  return {
    config,
    phase: 'windup',
    time: 0,
    origin: copy(vec(), origin),
    dir: copy(vec(), dir),
    travelled: 0,
    touched: false,
    landed: false,
    outplayed: false,
  };
}

export class Enemy {
  readonly id: number;
  readonly config: EnemyConfig;
  readonly group: number;
  readonly patrol: readonly Vec2[];
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  /** Velocidade real no último passo; só serve para animar. */
  readonly velocity = vec();
  /** Empurrão pendente, aplicado com colisões no próximo passo. */
  readonly push = vec();
  readonly cooldowns = new Map<string, number>();
  /** Para que lado circula enquanto espera a sua vez. */
  readonly orbit: 1 | -1;
  facing: number;
  health: number;
  state: EnemyState = 'idle';
  stateTime = 0;
  stunLeft = 0;
  patrolIndex = 0;
  attack: ActiveAttack | null = null;
  /** Para onde vai quem luta à distância, enquanto não dispara. */
  post: Vec2 | null = null;
  postLeft = 0;

  constructor(id: number, config: EnemyConfig, spawn: SpawnConfig) {
    this.id = id;
    this.config = config;
    this.group = spawn.group;
    this.patrol = spawn.patrol;
    this.pos = copy(vec(), spawn.at);
    this.prevPos = copy(vec(), spawn.at);
    this.orbit = id % 2 === 0 ? 1 : -1;
    this.facing = id * 1.7;
    this.health = config.maxHealth;
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  get engaged(): boolean {
    return this.state === 'chase' || this.state === 'attack' || this.state === 'stunned';
  }

  enter(state: EnemyState): void {
    this.state = state;
    this.stateTime = 0;
    this.post = null;
    if (state !== 'attack') this.attack = null;
  }
}
