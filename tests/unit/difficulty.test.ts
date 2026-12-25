import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Difficulty, easier, TRIALS, trialAfter } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { vec } from '../../src/core/math.ts';
import { arena, count, run } from './helpers.ts';

const levels = Object.keys(TRIALS) as Difficulty[];

test('cada dificuldade dói mais do que a anterior, e a do meio é o jogo tal como foi medido', () => {
  const lost = levels.map((id) => {
    const world = arena();
    world.trial = TRIALS[id];
    world.hurtPlayer(20);
    return world.stats.damageTaken;
  });
  assert.deepEqual(levels, ['gentle', 'steady', 'merciless']);
  assert.ok(lost[0]! < lost[1]! && lost[1]! < lost[2]!, String(lost));
  assert.deepEqual(levels.map(easier), [undefined, 'gentle', 'steady']);
  assert.deepEqual([TRIALS.steady.damage, TRIALS.steady.crowd, TRIALS.steady.haste], [1, 0, 1]);
});

test('só na mais branda é que cada queda amacia a seguinte, e nunca até deixar de doer', () => {
  const hurt = (id: Difficulty) => [0, 1, 2, 3, 20].map((falls) => trialAfter(id, falls).damage);
  const gentle = hurt('gentle');
  assert.equal(gentle[0], TRIALS.gentle.damage);
  for (let i = 1; i < gentle.length; i++) assert.ok(gentle[i]! < gentle[i - 1]!, String(gentle));
  assert.ok(gentle.at(-1)! > 0.1);
  for (const id of ['steady', 'merciless'] as const) assert.ok(hurt(id).every((damage) => damage === TRIALS[id].damage));
});

test('quantos atacam ao mesmo tempo muda, mas alguém ataca sempre, e em casa ninguém', () => {
  const crowds = levels.map((id) => {
    const world = arena({ zone: { maxAttackers: 1 } });
    world.trial = TRIALS[id];
    return world.maxAttackers;
  });
  assert.deepEqual(crowds, [1, 1, 3]);
  const home = arena({ zone: { maxAttackers: 0 } });
  home.trial = TRIALS.merciless;
  assert.equal(home.maxAttackers, 0);
});

test('mudar a dificuldade a meio não mexe na vida de ninguém nem em como a zona acaba', () => {
  const world = arena({ enemies: [{ at: vec(0, 5) }] });
  const [enemy] = world.enemies;
  const seen = count(world, 'zoneCleared', 'enemyDied');
  run(world, 1);
  const { health } = enemy!;
  world.trial = TRIALS.merciless;
  world.step(STEP, { moveTo: null, steering: false, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, skill: null, aim: vec() });
  assert.equal(enemy!.health, health);
  world.hurtEnemy(enemy!, 1e6, vec(0, 1), 0);
  assert.deepEqual(seen, { zoneCleared: 1, enemyDied: 1 });
});
