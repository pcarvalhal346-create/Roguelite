import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type GameConfig, gameConfig, type SkillId } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, type Vec2, vec } from '../../src/core/math.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const { debt, stasis, collapse } = gameConfig.abilities;
const { dodge } = gameConfig.player;
const use = (id: SkillId, at: Vec2) => intent({ skill: { id, at } });

function skilled(options: Parameters<typeof arena>[0] = {}): World {
  const world = arena(options);
  for (const id of ['debt', 'stasis', 'collapse'] as const) world.player.skills.add(id);
  return world;
}

test('uma habilidade por recordar não faz nada nem gasta mana', () => {
  const world = arena();
  const seen = count(world, 'skillUsed', 'manaDenied');
  world.step(STEP, use('debt', vec(5, 0)));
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

/** Um inimigo que aguenta tudo, já marcado. */
function owing(options: Parameters<typeof arena>[0], config: GameConfig = gameConfig): World {
  const world = skilled(options);
  world.player.retune(config);
  for (const enemy of world.enemies) enemy.health = enemy.config.maxHealth = 1000;
  world.step(STEP, use('debt', world.enemies[0]!.pos));
  return world;
}

test('Borrowed Time: parte de cada golpe fica em dívida e cai toda de uma vez quando o prazo acaba', () => {
  const world = owing({ enemies: [{ at: vec(0, 9) }, { at: vec(1.5, 9) }, { at: vec(0, -9) }] });
  const [struck, spared, far] = world.enemies;
  const seen = count(world, 'debtGrew', 'debtDue');
  assert.equal(world.player.mana, world.player.config.maxMana - debt.manaCost);
  assert.ok(spared!.debt && !far!.debt, 'só fica marcado quem estava na área');
  for (let i = 0; i < 4; i++) world.hurtEnemy(struck!, 100, vec(0, 1), 0);
  world.hurtEnemy(far!, 100, vec(0, 1), 0);
  assert.equal(struck!.health, 600, 'os golpes continuam a doer logo');
  assert.deepEqual(world.reckon(struck!), { amount: Math.round(400 * debt.share), taken: false });
  run(world, debt.term - 0.1);
  assert.equal(struck!.health, 600);
  run(world, 0.2);
  assert.equal(struck!.health, 600 - Math.round(400 * debt.share));
  assert.deepEqual([struck!.debt, spared!.debt, spared!.health, far!.health], [null, null, 1000, 900]);
  assert.deepEqual(seen, { debtGrew: 4, debtDue: 1 });
});

test('quem fica com pouca vida depois de pagar não se aguenta; um guardião aguenta quase até ao fim', () => {
  const world = owing({ enemies: [{ at: vec(0, 9) }, { at: vec(1.5, 9) }] });
  const [weak, strong] = world.enemies;
  const seen = count(world, 'enemyDied');
  world.hurtEnemy(weak!, 800, vec(0, 1), 0);
  world.hurtEnemy(strong!, 100, vec(0, 1), 0);
  weak!.debt!.owed = 200 - 1000 * debt.execute + 1;
  strong!.health = 1000 * debt.execute + 1;
  strong!.debt!.owed = 0.6;
  assert.equal(world.reckon(weak!).taken, true);
  run(world, debt.term + 0.1);
  assert.equal(seen.enemyDied, 2, 'os dois ficaram abaixo do limiar');

  const hall = owing({ enemies: [{ at: vec(0, 6), type: 'guardian' }] });
  const [boss] = hall.enemies;
  boss!.debt!.owed = 1e6;
  assert.equal(hall.reckon(boss!).taken, false, 'a primeira fase não se salta');
  boss!.phase = 2;
  boss!.debt!.owed = 1;
  boss!.health = 1000 * debt.execute;
  assert.equal(hall.reckon(boss!).taken, false);
  boss!.health = 1000 * debt.executeBoss;
  assert.equal(hall.reckon(boss!).taken, true);
});

test('marcar outra vez dá mais prazo e não perdoa nada', () => {
  const world = owing({ enemies: [{ at: vec(0, 9) }] });
  const [enemy] = world.enemies;
  world.hurtEnemy(enemy!, 100, vec(0, 1), 0);
  run(world, 3);
  world.lend(enemy!);
  assert.deepEqual(enemy!.debt, { owed: 100 * debt.share, hits: 1, left: debt.term, term: debt.term });
});

test('em Stasis o prazo também para, e um golpe continua a contar', () => {
  const world = owing({ enemies: [{ at: vec(0, 9) }] });
  const [enemy] = world.enemies;
  world.player.mana = 100;
  world.player.skillCooldowns.stasis = 0;
  run(world, 0.5);
  world.step(STEP, use('stasis', enemy!.pos));
  const { left } = enemy!.debt!;
  run(world, stasis.duration - 0.2);
  assert.ok(enemy!.debt!.left > left - STEP * 2);
  world.hurtEnemy(enemy!, 100, vec(0, 1), 0);
  assert.equal(enemy!.debt!.owed, 100 * debt.share);
});

test('Everyone Pays: quem está ao pé paga metade', () => {
  const config = { ...gameConfig, abilities: { ...gameConfig.abilities, debt: { ...debt, radius: 0.1, spill: 0.5 } } };
  const world = owing({ enemies: [{ at: vec(0, 9) }, { at: vec(1.8, 9) }, { at: vec(0, -9) }] }, config);
  const [struck, near, far] = world.enemies;
  world.hurtEnemy(struck!, 500, vec(0, 1), 0);
  struck!.debt!.left = 0.01;
  run(world, 0.1);
  assert.deepEqual([struck!.health, near!.health, far!.health], [500 - 500 * debt.share, 1000 - 250 * debt.share, 1000]);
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
  assert.equal(boss!.health, boss!.config.maxHealth * boss!.config.boss!.turnsAt);
  assert.equal(boss!.state, 'turning');
  world.step(STEP, use('stasis', { ...boss!.pos }));
  run(world, boss!.config.boss!.turnTime + 0.1);
  assert.equal(boss!.phase, 2, 'a virar o relógio dele, não para por ninguém');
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
