import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isThreatened } from '../../src/combat/shapes.ts';
import { gameConfig, validate } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { arena, intent, run } from './helpers.ts';

const warrior = gameConfig.enemies.warrior!;
const bolt = gameConfig.abilities.temporalBolt;
const [slash, lunge] = warrior.attacks;

test('o Temporal Bolt tira vida ao inimigo e devolve mana', () => {
  const world = arena({ enemies: [{ at: vec(0, -6) }] });
  world.player.mana = 50;
  run(world, 0.6, intent({ attack: true, aim: vec(0, -6) }));
  assert.ok(world.enemies[0]!.health < warrior.maxHealth);
  assert.ok(world.player.mana > 50 + 0.6 * world.player.config.manaRegen);
});

test('os pilares travam projéteis', () => {
  const world = arena({ enemies: [{ at: vec(0, -8) }], pillars: [{ at: vec(0, -4) }] });
  let blocked = 0;
  world.events.on('projectileEnded', ({ reason }) => (blocked += reason === 'obstacle' ? 1 : 0));
  run(world, 0.5, intent({ attack: true, aim: vec(0, -8) }));
  assert.ok(blocked > 0);
  assert.equal(world.stats.hits, 0);
});

test('a cadência respeita o cooldown', () => {
  const world = arena();
  run(world, 3, intent({ attack: true }));
  assert.ok(Math.abs(world.stats.shots - 3 / bolt.cooldown) <= 1, String(world.stats.shots));
});

test('disparar abranda, e por isso tem um preço', () => {
  const free = arena();
  const firing = arena();
  run(free, 1, intent({ moveTo: vec(15, 0) }));
  run(firing, 1, intent({ moveTo: vec(15, 0), attack: true }));
  assert.ok(firing.player.pos.x < free.player.pos.x * 0.8);
});

test('a esquiva gasta mana, evita o golpe e falha sem mana', () => {
  const world = arena();
  run(world, 0.1, intent({ dodge: true }));
  assert.ok(world.player.mana < 100);
  let evaded = 0;
  world.events.on('playerEvaded', () => evaded++);
  assert.equal(world.hurtPlayer(20), false);
  assert.equal(world.player.health, 100);
  assert.equal(evaded, 1);

  let denied = 0;
  world.events.on('manaDenied', () => denied++);
  run(world, 1);
  world.player.mana = 0;
  const before = { ...world.player.pos };
  run(world, 0.2, intent({ dodge: true }));
  assert.equal(denied, 1);
  assert.ok(distance(before, world.player.pos) < 0.01);
});

test('dois golpes seguidos não somam dano no mesmo instante', () => {
  const world = arena();
  world.hurtPlayer(10);
  world.hurtPlayer(10);
  assert.equal(world.player.health, 90);
});

test('a vida só volta fora de combate', () => {
  const calm = arena();
  calm.hurtPlayer(50);
  run(calm, 5);
  assert.ok(calm.player.health > 60);

  const fighting = arena({ enemies: [{ at: vec(0, -9) }] });
  fighting.player.health = 50;
  fighting.alertGroup(1);
  fighting.enemies[0]!.stunLeft = 10;
  fighting.enemies[0]!.enter('stunned');
  run(fighting, 5);
  assert.equal(fighting.player.health, 50);
});

test('a área mostrada é a área que magoa', () => {
  const origin = vec();
  const north = vec(0, -1);
  assert.ok(isThreatened(slash!, origin, north, vec(0, -2), 0.45));
  assert.ok(!isThreatened(slash!, origin, north, vec(0, 2), 0.45), 'atrás do guarda é seguro');
  assert.ok(isThreatened(lunge!, origin, north, vec(0, -8), 0.45));
  assert.ok(!isThreatened(lunge!, origin, north, vec(2, -8), 0.45), 'ao lado da linha é seguro');
});

test('um ataque de tipo desconhecido é recusado ao carregar', () => {
  const broken = structuredClone(gameConfig);
  (broken.enemies.warrior!.attacks[0] as { kind: string }).kind = 'magia';
  assert.throws(() => validate(broken), /tipo desconhecido "magia"/);
});
