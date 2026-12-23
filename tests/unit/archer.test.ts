import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isThreatened } from '../../src/combat/shapes.ts';
import { gameConfig, type ShotAttack } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const archer = gameConfig.enemies.archer!;
const shot = archer.attacks[0] as ShotAttack;
const { perfect } = gameConfig.player.dodge;

/** Um arqueiro a norte, com a flecha prestes a sair na direção de Lucius. */
function aimed(options: Parameters<typeof arena>[0] = {}, from = vec(0, -7)) {
  const world = arena({ ...options, enemies: [{ at: from, type: 'archer' }, ...(options.enemies ?? [])] });
  windup(world, world.enemies[0]!, shot.id, STEP / 2);
  const ends: string[] = [];
  world.events.on('projectileEnded', ({ reason, hostile }) => hostile && ends.push(reason));
  return { world, ends, seen: count(world, 'perfectDodge', 'playerEvaded', 'playerHurt') };
}

test('a flecha acerta em quem fica na linha, uma só vez', () => {
  const { world, ends } = aimed();
  run(world, 0.1);
  assert.equal(world.projectiles.length, 1);
  assert.ok(world.projectiles[0]!.hostile);
  run(world, 0.9);
  assert.equal(world.stats.damageTaken, shot.damage);
  assert.deepEqual(ends, ['player']);
  assert.equal(world.stats.evaded, 0);
});

test('uma flecha falhada conta como evitada, e só uma vez', () => {
  const { world, ends } = aimed();
  world.player.pos.x = 3;
  run(world, 1);
  assert.deepEqual(ends, ['range']);
  assert.equal(world.stats.damageTaken, 0);
  assert.equal(world.stats.evaded, 1);
});

test('a flecha só acerta em quem está na linha mostrada no chão', () => {
  const origin = vec(0, -7);
  for (let x = 0; x <= 1.4; x += 0.1) {
    for (const z of [-5, 0, 5.8, 6.5, 8]) {
      const { world } = aimed({}, origin);
      Object.assign(world.player.pos, vec(x, z));
      // Um único golpe: depois o arqueiro fica atordoado.
      run(world, STEP * 2);
      world.stunEnemy(world.enemies[0]!, 99);
      run(world, 1.2);
      const shown = isThreatened(shot, origin, vec(0, 1), vec(x, z), world.player.config.radius);
      if (world.stats.damageTaken > 0) assert.ok(shown, `acertou fora da linha: ${x}, ${z}`);
      if (shown && x < 0.7 && z < 6) assert.ok(world.stats.damageTaken > 0, `na linha e não acertou: ${x}, ${z}`);
    }
  }
});

test('os pilares travam flechas, e o arqueiro procura outro sítio', () => {
  const { world, ends } = aimed({ pillars: [{ at: vec(0, -3) }] });
  run(world, 0.8);
  assert.deepEqual(ends, ['obstacle']);
  assert.equal(world.stats.damageTaken, 0);
  assert.equal(world.stats.evaded, 1);
  run(world, 6);
  assert.ok(world.stats.damageTaken > 0, 'nunca encontrou linha de vista');
});

test('os outros inimigos não são atingidos', () => {
  const { world, ends } = aimed({ enemies: [{ at: vec(0, -3.5) }] });
  const guard = world.enemies[1]!;
  world.stunEnemy(guard, 99);
  run(world, 0.8);
  assert.equal(guard.health, guard.config.maxHealth);
  assert.deepEqual(ends, ['player']);
});

test('a flecha passa por quem esquiva, continua, e já não lhe pode acertar', () => {
  const { world, ends, seen } = aimed({}, vec(0, -4));
  // Fica no sítio de propósito, protegido só pela invulnerabilidade.
  run(world, 0.1);
  world.player.invulnerableLeft = 0.12;
  const arrow = world.projectiles[0]!;
  while (arrow.pos.z < 1.5) world.step(STEP, intent());
  assert.ok(arrow.alive);
  assert.equal(seen.playerEvaded, 1);
  run(world, 0.6);
  assert.deepEqual(ends, ['range']);
  assert.equal(world.stats.damageTaken, 0);
  assert.equal(world.stats.evaded, 1);
});

test('esquivar com a flecha a chegar é perfeito; com ela longe, não', () => {
  const reach = perfect.window * shot.speed;
  for (const [gap, expected] of [[reach + 1.8, 0], [reach * 0.6, 1]] as const) {
    const { world, ends, seen } = aimed({}, vec(0, -9.5));
    while (!world.projectiles.length || -world.projectiles[0]!.pos.z > gap) world.step(STEP, intent());
    world.step(STEP, intent({ dodge: true, aim: vec(10, 0) }));
    assert.equal(seen.perfectDodge, expected, `a ${gap.toFixed(1)} m`);
    if (expected) {
      const before = world.projectiles[0]!.pos.z;
      world.step(STEP, intent());
      assert.ok(Math.abs(world.projectiles[0]!.pos.z - before - shot.speed * STEP * perfect.slowScale) < 1e-6);
    }
    run(world, 1.6);
    assert.equal(ends[0], 'range');
    assert.equal(world.stats.damageTaken, 0);
  }
});

test('a mesma flecha não rende duas esquivas perfeitas', () => {
  const { world, seen } = aimed({}, vec(0, -3));
  // Rende antes de sair do arco, e a flecha herda isso.
  world.step(STEP, intent({ dodge: true, aim: vec(10, 0) }));
  assert.equal(seen.perfectDodge, 1);
  world.slowLeft = 0;
  while (!world.projectiles.length) world.step(STEP, intent());
  world.player.dodgeLeft = world.player.dodgeCooldown = 0;
  Object.assign(world.player.pos, vec());
  world.step(STEP, intent({ dodge: true, aim: vec(10, 0) }));
  assert.equal(seen.perfectDodge, 1);
});

test('dá tempo para reagir: três décimos depois de a mira fixar ainda se sai da linha a andar', () => {
  for (const gap of [6, 8, 10]) {
    const world = arena({ enemies: [{ at: vec(0, -gap), type: 'archer' }] });
    windup(world, world.enemies[0]!, shot.id, shot.windup * (1 - shot.trackFraction));
    run(world, 0.3);
    run(world, 0.8, intent({ heading: vec(1, 0) }));
    assert.equal(world.stats.damageTaken, 0, `a ${gap} m`);
  }
});

test('mantém a distância: recua quando Lucius se aproxima, e dispara de longe', () => {
  const world = arena({ enemies: [{ at: vec(0, -3), type: 'archer' }] });
  const [enemy] = world.enemies;
  world.player.health = 1e9;
  world.alertGroup(1);
  enemy!.cooldowns.set(shot.id, 2);
  run(world, 1.9);
  assert.ok(distance(enemy!.pos, world.player.pos) > archer.keepAway!, 'devia ter recuado');
  const seen = count(world, 'enemyWindup');
  run(world, 12);
  assert.ok(seen.enemyWindup >= 3, `só ${seen.enemyWindup} disparos em 12 s`);
});

test('parado a disparar de longe leva flechas', () => {
  const world = arena({ enemies: [{ at: vec(0, -9), type: 'archer' }] });
  world.enemies[0]!.health = 1e9;
  run(world, 8, intent({ attack: true, aim: vec(0, -9) }));
  assert.ok(world.stats.damageTaken >= shot.damage * 2, String(world.stats.damageTaken));
});

test('perseguido, encurralado ou sem vista, nunca fica parado sem fazer nada', () => {
  // Um segundo inteiro sem atacar e sem sair do sítio é estar preso.
  for (let seed = 1; seed <= 24; seed++) {
    const random = createRandom(seed);
    const around = (radius: number) => vec((random() - 0.5) * 2 * radius, (random() - 0.5) * 2 * radius);
    const real = seed % 2 === 0;
    const world = real
      ? new World({ ...gameConfig, zone: { ...gameConfig.zone, enemies: gameConfig.zone.enemies.map((e) => ({ ...e, type: 'archer', group: 1 })) } })
      : arena({
          enemies: [{ at: vec(0, -8), type: 'archer' }, { at: vec(17, -8), type: 'archer' }, { at: vec(-13, 13) }],
          pillars: Array.from({ length: 5 }, () => ({ at: around(12), radius: 0.6 + random() })),
        });
    world.player.health = 1e9;
    world.alertGroup(1);
    const idle = new Map(world.enemies.map((e) => [e, { left: 1, at: { ...e.pos } }]));
    for (let i = 0; i < 60 * 25; i++) {
      // Lucius persegue sempre o arqueiro mais próximo, até o encostar à margem.
      const [prey] = [...world.enemies].sort((a, b) => distance(a.pos, world.player.pos) - distance(b.pos, world.player.pos));
      world.step(STEP, intent({ moveTo: seed % 3 ? { ...prey!.pos } : null }));
      for (const [enemy, watch] of idle) {
        if (enemy.state !== 'chase' || enemy.config.keepAway === undefined || distance(enemy.pos, watch.at) > 0.5) {
          Object.assign(watch, { left: 1, at: { ...enemy.pos } });
        } else watch.left -= STEP;
        assert.ok(watch.left > 0, `semente ${seed}, passo ${i}: parado em ${JSON.stringify(enemy.pos)}`);
      }
    }
  }
});

test('a zona apresenta um inimigo de cada vez', () => {
  const groups = new Map<number, string[]>();
  for (const { group, type } of gameConfig.zone.enemies) groups.set(group, [...(groups.get(group) ?? []), type]);
  const [first, second, ...rest] = [...groups.keys()].sort((a, b) => a - b).map((g) => groups.get(g)!.sort());
  assert.deepEqual(first, ['warrior'], 'o primeiro grupo é o tutorial');
  assert.deepEqual(second, ['archer', 'warrior']);
  assert.ok(rest.at(-1)!.includes('archer') && rest.at(-1)!.includes('warrior'));
  const world = new World(gameConfig);
  assert.ok(world.enemyTotal >= 7 && world.enemyTotal <= 9);
  for (const { pos, config, patrol } of world.enemies) {
    for (const at of [pos, ...patrol]) assert.ok(world.terrain.isFree(at, config.radius), JSON.stringify(at));
  }
});
