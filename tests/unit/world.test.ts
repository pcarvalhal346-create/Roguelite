import assert from 'node:assert/strict';
import { test } from 'node:test';
import { across, arrival, common, detours, evenfall, hostOf, type Place, placeOf, priorOf, regions, sidesOf, story, visit } from '../../src/campaign/atlas.ts';
import { atHour, WALLS } from '../../src/campaign/green.ts';
import { COMMON, crossings, spotOf } from '../../src/campaign/world.ts';
import { gameConfig, type Gate, type ZoneConfig } from '../../src/config/index.ts';
import { add, distance, fromAngle, scale, vec } from '../../src/core/math.ts';
import { keepMap, keptAt, newProgress, restored, visitsTo } from '../../src/progress.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { World } from '../../src/world/world.ts';
import { gateOf, insideOf } from '../../src/worldgen/passage.ts';
import { count, intent, run } from './helpers.ts';

const at = (id: string): Place => placeOf(id)!;
const zoneOf = (place: Place, times = 0): ZoneConfig => visit(place, 0, times, 20, story.length).zone;
const still = (zone: ZoneConfig): World => new World({ ...gameConfig, zone: { ...zone, enemies: [], ambushes: [], happenings: [], errand: undefined as never } });
// O bosque do princípio fecha-se atrás dele: é o único caminho só de ida.
const walkers = [...story.filter(({ id }) => id !== 'bosque'), ...detours, evenfall, common];

test('de Evenfall vai-se a pé a seis regiões, e cada região toca na que se segue', () => {
  assert.deepEqual(sidesOf(evenfall), [common]);
  assert.deepEqual(sidesOf(common).map(({ id }) => id), ['i-1', 'ii-1', 'iii-1', 'iv-1', 'v-1', 'vi-1']);
  for (const region of regions) assert.equal(priorOf(region), common, region.id);
  for (const [i, region] of regions.entries()) if (i) assert.ok(sidesOf(region).some(({ chapter }) => chapter === region.chapter - 1), `${region.id} dá para a região anterior`);
  for (const detour of detours) {
    assert.ok(hostOf(detour), `${detour.id} não parte de mapa nenhum`);
    assert.ok(hostOf(detour)!.opens >= detour.opens, `${detour.id}: não se chega ao portão antes de ele dar para algum lado`);
  }
});

test('toda a estrada tem duas pontas: vai-se por um portão e volta-se pelo que dá para cá', () => {
  let roads = 0;
  for (const place of walkers) for (const times of [0, 1, 2]) {
    const zone = zoneOf(place, times);
    const gates: Gate[] = [...(zone.back ? ['back'] : []), ...(zone.sides ?? []).map((side) => side.place), ...(zone.way?.kind === 'road' && place.kind === 'story' ? ['way'] : []), ...(place === common ? ['way'] : [])];
    for (const by of gates) {
      const next = across(place, by);
      const label = `${place.id}/${times} por ${by}`;
      assert.ok(next, `${label}: não dá para lado nenhum`);
      if (next.kind === 'dungeon') continue;
      const into = arrival(place, next, by);
      const gate = gateOf(zoneOf(next), into);
      assert.ok(gate, `${label}: em ${next.id} não há portão ${into}`);
      assert.equal(across(next, into), place, `${label}: o portão de chegada dá para outro sítio`);
      roads++;
    }
    assert.deepEqual((zone.sides ?? []).map((side) => side.place), sidesOf(place).map(({ id }) => id), `${place.id}: portões do lado`);
  }
  assert.ok(roads > 200, `${roads}`);
});

test('os portões do lado ficam à beira, longe uns dos outros, com estrada por diante', () => {
  for (const place of [...story, ...detours, common]) for (const times of [0, 1, 2]) {
    const zone = zoneOf(place, times);
    for (const side of zone.sides ?? []) {
      const label = `${place.id}/${times} para ${side.place}`;
      assert.ok(Math.abs(distanceToUnion(side.at, zone.ground)) < 0.25, `${label}: não está à beira`);
      assert.ok(side.reach >= 4, `${label}: ${side.reach} m`);
      for (let by = 1.5; by < side.reach; by++) assert.ok(distanceToUnion(add(side.at, scale(fromAngle(side.facing), by)), zone.ground) > 0.9, `${label}: passa por cima do mapa`);
      for (const other of [zone.back, zone.way, ...zone.sides!]) if (other && other !== side) assert.ok(distance(other.at, side.at) > 8, `${label}: colado a outro portão`);
    }
  }
});

test('no campo não se luta: a saída está sempre aberta, e passar por ela não acaba nada', () => {
  for (const done of [1, 4, 8]) {
    const zone = common.zone(done, 3);
    assert.equal(zone.free, true);
    assert.deepEqual([zone.enemies.length, zone.ambushes?.length ?? 0], [0, 0]);
    // Ninguém anda por cima da cidade.
    for (let hour = 0; hour < 12; hour += 0.25) assert.ok(distanceToUnion(atHour(hour, WALLS - 0.5), zone.ground) > 0.4, `à hora ${hour} entra-se pela muralha`);
  }
  const zone = zoneOf(common);
  const world = still(zone);
  world.open = true;
  const seen = count(world, 'crossed', 'zoneCompleted');
  world.enter('iii-1');
  run(world, 1.5);
  run(world, 1, intent({ heading: scale(fromAngle(gateOf(zone, 'iii-1')!.facing), -1) }));
  Object.assign(world.player.pos, insideOf(zone.way!));
  run(world, 4, intent({ moveTo: zone.way!.at, steering: true }));
  assert.deepEqual(seen, { crossed: 1, zoneCompleted: 0 });
});

test('só se vai por uma estrada que já dê para algum lado, e a seta aponta para a que interessa', () => {
  const zone = zoneOf(common);
  const gate = gateOf(zone, 'iv-1')!;
  const walk = (roads: string[]): number => {
    const world = still(zone);
    world.roads = new Set(roads);
    world.bound = 'iv-1';
    assert.ok(distance(world.goal!, gate.at) < 0.01, 'a seta aponta para a região');
    const seen = count(world, 'leaving');
    Object.assign(world.player.pos, insideOf(gate));
    run(world, 0.1);
    run(world, 4, intent({ moveTo: gate.at, steering: true }));
    return seen.leaving!;
  };
  assert.equal(walk([]), 0);
  assert.equal(walk(['iv-1']), 1);
});

test('quem já passou por um mapa pode atravessá-lo sem o limpar, mas não a meio de uma luta', () => {
  const zone = zoneOf(at('iii-4'), 1);
  const way = zone.way!;
  const go = (roam: boolean, foes: boolean): number => {
    const world = new World({ ...gameConfig, zone: { ...zone, ambushes: [], happenings: [], errand: undefined as never, enemies: foes ? [{ type: 'warrior', at: insideOf(way), patrol: [], group: 0 }] : zone.enemies.filter((foe) => distance(foe.at, way.at) > 26) } });
    world.roam = roam;
    world.player.invulnerableLeft = 99;
    const seen = count(world, 'leaving');
    Object.assign(world.player.pos, add(way.at, scale(fromAngle(way.facing), -5)));
    run(world, 0.3);
    run(world, 3, intent({ moveTo: way.at, steering: true }));
    return seen.leaving!;
  };
  assert.equal(go(false, false), 0, 'a primeira vez é para limpar');
  assert.equal(go(true, false), 1);
  assert.equal(go(true, true), 0, 'com alguém em cima dele, não foge');
});

test('o campo torna a crescer quando se faz caminho, e fica como estava se não se fez', () => {
  const nodes = (times: number): string => JSON.stringify(zoneOf(common, times).gather!.map((node) => node.at));
  assert.equal(nodes(4), nodes(4));
  assert.notEqual(nodes(4), nodes(5));
  assert.equal(visitsTo(common, { 'i-1': 2, 'i-2': 1 }), 3);
});

test('quem grava no campo acorda no campo', () => {
  const progress = { ...newProgress(), place: common.id, story: 30, cleared: { 'i-1': 1, 'i-2': 1 } };
  const world = still(zoneOf(common, 2));
  world.mark(vec(3, 30));
  keepMap(progress, common, { ...world.trail!, times: 2 });
  const back = restored(JSON.parse(JSON.stringify(progress)))!;
  assert.equal(back.place, common.id);
  assert.ok(keptAt(back, common) || back.road[common.id], 'o que lá apanhou fica apanhado');
});

test('o mapa do mundo tem lugar para tudo, e nada fica em cima de nada', () => {
  const spots = [...story, ...detours, evenfall, common].map((place) => [place, spotOf(place)!] as const);
  for (const [place, spot] of spots) {
    assert.ok(Math.hypot(spot.x, spot.z) < 1.05, `${place.id} fica fora da folha`);
    if (place.chapter > 0) assert.ok(Math.hypot(spot.x, spot.z) > COMMON, `${place.id} fica em cima do campo`);
    if (place.chapter === 0) continue;
    for (const [other, there] of spots) if (other !== place && other.chapter > 0) assert.ok(distance(spot, there) > 0.055, `${place.id} em cima de ${other.id}`);
  }
  // A estrada de uma região para a seguinte é curta: são vizinhas no mapa.
  for (const [a, b] of crossings.filter(([from]) => from !== common)) assert.ok(distance(spotOf(a)!, spotOf(b)!) < 0.42, `${a.id} → ${b.id}: ${distance(spotOf(a)!, spotOf(b)!)}`);
});
