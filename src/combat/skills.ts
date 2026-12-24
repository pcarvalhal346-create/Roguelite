import type { SkillId } from '../config/index.ts';
import { add, angleOf, copy, distance, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';

/** Área de efeito posta por Lucius. O tempo dela é o dele, não o dos inimigos. */
export interface Field {
  kind: SkillId;
  at: Vec2;
  radius: number;
  time: number;
  duration: number;
  /** O vidro parte-se no fim, com este dano: só de mão dada. */
  breaks?: number;
  /** O ponteiro do Full Circle: de que ângulo partiu, e quem já cortou nesta volta. */
  hand?: { from: number; cut: Set<Enemy> };
}

const TURN = Math.PI * 2;
const mod = (value: number, by: number): number => ((value % by) + by) % by;
/** De quanto em quanto se procura chão onde pousar. */
const SEARCH_STEP = 0.25;
/** Meia largura do ponteiro, em radianos, para apanhar flechas. */
const HAND_WIDTH = 0.12;
/** Quanto dura a Stasis que o Time Collapse pode deixar. */
const UNDERTOW_TIME = 1.4;
/** Quem está a ser puxado para aqui perto do centro. */
const CORE = 0.4;

/** Faz o que a habilidade faz. Mana e recarga já foram pagas. Devolve onde aconteceu. */
export function useSkill(world: World, id: SkillId, wish: Vec2): Vec2 {
  const { player } = world;
  const { range } = player.abilities[id];
  const reach = sub(wish, player.pos);
  const at = add(player.pos, scale(normalize(reach), Math.min(range, distance(wish, player.pos))));
  const { radius } = player.abilities[id];
  if (id === 'sweep') {
    const { lap, laps } = player.abilities.sweep;
    world.fields.push({ kind: id, at, radius, time: 0, duration: lap * laps, hand: { from: player.facing, cut: new Set() } });
    return at;
  }
  const duration = id === 'stasis' ? player.abilities.stasis.duration : player.abilities.collapse.windup;
  const { breaks } = player.abilities.stasis;
  world.fields.push({ kind: id, at, radius, time: 0, duration, ...(id === 'stasis' && breaks ? { breaks } : {}) });
  return at;
}

/** Onde o Time Skip pousa: à distância certa, ou do outro lado do que lá estiver, ou onde houver chão. */
export function skipLanding({ terrain, player }: World, dir: Vec2): Vec2 {
  const { distance: usual, leap } = player.config.dodge;
  const at = (d: number) => add(player.pos, scale(dir, d));
  const free = (d: number) => terrain.isFree(at(d), player.config.radius);
  for (let d = usual; d <= leap + 1e-6; d += SEARCH_STEP) if (free(d)) return at(d);
  for (let d = usual - SEARCH_STEP; d > 0; d -= SEARCH_STEP) if (free(d)) return at(d);
  return copy(vec(), player.pos);
}

/** Salta o segundo que ia gastar a lá chegar: deixa de estar aqui e passa a estar ali. */
export function skip(world: World, dir: Vec2): void {
  const { player, terrain } = world;
  copy(player.pos, skipLanding(world, dir));
  terrain.resolve(player.pos, player.config.radius);
  // Sem isto, o desenho arrastava-o de um lado ao outro.
  copy(player.prevPos, player.pos);
}

/** Quanto do círculo tapa, para cada lado, o corpo de quem está a esta distância. */
const bodyArc = (radius: number, far: number): number => Math.asin(Math.min(1, radius / Math.max(radius, far)));

/**
 * O ponteiro anda como os dos relógios e leva o mostrador atrás de Lucius. Cada volta corta uma vez
 * cada inimigo e desfaz as flechas por onde passa.
 */
function sweep(world: World, field: Field, dt: number): void {
  const { player } = world;
  const { lap, damage, knockback, strike } = player.abilities.sweep;
  copy(field.at, player.pos);
  const hand = field.hand!;
  const before = ((field.time - dt) / lap) * TURN;
  const now = Math.min(field.time / lap, field.duration / lap) * TURN;
  /** Que parte da volta falta ao ponteiro para chegar aqui, contada de onde ele estava. */
  const reached = (at: Vec2, half: number) => {
    const way = mod(hand.from - angleOf(sub(at, player.pos)) - before + half, TURN);
    return way <= now - before + half * 2;
  };
  if (field.time < field.duration && Math.floor(now / TURN) > Math.floor(before / TURN)) {
    hand.cut.clear();
    world.events.emit('circleTurned', undefined);
  }
  for (const enemy of [...world.enemies]) {
    const far = distance(enemy.pos, player.pos);
    if (!enemy.solid || hand.cut.has(enemy) || far > field.radius + enemy.config.radius || !reached(enemy.pos, bodyArc(enemy.config.radius, far))) continue;
    hand.cut.add(enemy);
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, player.pos)), knockback);
  }
  world.shatterArrows((p) => distance(p.pos, player.pos) < field.radius && reached(p.pos, HAND_WIDTH));
  if (field.time < field.duration) return;
  // O círculo fechou: a hora bate em quem ainda lá está.
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, player.pos) < field.radius + e.config.radius);
  for (const enemy of caught) {
    world.hurtEnemy(enemy, strike.damage, normalize(sub(enemy.pos, player.pos)), knockback * 5);
    if (enemy.solid && !enemy.config.boss && enemy.state !== 'turning') world.stunEnemy(enemy, strike.stun);
  }
  world.events.emit('circleStruck', { at: copy(vec(), player.pos), radius: field.radius, struck: caught.length });
}

/** Os segundos desfeitos pelo Rewind libertam-se à volta de Lucius. Devolve quantos inimigos apanharam. */
export function releaseRewind(world: World): number {
  const { player } = world;
  const { radius, damage, knockback, stun } = player.config.rewind;
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, player.pos) < radius + e.config.radius);
  world.shatterArrows((p) => distance(p.pos, player.pos) < radius);
  for (const enemy of caught) {
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, player.pos)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  return caught.length;
}

/** Ao dar a mão, o frio sai de Lucius para todos os lados. Devolve quantos apanhou. */
export function releaseGrasp(world: World): number {
  const { player } = world;
  const { radius, damage, knockback, stun } = player.config.cold.burst;
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, player.pos) < radius + e.config.radius);
  world.shatterArrows((p) => distance(p.pos, player.pos) < radius);
  // Vale tantos golpes simples como os que o dano diz, para crescer com a arma.
  const share = damage / 12;
  for (const enemy of caught) {
    world.hurtEnemy(enemy, player.bolt.projectile.damage * share, normalize(sub(enemy.pos, player.pos)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  return caught.length;
}

export function stepFields(world: World, dt: number): void {
  for (const field of world.fields) {
    field.time += dt;
    if (field.kind === 'collapse') collapse(world, field, dt);
    else if (field.kind === 'sweep') sweep(world, field, dt);
    else if (field.breaks && field.time >= field.duration) shatter(world, field, field.breaks);
  }
  world.fields = world.fields.filter((f) => f.time < f.duration);
}

/** O instante parado estala, com quem lá está dentro. */
function shatter(world: World, { at, radius }: Field, damage: number): void {
  for (const enemy of world.enemies.filter((e) => e.solid && distance(e.pos, at) < radius + e.config.radius)) {
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), 0.8);
  }
  world.events.emit('stasisBroke', { at, radius });
}

function collapse(world: World, { at, radius, time, duration }: Field, dt: number): void {
  const { pull, damage, knockback, stun } = world.player.abilities.collapse;
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, at) < radius + e.config.radius);
  if (time < duration) {
    for (const enemy of caught) {
      const gap = distance(enemy.pos, at) - CORE;
      if (enemy.config.boss || gap <= 0) continue;
      world.terrain.move(enemy.pos, scale(normalize(sub(at, enemy.pos)), Math.min(gap, pull * dt)), enemy.config.radius);
    }
    return;
  }
  world.shatterArrows((p) => distance(p.pos, at) < radius);
  for (const enemy of caught) {
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  if (world.player.has('undertow')) world.fields.push({ kind: 'stasis', at, radius: radius * 0.7, time: 0, duration: UNDERTOW_TIME });
  world.events.emit('collapseBurst', { at });
}
