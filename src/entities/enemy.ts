import type { Rust } from '../combat/relics.ts';
import type { Gift } from '../combat/gifts.ts';
import type { Hazard } from '../combat/hazards.ts';
import type { AttackConfig, EnemyConfig, SpawnConfig } from '../config/index.ts';
import { copy, type Vec2, vec } from '../core/math.ts';
import { Course, GIRTH } from '../world/navigation.ts';

/** Até este raio ainda se passa por onde toda a gente passa. */
const SLIGHT = 0.62;

export type EnemyState = 'idle' | 'patrol' | 'chase' | 'attack' | 'stunned' | 'turning' | 'dead';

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
  /** Círculos que este golpe já pôs no chão, e o último deles. */
  placed: number;
  hazard: Hazard | null;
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
    placed: 0,
    hazard: null,
  };
}

/** Os mesmos três segundos de Lucius. */
const REMEMBERS = 3;

export interface Debt {
  owed: number;
  hits: number;
  left: number;
  term: number;
}

export class Enemy {
  readonly id: number;
  readonly config: EnemyConfig;
  readonly spawn: SpawnConfig;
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
  /** Tempo que falta para se poder mexer, quando o guardião vira o relógio. */
  turnLeft = 0;
  patrolIndex = 0;
  attack: ActiveAttack | null = null;
  /** Para onde vai quem luta à distância, enquanto não dispara. */
  post: Vec2 | null = null;
  postLeft = 0;

  /** Parte do tempo que lhe chega: 0 dentro de Stasis. */
  pace = 1;
  /** O tempo que Lucius lhe emprestou, e o que já deve. */
  debt: Debt | null = null;
  /** O verdete que o vai roendo; ver `src/combat/relics.ts`. */
  rust: Rust | null = null;
  /** Fase do combate, para os guardiões. */
  phase = 1;
  /** Desapareceu por vontade própria. */
  spent = false;
  /** Quantas vezes já voltou atrás, e onde estava nos últimos três segundos. */
  rewinds = 0;
  past: { at: number; pos: Vec2; health: number }[] = [];
  /** O que este sabe fazer a mais; ver `src/combat/gifts.ts`. */
  readonly gifts: ReadonlySet<Gift>;
  /** O que resta do vidro à volta dele, e quanto falta para voltar a ter um. */
  ward = 0;
  wardRest = 0;
  /** Há quanto tempo ninguém lhe toca, e se está a sarar por isso. */
  unhurt = 0;
  mending = false;
  called = false;
  /** Quem foge: quanto falta para desaparecer, para onde vai, e há quanto tempo corre. */
  fleeLeft: number;
  refuge: Vec2 | null = null;
  running = 0;
  /** Foi-se embora sem dar nada a ninguém. */
  gone = false;
  /** Há quanto tempo persegue quem não alcança, e se saiu do posto e ainda não voltou. */
  lost = 0;
  strayed = false;
  /** Por que lado anda a dar a volta ao que o separa de Lucius. */
  readonly course = new Course();
  #clock = 0;

  constructor(id: number, config: EnemyConfig, spawn: SpawnConfig, gifts: readonly Gift[] = []) {
    this.gifts = new Set(gifts);
    this.id = id;
    this.config = config;
    this.spawn = spawn;
    this.group = spawn.group;
    this.patrol = spawn.patrol;
    this.pos = copy(vec(), spawn.at);
    this.prevPos = copy(vec(), spawn.at);
    this.orbit = id % 2 === 0 ? 1 : -1;
    this.facing = spawn.facing === undefined ? id * 1.7 : (spawn.facing * Math.PI) / 180;
    this.health = config.maxHealth;
    this.fleeLeft = config.flees ?? 0;
  }

  get optional(): boolean {
    return this.spawn.optional ?? false;
  }

  get weakened(): boolean {
    return this.spawn.weakened ?? false;
  }

  remember(dt: number): void {
    this.#clock += dt;
    this.past.push({ at: this.#clock, pos: copy(vec(), this.pos), health: this.health });
    while (this.#clock - this.past[0]!.at > REMEMBERS) this.past.shift();
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  get engaged(): boolean {
    return this.state === 'chase' || this.state === 'attack' || this.state === 'stunned' || this.state === 'turning';
  }

  /** Entre desaparecer e cair, não há corpo onde acertar. */
  get vanished(): boolean {
    return this.attack?.config.kind === 'blink' && this.attack.phase === 'strike';
  }

  /** A largura que conta para passar. Cada um esgueira-se por onde os do seu tamanho passam; um guardião, na sala dele, não precisa. */
  get girth(): number {
    const { boss, radius } = this.config;
    if (boss && !this.optional) return radius;
    return radius > SLIGHT ? GIRTH.broad : Math.min(radius, GIRTH.slim);
  }

  /** Pode ser atingido, puxado e empurrado? */
  get solid(): boolean {
    return this.alive && !this.vanished;
  }

  enter(state: EnemyState): void {
    this.state = state;
    this.stateTime = 0;
    this.post = null;
    if (state !== 'attack') this.attack = null;
  }
}
