import assert from 'node:assert/strict';
import { bestiary, configFor, type ZoneConfig } from '../../src/config/index.ts';
import { distance, type Vec2 } from '../../src/core/math.ts';
import { distanceToUnion } from '../../src/world/collision.ts';
import { FlowField, NavGrid } from '../../src/world/navigation.ts';
import { World } from '../../src/world/world.ts';
import { insideOf } from '../../src/worldgen/passage.ts';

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

/** Um mapa em que se pode jogar: chega-se a tudo o que lá há para fazer, e nada nasce onde não pode. Devolve o mundo dele. */
export function passable(zone: ZoneConfig, label: string): World {
  const world = new World(configFor(zone));
  const { terrain } = world;
  assert.ok(terrain.isFree(zone.playerStart, 0.6), `${label}: começa fora do chão`);
  assert.ok(terrain.isFree(zone.exit, 0.6), `${label}: a saída não se pisa`);
  const reached = reach(world, label);
  for (const { type, at, optional } of zone.enemies) {
    assert.ok(bestiary[type], `${label}: "${type}" não existe`);
    assert.ok(terrain.isFree(at, 0.55), `${label}: ${type} nasce dentro de alguma coisa`);
    if (!optional) assert.ok(reached(at), `${label}: não se chega a ${type}`);
  }
  assert.ok(reached(zone.exit), `${label}: não se chega à saída`);
  for (const gate of [...(zone.back ? [zone.back] : []), ...(zone.sides ?? [])]) assert.ok(reached(insideOf(gate)), `${label}: não se chega ao portão para ${gate.to}`);
  const { caves = [], dials = [], boons = [], errand, wide = [] } = zone;
  wide.forEach(({ at }, i) => assert.ok(reached(at) || !terrain.isFree(at, 0.55), `${label}: não se chega à clareira ${i}`));
  for (const at of [...caves.map((c) => c.at), ...(errand ? [errand.at, errand.target, ...(errand.stops ?? []), ...(errand.meets ? [errand.meets] : []), ...(errand.hidden ? [errand.hidden] : [])] : [])]) assert.ok(reached(at), `${label}: não se chega ao que lá há para fazer`);
  for (const at of [...dials, ...boons.map((b) => b.at)]) assert.ok(distanceToUnion(at, terrain.ground) < -1, `${label}: uma pedra na borda`);
  for (const { at } of [...(zone.chests ?? []), ...(zone.gather ?? []), ...(zone.birds ?? [])]) assert.ok(distanceToUnion(at, terrain.ground) <= -0.3 && !terrain.hitObstacle(at, 0.3), `${label}: há uma coisa pousada no vazio`);
  return world;
}
