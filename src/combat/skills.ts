import type { SkillId } from '../config/index.ts';
import { add, copy, distance, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Player } from '../entities/player.ts';
import type { World } from '../world/world.ts';

/** Área de efeito posta por Lucius. O tempo dela é o dele, não o dos inimigos. */
export interface Field {
  kind: 'stasis' | 'collapse';
  at: Vec2;
  radius: number;
  time: number;
  duration: number;
  /** O vidro parte-se no fim, com este dano: só de mão dada. */
  breaks?: number;
}

/** Quanto além do ponto pedido se procura chão, para atravessar um vão sem ter de acertar na borda. */
const REACH_ACROSS = 2.5;
const SEARCH_STEP = 0.25;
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
  if (id === 'shift') return shift(world, at);
  const { radius } = player.abilities[id];
  const duration = id === 'stasis' ? player.abilities.stasis.duration : player.abilities.collapse.windup;
  const { breaks } = player.abilities.stasis;
  world.fields.push({ kind: id, at, radius, time: 0, duration, ...(id === 'stasis' && breaks ? { breaks } : {}) });
  return at;
}

/** Onde o Time Shift pousa: o ponto pedido, ou o chão mais próximo na mesma linha. */
export function shiftLanding({ terrain }: World, player: Player, wish: Vec2): Vec2 {
  const { range } = player.abilities.shift;
  const wanted = Math.min(range, distance(wish, player.pos));
  const dir = normalize(sub(wish, player.pos));
  const at = (d: number) => add(player.pos, scale(dir, d));
  const free = (d: number) => terrain.isFree(at(d), player.config.radius);
  if (free(wanted)) return at(wanted);
  for (let d = wanted; d <= Math.min(range, wanted + REACH_ACROSS); d += SEARCH_STEP) if (free(d)) return at(d);
  for (let d = wanted; d > 0; d -= SEARCH_STEP) if (free(d)) return at(d);
  return copy(vec(), player.pos);
}

function shift(world: World, wish: Vec2): Vec2 {
  const { player, terrain } = world;
  const { radius, damage, knockback } = player.abilities.shift;
  copy(player.pos, shiftLanding(world, player, wish));
  terrain.resolve(player.pos, player.config.radius);
  // Sem isto, o desenho arrastava-o de um lado ao outro.
  copy(player.prevPos, player.pos);
  copy(player.velocity, vec());
  for (const enemy of world.enemies) {
    if (!enemy.solid || distance(enemy.pos, player.pos) > radius + enemy.config.radius) continue;
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, player.pos)), knockback);
  }
  return copy(vec(), player.pos);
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
