import type { PlayerConfig, ProjectileAbility } from '../config/index.ts';
import {
  add, angleOf, clamp, copy, damp, distance, fromAngle, length, lerp, normalize, scale, sub, type Vec2, vec,
} from '../core/math.ts';
import type { FlowField } from '../world/navigation.ts';
import type { World } from '../world/world.ts';

/** O que o jogador quer fazer neste passo. A simulação só conhece isto, nunca o rato. */
export interface PlayerIntent {
  /** Destino novo, ou `null` se não houve ordem de movimento. */
  moveTo: Vec2 | null;
  /** O destino está a ser arrastado (botão premido)? */
  steering: boolean;
  /** Direção de um manípulo, com intensidade 0 a 1. Tem prioridade sobre `moveTo`. */
  heading: Vec2 | null;
  attack: boolean;
  dodge: boolean;
  /** Para onde esquivar; sem isto, esquiva para a mira. */
  dodgeDir: Vec2 | null;
  rewind: boolean;
  aim: Vec2;
}

/** Onde Lucius estava, e como, num instante passado. */
export interface Echo {
  pos: Vec2;
  facing: number;
  health: number;
}

const ARRIVE = 0.02;
/** Destino tapado por um inimigo ou inalcançável: ao fim deste tempo sem avançar, Lucius para. */
const STUCK_TIME = 0.25;

export class Player {
  readonly config: PlayerConfig;
  readonly bolt: ProjectileAbility;
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  readonly velocity = vec();
  facing = Math.PI;
  health: number;
  mana: number;
  moveTarget: Vec2 | null = null;

  /** Tempo que falta para o disparo preparado sair; `null` se não está a disparar. */
  windupLeft: number | null = null;
  attackCooldown = 0;
  slowLeft = 0;

  dodgeLeft = 0;
  dodgeCooldown = 0;
  invulnerableLeft = 0;
  sinceHurt = Infinity;

  rewindCooldown = 0;
  /** O instante a que o Rewind volta agora. `null` enquanto não há passado suficiente. */
  echo: Echo | null = null;

  #dodgeDir = vec(0, 1);
  #dodgeBuffer = 0;
  #stuck = 0;
  readonly #path: FlowField;

  constructor(config: PlayerConfig, bolt: ProjectileAbility, start: Vec2, path: FlowField) {
    this.#path = path;
    this.config = config;
    this.bolt = bolt;
    this.pos = copy(vec(), start);
    this.prevPos = copy(vec(), start);
    this.health = config.maxHealth;
    this.mana = config.maxMana;
  }

  get alive(): boolean {
    return this.health > 0;
  }

  get dodging(): boolean {
    return this.dodgeLeft > 0;
  }

  /** Invulnerável por ter esquivado, e não por ter acabado de levar um golpe. */
  get evading(): boolean {
    return this.invulnerableLeft > 0 && this.sinceHurt > this.config.hitInvulnerability;
  }

  step(dt: number, intent: PlayerIntent, world: World): void {
    copy(this.prevPos, this.pos);
    if (!this.alive) {
      copy(this.velocity, vec());
      return;
    }
    this.#tick(dt, world.inCombat);
    this.#updateDodge(dt, intent, world);
    if (!this.dodging) {
      this.#updateAttack(dt, intent, world);
      this.#updateMovement(dt, intent, world);
    }
  }

  /** Devolve `false` se o golpe foi evitado. */
  hurt(amount: number): boolean {
    if (!this.alive || this.invulnerableLeft > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnerableLeft = this.config.hitInvulnerability;
    this.sinceHurt = 0;
    return true;
  }

  gainMana(amount: number): void {
    this.mana = clamp(this.mana + amount, 0, this.config.maxMana);
  }

  #tick(dt: number, inCombat: boolean): void {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.invulnerableLeft = Math.max(0, this.invulnerableLeft - dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.sinceHurt += dt;
    this.gainMana(this.config.manaRegen * dt);

    const { delay, healthPerSecond } = this.config.recovery;
    if (!inCombat && this.sinceHurt > delay) {
      this.health = Math.min(this.config.maxHealth, this.health + healthPerSecond * dt);
    }
  }

  #updateDodge(dt: number, intent: PlayerIntent, world: World): void {
    const cfg = this.config.dodge;
    this.#dodgeBuffer = intent.dodge ? cfg.inputBuffer : Math.max(0, this.#dodgeBuffer - dt);

    if (this.#dodgeBuffer > 0 && !this.dodging && this.dodgeCooldown <= 0) {
      this.#dodgeBuffer = 0;
      if (this.mana < cfg.manaCost) {
        world.events.emit('manaDenied', undefined);
      } else {
        this.mana -= cfg.manaCost;
        this.dodgeLeft = cfg.duration;
        this.dodgeCooldown = cfg.cooldown;
        this.invulnerableLeft = Math.max(this.invulnerableLeft, cfg.invulnerability);
        this.windupLeft = null;
        this.slowLeft = 0;
        this.moveTarget = null;
        this.#dodgeDir = normalize(sub(intent.aim, this.pos), fromAngle(this.facing));
        this.facing = angleOf(this.#dodgeDir);
        world.events.emit('playerDodged', { from: copy(vec(), this.pos), dir: this.#dodgeDir });
      }
    }

    if (!this.dodging) return;
    const slice = Math.min(dt, this.dodgeLeft);
    this.dodgeLeft -= slice;
    const speed = cfg.distance / cfg.duration;
    world.terrain.move(this.pos, scale(this.#dodgeDir, speed * slice), this.config.radius);
    // Sai da esquiva já em corrida, sem travagem brusca.
    copy(this.velocity, scale(this.#dodgeDir, this.config.moveSpeed));
  }

  #updateAttack(dt: number, intent: PlayerIntent, world: World): void {
    if (this.windupLeft === null && intent.attack && this.attackCooldown <= 0) {
      this.windupLeft = this.bolt.windup;
      this.attackCooldown = this.bolt.cooldown;
      this.slowLeft = this.bolt.slow.duration;
      world.events.emit('playerCast', undefined);
    }
    if (this.windupLeft === null) return;

    const dir = normalize(sub(intent.aim, this.pos), fromAngle(this.facing));
    this.facing = angleOf(dir);
    this.windupLeft -= dt;
    if (this.windupLeft <= 0) {
      this.windupLeft = null;
      world.spawnBolt(add(this.pos, scale(dir, 0.5)), dir);
    }
  }

  #updateMovement(dt: number, intent: PlayerIntent, world: World): void {
    if (intent.moveTo) {
      this.moveTarget = copy(vec(), intent.moveTo);
      // Um clique no vazio ou num pilar vale como o ponto livre mais próximo.
      world.terrain.resolve(this.moveTarget, this.config.radius);
      this.#path.setGoal(this.moveTarget);
    }

    // A direção muda no próprio instante; só o módulo da velocidade é suavizado.
    const topSpeed = this.config.moveSpeed * (this.slowLeft > 0 ? this.bolt.slow.multiplier : 1);
    const pace = lerp(length(this.velocity), this.moveTarget ? topSpeed : 0, damp(this.config.acceleration, dt));
    if (this.moveTarget) {
      const gap = distance(this.pos, this.moveTarget);
      const heading = this.#path.directionFrom(this.pos, this.config.radius);
      copy(this.velocity, scale(heading, Math.min(pace, gap / dt)));
      if (gap < ARRIVE) this.moveTarget = null;
    } else {
      copy(this.velocity, scale(normalize(this.velocity), pace));
    }
    if (length(this.velocity) < 0.05) return;

    const progress = world.terrain.move(this.pos, scale(this.velocity, dt), this.config.radius);
    this.#stuck = progress < 0.2 ? this.#stuck + dt : 0;
    if (this.#stuck > STUCK_TIME && !intent.steering) {
      this.moveTarget = null;
      this.#stuck = 0;
    }
    if (this.slowLeft <= 0 && this.moveTarget) this.facing = angleOf(this.velocity);
  }
}
