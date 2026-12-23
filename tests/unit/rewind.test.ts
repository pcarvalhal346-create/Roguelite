import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const { rewind: cfg, maxHealth } = gameConfig.player;
const rewind = intent({ rewind: true });

test('o Rewind repõe a posição e a vida de há três segundos, mas não a mana nem os cooldowns', () => {
  const world = arena();
  const { player } = world;
  run(world, 3, intent({ heading: vec(1, 0) }));
  const past = { ...player.pos };
  const facing = player.facing;
  run(world, 1.5, intent({ heading: vec(0, -1) }));
  world.hurtPlayer(40);
  run(world, 1.4, intent({ heading: vec(0, -1) }));
  run(world, 0.1, intent({ dodge: true, aim: vec(0, -50) }));
  const { mana, dodgeCooldown } = player;
  const before = { ...player.pos };

  const events: { from: object; to: object; healed: number }[] = [];
  world.events.on('playerRewound', (e) => events.push(e));
  world.step(STEP, rewind);
  assert.ok(distance(player.pos, past) < 0.12, JSON.stringify([player.pos, past]));
  assert.equal(player.health, maxHealth);
  assert.equal(player.facing, facing);
  assert.ok(Math.abs(player.mana - (mana - cfg.manaCost)) < 0.2);
  assert.ok(player.dodgeCooldown > dodgeCooldown - STEP * 1.5);
  assert.deepEqual(events, [{ from: before, to: { ...player.pos }, healed: 40 }]);
  assert.deepEqual(player.prevPos, player.pos, 'o desenho não pode interpolar o salto');
  assert.ok(player.invulnerableLeft > 0 && player.rewindCooldown > cfg.cooldown - 0.1);
});

test('o eco mostra sempre para onde o Rewind voltaria', () => {
  const world = arena();
  const trail = [];
  for (let i = 0; i < 60 * 5; i++) {
    trail.push({ ...world.player.pos });
    world.step(STEP, intent({ heading: vec(Math.cos(i / 40), Math.sin(i / 40)) }));
    const { echo } = world.player;
    if (i < 29) assert.equal(echo, null, `passo ${i}`);
    if (i > 31) assert.ok(distance(echo!.pos, trail[Math.max(0, i - 60 * cfg.seconds)]!) < 0.15, `passo ${i}`);
  }
  const { pos } = world.player.echo!;
  world.step(STEP, rewind);
  assert.ok(distance(world.player.pos, pos) < 0.12);
});

test('sem história não faz nada, e não custa nada', () => {
  const world = arena();
  const seen = count(world, 'playerRewound', 'manaDenied');
  run(world, 0.3);
  world.step(STEP, rewind);
  assert.deepEqual(seen, { playerRewound: 0, manaDenied: 0 });
  assert.equal(world.player.mana, 100);
  assert.equal(world.player.rewindCooldown, 0);
});

test('com menos de três segundos de jogo volta ao princípio', () => {
  const world = arena();
  run(world, 1, intent({ heading: vec(1, 0) }));
  world.step(STEP, rewind);
  assert.ok(distance(world.player.pos, vec()) < 1e-6);
});

test('sem mana avisa; em cooldown cala-se', () => {
  const world = arena();
  const seen = count(world, 'playerRewound', 'manaDenied');
  run(world, 1);
  world.player.mana = cfg.manaCost - 5;
  world.step(STEP, rewind);
  assert.deepEqual(seen, { playerRewound: 0, manaDenied: 1 });

  world.player.mana = 100;
  world.step(STEP, rewind);
  assert.equal(seen.playerRewound, 1);
  run(world, 4, intent({ heading: vec(1, 0) }));
  world.player.mana = 0;
  const { x } = world.player.pos;
  world.step(STEP, rewind);
  assert.deepEqual(seen, { playerRewound: 1, manaDenied: 1 });
  assert.ok(Math.abs(world.player.pos.x - x) < 0.2);
});

test('a vida nunca desce por voltar atrás', () => {
  const world = arena();
  world.player.sinceHurt = 0; // Para a cura fora de combate não se meter nas contas.
  world.player.health = 20;
  run(world, 1);
  world.player.health = 70;
  let healed = -1;
  world.events.on('playerRewound', (e) => (healed = e.healed));
  world.step(STEP, rewind);
  assert.equal(world.player.health, 70);
  assert.equal(healed, 0);
});

test('depois de voltar a história recomeça: não dá para saltar entre dois pontos', () => {
  const world = arena();
  run(world, 3, intent({ heading: vec(1, 0) }));
  world.step(STEP, rewind);
  assert.equal(world.player.echo, null);
  run(world, 1);
  assert.ok(distance(world.player.echo!.pos, vec()) < 1e-6);
});

test('cancela a esquiva, o disparo e o destino, e protege durante um instante', () => {
  const world = arena();
  const { player } = world;
  run(world, 1);
  world.step(STEP, intent({ attack: true, moveTo: vec(8, 0) }));
  world.step(STEP, intent({ dodge: true, aim: vec(9, 0) }));
  world.step(STEP, intent({ rewind: true, attack: true, dodge: true }));
  assert.equal(player.dodging, false);
  assert.equal(player.windupLeft, null);
  assert.equal(player.moveTarget, null);
  assert.equal(world.hurtPlayer(50), false);
  run(world, 0.2);
  assert.equal(world.stats.shots, 0);
  assert.ok(distance(player.pos, vec()) < 1e-6);
  run(world, cfg.invulnerability);
  assert.equal(world.hurtPlayer(50), true);
});

test('junto ao vazio, ou com um eco impossível, o destino é sempre chão', () => {
  const world = new World({ ...gameConfig, zone: { ...gameConfig.zone, enemies: [] } });
  const { player, terrain } = world;
  run(world, 3, intent({ heading: vec(1, 0.4) }));
  run(world, 2, intent({ heading: vec(-1, -0.5) }));
  world.step(STEP, rewind);
  const solid = () => distanceToUnion(player.pos, terrain.ground) <= -player.config.radius + 0.01
    && !terrain.hitObstacle(player.pos, player.config.radius - 0.01);
  assert.ok(solid());

  for (const bad of [vec(40, 40), vec(-4.4, 1.5), vec(5, -1.5)]) {
    player.rewindCooldown = 0;
    player.mana = 100;
    run(world, 1);
    player.echo!.pos = bad;
    // O eco é a memória mais antiga: mexer nele muda o destino.
    world.step(STEP, intent({ rewind: true }));
    assert.ok(solid(), JSON.stringify([bad, player.pos]));
  }
});

test('os mortos não voltam atrás', () => {
  const world = arena();
  run(world, 1);
  world.hurtPlayer(1000);
  world.step(STEP, rewind);
  assert.equal(world.phase, 'lost');
  assert.equal(world.player.health, 0);
});
