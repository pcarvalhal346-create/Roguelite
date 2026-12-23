import type { AttackConfig } from '../config/index.ts';
import { CRASH_PROGRESS } from '../combat/imminence.ts';
import { circleInCone } from '../combat/shapes.ts';
import {
  add, angleOf, copy, cross, distance, fromAngle, normalize, scale, sub, turnTowards, type Vec2, vec,
} from '../core/math.ts';
import { type Enemy, type EnemyState, startAttack } from '../entities/enemy.ts';
import { closestOnSegment } from '../world/collision.ts';
import type { World } from '../world/world.ts';

const IDLE_TIME = 1.6;
/** De quanto em quanto tempo quem dispara escolhe um sítio novo. */
const POST_TIME = 0.8;
const POST_DIRECTIONS = 12;
const POST_STRIDES = [3.5, 1.5];
/** Dois arqueiros no mesmo sítio são um só alvo e atrapalham-se. */
const CROWDED = 1.8;
/** Folga à volta da linha de vista, para a flecha não raspar nos pilares. */
const SIGHT = 0.35;

type Behaviour = (enemy: Enemy, world: World, dt: number) => void;

/** Um passo da máquina de estados. Os números vêm todos de `enemies.json`. */
export function thinkEnemy(enemy: Enemy, world: World, dt: number): void {
  enemy.stateTime += dt;
  for (const [id, left] of enemy.cooldowns) enemy.cooldowns.set(id, Math.max(0, left - dt));
  behaviours[enemy.state](enemy, world, dt);
}

const behaviours: Record<EnemyState, Behaviour> = {
  idle(enemy, world) {
    if (noticePlayer(enemy, world)) return;
    if (enemy.patrol.length > 0 && enemy.stateTime > IDLE_TIME) enemy.enter('patrol');
  },

  patrol(enemy, world, dt) {
    if (noticePlayer(enemy, world)) return;
    const goal = enemy.patrol[enemy.patrolIndex]!;
    if (distance(enemy.pos, goal) < 0.3) {
      enemy.patrolIndex = (enemy.patrolIndex + 1) % enemy.patrol.length;
      enemy.enter('idle');
      return;
    }
    walk(enemy, world, normalize(sub(goal, enemy.pos)), enemy.config.patrolSpeed, dt);
  },

  chase(enemy, world, dt) {
    const { player } = world;
    if (!player.alive) return enemy.enter('idle');

    const toPlayer = normalize(sub(player.pos, enemy.pos));
    const gap = distance(player.pos, enemy.pos) - player.config.radius;
    if (enemy.stateTime < enemy.config.reactionTime) {
      face(enemy, toPlayer, dt);
      return;
    }

    const mayAttack = world.attackers < world.zone.maxAttackers;
    const attack = mayAttack && chooseAttack(enemy, world, gap);
    if (attack) return beginAttack(enemy, world, attack, toPlayer);
    if (enemy.config.keepAway !== undefined) return reposition(enemy, world, toPlayer, gap, dt);

    if (!mayAttack && gap < enemy.config.holdDistance) {
      // Espera a sua vez a circular: pressiona sem somar dano impossível de evitar.
      const side = scale(vec(-toPlayer.z, toPlayer.x), enemy.orbit);
      const back = scale(toPlayer, gap < enemy.config.holdDistance * 0.75 ? -0.8 : 0);
      walk(enemy, world, normalize(add(side, back)), enemy.config.chaseSpeed * 0.45, dt, toPlayer);
      return;
    }
    if (gap > enemy.config.radius + 0.4) {
      walk(enemy, world, world.paths.directionFrom(enemy.pos, enemy.config.radius), enemy.config.chaseSpeed, dt);
    } else face(enemy, toPlayer, dt);
  },

  attack(enemy, world, dt) {
    const attack = enemy.attack!;
    attack.time += dt;
    attackPhases[attack.phase](enemy, world, dt);
  },

  stunned(enemy, _world, dt) {
    enemy.stunLeft -= dt;
    if (enemy.stunLeft <= 0) enemy.enter('chase');
  },

  dead() {},
};

const attackPhases: Record<'windup' | 'strike' | 'recover', Behaviour> = {
  windup(enemy, world, dt) {
    const attack = enemy.attack!;
    if (attack.time < attack.config.windup * attack.config.trackFraction) {
      face(enemy, normalize(sub(world.player.pos, enemy.pos)), dt);
      attack.dir = fromAngle(enemy.facing);
    }
    if (attack.time < attack.config.windup) return;
    attack.phase = 'strike';
    attack.time = 0;
    copy(attack.origin, enemy.pos);
    world.events.emit('enemyStrike', { enemy, attack: attack.config });
  },

  strike(enemy, world, dt) {
    const attack = enemy.attack!;
    const { player } = world;
    const cfg = attack.config;

    if (cfg.kind === 'cone') {
      if (circleInCone(enemy.pos, attack.dir, cfg.reach, cfg.angle, player.pos, player.config.radius)) {
        attack.landed = world.hurtPlayer(cfg.damage);
      }
      beginRecovery(enemy, world);
      return;
    }

    if (cfg.kind === 'shot') {
      world.spawnArrow(enemy);
      return beginRecovery(enemy, world);
    }

    const travel = Math.min(cfg.speed * dt, cfg.reach - attack.travelled);
    const progress = world.terrain.move(enemy.pos, scale(attack.dir, travel), enemy.config.radius);
    attack.travelled += travel;
    if (!attack.touched && distance(enemy.pos, player.pos) < cfg.width / 2 + player.config.radius) {
      attack.touched = true;
      attack.landed = world.hurtPlayer(cfg.damage);
    }
    if (progress < CRASH_PROGRESS) {
      if (!attack.landed) world.stats.evaded++;
      world.stunEnemy(enemy, cfg.wallStun);
    } else if (attack.travelled >= cfg.reach - 1e-6) {
      beginRecovery(enemy, world);
    }
  },

  recover(enemy) {
    const attack = enemy.attack!;
    if (attack.time >= attack.config.recover) {
      enemy.enter('chase');
      enemy.stateTime = enemy.config.reactionTime;
    }
  },
};

function noticePlayer(enemy: Enemy, world: World): boolean {
  if (!world.player.alive || distance(enemy.pos, world.player.pos) > enemy.config.aggroRange) return false;
  world.alertGroup(enemy.group);
  return true;
}

function chooseAttack(enemy: Enemy, world: World, gap: number): AttackConfig | undefined {
  return enemy.config.attacks.find((attack) => {
    if ((enemy.cooldowns.get(attack.id) ?? 0) > 0) return false;
    if (gap < attack.minRange || gap > attack.maxRange) return false;
    // Só ataca de longe com caminho livre. Pôr um pilar no meio durante a preparação é mérito do jogador.
    if (attack.kind === 'charge') {
      return world.terrain.isPathFree(enemy.pos, world.player.pos, world.player.config.radius);
    }
    return attack.kind !== 'shot' || seesPlayer(enemy.pos, world);
  });
}

const seesPlayer = (from: Vec2, { terrain, player }: World): boolean =>
  terrain.isLineClear(from, player.pos, SIGHT);

/** Quem luta à distância nunca espera parado: procura linha de vista, foge de perto e muda de sítio entre tiros. */
function reposition(enemy: Enemy, world: World, toPlayer: Vec2, gap: number, dt: number): void {
  const { attacks, chaseSpeed, keepAway, radius } = enemy.config;
  const range = Math.max(...attacks.map((a) => a.maxRange));
  if (gap > range || !seesPlayer(enemy.pos, world)) {
    enemy.post = null;
    walk(enemy, world, world.paths.directionFrom(enemy.pos, radius), chaseSpeed, dt);
    return;
  }
  enemy.postLeft -= dt;
  if (!enemy.post || enemy.postLeft <= 0 || distance(enemy.pos, enemy.post) < 0.2) {
    enemy.post = choosePost(enemy, world);
    enemy.postLeft = POST_TIME;
  }
  const heading = normalize(sub(enemy.post, enemy.pos));
  if (gap < keepAway!) walk(enemy, world, heading, chaseSpeed, dt);
  else walk(enemy, world, heading, chaseSpeed * 0.5, dt, toPlayer);
}

/** O melhor sítio à volta: à distância certa, com Lucius à vista e sem passar por cima dele. */
function choosePost(enemy: Enemy, world: World): Vec2 {
  const { player, terrain } = world;
  const { holdDistance, radius } = enemy.config;
  const away = angleOf(sub(enemy.pos, player.pos));
  let best = enemy.pos;
  let bestScore = -Infinity;
  for (const stride of POST_STRIDES) {
    for (let i = 0; i < POST_DIRECTIONS; i++) {
      const dir = fromAngle(away + (i / POST_DIRECTIONS) * Math.PI * 2);
      const spot = add(enemy.pos, scale(dir, stride));
      if (!terrain.isPathFree(enemy.pos, spot, radius)) continue;
      let score = -Math.abs(distance(spot, player.pos) - holdDistance);
      if (!seesPlayer(spot, world)) score -= 3;
      if (distance(player.pos, closestOnSegment(player.pos, enemy.pos, spot)) < player.config.radius + radius + 0.4) score -= 4;
      if (world.enemies.some((e) => e !== enemy && e.alive && distance(e.pos, spot) < CROWDED)) score -= 2;
      // Mantém o sentido em que já circula, para não andar aos ziguezagues.
      if (cross(sub(enemy.pos, player.pos), dir) * enemy.orbit > 0) score += 0.6;
      if (score > bestScore) [best, bestScore] = [spot, score];
    }
  }
  return copy(vec(), best);
}

function beginAttack(enemy: Enemy, world: World, config: AttackConfig, dir: Vec2): void {
  enemy.enter('attack');
  enemy.facing = angleOf(dir);
  enemy.attack = startAttack(config, enemy.pos, dir);
  world.events.emit('enemyWindup', { enemy, attack: config });
}

function beginRecovery(enemy: Enemy, world: World): void {
  const attack = enemy.attack!;
  // O disparo só se decide quando a flecha acabar.
  if (!attack.landed && attack.config.kind !== 'shot') world.stats.evaded++;
  attack.phase = 'recover';
  attack.time = 0;
  enemy.cooldowns.set(attack.config.id, attack.config.cooldown + attack.config.recover);
}

function face(enemy: Enemy, dir: Vec2, dt: number): void {
  enemy.facing = turnTowards(enemy.facing, angleOf(dir), enemy.config.turnSpeed * dt);
}

function walk(enemy: Enemy, world: World, dir: Vec2, speed: number, dt: number, lookAt?: Vec2): void {
  world.terrain.move(enemy.pos, scale(dir, speed * dt), enemy.config.radius);
  face(enemy, lookAt ?? dir, dt);
}
