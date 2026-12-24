import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_GIFTS, type Gift, giftCount, GIFTS, wardShare } from '../../src/combat/gifts.ts';
import { distance, vec } from '../../src/core/math.ts';
import type { Enemy } from '../../src/entities/enemy.ts';
import type { World } from '../../src/world/world.ts';
import type { SpawnConfig } from '../../src/config/index.ts';
import { arena, intent, run } from './helpers.ts';

/** Um guarda de elite com estes dons, a esta distância de Lucius, e mais quem se quiser. */
function facing(gifts: Gift[], away = 3, others: SpawnConfig[] = []): { world: World; elder: Enemy } {
  const start = vec(-17, 0);
  const world = arena({ start, zone: { enemies: [{ type: 'warrior', group: 1, at: vec(start.x + away, 0), patrol: [], elite: true, gifts }, ...others] } });
  return { world, elder: world.enemies[0]! };
}
const hit = (world: World, enemy: Enemy, amount: number) => world.hurtEnemy(enemy, amount, vec(1, 0), 0);

test('os dons chegam aos poucos: ninguém no princípio, e nunca mais de três', () => {
  assert.equal(giftCount(1, true, 1), 0);
  assert.deepEqual([giftCount(6, false, 0), giftCount(20, false, 0), giftCount(20, true, 0), giftCount(35, true, 0)], [1, 1, 2, 3]);
  assert.equal(giftCount(40, true, 5), 3);
  assert.equal(giftCount(10, false, 1), 2, 'a dificuldade junta um');
});

test('o vidro leva primeiro, estala com quem o tem, e volta mais tarde', () => {
  const { world, elder } = facing(['warded'], 30);
  run(world, 0.1);
  assert.equal(wardShare(elder), 1);
  const full = elder.health;
  const glass = elder.ward;
  hit(world, elder, glass - 1);
  assert.deepEqual([elder.health, elder.state === 'stunned'], [full, false]);
  hit(world, elder, 11);
  assert.equal(elder.health, full - 10, 'o que sobra passa');
  assert.equal(elder.state, 'stunned');
  run(world, GIFTS.warded.rest - 1);
  assert.equal(elder.ward, 0);
  run(world, 1.2);
  assert.equal(wardShare(elder), 1);
});

test('o tempo emprestado conta o golpe inteiro, mesmo com vidro pelo meio, e cobra-se por dentro dele', () => {
  const { world, elder } = facing(['warded'], 30);
  run(world, 0.1);
  world.lend(elder);
  const [full, glass] = [elder.health, elder.ward];
  hit(world, elder, 20);
  assert.ok(elder.debt!.owed > 0);
  run(world, world.player.abilities.debt.term + 0.1);
  assert.ok(elder.health < full);
  assert.equal(elder.ward, glass - 20);
});

test('sara quem fica em paz, e para assim que leva', () => {
  const { world, elder } = facing(['mending'], 30);
  hit(world, elder, 60);
  const low = elder.health;
  run(world, GIFTS.mending.wait - 0.5);
  assert.equal(elder.health, low);
  run(world, 2);
  assert.ok(elder.health > low && elder.mending);
  hit(world, elder, 1);
  run(world, 0.1);
  assert.ok(!elder.mending);
});

test('chama dois quando já vai a meio, uma vez só', () => {
  const { world, elder } = facing(['calling'], 6);
  hit(world, elder, elder.config.maxHealth * 0.5);
  run(world, 0.1);
  assert.equal(world.enemies.length, 3);
  assert.ok(world.enemies.slice(1).every((e) => e.weakened && e.gifts.size === 0 && e.group === elder.group));
  run(world, 3);
  assert.equal(world.enemies.length, 3);
});

test('salta para o lado de quem foge dele, e nunca bate no mesmo instante em que chega', () => {
  const { world, elder } = facing(['skipping'], 9);
  world.alertGroup(1);
  let to: number | null = null;
  world.events.on('enemySkipped', ({ enemy }) => (to = distance(enemy.pos, world.player.pos)));
  let struck: number | null = null;
  let skippedAt = 0;
  for (let i = 0; i < 60 * 6 && struck === null; i++) {
    // Mantém-no longe: assim só lá chega a saltar.
    if (to === null) elder.pos.x = Math.max(elder.pos.x, -9);
    world.step(1 / 60, intent());
    if (to !== null && !skippedAt) skippedAt = world.stats.time;
    if (skippedAt && elder.attack?.phase === 'strike') struck = world.stats.time;
  }
  assert.ok(to !== null && to < 4);
  assert.ok(struck! - skippedAt > 0.45, `tempo para reagir: ${struck! - skippedAt}`);
});

test('quem está no círculo de quem protege leva metade', () => {
  const near = { type: 'warrior', group: 1, at: vec(14, 2), patrol: [] };
  const { world } = facing(['sheltering'], 30, [near]);
  const [elder, guarded] = world.enemies as [Enemy, Enemy];
  const before = [elder.health, guarded.health];
  for (const enemy of [elder, guarded]) hit(world, enemy, 20);
  assert.deepEqual([before[0]! - elder.health, before[1]! - guarded.health], [20, 10], 'a si próprio não se protege');
});

test('a última palavra fica no chão, com tempo para sair de cima', () => {
  const { world, elder } = facing(['lastword'], 2);
  hit(world, elder, 1e6);
  const [word] = world.hazards;
  assert.ok(word && word.fuse >= 1 && distance(word.at, elder.pos) < 0.1);
  const full = world.player.health;
  run(world, word.fuse + 0.1);
  assert.ok(world.player.health < full);
});

test('os golpes de quem tem sede levam mana e fecham-lhe as feridas', () => {
  const { world, elder } = facing(['thirsty'], 30);
  hit(world, elder, 80);
  const [mana, health] = [world.player.mana, elder.health];
  assert.ok(world.hurtPlayer(5, elder));
  assert.equal(world.player.mana, mana - GIFTS.thirsty.mana);
  assert.ok(elder.health > health);
});

test('cada dom tem nome e diz o que faz', () => {
  for (const gift of ALL_GIFTS) assert.ok(GIFTS[gift].name && GIFTS[gift].text.length < 80, gift);
});

test('quem nasceu de um segundo devolvido volta uma vez para onde estava, e à segunda fica', () => {
  const start = vec(-17, 0);
  const world = arena({ start, zone: { enemies: [{ type: 'taken', group: 1, at: vec(13, 0), patrol: [] }] } });
  const taken = world.enemies[0]!;
  run(world, 1);
  const was = vec(taken.pos.x, taken.pos.z);
  taken.pos.x += 3;
  hit(world, taken, 1e6);
  assert.ok(taken.alive && distance(taken.pos, was) < 0.2, 'recuou');
  assert.equal(taken.health, Math.round(taken.config.maxHealth * GIFTS.returning.health));
  assert.ok(!world.cleared);
  hit(world, taken, 1e6);
  assert.ok(!taken.alive);
});

test('Borrowed Time fecha a conta: quem cai com ela já não volta', () => {
  const world = arena({ start: vec(-17, 0), zone: { enemies: [{ type: 'taken', group: 1, at: vec(13, 0), patrol: [] }] } });
  const taken = world.enemies[0]!;
  world.lend(taken);
  hit(world, taken, taken.config.maxHealth * 0.96);
  run(world, world.player.abilities.debt.term + 0.2);
  assert.ok(!taken.alive);
});
