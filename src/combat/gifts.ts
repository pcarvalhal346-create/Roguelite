import type { EnemyConfig, SpawnConfig } from '../config/index.ts';
import { add, angleOf, copy, distance, fromAngle, scale, sub, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/gifts.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
import { placeHazard } from './hazards.ts';

/** O que um inimigo de elite sabe fazer a mais. Está sempre escrito por cima dele: ninguém é apanhado de surpresa. */
export type Gift = keyof typeof data.list;
export const GIFTS = data.list;
export const ALL_GIFTS = Object.keys(data.list) as Gift[];
/** Os que calham a quem se destaca. O resto nasce com quem o tem. */
const DRAWN = ALL_GIFTS.filter((gift) => gift !== 'returning');

/** Quantos dons tem quem se destaca: mais à medida que a história avança. `extra` vem da dificuldade e das regras da descida. */
export function giftCount(level: number, champion: boolean, extra: number): number {
  if (level < data.from) return 0;
  const [second, third] = data.steps as [number, number];
  return Math.min(data.most, 1 + (champion && level >= second ? 1 : 0) + (level >= third ? 1 : 0) + extra);
}

/** Sorteia-os. A mesma semente dá sempre os mesmos, para quem recomeça encontrar quem já conhece. */
export function giftsFor({ elite, champion, gifts, curse }: SpawnConfig, { boss, innate = [], keepAway, attacks }: EnemyConfig, level: number, extra: number, seed: number): Gift[] {
  if (gifts) return [...new Set([...gifts, ...innate])];
  if (!elite || boss) return [...new Set([...(curse ? [curse] : []), ...innate])];
  const random = createRandom(seed);
  // Quem luta de longe não quer vir para o pé de Lucius, e quem já aparece do nada não precisa.
  const apt = DRAWN.filter((gift) => !innate.includes(gift) && (gift !== 'skipping' || (keepAway === undefined && !attacks.some(({ kind }) => kind === 'blink'))));
  const drawn = Array.from({ length: giftCount(level, champion !== undefined, extra) }, () => apt.splice(Math.floor(random() * apt.length), 1)[0]!);
  return [...new Set([...innate, ...(curse ? [curse] : []), ...drawn])].slice(0, data.most);
}

/** Um passo do que cada dom faz sozinho. Corre no tempo do inimigo: em Stasis, nada disto anda. */
export function stepGifts(enemy: Enemy, world: World, dt: number): void {
  if (enemy.gifts.size === 0 || !enemy.solid || enemy.state === 'turning') return;
  enemy.unhurt += dt;
  const { player } = world;
  const { maxHealth, attacks } = enemy.config;

  if (enemy.gifts.has('warded') && enemy.ward <= 0 && (enemy.wardRest -= dt) <= 0) {
    enemy.ward = Math.round(maxHealth * GIFTS.warded.share);
    world.events.emit('wardRaised', { enemy });
  }
  enemy.mending = enemy.gifts.has('mending') && enemy.unhurt > GIFTS.mending.wait && enemy.health < maxHealth;
  if (enemy.mending) enemy.health = Math.min(maxHealth, enemy.health + maxHealth * GIFTS.mending.rate * dt);
  if (!enemy.engaged || !player.alive || player.rewinding) return;

  if (enemy.gifts.has('calling') && !enemy.called && enemy.health <= maxHealth * GIFTS.calling.at) {
    enemy.called = true;
    world.call(enemy, GIFTS.calling.count);
  }
  const ready = (gift: 'tolling' | 'skipping'): boolean => {
    const left = (enemy.cooldowns.get(gift) ?? GIFTS[gift].every * 0.5) - dt;
    enemy.cooldowns.set(gift, Math.max(0, left));
    return left <= 0;
  };
  if (enemy.gifts.has('tolling') && ready('tolling') && distance(enemy.pos, player.pos) < GIFTS.tolling.within) {
    const { every, radius, fuse, share } = GIFTS.tolling;
    enemy.cooldowns.set('tolling', every);
    placeHazard(world, enemy, { radius, fuse, damage: Math.round(attacks[0]!.damage * share) }, player.pos);
  }
  if (enemy.gifts.has('skipping') && ready('skipping') && enemy.state === 'chase' && distance(enemy.pos, player.pos) > GIFTS.skipping.beyond) {
    const to = beside(enemy, world);
    if (!to) return;
    enemy.cooldowns.set('skipping', GIFTS.skipping.every);
    const from = copy(vec(), enemy.pos);
    for (const at of [enemy.pos, enemy.prevPos]) copy(at, to);
    // Chega e ainda tem de reparar onde está: há sempre tempo de reagir.
    enemy.enter('chase');
    enemy.facing = angleOf(sub(player.pos, to));
    world.events.emit('enemySkipped', { enemy, from, to });
  }
}

/** Um sítio livre ao pé de Lucius, de preferência fora da frente dele. */
function beside({ config: { radius }, girth }: Enemy, { player, terrain, random }: World): Vec2 | null {
  const reach = radius + player.config.radius + 1.5;
  for (let i = 0; i < 10; i++) {
    const at = add(player.pos, scale(fromAngle(player.facing + Math.PI + (random() - 0.5) * (1.4 + i * 0.5)), reach));
    if (terrain.isFree(at, girth)) return at;
  }
  return null;
}

/** Que parte do dano chega a este inimigo, com alguém ao pé a protegê-lo. */
export function shelterOf(enemy: Enemy, { enemies }: World): number {
  const { radius, share } = GIFTS.sheltering;
  return enemies.some((other) => other !== enemy && other.solid && other.gifts.has('sheltering') && distance(other.pos, enemy.pos) < radius) ? share : 1;
}

/** Que parte do vidro ainda está inteira, de 0 a 1. */
export const wardShare = ({ ward, config }: Enemy): number => Math.max(0, ward / (config.maxHealth * GIFTS.warded.share));

/** O vidro leva primeiro. Devolve o que passa para a carne. */
export function throughWard(enemy: Enemy, world: World, amount: number): number {
  if (enemy.ward <= 0) return amount;
  const taken = Math.min(enemy.ward, amount);
  enemy.ward -= taken;
  const broke = enemy.ward <= 0;
  world.events.emit('wardStruck', { enemy, amount: taken, broke });
  if (broke) {
    enemy.wardRest = GIFTS.warded.rest;
    world.stunEnemy(enemy, GIFTS.warded.stun);
  }
  return amount - taken;
}

/** O golpe acertou em Lucius: há quem beba com isso. */
export function drink(enemy: Enemy, world: World): void {
  if (!enemy.gifts.has('thirsty') || !enemy.alive) return;
  const { mana, heal } = GIFTS.thirsty;
  const amount = Math.round(Math.min(world.player.mana, mana));
  world.player.gainMana(-amount);
  enemy.health = Math.min(enemy.config.maxHealth, enemy.health + enemy.config.maxHealth * heal);
  world.events.emit('manaDrunk', { enemy, amount });
}

/** Caiu, mas ainda tem uma coisa a dizer. */
export function lastWord(enemy: Enemy, world: World): void {
  if (!enemy.gifts.has('lastword') || enemy.spent) return;
  const { radius, fuse, share } = GIFTS.lastword;
  // Sem dono: quem o fez já cá não está para o levar com ele.
  placeHazard(world, null, { radius, fuse, damage: Math.round(enemy.config.attacks[0]!.damage * share) }, enemy.pos);
}
