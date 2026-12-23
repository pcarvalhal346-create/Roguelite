import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { intent } from './helpers.ts';

test('com entradas ao acaso, ninguém sai do chão, entra num pilar ou fica com números impossíveis', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const random = createRandom(seed);
    const world = new World(gameConfig);
    const point = () => vec(world.player.pos.x + (random() - 0.5) * 30, world.player.pos.z + (random() - 0.5) * 30);
    let order = intent();
    for (let i = 0; i < 60 * 40 && world.phase === 'playing'; i++) {
      if (random() < 0.1) order = intent({ moveTo: point(), aim: point(), attack: random() < 0.6 });
      world.step(STEP, { ...order, dodge: random() < 0.02 });
      const { player } = world;
      const where = `semente ${seed}, passo ${i}`;
      assert.ok(player.health >= 0 && player.health <= player.config.maxHealth, where);
      assert.ok(player.mana >= 0 && player.mana <= player.config.maxMana, where);
      for (const body of [player, ...world.enemies.filter((e) => e.alive)]) {
        const { pos, config } = body;
        assert.ok(Number.isFinite(pos.x + pos.z), where);
        assert.ok(distanceToUnion(pos, world.terrain.ground) <= -config.radius + 0.02, `${where}: fora do chão`);
        assert.ok(!world.terrain.hitObstacle(pos, config.radius - 0.05), `${where}: dentro de um obstáculo`);
      }
    }
  }
});
