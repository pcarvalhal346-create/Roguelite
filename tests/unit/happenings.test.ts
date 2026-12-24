import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detours, places, story, visit } from '../../src/campaign/atlas.ts';
import { configFor, type HappeningConfig, type HappeningKind, type SpawnConfig } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import data from '../../src/data/happenings.json' with { type: 'json' };
import { newHero } from '../../src/hero/hero.ts';
import { Journey } from '../../src/hero/journey.ts';
import { buy, waresOf } from '../../src/hero/stall.ts';
import type { World } from '../../src/world/world.ts';
import { World as Zone } from '../../src/world/world.ts';
import { tasksOf } from '../../src/world/tasks.ts';
import { arena, count, intent, run } from './helpers.ts';

const HERE = vec(0, 0);
/** Uma arena com uma coisa a acontecer no meio. */
function scene(kind: HappeningKind, enemies: SpawnConfig[] = [], more: Partial<HappeningConfig> = {}, start = vec(0, 2)): World {
  return arena({ start, zone: { enemies, happenings: [{ kind, at: HERE, facing: 45, group: 1, ...more }], wide: [{ at: HERE, radius: 18, links: [] }] } });
}
const foe = (more: Partial<SpawnConfig> = {}): SpawnConfig => ({ type: 'warrior', group: 1, at: vec(9, 0), patrol: [], optional: true, ...more });
const use = (world: World) => run(world, 0.05, intent({ open: true }));

test('um relógio amaldiçoado chama as vagas dele, e a maldição toca a todos', () => {
  const world = scene('altar', [foe({ wave: 1, curse: 'quickened' }), foe({ wave: 2, curse: 'quickened', elite: true })], { curse: 'quickened' });
  assert.equal(world.enemies.length, 0);
  assert.equal(world.atHand?.kind, 'tale');
  const seen = count(world, 'taleBegun', 'taleEnded');
  use(world);
  assert.equal(seen.taleBegun, 1);
  assert.equal(world.enemies.length, 1);
  assert.ok(world.enemies[0]!.gifts.has('quickened'));
  assert.equal(world.atHand, null);
  for (let wave = 0; wave < 2; wave++) {
    run(world, 1.3);
    for (const enemy of world.enemies) world.hurtEnemy(enemy, 1e6, vec(1, 0), 0);
  }
  assert.equal(seen.taleEnded, 1);
  assert.ok(world.happenings.ended(0));
});

test('quem cai a meio de um relógio pode voltar a dar-lhe corda', () => {
  const first = scene('altar', [foe({ wave: 1 })], { curse: 'mending' });
  first.mark();
  use(first);
  const again = new Zone({ ...configFor(first.zone), zone: first.zone }, 0, first.trail);
  again.player.pos.z = 2;
  assert.equal(again.atHand?.kind, 'tale');
});

test('o ladrão foge de Lucius, deixa cair pó a cada golpe, e desaparece se ninguém o parar', () => {
  const world = scene('thief', [foe({ type: 'thief', at: vec(6, 0) })]);
  const hero = newHero();
  new Journey(hero, () => 0.5).attach(world);
  const [thief] = world.enemies;
  world.alertGroup(1);
  const near = distance(thief!.pos, world.player.pos);
  run(world, 2);
  assert.ok(distance(thief!.pos, world.player.pos) > near + 2);
  world.hurtEnemy(thief!, 5, vec(1, 0), 0);
  assert.equal(hero.dust, data.thief.spill);
  const ends: number[] = [];
  world.events.on('taleEnded', ({ worth }) => ends.push(worth));
  run(world, thief!.config.flees! - 1);
  assert.deepEqual([thief!.alive, thief!.gone, ends, world.drops.length], [false, true, [-1], 0]);
  assert.equal(world.player.health, world.player.config.maxHealth);
});

test('um ladrão apanhado larga o que levava', () => {
  const world = scene('thief', [foe({ type: 'thief', at: vec(6, 0) })]);
  const hero = newHero();
  new Journey(hero, () => 0.5).attach(world);
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(1, 0), 0);
  assert.equal(world.drops.length, data.thief.items);
  assert.ok(hero.dust >= data.thief.dust && world.drops.every(({ item }) => item.rarity >= data.thief.rarity));
});

test('num acampamento dorme-se: só acorda quem tem Lucius quase em cima, e então acordam todos', () => {
  const far = foe({ at: vec(0, -5), drowsy: true });
  const world = scene('camp', [far, foe({ at: vec(2, -6), drowsy: true })]);
  run(world, 1);
  assert.ok(!world.inCombat, 'a sete metros ninguém dá por ele');
  world.player.pos.z = -2;
  run(world, 0.1);
  assert.ok(world.enemies.every((e) => e.engaged));
});

test('a fenda dá mais a quem derruba mais, e leva consigo quem ainda lá estiver', () => {
  const world = scene('leak', [], { pool: ['page'] });
  const hero = newHero();
  new Journey(hero, () => 0.5).attach(world);
  world.trial = { ...world.trial, damage: 0 };
  const worth: number[] = [];
  world.events.on('taleEnded', (end) => worth.push(end.worth));
  use(world);
  const [low] = data.leak.steps as [number];
  let felled = 0;
  for (let i = 0; i < 60 * (data.leak.seconds + 1) && world.happenings.leak; i++) {
    world.step(1 / 60, intent());
    const ripe = world.enemies.find((e) => e.solid && e.state !== 'turning');
    if (ripe && felled < low) (world.hurtEnemy(ripe, 1e6, vec(1, 0), 0), felled++);
  }
  assert.deepEqual(worth, [0]);
  assert.ok(!world.enemies.some((e) => e.alive));
  assert.ok(world.drops.length > 0);
  assert.equal(world.happenings.worthOf(low - 1), -1);
});

test('quem se afasta deixa a fenda fechar', () => {
  const world = scene('leak', [], { pool: ['page'] });
  use(world);
  world.player.pos.x = data.leak.leash + 1;
  run(world, 0.1);
  assert.equal(world.happenings.leak, null);
});

test('a vendedora só vende depois de estar a salvo, e depois vende sempre', () => {
  const world = scene('caravan', [foe()]);
  const seen = count(world, 'traded');
  assert.equal(world.atHand, null);
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(1, 0), 0);
  run(world, 0.1);
  for (let i = 0; i < 2; i++) use(world);
  assert.equal(seen.traded, 2);
});

test('nada do que acontece é preciso para seguir caminho, e só se escreve depois de se ver', () => {
  const world = scene('camp', [foe({ at: vec(0, -5), drowsy: true })], {}, vec(0, 17));
  assert.equal(world.enemiesLeft, 0);
  assert.ok(!tasksOf(world).some(({ text }) => text === data.camp.track));
  world.chart.state.seen.push(HERE);
  assert.ok(tasksOf(world).some(({ text, side }) => text === data.camp.track && side));
});

test('todos os mapas abertos têm alguma coisa a acontecer, e duas etapas seguidas nunca a mesma', () => {
  const kindsOf = (place: (typeof places)[number], times: number) => (visit(place, 0, times, 40).zone.happenings ?? []).map(({ kind }) => kind);
  const stages = story.filter(({ id }) => /-\d+$/.test(id));
  let before: string[] = [];
  const all = new Set<string>();
  for (const place of stages) {
    const now = kindsOf(place, 0);
    assert.equal(now.length, place.id === 'i-1' ? 0 : 1, place.id);
    assert.ok(!now.some((kind) => before.includes(kind)), place.id);
    now.forEach((kind) => all.add(kind));
    before = now;
  }
  assert.deepEqual([...all].sort(), [...data.deck].sort());
  for (const place of [stages[4]!, detours[0]!]) assert.equal(kindsOf(place, 1).length, 2, place.id);
});

test('a banca é sempre a mesma no mesmo sítio, cobra o que diz, e o que se vende fica vendido', () => {
  const place = story.find(({ id }) => id === 'i-2')!;
  const { zone } = visit(place, 0, 0, 5);
  const wares = waresOf(zone);
  assert.deepEqual(waresOf(zone), wares);
  assert.equal(wares.filter(({ sealed }) => sealed).length, 1);
  const hero = newHero();
  assert.equal(buy(hero, wares[0]!), null);
  hero.dust = wares[0]!.price + 1;
  const mine = buy(hero, wares[0]!)!;
  assert.equal(hero.dust, 1);
  assert.deepEqual(hero.bag, [mine]);
  assert.ok(mine.id > 0 && mine.rarity >= 2);
});
