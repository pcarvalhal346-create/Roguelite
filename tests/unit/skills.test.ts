import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type GameConfig, gameConfig, type SkillId } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, type Vec2, vec } from '../../src/core/math.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const { sweep, stasis, collapse } = gameConfig.abilities;
const { dodge } = gameConfig.player;
const use = (id: SkillId, at: Vec2) => intent({ skill: { id, at } });

function skilled(options: Parameters<typeof arena>[0] = {}): World {
  const world = arena(options);
  for (const id of ['sweep', 'stasis', 'collapse'] as const) world.player.skills.add(id);
  return world;
}

test('uma habilidade por recordar não faz nada nem gasta mana', () => {
  const world = arena();
  const seen = count(world, 'skillUsed', 'manaDenied');
  world.step(STEP, use('sweep', vec(5, 0)));
  assert.deepEqual(seen, { skillUsed: 0, manaDenied: 0 });
  assert.equal(world.player.mana, world.player.config.maxMana);
});

const skipEast = intent({ dodge: true, dodgeDir: vec(1, 0) });

test('o Time Skip não passa pelo meio: num passo está aqui, no seguinte está ali', () => {
  const world = skilled();
  const seen: { from: Vec2; to: Vec2 }[] = [];
  world.events.on('playerDodged', (skip) => seen.push(skip));
  world.step(STEP, skipEast);
  assert.ok(distance(world.player.pos, vec(dodge.distance, 0)) < 0.01);
  assert.deepEqual(world.player.prevPos, world.player.pos, 'o desenho não o arrasta de um lado ao outro');
  assert.deepEqual(seen.map(({ from, to }) => [from, to]), [[vec(0, 0), { ...world.player.pos }]]);
  assert.equal(world.player.mana, world.player.config.maxMana - dodge.manaCost);
  assert.ok(world.player.invulnerableLeft > 0);
});

test('o Time Skip atravessa pilares e o vazio, e nunca pousa onde não cabe', () => {
  const behind = skilled({ pillars: [{ at: vec(2.4, 0), radius: 1 }] });
  behind.step(STEP, skipEast);
  assert.ok(distance(behind.player.pos, vec(dodge.distance, 0)) < 0.01);

  // Ia cair dentro do pilar: pousa logo a seguir.
  const inside = skilled({ pillars: [{ at: vec(dodge.distance, 0), radius: 1 }] });
  inside.step(STEP, skipEast);
  assert.ok(inside.player.pos.x > dodge.distance + 1.4 && inside.terrain.isFree(inside.player.pos, 0.44));

  const world = (far: number) => {
    const config: GameConfig = {
      ...gameConfig,
      zone: {
        ...gameConfig.zone, playerStart: vec(), obstacles: [], enemies: [], chests: [], gather: [], skills: [],
        ground: [{ a: vec(-3, 0), b: vec(0, 0), radius: 2 }, { a: vec(far, 0), b: vec(far + 4, 0), radius: 2 }],
      },
    };
    const gap = new World(config);
    gap.step(STEP, skipEast);
    return gap.player.pos.x;
  };
  assert.ok(world(8) > 6, 'chega à outra margem');
  assert.ok(world(14) > 1 && world(14) < 2, 'longe demais, fica na borda');
});

test('Full Circle: o ponteiro corta cada um à sua vez, e no fim a hora bate em todos', () => {
  const world = skilled({ enemies: [{ at: vec(-2.5, 0) }, { at: vec(0, -2.5) }, { at: vec(2.5, 0) }, { at: vec(0, -8) }] });
  const [west, north, east, far] = world.enemies;
  for (const enemy of world.enemies) enemy.health = 1000;
  const cuts: [number, number][] = [];
  world.events.on('enemyHurt', ({ enemy }) => cuts.push([world.enemies.indexOf(enemy), world.stats.time]));
  const seen = count(world, 'circleStruck', 'enemyStunned');
  // Parte para baixo no ecrã e anda como os ponteiros: esquerda, cima, direita.
  world.step(STEP, use('sweep', vec(0, 5)));
  assert.equal(world.player.mana, world.player.config.maxMana - sweep.manaCost);
  run(world, sweep.lap * 0.95);
  assert.deepEqual(cuts.map(([who]) => who), [0, 1, 2]);
  assert.ok(cuts.every(([, at], i) => i === 0 || at > cuts[i - 1]![1] + 0.1), 'um de cada vez');
  assert.equal(west!.health, 1000 - sweep.damage);
  run(world, 0.1);
  assert.equal(seen.circleStruck, 1);
  assert.deepEqual([west, north, east].map((e) => e!.health), Array(3).fill(1000 - sweep.damage - sweep.strike.damage));
  assert.ok([west, north, east].every((e) => e!.state === 'stunned'));
  assert.equal(far!.health, 1000, 'quem está fora do mostrador não leva nada');
  assert.equal(world.fields.length, 0);
});

test('o mostrador do Full Circle vai com Lucius, até num Time Skip', () => {
  const world = skilled({ enemies: [{ at: vec(6, 0) }] });
  const [enemy] = world.enemies;
  enemy!.health = 1000;
  world.step(STEP, use('sweep', vec(-5, 0)));
  world.step(STEP, skipEast);
  run(world, sweep.lap);
  assert.equal(enemy!.health, 1000 - sweep.damage - sweep.strike.damage);
});

test('o ponteiro desfaz as flechas que apanha', () => {
  const world = skilled({ enemies: [{ at: vec(0, -9), type: 'archer' }] });
  windup(world, world.enemies[0]!, 'arrow', 0.02);
  run(world, 0.05);
  const [arrow] = world.projectiles;
  while (arrow!.alive && distance(arrow!.pos, vec()) > sweep.radius - 0.4) world.step(STEP, intent());
  world.step(STEP, use('sweep', vec(0, -5)));
  world.step(STEP, intent());
  assert.equal(arrow!.alive, false);
  run(world, 0.5);
  assert.equal(world.stats.damageTaken, 0);
});

test('com duas voltas, corta duas vezes e a hora só bate no fim', () => {
  const config = { ...gameConfig, abilities: { ...gameConfig.abilities, sweep: { ...sweep, laps: 2 } } };
  const world = skilled({ enemies: [{ at: vec(0, -2.5) }] });
  world.player.retune(config);
  const [enemy] = world.enemies;
  enemy!.health = 1000;
  const seen = count(world, 'enemyHurt', 'circleTurned', 'circleStruck');
  world.step(STEP, use('sweep', vec(0, 5)));
  run(world, sweep.lap * 2 + 0.05);
  assert.deepEqual(seen, { enemyHurt: 3, circleTurned: 1, circleStruck: 1 });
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

test('Stasis guarda o dano, e quando o tempo volta cai todo de uma vez, com juros', () => {
  const world = skilled({ enemies: [{ at: vec(0, 4) }, { at: vec(1.5, 4) }] });
  const [struck, spared] = world.enemies;
  struck!.health = 1000;
  const seen = count(world, 'enemyHeld', 'heldLanded', 'enemyHurt');
  world.step(STEP, use('stasis', vec(0, 4)));
  for (let i = 0; i < 4; i++) {
    run(world, 0.3);
    world.hurtEnemy(struck!, 10, vec(0, 1), 0);
  }
  assert.equal(struck!.health, 1000, 'ainda não sentiu nada');
  assert.equal(world.owed(struck!), Math.round(40 * stasis.interest));
  assert.deepEqual(seen, { enemyHeld: 4, heldLanded: 0, enemyHurt: 0 });
  run(world, stasis.duration - 1.1);
  assert.equal(struck!.health, 1000 - Math.round(40 * stasis.interest));
  assert.deepEqual(seen, { enemyHeld: 4, heldLanded: 1, enemyHurt: 1 });
  assert.equal(struck!.held, 0);
  assert.equal(spared!.health, spared!.config.maxHealth);
});

test('quem já levou o bastante em Stasis só cai quando o tempo volta', () => {
  const world = skilled({ enemies: [{ at: vec(0, 4) }] });
  const seen = count(world, 'enemyDied');
  world.step(STEP, use('stasis', vec(0, 4)));
  world.hurtEnemy(world.enemies[0]!, 1e4, vec(0, 1), 0);
  run(world, stasis.duration - 0.1);
  assert.equal(seen.enemyDied, 0);
  run(world, 0.2);
  assert.equal(seen.enemyDied, 1);
});

test('um guardião em Stasis também para, e a fase seguinte nunca se salta', () => {
  const world = skilled({ enemies: [{ at: vec(0, 5), type: 'guardian' }] });
  const [boss] = world.enemies;
  run(world, 0.5);
  world.step(STEP, use('stasis', { ...boss!.pos }));
  const before = { ...boss!.pos };
  run(world, stasis.duration - 0.2);
  assert.equal(boss!.pace, 0);
  assert.ok(distance(before, boss!.pos) < 0.001, 'não dá um passo');
  assert.equal(world.stats.damageTaken, 0);
  world.hurtEnemy(boss!, 1e5, vec(0, 1), 0);
  run(world, 0.3);
  assert.equal(boss!.health, boss!.config.maxHealth * boss!.config.boss!.turnsAt);
  assert.equal(boss!.phase, 2);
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

test('o Rewind desfaz um Time Skip', () => {
  const world = skilled();
  run(world, 1);
  world.step(STEP, skipEast);
  run(world, 0.5);
  run(world, 0.4, intent({ rewind: true }));
  assert.ok(distance(world.player.pos, vec()) < 0.1);
});
