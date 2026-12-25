import assert from 'node:assert/strict';
import { test } from 'node:test';
import { places } from '../../src/campaign/atlas.ts';
import { configFor } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { copy, distance, type Vec2, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { newHero } from '../../src/hero/hero.ts';
import { World } from '../../src/world/world.ts';
import { intent } from './helpers.ts';

/** De quantos sítios de cada sala se experimenta, e quanto tempo tem para lá chegar. */
const TRIES = 12;
const PATIENCE = 14;

test('nenhum guardião fica preso na sala dele: de qualquer sítio chega a Lucius, ou pelo menos a vê-lo', () => {
  let tried = 0;
  for (const place of places) {
    const world = new World(configFor(place.zone(0, 0), newHero()));
    const { boss, player, terrain } = world;
    if (!boss) continue;
    world.enemies = [boss];
    world.waiting = [];
    const random = createRandom(7);
    const home = copy(vec(), boss.pos);
    const somewhere = (girth: number): Vec2 | null => {
      for (let i = 0; i < 400; i++) {
        const at = vec(home.x + (random() - 0.5) * 34, home.z + (random() - 0.5) * 34);
        if (terrain.isFree(at, girth)) return at;
      }
      return null;
    };
    for (let k = 0; k < TRIES; k++) {
      const [here, there] = [somewhere(0.6), somewhere(boss.girth + 0.1)];
      if (!here || !there || !world.fieldTo(here).reaches(there)) continue;
      tried++;
      for (const pos of [player.pos, player.prevPos]) copy(pos, here);
      for (const pos of [boss.pos, boss.prevPos]) copy(pos, there);
      boss.attack = null;
      boss.enter('chase');
      boss.course.forget();
      const met = () => (boss.config.keepAway === undefined ? distance(boss.pos, here) < boss.girth + 1.6 : terrain.isLineClear(boss.pos, here, 0.2));
      let time = 0;
      for (; time < PATIENCE && !met(); time += STEP) {
        player.health = player.config.maxHealth;
        // Aqui só interessa andar.
        for (const { id } of boss.config.attacks) boss.cooldowns.set(id, 9);
        world.step(STEP, intent());
      }
      assert.ok(time < PATIENCE, `${place.id}: de (${there.x.toFixed(1)}, ${there.z.toFixed(1)}) para (${here.x.toFixed(1)}, ${here.z.toFixed(1)}) ficou em (${boss.pos.x.toFixed(1)}, ${boss.pos.z.toFixed(1)})`);
    }
  }
  assert.ok(tried > 150, `só ${tried} experiências`);
});
