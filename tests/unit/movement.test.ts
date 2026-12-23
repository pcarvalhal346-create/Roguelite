import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { arena, intent, run } from './helpers.ts';

test('um clique leva Lucius ao destino e ele para lá', () => {
  const world = arena();
  run(world, 1.5, intent({ moveTo: vec(5, 0) }));
  assert.ok(distance(world.player.pos, vec(5, 0)) < 0.1);
  assert.equal(world.player.moveTarget, null);
});

test('Lucius contorna um pilar em vez de ficar preso nele', () => {
  const world = arena({ pillars: [{ at: vec(3, 0), radius: 1.2 }] });
  run(world, 2.5, intent({ moveTo: vec(6, 0) }));
  assert.ok(distance(world.player.pos, vec(6, 0)) < 0.1, JSON.stringify(world.player.pos));
});

test('um clique no vazio leva à borda, nunca para fora do chão', () => {
  const world = arena();
  run(world, 5, intent({ moveTo: vec(0, -60) }));
  assert.ok(distanceToUnion(world.player.pos, world.terrain.ground) <= -world.player.config.radius + 1e-3);
  assert.ok(world.player.pos.z < -19);
});

test('esquivar contra um pilar nunca o atravessa', () => {
  const world = arena({ pillars: [{ at: vec(0, -2) }] });
  run(world, 0.4, intent({ dodge: true, aim: vec(0, -10) }));
  assert.ok(distance(world.player.pos, vec(0, -2)) >= 0.8 + world.player.config.radius - 1e-3);
});

test('na zona real, há caminho a pé do início até à saída', () => {
  const world = new World({ ...gameConfig, zone: { ...gameConfig.zone, enemies: [] } });
  run(world, 15, intent({ moveTo: world.zone.exit }));
  assert.equal(world.phase, 'won');
});
