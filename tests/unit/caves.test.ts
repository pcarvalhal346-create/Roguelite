import assert from 'node:assert/strict';
import { test } from 'node:test';
import { places, story, visit } from '../../src/campaign/atlas.ts';
import { gameConfig } from '../../src/config/index.ts';
import { World } from '../../src/world/world.ts';
import { tasksOf } from '../../src/world/tasks.ts';
import { intent, run } from './helpers.ts';

const caves = story.filter(({ cave }) => cave);
const enter = (place = caves[0]!): World => {
  const world = new World({ ...gameConfig, zone: visit(place, 0, 0, place.level, story.indexOf(place), true).zone });
  world.leavable = true;
  return world;
};
const beat = (world: World): void => {
  world.waiting.length = 0;
  world.ambushes.length = 0;
  for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e9, { x: 0, z: 1 }, 0);
  world.keepsakes.length = 0;
  run(world, 3);
};
const go = (world: World, at: { x: number; z: number }): void => {
  Object.assign(world.player.pos, at);
  Object.assign(world.player.prevPos, at);
};

test('todas as grutas têm uma arca, e nenhuma tem saída à vista', () => {
  assert.ok(caves.length > 10);
  for (const place of caves) for (const times of [0, 1]) {
    const { zone } = visit(place, 0, times, place.level, story.indexOf(place), true);
    assert.ok(zone.hollow && !zone.way && !zone.back, place.id);
    assert.ok(zone.chests!.length > 0, `${place.id}: sem arca`);
  }
});

test('de uma gruta só se sai depois do último inimigo e da última arca, e de onde se estiver', () => {
  const world = enter();
  go(world, world.zone.exit);
  run(world, 1.5);
  assert.notEqual(world.atHand?.kind, 'leave');
  beat(world);
  assert.ok(world.cleared && !world.finished, 'ainda há arcas');
  go(world, world.zone.exit);
  run(world, 2);
  assert.equal(world.phase, 'playing', 'pisar o fundo não faz sair');
  assert.notEqual(world.atHand?.kind, 'leave');
  assert.ok(tasksOf(world).some(({ text, done }) => /chest/.test(text) && !done), 'diz-se o que falta');
  for (const chest of [...world.chests]) {
    assert.deepEqual(world.goal, world.chests.length === 1 ? chest.at : world.goal, 'aponta-se para a que falta');
    go(world, { x: chest.at.x + 1.3, z: chest.at.z });
    world.step(1 / 60, intent({ open: true }));
  }
  assert.equal(world.chests.length, 0);
  world.step(1 / 60, intent({ open: true }));
  assert.equal(world.phase, 'playing', 'quem carrega duas vezes para abrir a arca não sai sem querer');
  run(world, 1.5);
  assert.equal(world.atHand?.kind, 'leave');
  world.step(1 / 60, intent({ open: true }));
  assert.equal(world.phase, 'won');
});

test('o último andar de uma masmorra acaba com o mesmo botão', () => {
  const dungeon = places.find(({ kind }) => kind === 'dungeon')!;
  const world = new World({ ...gameConfig, zone: visit(dungeon, dungeon.floors - 1, 0, dungeon.level).zone });
  world.leavable = true;
  beat(world);
  for (const chest of [...world.chests]) {
    go(world, { x: chest.at.x + 1.3, z: chest.at.z });
    world.step(1 / 60, intent({ open: true }));
  }
  go(world, world.zone.playerStart);
  run(world, 1.5);
  assert.ok(world.finished, 'tudo feito');
  assert.equal(world.atHand?.kind, 'leave');
  world.step(1 / 60, intent({ open: true }));
  assert.equal(world.phase, 'won');
});
