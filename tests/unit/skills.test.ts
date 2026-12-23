import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type GameConfig, gameConfig, type SkillId } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, type Vec2, vec } from '../../src/core/math.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const { shift, stasis, collapse } = gameConfig.abilities;
const use = (id: SkillId, at: Vec2) => intent({ skill: { id, at } });

function skilled(options: Parameters<typeof arena>[0] = {}): World {
  const world = arena(options);
  for (const id of ['shift', 'stasis', 'collapse'] as const) world.player.skills.add(id);
  return world;
}

test('uma habilidade por recordar não faz nada nem gasta mana', () => {
  const world = arena();
  const seen = count(world, 'skillUsed', 'manaDenied');
  world.step(STEP, use('shift', vec(5, 0)));
  assert.deepEqual(seen, { skillUsed: 0, manaDenied: 0 });
  assert.equal(world.player.mana, world.player.config.maxMana);
});

test('Time Shift leva Lucius ao cursor, sem passar do alcance', () => {
  const world = skilled();
  world.step(STEP, use('shift', vec(4, 0)));
  assert.ok(distance(world.player.pos, vec(4, 0)) < 0.01);
  assert.equal(world.player.mana, world.player.config.maxMana - shift.manaCost);
  assert.ok(world.player.invulnerableLeft > 0);

  const far = skilled();
  far.step(STEP, use('shift', vec(15, 0)));
  assert.ok(Math.abs(far.player.pos.x - shift.range) < 0.01);
});

test('Time Shift atravessa pilares e o vazio', () => {
  const behind = skilled({ pillars: [{ at: vec(3, 0), radius: 1 }] });
  behind.step(STEP, use('shift', vec(5, 0)));
  assert.ok(distance(behind.player.pos, vec(5, 0)) < 0.01);

  // Dentro do pilar não cabe: pousa logo a seguir.
  const inside = skilled({ pillars: [{ at: vec(3, 0), radius: 1 }] });
  inside.step(STEP, use('shift', vec(3, 0)));
  assert.ok(inside.player.pos.x > 4.4 && inside.terrain.isFree(inside.player.pos, 0.44));

  const config: GameConfig = {
    ...gameConfig,
    zone: {
      ...gameConfig.zone, playerStart: vec(), obstacles: [], enemies: [], skills: ['shift'],
      ground: [{ a: vec(-3, 0), b: vec(0, 0), radius: 2 }, { a: vec(8, 0), b: vec(12, 0), radius: 2 }],
    },
  };
  const gap = new World(config);
  gap.step(STEP, use('shift', vec(4, 0)));
  assert.ok(gap.player.pos.x > 6, 'pedir o meio do vão chega à outra margem');
});

test('Time Shift magoa quem está à chegada e recarrega', () => {
  const world = skilled({ enemies: [{ at: vec(5, 0) }] });
  const [enemy] = world.enemies;
  world.step(STEP, use('shift', vec(4, 0)));
  assert.equal(enemy!.health, enemy!.config.maxHealth - shift.damage);
  const at = { ...world.player.pos };
  world.step(STEP, use('shift', vec(0, 0)));
  assert.ok(distance(at, world.player.pos) < 0.5, 'ainda está a recarregar');
});

test('fugir com Time Shift no último instante conta como esquiva perfeita', () => {
  const world = skilled({ enemies: [{ at: vec(0, 2) }] });
  windup(world, world.enemies[0]!, 'slash', 0.1);
  const seen = count(world, 'perfectDodge', 'playerHurt');
  world.step(STEP, use('shift', vec(0, -6)));
  run(world, 0.3);
  assert.deepEqual(seen, { perfectDodge: 1, playerHurt: 0 });
});

test('Stasis para inimigos, golpes e flechas, e depois tudo continua', () => {
  const world = skilled({ enemies: [{ at: vec(0, 2) }] });
  const [enemy] = world.enemies;
  windup(world, enemy!, 'slash', 0.2);
  const seen = count(world, 'playerHurt');
  world.step(STEP, use('stasis', vec(0, 2)));
  run(world, stasis.duration - 0.2);
  assert.equal(enemy!.pace, 0);
  assert.equal(enemy!.attack?.phase, 'windup');
  assert.equal(seen.playerHurt, 0);
  run(world, 0.6);
  assert.equal(seen.playerHurt, 1, 'o golpe acaba quando o tempo volta');
});

test('uma flecha suspensa em Stasis não anda nem magoa', () => {
  const world = skilled({ enemies: [{ at: vec(0, 9), type: 'archer' }] });
  windup(world, world.enemies[0]!, 'arrow', 0.02);
  run(world, 0.2);
  const [arrow] = world.projectiles;
  assert.ok(arrow?.hostile);
  world.step(STEP, use('stasis', { ...arrow.pos }));
  const at = { ...arrow.pos };
  run(world, 1);
  assert.ok(distance(at, arrow.pos) < 0.5);
  assert.equal(world.player.health, world.player.config.maxHealth);
});

test('os golpes dados em Stasis acumulam o empurrão', () => {
  const world = skilled({ enemies: [{ at: vec(0, 4) }] });
  const [enemy] = world.enemies;
  world.step(STEP, use('stasis', vec(0, 4)));
  const before = { ...enemy!.pos };
  for (let i = 0; i < 3; i++) world.hurtEnemy(enemy!, 1, vec(0, 1), 0.5);
  run(world, 1);
  assert.ok(distance(before, enemy!.pos) < 0.001);
  run(world, stasis.duration - 1);
  assert.ok(enemy!.pos.z > before.z + 1);
});

test('Time Collapse puxa quem apanha, rebenta e deixa atordoado', () => {
  const world = skilled({ enemies: [{ at: vec(3, 6) }, { at: vec(-3, 6) }, { at: vec(0, 17), group: 2 }] });
  const [left, right, far] = world.enemies;
  world.step(STEP, use('collapse', vec(0, 6)));
  run(world, collapse.windup - 0.1);
  assert.ok(distance(left!.pos, vec(0, 6)) < 2 && distance(right!.pos, vec(0, 6)) < 2);
  run(world, 0.15);
  for (const enemy of [left!, right!]) {
    assert.equal(enemy.health, enemy.config.maxHealth - collapse.damage);
    assert.equal(enemy.state, 'stunned');
  }
  assert.equal(far!.health, far!.config.maxHealth);
  assert.equal(world.fields.length, 0);
});

test('sem mana, a habilidade é recusada e não recarrega', () => {
  const world = skilled();
  world.player.mana = collapse.manaCost - 1;
  const seen = count(world, 'manaDenied', 'skillUsed');
  world.step(STEP, use('collapse', vec(0, 5)));
  assert.deepEqual(seen, { manaDenied: 1, skillUsed: 0 });
  assert.equal(world.player.skillCooldowns.collapse, 0);
});

test('o Rewind desfaz um Time Shift', () => {
  const world = skilled();
  run(world, 1);
  world.step(STEP, use('shift', vec(6, 0)));
  run(world, 0.5);
  world.step(STEP, intent({ rewind: true }));
  assert.ok(distance(world.player.pos, vec()) < 0.1);
});
