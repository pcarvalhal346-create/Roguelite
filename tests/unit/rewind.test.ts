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

/** Carrega no botão e espera que a viagem acabe. */
function goBack(world: World, wish = rewind): void {
  world.step(STEP, wish);
  for (let i = 0; world.player.rewinding; i++) {
    assert.ok(i < 60, 'a viagem tem fim');
    world.step(STEP, intent());
  }
}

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

  const events: object[] = [];
  world.events.on('rewindStarted', (e) => events.push(e));
  world.events.on('playerRewound', (e) => events.push(e));
  goBack(world);
  assert.ok(distance(player.pos, past) < 0.12, JSON.stringify([player.pos, past]));
  assert.equal(player.health, maxHealth);
  assert.equal(player.facing, facing);
  assert.ok(Math.abs(player.mana - (mana - cfg.manaCost)) < 0.2 + (cfg.travel + 0.1) * gameConfig.player.manaRegen);
  assert.ok(player.dodgeCooldown > dodgeCooldown - cfg.travel - 0.1);
  assert.deepEqual(events, [{ from: before, to: { ...player.pos } }, { at: { ...player.pos }, healed: 40, struck: 0 }]);
  assert.deepEqual(player.prevPos, player.pos, 'o desenho não pode interpolar o salto');
  assert.ok(player.invulnerableLeft > 0 && player.rewindCooldown > cfg.cooldown - cfg.travel - 0.1);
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
  goBack(world);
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
  goBack(world);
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
  goBack(world);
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
  goBack(world);
  assert.equal(world.player.health, 70);
  assert.equal(healed, 0);
});

test('depois de voltar a história recomeça: não dá para saltar entre dois pontos', () => {
  const world = arena();
  run(world, 3, intent({ heading: vec(1, 0) }));
  goBack(world);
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
  goBack(world, intent({ rewind: true, attack: true, dodge: true }));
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
  goBack(world);
  const solid = () => distanceToUnion(player.pos, terrain.ground) <= -player.config.radius + 0.01
    && !terrain.hitObstacle(player.pos, player.config.radius - 0.01);
  assert.ok(solid());

  for (const bad of [vec(40, 40), vec(-4.4, 1.5), vec(5, -1.5)]) {
    player.rewindCooldown = 0;
    player.mana = 100;
    run(world, 1);
    player.echo!.pos = bad;
    // O eco é a memória mais antiga: mexer nele muda o destino.
    goBack(world);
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

test('a viagem de volta segue o caminho andado, e durante ela nada lhe toca', () => {
  const world = arena();
  const { player } = world;
  const walked = [vec()];
  for (let i = 0; i < 150; i++) {
    world.step(STEP, intent({ heading: vec(Math.cos(i / 25), Math.sin(i / 25)) }));
    walked.push({ ...player.pos });
  }
  world.step(STEP, rewind);
  assert.ok(player.rewinding);
  let steps = 0;
  while (player.rewinding) {
    assert.equal(world.hurtPlayer(50), false);
    world.step(STEP, intent({ heading: vec(0, 1), attack: true, dodge: true }));
    const off = Math.min(...walked.map((p) => distance(p, player.pos)));
    assert.ok(off < 0.12, `saiu do caminho: ${off}`);
    steps++;
  }
  assert.ok(Math.abs(steps * STEP - cfg.travel) < STEP * 2);
  assert.equal(world.stats.shots, 0);
});

test('ao chegar rebenta: magoa, afasta e atordoa quem está à volta do eco, e desfaz as flechas', () => {
  const world = arena({ enemies: [{ at: vec(18, 0) }, { at: vec(0, 18), group: 2 }] });
  const [near, far] = [world.enemies[0]!, world.enemies[1]!];
  const { player } = world;
  run(world, 1.2);
  run(world, 0.8, intent({ heading: vec(-1, 0) }));
  // Põe-se lá só agora, para não ter tempo de fazer nada.
  Object.assign(near.pos, vec(2, 0));
  const gap = distance(near.pos, vec());
  const life = [near.health, far.health];
  let struck = -1;
  world.events.on('playerRewound', (e) => (struck = e.struck));
  goBack(world);
  assert.equal(struck, 1);
  assert.equal(near.health, life[0]! - cfg.damage);
  assert.equal(near.state, 'stunned');
  run(world, 0.1);
  assert.ok(distance(near.pos, player.pos) > gap + 0.5, 'foi afastado');
  assert.equal(far.health, life[1]);
});

test('enquanto volta, o mundo quase para', () => {
  const world = arena();
  run(world, 1);
  assert.equal(world.timeScale, 1);
  world.step(STEP, rewind);
  assert.equal(world.timeScale, cfg.worldPace);
  goBack(world, intent());
  assert.equal(world.timeScale, 1);
});
