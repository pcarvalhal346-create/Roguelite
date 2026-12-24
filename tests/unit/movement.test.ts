import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { distance, length, vec } from '../../src/core/math.ts';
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

test('o manípulo manda na direção e na intensidade, e apaga o destino do rato', () => {
  const [full, half, over] = [1, 0.5, 5].map((strength) => {
    const world = arena();
    run(world, 0.2, intent({ moveTo: vec(-9, 0) }));
    world.player.pos.x = 0;
    run(world, 1, intent({ heading: vec(strength, 0) }));
    assert.equal(world.player.moveTarget, null);
    return world.player.pos.x;
  });
  assert.ok(Math.abs(full! - gameConfig.player.moveSpeed) < 0.5, String(full));
  assert.ok(Math.abs(half! / full! - 0.5) < 0.06, String(half));
  assert.equal(over, full, 'mais do que 1 vale 1');
});

test('largar o manípulo, ou deixá-lo ao centro, para Lucius sem o desviar', () => {
  for (const heading of [null, vec()]) {
    const world = arena();
    run(world, 0.5, intent({ heading: vec(1, 0) }));
    const { x } = world.player.pos;
    run(world, 1, intent({ heading }));
    assert.ok(world.player.pos.x > x && world.player.pos.x < x + 0.6);
    assert.equal(world.player.pos.z, 0);
    assert.ok(length(world.player.velocity) < 0.05);
  }
});

test('com o manípulo Lucius desliza nos pilares e nas margens', () => {
  const pillar = arena({ pillars: [{ at: vec(3, 0.2) }] });
  run(pillar, 2, intent({ heading: vec(1, 0) }));
  assert.ok(pillar.player.pos.x > 7, JSON.stringify(pillar.player.pos));

  const edge = arena({ start: vec(19, 0) });
  run(edge, 1.5, intent({ heading: vec(0.5, -0.86) }));
  assert.ok(edge.player.pos.z < -4, JSON.stringify(edge.player.pos));
  assert.ok(length(edge.player.pos) <= 20 - edge.player.config.radius + 1e-3);
});

test('com o manípulo, Lucius sai de entre dois obstáculos em vez de lá ficar encravado', () => {
  const wedge = [{ at: vec(3, -0.95) }, { at: vec(3, 0.95) }];
  const world = arena({ pillars: wedge });
  run(world, 3, intent({ heading: vec(1, 0) }));
  assert.ok(world.player.pos.x > 5, JSON.stringify(world.player.pos));

  const wall = arena({ pillars: Array.from({ length: 25 }, (_, i) => ({ at: vec(3, (i - 12) * 1.6) })) });
  run(wall, 3, intent({ heading: vec(1, 0) }));
  assert.ok(wall.player.pos.x < 3 && Math.abs(wall.player.pos.z) < 1, `contra uma parede fica onde está: ${JSON.stringify(wall.player.pos)}`);
});

test('a esquiva segue `dodgeDir` quando existe, mesmo que o toque fique à espera', () => {
  const world = arena();
  run(world, 0.6, intent({ dodge: true, dodgeDir: vec(1, 0), aim: vec(0, -10) }));
  assert.ok(world.player.pos.x > 4 && Math.abs(world.player.pos.z) < 1e-6);

  // Toque dado antes de o cooldown acabar: a direção é a do toque.
  world.player.dodgeCooldown = 0.1;
  const { x } = world.player.pos;
  run(world, 0.6, intent({ dodge: true, dodgeDir: vec(0, 1), aim: vec(0, -10) }));
  assert.ok(world.player.pos.z > 4 && Math.abs(world.player.pos.x - x) < 0.2, JSON.stringify(world.player.pos));

  run(world, 0.3);
  run(world, 0.6, intent({ dodge: true, aim: vec(world.player.pos.x, -100) }));
  assert.ok(world.player.pos.z < 2, 'sem `dodgeDir` continua a ir para a mira');
});

test('sem ninguém por perto a passada alarga-se, e encolhe assim que alguém dá por ele', () => {
  const world = arena({ start: vec(-17, 0), zone: { enemies: [{ type: 'warrior', group: 1, at: vec(60, 0), patrol: [] }] } });
  const { player } = world;
  const { moveSpeed, stride } = player.config;
  const east = intent({ heading: vec(1, 0) });
  const lap = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      // Anda às voltas: a arena é pequena.
      if (player.pos.x > 8) for (const at of [player.pos, player.prevPos]) at.x -= 20;
      world.step(1 / 60, east);
    }
    return length(player.velocity);
  };
  assert.ok(Math.abs(lap(1) - moveSpeed) < 0.2);
  assert.ok(Math.abs(lap(stride.after + stride.ramp + 0.5) - moveSpeed * (1 + stride.bonus)) < 0.2);
  world.alertGroup(1);
  assert.ok(Math.abs(lap(0.6) - moveSpeed) < 0.3);
});
