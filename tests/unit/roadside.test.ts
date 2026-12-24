import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../../src/assets/places.ts';
import { OBSTACLE_MODELS } from '../../src/assets/props.ts';
import '../../src/assets/still-lifes.ts';
import { places, story, visit } from '../../src/campaign/atlas.ts';
import { configFor } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import data from '../../src/data/roadside.json' with { type: 'json' };
import { newMemoir, writeMemoir } from '../../src/memoir.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const { sights, trap } = data;
const zones = places.map((place) => ({ place, zone: visit(place, 0, 0, 30).zone }));

test('cada cena tem desenho, e todas se podem encontrar durante a campanha', () => {
  for (const { id, radius } of sights) {
    const model = OBSTACLE_MODELS[id];
    assert.ok(model, `${id} não tem desenho`);
    const geometry = model({ model: id, a: vec(), radius, height: 1 }, createRandom(3));
    geometry.computeBoundingSphere();
    const { min, max } = (geometry.computeBoundingBox(), geometry.boundingBox!);
    assert.ok(min.y > -0.35 && max.y < 2.6, `${id} sai do chão: ${min.y} a ${max.y}`);
    const wide = Math.max(-min.x, max.x, -min.z, max.z);
    assert.ok(wide < radius + 0.55 && wide > radius * 0.6, `${id} mede ${wide.toFixed(2)} e ocupa ${radius}`);
  }
  const met = new Set(story.flatMap(({ id }) => zones.find(({ place }) => place.id === id)!.zone.sights?.map((one) => one.id) ?? []));
  assert.deepEqual(sights.map(({ id }) => id).filter((id) => !met.has(id)), []);
});

test('cenas e placas ficam em chão livre, onde se chega, e não tapam o que já lá estava', () => {
  let [seen, plates] = [0, 0];
  for (const { place, zone } of zones) {
    const { terrain } = new World(configFor(zone));
    for (const { id, at } of zone.sights ?? []) {
      seen++;
      const body = zone.obstacles.find((o) => o.model === id && distance(o.a, at) < 0.01)!;
      assert.ok(body, `${place.id}: ${id} sem corpo`);
      assert.ok(zone.enemies.every((e) => distance(e.at, at) > body.radius + 0.6), `${place.id}: alguém nasce dentro de ${id}`);
      assert.ok(zone.sights!.every((o) => o.at === at || distance(o.at, at) > 20), `${place.id}: cenas coladas`);
    }
    for (const at of zone.traps ?? []) {
      plates++;
      assert.ok(terrain.isFree(at, 0.8), `${place.id}: uma placa debaixo de alguma coisa`);
      assert.ok(distance(at, zone.playerStart) > 3 && (zone.level ?? 1) >= trap.from, `${place.id}: uma placa cedo demais`);
    }
  }
  assert.ok(seen > 40 && plates > 60, `há ${seen} cenas e ${plates} placas`);
});

test('uma cena só se conta quando não há luta, e só se escreve uma vez', () => {
  const sight = { id: 'chess', at: vec(0, 6) };
  const world = arena({ start: vec(0, 0), zone: { enemies: [{ type: 'warrior', group: 1, at: vec(0, 11), patrol: [], optional: true }], sights: [sight] } });
  const memoir = newMemoir();
  const said: string[] = [];
  writeMemoir(memoir, world, () => {}, ({ name }) => said.push(name));
  const seen = count(world, 'sighted');
  world.player.pos.z = 4;
  run(world, 0.2);
  assert.equal(seen.sighted, 0);
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(0, 1), 0);
  run(world, 4);
  assert.equal(seen.sighted, 1);
  assert.deepEqual([said, memoir.curios], [['An Unfinished Game'], ['An Unfinished Game']]);
  const again = arena({ start: vec(0, 4), zone: { sights: [sight] } });
  writeMemoir(memoir, again, () => {}, ({ name }) => said.push(name));
  run(again, 0.5);
  assert.equal(said.length, 1);
});

test('uma placa rebenta com quem lá estiver, volta a armar-se, e não apanha quem passa com o Time Skip', () => {
  const far = { type: 'warrior', group: 1, patrol: [], optional: true };
  const world = arena({ start: vec(0, 3), zone: { enemies: [{ ...far, at: vec(1.6, 0) }, { ...far, at: vec(0, -9) }], traps: [vec(0, 0)] } });
  const seen = count(world, 'trapSprung', 'hazardStruck');
  const [near, away] = world.enemies;
  const whole = world.player.health;
  Object.assign(world.player.pos, vec(0, 0.3));
  run(world, 0.05);
  assert.equal(seen.trapSprung, 1);
  Object.assign(world.player.pos, vec(0, 6));
  Object.assign(near!.pos, vec(1, 0));
  world.hazards[0]!.left = 0.01;
  run(world, 0.05);
  assert.equal(seen.hazardStruck, 1);
  assert.equal(world.player.health, whole);
  assert.equal(near!.health, near!.config.maxHealth - Math.round(near!.config.maxHealth * trap.foes));
  assert.equal(near!.state, 'stunned');
  assert.equal(away!.health, away!.config.maxHealth);
  for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e6, vec(0, 1), 0);
  // Ainda não se armou.
  Object.assign(world.player.pos, vec(0, 0));
  run(world, 0.5);
  assert.equal(seen.trapSprung, 1);
  Object.assign(world.player.pos, vec(0, 6));
  run(world, trap.rearm);
  Object.assign(world.player.pos, vec(0, 3));
  run(world, 0.02, intent({ dodge: true, dodgeDir: vec(0, -1) }));
  run(world, 0.5);
  assert.ok(world.player.pos.z < -1, `ficou em ${world.player.pos.z}`);
  assert.equal(seen.trapSprung, 1);
});
