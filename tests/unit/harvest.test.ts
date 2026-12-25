import assert from 'node:assert/strict';
import { test } from 'node:test';
import { common, places } from '../../src/campaign/atlas.ts';
import { distance, vec } from '../../src/core/math.ts';
import { SPECIES } from '../../src/entities/grazer.ts';
import { newHero } from '../../src/hero/hero.ts';
import { Journey } from '../../src/hero/journey.ts';
import { distanceToCapsule, distanceToUnion } from '../../src/world/collision.ts';
import { levelOf, MOST, paceOf, SOURCES, SWING, workFor } from '../../src/world/harvest.ts';
import type { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const TREE = { at: vec(1, 0), kind: 'glass', from: 'tree' } as const;
const time = (swings: number): number => swings * SWING + 0.05;

test('cada sítio pede os seus golpes, e só o último dá alguma coisa', () => {
  const world = arena({ zone: { gather: [{ ...TREE }] } });
  const seen = count(world, 'worked', 'gathered');
  run(world, time(SOURCES.tree.swings - 1));
  assert.deepEqual(seen, { worked: SOURCES.tree.swings - 1, gathered: 0 });
  assert.equal(world.work, world.nodes[0]);
  run(world, SWING);
  assert.deepEqual(seen, { worked: SOURCES.tree.swings, gathered: 1 });
  assert.equal(world.work, null);
  assert.ok(world.terrain.isFree(vec(1, 0), 0.3), 'o cepo não estorva');
});

test('sair a meio guarda os golpes já dados, e atacar larga a ferramenta', () => {
  const world = arena({ zone: { gather: [{ ...TREE }] } });
  run(world, SWING * 2.6);
  run(world, 0.8, intent({ heading: vec(-1, 0) }));
  assert.equal(world.nodes[0]!.progress, 2 / SOURCES.tree.swings);
  Object.assign(world.player.pos, vec());
  run(world, 0.6);
  assert.ok(world.work);
  run(world, 0.2, intent({ attack: true }));
  assert.equal(world.work, null);
});

test('vira-se para o que está a cortar', () => {
  const world = arena({ zone: { gather: [{ ...TREE }] } });
  run(world, 0.6);
  assert.ok(Math.abs(Math.sin(world.player.facing) - 1) < 0.05);
});

test('montado, passar por um veio não o apeia; parar ao pé dele, sim', () => {
  const world = arena({ zone: { wide: [], gather: [{ at: vec(6, 0), kind: 'metal' }] } });
  world.player.mount.known = true;
  run(world, 1.1, intent({ ride: true }));
  assert.ok(world.player.mount.riding);
  run(world, 2.5, intent({ moveTo: vec(6, 1.4) }));
  assert.ok(!world.player.mount.riding);
  assert.ok(world.nodes[0]!.progress > 0);

  // Quem monta ao pé de um veio não desce logo a seguir.
  const near = arena({ zone: { wide: [], gather: [{ at: vec(1.2, 0), kind: 'metal' }] } });
  near.player.mount.known = true;
  run(near, 3, intent({ ride: true }));
  assert.ok(near.player.mount.riding);
});

test('com a prática trabalha mais depressa, e às vezes traz o dobro', () => {
  assert.equal(levelOf(workFor(4)), 4);
  assert.equal(levelOf(workFor(4) - 1), 3);
  assert.equal(levelOf(1e6), MOST);
  const swings = (done: number): number => {
    const hero = { ...newHero(), trades: { chop: done } };
    const world = arena({ zone: { gather: [{ ...TREE }] } });
    new Journey(hero).attach(world);
    const seen = count(world, 'worked');
    run(world, SWING * 3.02);
    return seen.worked;
  };
  assert.equal(swings(0), 3);
  assert.equal(swings(workFor(MOST)), Math.min(SOURCES.tree.swings, Math.floor(3 * paceOf(MOST))));

  const grown: string[] = [];
  const hero = { ...newHero(), trades: { chop: workFor(1) - 1 } };
  const world = arena({ zone: { gather: [{ ...TREE }] } });
  const journey = new Journey(hero, () => 0.99);
  journey.onTrade = (trade, level) => grown.push(`${trade} ${level}`);
  journey.attach(world);
  run(world, time(SOURCES.tree.swings));
  assert.deepEqual(grown, ['chop 1']);
});

const herd = (species: 'woolback' | 'brasshorn', at = vec(0, 6)): World => arena({ zone: { gather: [], grazers: [{ species, at }], ground: [{ a: vec(), b: vec(), radius: 60 }] } });

test('um bicho foge de quem corre, não de quem está parado, e cansa-se', () => {
  const calm = herd('woolback', vec(0, 2.4));
  run(calm, 2);
  assert.notEqual(calm.nodes[0]!.grazer!.state, 'flee');

  const world = herd('brasshorn');
  const grazer = world.nodes[0]!.grazer!;
  run(world, 0.8, intent({ heading: vec(0, 1) }));
  assert.equal(grazer.state, 'flee');
  assert.ok(distance(grazer.pos, vec(0, 6)) > 1);
  for (let i = 0; i < 40 && (grazer.state as string) !== 'spent'; i++) run(world, 0.25, intent({ moveTo: vec(grazer.pos.x, grazer.pos.z) }));
  assert.equal(grazer.state as string, 'spent', 'quem insiste apanha-o');
});

test('parado no tempo não foge a ninguém, e tosquiado perde o medo', () => {
  const world = herd('brasshorn', vec(0, 5));
  const grazer = world.nodes[0]!.grazer!;
  world.fields.push({ kind: 'stasis', at: vec(0, 5), radius: 4, time: 0, duration: 9 });
  run(world, 1.6, intent({ heading: vec(0, 1) }));
  assert.equal(grazer.held, 1);
  assert.ok(distance(grazer.pos, vec(0, 5)) < 0.8);
  const seen = count(world, 'gathered');
  Object.assign(world.player.pos, { x: grazer.pos.x, z: grazer.pos.z - 1.3 });
  run(world, time(SOURCES.brasshorn.swings) + 0.3);
  assert.equal(seen.gathered, 1);
  assert.ok(grazer.tame);
  world.fields.length = 0;
  run(world, 1, intent({ heading: vec(0, 1) }));
  assert.notEqual(grazer.state, 'flee');
});

test('quem já foi tosquiado continua tosquiado quando se volta ao mapa', () => {
  const world = herd('woolback', vec(0, 1.4));
  run(world, time(3) + 0.2);
  assert.equal(world.nodes[0]!.progress, 1);
  world.mark();
  assert.deepEqual(world.trail!.nodes, [0]);
});

test('em todos os mapas, os bichos nascem em terra firme e longe do que está de pé', () => {
  let herds = 0;
  for (const place of [common, ...places]) {
    const zone = place.zone(0);
    for (const { species, at } of zone.grazers ?? []) {
      herds++;
      assert.ok(distanceToUnion(at, zone.ground) < -SPECIES[species].radius, `${place.id}: fora do chão`);
      assert.ok(zone.obstacles.every((o) => distanceToCapsule(at, { a: o.a, b: o.b ?? o.a, radius: o.radius }) > 0.4), `${place.id}: dentro de alguma coisa`);
    }
    assert.ok(!zone.grazers || (!zone.below && !zone.company && !zone.haven), `${place.id}: ali não pastam`);
  }
  assert.ok(herds > 40, `só ${herds} bichos em todo o mundo`);
});
