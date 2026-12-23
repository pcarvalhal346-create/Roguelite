import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campaign, configFor, gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { STORY } from '../../src/story/index.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { count, intent } from './helpers.ts';

const { radius } = gameConfig.player;
const [bosque, adro] = [configFor(campaign[1]!), configFor(campaign[2]!)];

for (const zone of campaign) {
  test(`"${zone.name}" está bem montada`, () => {
    const { terrain, enemies } = new World(configFor(zone));
    for (const at of [zone.playerStart, zone.exit, ...zone.memories.map((m) => m.at)]) assert.ok(terrain.isFree(at, radius), JSON.stringify(at));
    for (const { pos, config, patrol } of enemies) {
      assert.ok([pos, ...patrol].every((p) => terrain.isFree(p, config.radius)), `${config.name} em ${JSON.stringify(pos)}`);
    }
    for (const { at } of zone.turn?.summons ?? []) assert.ok(terrain.isFree(at, 0.6), JSON.stringify(at));
    // Cada memória só se alcança depois de um grupo que existe.
    const groups = new Set(zone.enemies.map((e) => e.group));
    for (const { after } of zone.memories) assert.ok(groups.has(after) && [...groups].some((g) => g > after));
    for (const grove of zone.scenery.groves) assert.ok(distanceToUnion(vec(grove.x, grove.z), zone.ground) > grove.radius - 2.6, `mata em ${grove.x}, ${grove.z}`);
    for (const name of [...Object.values(zone.story), ...zone.memories.map((m) => m.story)]) assert.ok(name in STORY, `falta a cutscene "${name}"`);
  });
}

/** Tira do caminho os inimigos até ao grupo dado. */
const clear = (world: World, group: number) => {
  for (const enemy of [...world.enemies]) if (enemy.group <= group) world.hurtEnemy(enemy, 1e6, vec(0, 1), 0);
};

test('o vão do bosque não se passa a pé, e passa-se com o Time Shift', () => {
  const world = new World({ ...bosque, zone: { ...bosque.zone, enemies: [], playerStart: vec(-17, -30.4) } });
  const { player } = world;
  const across = vec(-21.8, -33.7);
  for (let i = 0; i < 120; i++) world.step(STEP, intent({ heading: vec(-0.82, -0.57) }));
  assert.ok(distance(player.pos, across) > 3, 'passou a andar');
  for (let i = 0; i < 20; i++) world.step(STEP, intent({ dodge: i === 0, dodgeDir: vec(-0.82, -0.57) }));
  assert.ok(distance(player.pos, across) > 2.5, 'passou a esquivar');
  player.skills.add('shift');
  player.mana = 100;
  world.step(STEP, intent({ skill: { id: 'shift', at: across } }));
  for (let i = 0; i < 10; i++) world.step(STEP, intent());
  assert.ok(distance(player.pos, across) < 1, `ficou em ${JSON.stringify(player.pos)}`);
});

test('a memória só aparece no caminho depois do combate, e fica recordada', () => {
  const world = new World(bosque);
  const seen = count(world, 'memoryFound');
  const [first] = bosque.zone.memories;
  assert.equal(world.goal, null);
  clear(world, 1);
  assert.deepEqual(world.goal, first!.at);
  Object.assign(world.player.pos, first!.at);
  world.step(STEP, intent());
  assert.equal(seen.memoryFound, 1);
  assert.ok(world.player.skills.has('shift'));
  assert.equal(world.goal, null, 'a memória seguinte ainda está guardada');
});

test('recomeça-se na última memória, com o que já se recordou e sem quem ficou para trás', () => {
  const world = new World(bosque, 2);
  const [, last] = bosque.zone.memories;
  assert.deepEqual({ ...world.player.pos }, last!.at);
  assert.deepEqual([...world.player.skills], ['shift', 'stasis']);
  assert.ok(world.enemies.every((e) => e.group > last!.after));
  assert.equal(world.enemyTotal, world.enemies.length);
  clear(world, 9);
  assert.deepEqual(world.goal, bosque.zone.exit);
});

test('a meia vida, o Guardião levanta os caídos, que só se mexem quando ele acabar', () => {
  const world = new World(adro);
  const boss = world.boss!;
  const { turnTime } = boss.config.boss!;
  const summoned = adro.zone.turn!.summons.length;
  world.hurtEnemy(boss, 1e6, vec(0, 1), 0);
  assert.equal(boss.health, boss.config.maxHealth / 2);
  assert.ok(world.player.skills.has('collapse'));
  assert.equal(world.enemies.length, 1 + summoned);
  for (let t = 0; t < turnTime - 0.1; t += STEP) world.step(STEP, intent());
  assert.ok(world.enemies.every((e) => e.state === 'turning'));
  assert.equal(world.player.health, 100);
  for (let t = 0; t < 0.3; t += STEP) world.step(STEP, intent());
  assert.ok(world.enemies.every((e) => e.state !== 'turning'));
  world.hurtEnemy(boss, 1e6, vec(0, 1), 0);
  assert.equal(world.enemiesLeft, 0, 'sem ele, caem todos');
  assert.ok(world.cleared);
});
