import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const { perfect, manaCost } = gameConfig.player.dodge;
const dodgeEast = intent({ dodge: true, aim: vec(10, 0) });

/** Um guarda a `left` segundos de acertar com a espada num Lucius parado. */
function duel(left: number) {
  const world = arena({ enemies: [{ at: vec(0, -2) }] });
  const blow = windup(world, world.enemies[0]!, 'slash', left);
  return { world, blow, enemy: world.enemies[0]!, seen: count(world, 'perfectDodge', 'playerDodged', 'playerEvaded') };
}

test('esquivar no último instante abranda o mundo e devolve a mana', () => {
  const { world, seen } = duel(0.1);
  world.step(STEP, dodgeEast);
  assert.equal(seen.perfectDodge, 1);
  assert.equal(world.timeScale, perfect.slowScale);
  assert.ok(Math.abs(world.player.mana - (100 - manaCost + perfect.manaRefund)) < 0.1);
  run(world, perfect.slowDuration - STEP * 2);
  assert.ok(world.timeScale < 1);
  run(world, STEP * 3);
  assert.equal(world.timeScale, 1);
});

test('esquivar cedo demais, ou sem perigo nenhum, é só uma esquiva', () => {
  for (const left of [perfect.window + 0.03, 0.5]) {
    const { world, seen } = duel(left);
    world.step(STEP, dodgeEast);
    assert.deepEqual([seen.playerDodged, seen.perfectDodge], [1, 0]);
    assert.equal(world.timeScale, 1);
    assert.ok(world.player.mana < 100 - manaCost + 1);
  }
  const calm = arena();
  const seen = count(calm, 'perfectDodge');
  calm.step(STEP, dodgeEast);
  assert.equal(seen.perfectDodge, 0);
});

test('um golpe que ia falhar não rende', () => {
  const { world, blow, seen } = duel(0.1);
  blow.dir = vec(0, -1);
  world.step(STEP, dodgeEast);
  assert.equal(seen.perfectDodge, 0);
});

test('a investida rende quando está a chegar, não quando ainda vem longe', () => {
  /** A 21 m/s, dos 8 m aos 1,2 m de contacto. */
  const flight = 0.32;
  const far = arena({ enemies: [{ at: vec(0, -8) }] });
  const seenFar = count(far, 'perfectDodge');
  windup(far, far.enemies[0]!, 'lunge', 0.01);
  far.step(STEP, dodgeEast);
  assert.equal(seenFar.perfectDodge, 0);

  const near = arena({ enemies: [{ at: vec(0, -8) }] });
  const seenNear = count(near, 'perfectDodge', 'playerEvaded');
  windup(near, near.enemies[0]!, 'lunge', 0.01);
  run(near, flight - perfect.window * 0.7);
  assert.equal(near.enemies[0]!.attack!.phase, 'strike');
  near.step(STEP, dodgeEast);
  assert.equal(seenNear.perfectDodge, 1);
  run(near, 1.5);
  assert.equal(near.stats.damageTaken, 0);
});

test('com um pilar pelo meio a investida não ia chegar, por isso não rende', () => {
  const world = arena({ enemies: [{ at: vec(0, -5) }], pillars: [{ at: vec(0, -2.5) }] });
  const seen = count(world, 'perfectDodge');
  windup(world, world.enemies[0]!, 'lunge', 0.01);
  world.step(STEP, dodgeEast);
  assert.equal(seen.perfectDodge, 0);
});

test('cada golpe só rende uma vez, e não se renova o abrandamento enquanto dura', () => {
  const { world, seen } = duel(perfect.window * 0.9);
  world.step(STEP, dodgeEast);
  assert.equal(seen.perfectDodge, 1);

  world.player.dodgeCooldown = world.player.dodgeLeft = 0;
  world.player.pos.x = world.player.pos.z = 0;
  world.step(STEP, dodgeEast);
  assert.equal(seen.playerDodged, 2);
  assert.equal(seen.perfectDodge, 1, 'ainda abrandado');

  world.player.dodgeCooldown = world.player.dodgeLeft = 0;
  world.player.pos.x = world.player.pos.z = 0;
  world.slowLeft = 0;
  assert.equal(world.enemies[0]!.attack!.phase, 'windup', 'o mesmo golpe continua a caminho');
  world.step(STEP, dodgeEast);
  assert.equal(seen.playerDodged, 3);
  assert.equal(seen.perfectDodge, 1, 'o golpe já rendeu');
});

test('com o mundo abrandado os inimigos demoram, Lucius e os disparos dele não', () => {
  const at = [{ at: vec(0, -9) }];
  const [normal, slowed] = [arena({ enemies: at }), arena({ enemies: at })];
  slowed.slowLeft = 1;
  for (const world of [normal, slowed]) {
    world.alertGroup(1);
    world.enemies[0]!.stateTime = 1;
    world.spawnBolt(vec(5, 0), vec(1, 0));
    run(world, 0.5, intent({ heading: vec(0, 1) }));
  }
  const walked = (w: typeof normal) => distance(w.enemies[0]!.pos, vec(0, -9));
  assert.ok(Math.abs(walked(slowed) / walked(normal) - perfect.slowScale) < 0.02);
  assert.deepEqual(slowed.player.pos, normal.player.pos);
  assert.deepEqual(slowed.projectiles[0]!.pos, normal.projectiles[0]!.pos);
});

test('abrandada, a investida percorre o mesmo caminho e bate no mesmo pilar', () => {
  const crash = (slow: number) => {
    const world = arena({ enemies: [{ at: vec(0, -6) }], pillars: [{ at: vec(0, 4) }], start: vec(0, 0) });
    const [enemy] = world.enemies;
    windup(world, enemy!, 'lunge', 0.05);
    world.player.pos.x = 8;
    world.slowLeft = slow;
    let stunnedAt = Infinity;
    world.events.on('enemyStunned', () => (stunnedAt = world.stats.time));
    run(world, 3);
    return { stunnedAt, evaded: world.stats.evaded, hurt: world.stats.damageTaken };
  };
  const [normal, slowed] = [crash(0), crash(3)];
  assert.ok(normal.stunnedAt < 0.6 && slowed.stunnedAt > normal.stunnedAt * 4 && slowed.stunnedAt < 3);
  assert.deepEqual([normal.evaded, slowed.evaded], [1, 1]);
  assert.equal(slowed.hurt, 0);
});

test('a esquiva perfeita protege do golpe que a rendeu, mesmo sem sair da área', () => {
  // Contra um pilar Lucius não sai do sítio: o golpe chega já com o mundo abrandado.
  for (let left = STEP; left < perfect.window; left += STEP) {
    const world = arena({ enemies: [{ at: vec(0, -2) }], pillars: [{ at: vec(1.26, 0) }] });
    windup(world, world.enemies[0]!, 'slash', left);
    const seen = count(world, 'perfectDodge');
    run(world, 1, dodgeEast);
    assert.equal(seen.perfectDodge, 1, left.toFixed(3));
    assert.equal(world.stats.damageTaken, 0, left.toFixed(3));
    assert.equal(world.stats.evaded, 1, left.toFixed(3));
  }
});

test('esquivar sem parar, ao calhas, gasta mais mana do que rende', () => {
  const world = arena({ enemies: [{ at: vec(0, -5) }, { at: vec(5, 0) }] });
  const seen = count(world, 'playerDodged', 'perfectDodge', 'manaDenied');
  let slowed = 0;
  for (let i = 0; i < 60 * 30; i++) {
    world.player.health = 100;
    const turn = i * 0.7;
    world.step(STEP, intent({ dodge: true, aim: vec(world.player.pos.x + Math.sin(turn), world.player.pos.z + Math.cos(turn)) }));
    slowed += world.timeScale < 1 ? STEP : 0;
  }
  assert.ok(seen.manaDenied > 0, 'fica sem mana');
  assert.ok(seen.perfectDodge < seen.playerDodged * 0.4, `${seen.perfectDodge} de ${seen.playerDodged}`);
  assert.ok(slowed < 30 * 0.15, `${slowed.toFixed(1)} s abrandados em 30`);
});
