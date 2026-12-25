import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkOf, placeOf, priorOf, story, visit } from '../../src/campaign/atlas.ts';
import { gameConfig, type ZoneConfig } from '../../src/config/index.ts';
import { add, angleDelta, distance, fromAngle, scale, sub, vec } from '../../src/core/math.ts';
import { keepMap, keptAt, newProgress, restored } from '../../src/progress.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { insideOf, UNTOUCHED } from '../../src/worldgen/passage.ts';
import { count, intent, run } from './helpers.ts';

const at = (id: string) => placeOf(id)!;
const empty = (zone: ZoneConfig): World => new World({ ...gameConfig, zone: { ...zone, enemies: [], ambushes: [], happenings: [], errand: undefined as never } });

test('dentro de um capítulo vai-se a pé; as Fraturas ficam para o que conta', () => {
  const torn = story.filter((place) => place.kind === 'story' && !linkOf(place)).map(({ id }) => id);
  const bosses = story.filter(({ boss }) => boss).map(({ id }) => id);
  for (const id of bosses) assert.ok(torn.includes(id), `${id} acaba numa Fratura`);
  assert.deepEqual(torn.filter((id) => !bosses.includes(id) && !id.startsWith('viii')), [story[0]!.id, 'vii-11']);
  assert.ok(torn.length < story.length / 4, `${torn.length} Fraturas em ${story.length} sítios`);
  for (const place of story) assert.equal(visit(place, 0, 0, 1).zone.way === undefined, place.kind === 'story' && !linkOf(place), place.id);
});

test('a estrada sai pela borda do mapa e não passa por cima de nada', () => {
  for (const place of story) for (const times of [0, 1]) {
    const { zone } = visit(place, 0, times, 10);
    for (const gate of [zone.way, zone.back]) {
      if (!gate) continue;
      const label = `${place.id}/${times}`;
      assert.ok(Math.abs(distanceToUnion(gate.at, zone.ground)) < 0.25, `${label}: o portão não está à beira`);
      if (gate.kind !== 'road') continue;
      assert.ok(gate.reach >= 4, `${label}: estrada de ${gate.reach} m`);
      for (let by = 1.5; by < gate.reach; by++) {
        const p = { x: gate.at.x + fromAngle(gate.facing).x * by, z: gate.at.z + fromAngle(gate.facing).z * by };
        assert.ok(distanceToUnion(p, zone.ground) > 0.9, `${label}: a estrada passa por cima do mapa`);
      }
    }
    assert.equal(zone.back !== undefined, priorOf(place) !== null, `${place.id}: portão de volta`);
  }
});

test('chega-se a andar, e só se volta a sair depois de se afastar', () => {
  const zone = visit(at('ii-3'), 0, 0, 10).zone;
  const world = empty(zone);
  world.open = true;
  const seen = count(world, 'leaving', 'crossed', 'zoneCompleted');
  world.enter('back');
  assert.ok(distance(world.player.pos, zone.back!.at) < 1);
  assert.equal(world.walkingIn, true);
  run(world, 1, intent({ attack: true }));
  assert.equal(world.walkingIn, false);
  assert.ok(distance(world.player.pos, insideOf(zone.back!)) < 1.4, 'entrou sozinho');
  assert.ok(Math.abs(angleDelta(Math.atan2(world.player.velocity.x, world.player.velocity.z) || zone.back!.facing + Math.PI, zone.back!.facing + Math.PI)) < 0.5 || Math.hypot(world.player.velocity.x, world.player.velocity.z) < 0.1);
  assert.deepEqual(seen, { leaving: 0, crossed: 0, zoneCompleted: 0 });
  run(world, 1.5, intent({ heading: scale(fromAngle(zone.back!.facing), -1) }));
  run(world, 4, intent({ moveTo: zone.back!.at, steering: true }));
  assert.deepEqual(seen, { leaving: 1, crossed: 1, zoneCompleted: 0 }, 'voltar atrás não acaba o sítio');
  assert.equal(world.phase, 'won');
});

test('ao pé do portão de volta não há nada para apanhar', () => {
  for (const place of story) {
    for (const times of [0, 1, 2]) {
      const { back, gather = [], chests = [], birds = [], dials = [], boons = [], caves = [] } = visit(place, 0, times, 20, story.indexOf(place)).zone;
      if (!back) continue;
      for (const at of [...gather, ...chests, ...birds, ...boons, ...caves].map((thing) => thing.at).concat(dials)) assert.ok(distance(at, back.at) > UNTOUCHED, `${place.id}/${times}: apanhar isto leva ao mapa de antes`);
    }
  }
});

test('quem recua a lutar junto à entrada não muda de mapa sem querer', () => {
  const zone = visit(at('ii-3'), 0, 0, 10).zone;
  const inside = insideOf(zone.back!);
  const world = new World({ ...gameConfig, zone: { ...zone, enemies: [{ type: 'warrior', at: inside, patrol: [], group: 0 }], ambushes: [], happenings: [], errand: undefined as never } });
  world.open = true;
  const seen = count(world, 'leaving');
  const [foe] = world.enemies;
  world.enter('back');
  run(world, 0.7);
  Object.assign(world.player.pos, add(zone.back!.at, scale(fromAngle(zone.back!.facing), -4)));
  foe!.state = 'chase';
  run(world, 2, intent({ moveTo: zone.back!.at, steering: true }));
  assert.ok(foe!.engaged && distance(world.player.pos, zone.back!.at) < 1.8, 'está em cima do portão, com alguém atrás dele');
  assert.equal(seen.leaving, 0);
  foe!.health = 0;
  foe!.state = 'dead' as never;
  run(world, 1, intent({ moveTo: zone.back!.at, steering: true }));
  assert.equal(seen.leaving, 1, 'acabada a luta, já se sai');
});

test('sem mapa guardado, o portão de volta não deixa passar', () => {
  const zone = visit(at('ii-3'), 0, 0, 10).zone;
  const world = empty(zone);
  const seen = count(world, 'leaving', 'crossed');
  run(world, 4, intent({ moveTo: zone.back!.at, steering: true }));
  assert.deepEqual(seen, { leaving: 0, crossed: 0 });
});

test('a saída a pé acaba o sítio uma vez; quem lá volta só o atravessa', () => {
  const zone = visit(at('ii-3'), 0, 0, 10).zone;
  const first = empty(zone);
  const seen = count(first, 'leaving', 'crossed', 'zoneCompleted');
  const from = insideOf(zone.way!);
  Object.assign(first.player.pos, from);
  run(first, 3, intent({ moveTo: zone.way!.at, steering: true }));
  assert.deepEqual(seen, { leaving: 1, crossed: 0, zoneCompleted: 1 });
  first.mark(from);
  const again = new World({ ...gameConfig, zone }, 0, { ...first.trail!, groups: zone.enemies.map(({ group }) => group), times: 0, passed: true });
  const later = count(again, 'crossed', 'zoneCompleted');
  assert.ok(again.cleared);
  again.enter('way');
  run(again, 1);
  run(again, 1, intent({ heading: scale(fromAngle(zone.way!.facing), -1) }));
  run(again, 4, intent({ moveTo: zone.way!.at, steering: true }));
  assert.deepEqual(later, { crossed: 1, zoneCompleted: 0 });
  assert.equal(again.trail!.passed, true, 'continua atravessado depois de se guardar');
});

test('o mapa deixado para trás guarda-se, sobrevive à gravação, e só serve se ainda for o mesmo', () => {
  const place = at('ii-3');
  const zone = visit(place, 0, 0, 10).zone;
  const world = empty(zone);
  world.mark(vec(1, 2));
  const progress = { ...newProgress(), place: 'ii-4', story: story.indexOf(at('ii-4')), cleared: { 'ii-3': 1 } };
  keepMap(progress, place, { ...world.trail!, chart: { ...world.trail!.chart!, map: new World({ ...gameConfig, zone }).trail!.chart!.map }, times: 0, passed: true });
  assert.ok(keptAt(progress, place), 'é o da primeira visita, embora já lá se tenha ido');
  const back = restored(JSON.parse(JSON.stringify(progress)))!;
  assert.deepEqual(keptAt(back, place)?.at, { x: 1, z: 2 });
  assert.equal(keptAt({ ...back, road: { 'ii-3': { ...back.road['ii-3']!, times: 1 } } }, place), null, 'noutra visita o desenho é outro');
  assert.deepEqual(restored({ ...JSON.parse(JSON.stringify(progress)), road: { 'ii-3': 'lixo', nada: { groups: [] } } })!.road, {});
  for (let i = 1; i <= 11; i++) for (const n of ['ii', 'iii']) keepMap(progress, at(`${n}-${i}`), world.trail!);
  assert.equal(Object.keys(progress.road).length, 14);
  assert.ok(sub(vec(), vec()));
});
