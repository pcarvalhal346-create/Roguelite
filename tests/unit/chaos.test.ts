import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { fromAngle, scale, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import type { Enemy } from '../../src/entities/enemy.ts';
import { World } from '../../src/world/world.ts';
import { count, intent } from './helpers.ts';

test('com entradas ao acaso, ninguém sai do chão, entra num pilar ou fica com números impossíveis', () => {
  const total = { playerDodged: 0, perfectDodge: 0, playerRewound: 0, enemyWindup: 0, projectileEnded: 0 };
  for (let seed = 1; seed <= 16; seed++) {
    const random = createRandom(seed);
    const world = new World(gameConfig);
    const seen = count(world, ...(Object.keys(total) as (keyof typeof total)[]));
    const { player } = world;
    // Metade das partidas com Lucius rijo, para a confusão chegar ao fim da zona.
    if (seed % 2) world.events.on('playerHurt', () => (player.health = player.config.maxHealth));
    const point = () => vec(player.pos.x + (random() - 0.5) * 30, player.pos.z + (random() - 0.55) * 30);
    const direction = () => scale(fromAngle(random() * Math.PI * 2), random() * 1.4);
    let order = intent();
    for (let i = 0; i < 60 * 40 && world.phase === 'playing'; i++) {
      if (random() < 0.1) {
        order = intent({
          moveTo: random() < 0.7 ? point() : null,
          heading: random() < 0.4 ? direction() : null,
          aim: point(),
          attack: random() < 0.6,
        });
      }
      const before = player.health;
      world.step(STEP, {
        ...order,
        dodge: random() < 0.03,
        dodgeDir: random() < 0.5 ? direction() : null,
        rewind: random() < 0.02,
      });
      const where = `semente ${seed}, passo ${i}`;
      assert.ok(player.health >= 0 && player.health <= player.config.maxHealth, where);
      assert.ok(player.mana >= 0 && player.mana <= player.config.maxMana, where);
      assert.ok(player.health >= before || player.sinceHurt === 0, `${where}: perdeu vida sem levar um golpe`);
      assert.ok(world.slowLeft >= 0 && world.slowLeft <= player.config.dodge.perfect.slowDuration, where);
      assert.ok(player.echo === null || world.terrain.isFree(player.echo.pos, player.config.radius - 0.05), where);
      for (const body of [player, ...world.enemies.filter((e) => e.alive)]) {
        const { pos } = body;
        // Quem é largo esgueira-se: conta a cintura, e não o corpo todo.
        const width = body === player ? player.config.radius : (body as Enemy).girth;
        assert.ok(Number.isFinite(pos.x + pos.z), where);
        assert.ok(distanceToUnion(pos, world.terrain.ground) <= -width + 0.02, `${where}: fora do chão`);
        assert.ok(!world.terrain.hitObstacle(pos, width - 0.05), `${where}: dentro de um obstáculo`);
      }
    }
    for (const key of Object.keys(total) as (keyof typeof total)[]) total[key] += seen[key];
  }
  // Se alguma ação nunca acontece, este teste não está a testar nada.
  for (const [key, times] of Object.entries(total)) assert.ok(times > 0, `nunca houve ${key}`);
});

test('a mesma semente dá sempre a mesma partida', () => {
  const play = () => {
    const random = createRandom(7);
    const world = new World(gameConfig);
    const log: string[] = [];
    world.events.on('playerHurt', () => (world.player.health = 100));
    world.events.on('projectileEnded', ({ pos, reason }) => log.push(`${reason} ${pos.x} ${pos.z}`));
    for (let i = 0; i < 60 * 30; i++) {
      const aim = vec(world.player.pos.x + random() - 0.5, world.player.pos.z - random());
      world.step(STEP, intent({ heading: vec(random() - 0.5, -random()), aim, attack: true, dodge: random() < 0.05, rewind: random() < 0.02 }));
    }
    return { log, stats: world.stats, pos: world.player.pos };
  };
  assert.deepEqual(play(), play());
});
