import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { World } from '../../src/world/world.ts';
import { arena, intent, run } from './helpers.ts';

/** Avança até o primeiro inimigo começar o ataque pedido. */
function untilWindup(world: World, attackId: string): void {
  let started = false;
  world.events.on('enemyWindup', ({ attack }) => (started ||= attack.id === attackId));
  for (let i = 0; i < 600 && !started; i++) world.step(STEP, intent());
  assert.ok(started, `nunca preparou "${attackId}"`);
}

test('longe de Lucius o guarda ignora-o; perto, persegue', () => {
  const far = arena({ enemies: [{ at: vec(0, -14) }] });
  run(far, 1);
  assert.equal(far.enemies[0]!.state, 'idle');
  const near = arena({ enemies: [{ at: vec(0, -9) }] });
  run(near, 0.1);
  assert.equal(near.enemies[0]!.state, 'chase');
});

test('acertar num guarda acorda o grupo dele e só esse', () => {
  const world = arena({
    enemies: [{ at: vec(0, -10.5), group: 1 }, { at: vec(9, -10), group: 1 }, { at: vec(-15, 0), group: 2 }],
  });
  run(world, 0.8, intent({ attack: true, aim: vec(0, -10.5) }));
  assert.deepEqual(world.enemies.map((e) => e.engaged), [true, true, false]);
});

test('todo o golpe avisa antes de magoar', () => {
  const world = arena({ enemies: [{ at: vec(0, -5) }] });
  let windupAt = Infinity;
  let warned = Infinity;
  world.events.on('enemyWindup', () => (windupAt = world.stats.time));
  world.events.on('playerHurt', () => (warned = Math.min(warned, world.stats.time - windupAt)));
  run(world, 6);
  assert.ok(warned >= 0.6 && warned < 2, String(warned));
});

test('sair da área durante a preparação evita o golpe', () => {
  const world = arena({ enemies: [{ at: vec(0, -2) }] });
  untilWindup(world, 'slash');
  run(world, 0.3);
  run(world, 0.5, intent({ moveTo: vec(0, 6) }));
  assert.equal(world.stats.damageTaken, 0);
  assert.equal(world.stats.evaded, 1);
});

test('uma investida contra um pilar deixa o guarda atordoado', () => {
  const world = arena({ enemies: [{ at: vec(0, -6) }], pillars: [{ at: vec(2.6, 0.5) }] });
  untilWindup(world, 'lunge');
  // Lucius corre para trás do pilar enquanto o guarda ainda o segue com os olhos.
  let stunned = false;
  world.events.on('enemyStunned', () => (stunned = true));
  run(world, 1.3, intent({ moveTo: vec(3.6, 2.6) }));
  assert.ok(stunned);
  assert.equal(world.stats.damageTaken, 0);
});

test('nunca há mais atacantes ao mesmo tempo do que a zona permite', () => {
  const world = arena({ enemies: [vec(0, -4), vec(4, 0), vec(-4, 0), vec(0, 4), vec(3, 3)].map((at) => ({ at })) });
  world.player.health = 1e9;
  let peak = 0;
  for (let i = 0; i < 900; i++) {
    world.step(STEP, intent());
    peak = Math.max(peak, world.enemies.filter((e) => e.attack && e.attack.phase !== 'recover').length);
  }
  assert.equal(peak, world.zone.maxAttackers);
});

test('o guarda dá a volta ao vazio para chegar a Lucius', () => {
  // Reproduz o bloqueio encontrado com jogadores simulados: cada um do seu lado de uma falha no chão.
  const spawn = { type: 'warrior', group: 1, at: vec(-11, -19), patrol: [] };
  const world = new World({ ...gameConfig, zone: { ...gameConfig.zone, playerStart: vec(-2.4, -16), enemies: [spawn] } });
  world.player.health = 1e9;
  world.alertGroup(1);
  const start = distance(world.enemies[0]!.pos, world.player.pos);
  run(world, 5);
  assert.ok(start > 8 && distance(world.enemies[0]!.pos, world.player.pos) < 4);
});

test('derrotar todos abre a saída; só então chegar lá termina a zona', () => {
  const world = arena({ enemies: [{ at: vec(-15, 0) }], start: vec(17.5, 0) });
  run(world, 0.1);
  assert.equal(world.phase, 'playing');
  let cleared = false;
  world.events.on('zoneCleared', () => (cleared = true));
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(-1, 0), 0);
  run(world, 0.1);
  assert.ok(cleared);
  assert.equal(world.phase, 'won');
});

test('quem não alcança Lucius desiste, volta ao posto e deixa de contar como combate', () => {
  const ground = [{ a: vec(-14, 0), b: vec(-14, 0), radius: 6 }, { a: vec(6, 0), b: vec(6, 0), radius: 6 }];
  const world = arena({ start: vec(-14, 0), zone: { ground, enemies: [{ type: 'warrior', group: 1, at: vec(7, 0), patrol: [] }] } });
  const guard = world.enemies[0]!;
  world.alertGroup(1);
  run(world, 3);
  assert.ok(world.inCombat && guard.pos.x < 2, 'veio até à beira');
  run(world, 3);
  assert.equal(world.inCombat, false);
  run(world, 6);
  assert.ok(distance(guard.pos, guard.spawn.at) < 0.6);
  // Uma ferida volta a acordá-lo.
  world.hurtEnemy(guard, 5, vec(1, 0), 0);
  assert.ok(world.inCombat);
});
