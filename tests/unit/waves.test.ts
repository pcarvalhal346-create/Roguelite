import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AttackConfig, GameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { type Enemy, startAttack } from '../../src/entities/enemy.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const foe = (at: { x: number; z: number }, more = {}) => ({ type: 'warrior', group: 1, at, patrol: [], ...more });
const slay = (world: World, enemy: Enemy) => world.hurtEnemy(enemy, 1e6, vec(0, 1), 0);
const ruled = (world: World, rules: GameConfig['rules']) => {
  const { player } = world;
  return new World({ player: player.config, abilities: player.abilities, traits: player.traits, enemies: { warrior: { ...world.enemies[0]!.config } }, zone: world.zone, rules });
};

test('a segunda vaga só se levanta quando a primeira cai, e a saída espera por ela', () => {
  const world = arena({ zone: { enemies: [foe(vec(8, 0)), foe(vec(-8, 0), { wave: 1 })] } });
  const seen = count(world, 'waveRose', 'zoneCleared');
  assert.deepEqual([world.enemies.length, world.enemyTotal, world.enemiesLeft], [1, 2, 2]);
  slay(world, world.enemies[0]!);
  assert.deepEqual(seen, { waveRose: 1, zoneCleared: 0 });
  const [, second] = world.enemies;
  assert.equal(second!.state, 'turning');
  world.hurtEnemy(second!, 10, vec(0, 1), 0);
  assert.equal(second!.health, second!.config.maxHealth, 'a levantar-se ainda não se fere');
  run(world, 1.3);
  assert.notEqual(second!.state, 'turning');
  slay(world, second!);
  assert.equal(seen.zoneCleared, 1);
});

test('uma emboscada só rebenta quando Lucius lá chega; um sino toca quando o grupo cai', () => {
  const world = arena({ zone: { enemies: [foe(vec(12, 0), { wave: 1 })], ambushes: [{ group: 1, at: vec(9, 0), radius: 2, bell: true }] } });
  const seen = count(world, 'ambushed', 'bellRung');
  run(world, 1);
  assert.equal(world.enemies.length, 0);
  assert.equal(world.cleared, false);
  Object.assign(world.player.pos, vec(8, 0));
  world.step(STEP, intent());
  assert.deepEqual([seen.ambushed, seen.bellRung, world.enemies.length], [1, 0, 1]);
  run(world, 1.3);
  slay(world, world.enemies[0]!);
  assert.equal(seen.bellRung, 1);
});

test('quem está fora do caminho não fecha a saída', () => {
  const world = arena({ zone: { enemies: [foe(vec(8, 0)), foe(vec(-8, 0), { group: 2, optional: true })] } });
  slay(world, world.enemies[0]!);
  assert.ok(world.cleared);
  assert.equal(world.enemyTotal, 1);
});

test('com "again", cada caído volta uma vez, mais fraco', () => {
  const world = ruled(arena({ enemies: [{ at: vec(8, 0) }] }), { again: true });
  slay(world, world.enemies[0]!);
  assert.equal(world.cleared, false);
  const risen = world.enemies.find((e) => e.alive)!;
  assert.ok(risen.health < risen.config.maxHealth / 2);
  run(world, 1.3);
  slay(world, risen);
  assert.ok(world.cleared);
});

test('com "shadow", quem fica parado é apanhado pelo próprio holograma; quem anda não', () => {
  const still = ruled(arena({ enemies: [{ at: vec(9, 0) }] }), { shadow: true });
  still.enemies[0]!.config.attacks.length = 0;
  still.alertGroup(1);
  run(still, 0.4);
  assert.equal(still.player.health, still.player.config.maxHealth);
  run(still, 1);
  assert.ok(still.player.health < still.player.config.maxHealth);
});

const strikeWith = (attack: Partial<AttackConfig>, at = vec(0, -6)) => {
  const world = arena({ enemies: [{ at }], start: vec(0, 0) });
  const [enemy] = world.enemies;
  const config = { id: 'x', minRange: 0, maxRange: 30, reach: 12, windup: 0.1, trackFraction: 0, recover: 0.5, cooldown: 9, damage: 5, ...attack } as AttackConfig;
  enemy!.enter('attack');
  enemy!.attack = startAttack(config, enemy!.pos, vec(0, 1));
  return { world, enemy: enemy! };
};

test('uma salva abre-se em leque, e cada volta da espiral roda', () => {
  const { world } = strikeWith({ kind: 'shot', speed: 5, width: 0.5, count: 5, spread: 60, volleys: 2, every: 0.2, twist: 10 });
  run(world, 0.2);
  assert.equal(world.projectiles.length, 5);
  assert.equal(new Set(world.projectiles.map((p) => p.dir.x.toFixed(3))).size, 5);
  run(world, 0.2);
  assert.equal(world.projectiles.length, 10);
});

for (const [pattern, expected] of [['line', 6], ['spiral', 6], ['rain', 3], ['self', 1]] as const) {
  test(`padrão "${pattern}": os círculos aparecem todos de uma vez, à vista`, () => {
    const { world, enemy } = strikeWith({ kind: 'chimes', pattern, count: pattern === 'self' ? 1 : 3, every: 0.2, fuse: 1, radius: 1.5, ring: 6, lanes: 2, spread: 50 });
    run(world, 0.15);
    assert.equal(world.hazards.length, expected);
    assert.ok(world.hazards.every(({ at }) => world.terrain.isFree(at, 0) || pattern !== 'rain'));
    if (pattern === 'self') assert.ok(distance(world.hazards[0]!.at, enemy.pos) < 0.1);
  });
}

test('quem rebenta consigo desaparece com o círculo, e o círculo magoa na mesma', () => {
  const { world, enemy } = strikeWith({ kind: 'chimes', pattern: 'self', count: 1, every: 0, fuse: 0.5, radius: 3, spent: true }, vec(0, -2));
  run(world, 0.4);
  assert.ok(enemy.alive);
  run(world, 0.4);
  assert.equal(enemy.alive, false);
  assert.ok(world.player.health < world.player.config.maxHealth);
});

test('o terceiro golpe seguido é maior; parar perde a sequência', () => {
  const world = arena();
  const casts: boolean[] = [];
  world.events.on('playerCast', ({ finisher }) => casts.push(finisher));
  run(world, 1.35, intent({ attack: true }));
  assert.deepEqual(casts.slice(0, 3), [false, false, true]);
  const paused = arena();
  const seen: boolean[] = [];
  paused.events.on('playerCast', ({ finisher }) => seen.push(finisher));
  for (let i = 0; i < 4; i++) {
    run(paused, 0.1, intent({ attack: true }));
    run(paused, 1.4);
  }
  assert.ok(seen.length >= 4 && !seen.includes(true));
});

const bossArena = (boss: object) => {
  const world = arena({ enemies: [{ at: vec(0, -3), type: 'guardian' }] });
  const { player, zone } = world;
  const base = world.enemies[0]!.config;
  return new World({ player: player.config, abilities: player.abilities, traits: player.traits, zone, enemies: { guardian: { ...base, attacks: base.attacks.map((a) => ({ ...a, damage: 0 })), boss: { ...base.boss!, turnsAt: 0.95, turnTime: 0.1, ...boss } } } });
};

test('um guardião que sabe voltar atrás recupera o que perdeu há pouco, e só as vezes marcadas', () => {
  const world = bossArena({ rewindsAt: [0.5] });
  const boss = world.boss!;
  const seen = count(world, 'enemyRewound');
  world.hurtEnemy(boss, boss.config.maxHealth * 0.06, vec(0, 1), 0);
  run(world, 1);
  world.hurtEnemy(boss, boss.config.maxHealth * 0.55, vec(0, 1), 0);
  assert.equal(seen.enemyRewound, 1);
  assert.ok(boss.health > boss.config.maxHealth * 0.6);
  world.hurtEnemy(boss, boss.config.maxHealth * 0.3, vec(0, 1), 0);
  assert.equal(seen.enemyRewound, 1);
});

test('o pai não se vence: só pára quando alguém fica quieto ao lado dele até quatro', () => {
  const world = bossArena({ vigil: { radius: 4, seconds: 4 } });
  const boss = world.boss!;
  const counted: number[] = [];
  world.events.on('counted', ({ seconds }) => counted.push(seconds));
  world.hurtEnemy(boss, boss.config.maxHealth * 0.1, vec(0, 1), 0);
  run(world, 5);
  assert.ok(boss.alive, 'antes de o vencer, ficar parado não chega');
  for (let i = 0; i < 3; i++) world.hurtEnemy(boss, 1e6, vec(0, 1), 0);
  assert.equal(boss.health, boss.config.maxHealth);
  const beside = () => Object.assign(world.player.pos, { x: boss.pos.x + 2, z: boss.pos.z });
  beside();
  for (let t = 0; t < 2.9; t += STEP) world.step(STEP, intent());
  assert.deepEqual(counted, [1, 2]);
  run(world, 0.1, intent({ attack: true }));
  assert.equal(counted.at(-1), 0, 'atacar recomeça a conta');
  beside();
  run(world, 5.2);
  assert.deepEqual(counted.slice(-3), [2, 3, 4]);
  assert.equal(boss.alive, false);
});
