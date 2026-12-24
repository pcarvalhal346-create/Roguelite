import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_BIRDS, birdText, detours, evenfall, paradoxes, type Place, places, story, twisted } from '../../src/campaign/atlas.ts';
import { bestiary, configFor } from '../../src/config/index.ts';
import { distance, type Vec2 } from '../../src/core/math.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { FlowField, NavGrid } from '../../src/world/navigation.ts';
import { World } from '../../src/world/world.ts';

/** Chega-se a pé; onde a rua tem um vão, tem de caber num Time Skip. */
function reach({ zone, terrain, player }: World, label: string): (at: Vec2) => boolean {
  const grid = new NavGrid(terrain);
  const banks: FlowField[] = [];
  const land = (at: Vec2) => {
    const field = new FlowField(grid);
    field.setGoal(at);
    banks.push(field);
  };
  const reached = (at: Vec2) => banks.some((field) => field.reaches(at));
  land(zone.playerStart);
  const leaps = zone.wide ? zone.wide.flatMap(({ links }) => links.flatMap(({ leap }) => (leap ? [leap] : []))) : zone.road.slice(1).map((to, i) => [zone.road[i]!, to] as const);
  // Num mapa aberto os vãos não estão por ordem: salta-se enquanto houver para onde.
  for (let i = 0; i < (zone.wide ? leaps.length : 1); i++) leaps.forEach(([from, to]) => {
    if (!reached(from) || reached(to)) return;
    // A rua para a 0,9 m da borda; um corpo chega a 0,5.
    const gap = distance(from, to) - 0.8;
    assert.ok(gap <= player.config.dodge.leap - 0.5, `${label}: um vão de ${gap.toFixed(1)} m não se salta`);
    assert.ok(terrain.isFree(to, 0.55), `${label}: salta-se para dentro de alguma coisa`);
    land(to);
  });
  return reached;
}

const FLOORS = 7;
const visits = places.flatMap((place) => Array.from({ length: place.kind === 'dungeon' ? FLOORS : place.kind === 'haven' ? 9 : 1 }, (_, floor) => [place, floor] as const));
const part = (n: number) => visits.filter((_, i) => i % 4 === n);

function check(place: Place, floor: number): void {
  const zone = place.zone(floor);
  const world = new World(configFor(zone));
  const { terrain } = world;
  const label = `${place.id}, andar ${floor}`;
  assert.ok(terrain.isFree(zone.playerStart, 0.6), `${label}: começa fora do chão`);
  assert.ok(terrain.isFree(zone.exit, 0.6), `${label}: a saída não se pisa`);
  const reached = reach(world, label);
  for (const { type, at, optional } of zone.enemies) {
    assert.ok(bestiary[type], `${label}: "${type}" não existe`);
    assert.ok(terrain.isFree(at, 0.55), `${label}: ${type} nasce dentro de alguma coisa`);
    if (!optional) assert.ok(reached(at), `${label}: não se chega a ${type}`);
  }
  assert.ok(reached(zone.exit), `${label}: não se chega à saída`);
  const { caves = [], dials = [], boons = [], errand, wide = [] } = zone;
  wide.forEach(({ at }, i) => assert.ok(reached(at) || !terrain.isFree(at, 0.55), `${label}: não se chega à clareira ${i}`));
  for (const at of [...caves.map((c) => c.at), ...(errand ? [errand.at, errand.target, ...(errand.stops ?? []), ...(errand.meets ? [errand.meets] : []), ...(errand.hidden ? [errand.hidden] : [])] : [])]) assert.ok(reached(at), `${label}: não se chega ao que lá há para fazer`);
  for (const at of [...dials, ...boons.map((b) => b.at)]) assert.ok(distanceToUnion(at, terrain.ground) < -1, `${label}: uma pedra na borda`);
  for (const { at } of [...(zone.chests ?? []), ...(zone.gather ?? []), ...(zone.birds ?? [])]) assert.ok(distanceToUnion(at, terrain.ground) <= -0.3 && !terrain.hitObstacle(at, 0.3), `${label}: há uma coisa pousada no vazio`);
  assert.equal(zone.birds?.length ?? 0, place.kind === 'dungeon' && floor > 0 ? 0 : place.birds.length, `${label}: faltam pássaros`);
  assert.equal(world.boss?.config.model !== undefined, place.boss !== undefined, `${label}: o guardião não está onde se diz`);
}

for (let n = 0; n < 4; n++) test(`todas as zonas da campanha se podem atravessar (${n + 1} de 4)`, () => part(n).forEach(([place, floor]) => check(place, floor)));

test('a campanha sobe de nível sem saltos, do 1 ao 40', () => {
  assert.equal(story[0]!.level, 1);
  assert.equal(story.at(-1)!.level, 40);
  story.slice(1).forEach((place, i) => {
    const step = place.level - story[i]!.level;
    assert.ok(step >= 0 && step <= 2, `${place.id}: do nível ${story[i]!.level} para o ${place.level}`);
  });
  for (const place of detours) assert.ok(story[place.opens], `${place.id} nunca abre`);
  assert.ok(evenfall.opens > 0);
});

test('cada sítio tem um nome só dele, e cada peça lendária um só dono', () => {
  assert.equal(new Set(places.map(({ id }) => id)).size, places.length);
  assert.equal(new Set(places.map(({ name }) => name)).size, places.length);
  const legends = detours.map(({ legend }) => `${legend?.slot}/${legend?.kind ?? ''}`);
  assert.equal(new Set(legends).size, 9);
});

test('os vinte e um pássaros existem e só se leem depois do porto', () => {
  assert.equal(new Set(ALL_BIRDS).size, 21);
  for (const id of ALL_BIRDS) {
    assert.ok(birdText(id, 8).length > 10, `${id} não diz nada`);
    assert.notEqual(birdText(id, 1), birdText(id, 8));
  }
});

test('os paradoxos juntam regras e sorte', () => {
  const { rules, luck } = twisted(['heavy', 'crowd']);
  assert.deepEqual(rules, { health: 1.5, crowd: 2 });
  assert.equal(luck, 60);
  assert.equal(paradoxes.length, 6);
});

test('debaixo de terra há sempre rocha à volta, e cada descida conta uma coisa à entrada e outra ao fim', () => {
  const dungeons = places.filter(({ kind }) => kind === 'dungeon');
  assert.equal(dungeons.length, 7);
  for (const place of dungeons) {
    const floors = Array.from({ length: place.floors + 1 }, (_, floor) => place.zone(floor));
    for (const zone of floors) assert.ok(zone.below && zone.scenery.ruins.length === 0, zone.id);
    assert.ok(floors[0]!.story.start, `${place.id} tem uma cena à entrada`);
    assert.ok(floors.slice(1).every(({ story }) => !story.start), 'que só se conta uma vez');
    assert.ok(floors.slice(0, place.floors - 1).every(({ story }) => !story.end), 'e a do fim espera pelo último andar');
  }
  assert.ok(places.filter(({ kind }) => kind !== 'dungeon').every((place) => !place.zone(0).below));
});
