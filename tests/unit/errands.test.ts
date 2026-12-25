import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ERRANDS, places, placeOf, visit } from '../../src/campaign/atlas.ts';
import { peopled } from '../../src/campaign/evenfall.ts';
import { configFor, type ErrandKind } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { copy, distance, type Vec2 } from '../../src/core/math.ts';
import { arrived, companyOf, nellIsHome, STRANGERS } from '../../src/hero/guests.ts';
import { modsFor, newHero } from '../../src/hero/hero.ts';
import { Journey } from '../../src/hero/journey.ts';
import { STATS } from '../../src/hero/stats.ts';
import { World } from '../../src/world/world.ts';
import { intent } from './helpers.ts';

const open = places.filter(({ kind }) => kind === 'story');

/** O primeiro mapa da campanha onde alguém pede isto. */
function found(kind: ErrandKind, more: (zone: ReturnType<(typeof places)[number]['zone']>) => boolean = () => true) {
  for (let times = 0; times < 4; times++) for (const place of open) {
    const zone = place.zone(0, times);
    if (zone.errand?.kind === kind && more(zone)) return zone;
  }
  throw new Error(`ninguém pede "${kind}"`);
}

/** Um mundo sem ninguém para lutar, com Lucius ao pé de quem pede. */
function meet(zone: ReturnType<typeof found>, hero = newHero()): { world: World; go(at: Vec2): void; use(): void; wait(seconds: number): void } {
  const world = new World(configFor({ ...zone, enemies: [], ambushes: [], happenings: [] }, hero));
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) world.step(STEP, intent());
  };
  const go = (at: Vec2) => {
    copy(world.player.pos, at);
    copy(world.player.prevPos, at);
    wait(0.05);
  };
  go(world.errands.where);
  return { world, go, wait, use: () => world.step(STEP, intent({ open: true })) };
}

test('um rasto lê-se pista a pista, com o eco à frente, e quem pediu está no fim dele', () => {
  const { world, go, use, wait } = meet(found('trail'));
  const { errand } = world.zone;
  const read: number[] = [];
  world.events.on('clueRead', ({ index }) => read.push(index));
  const lead = () => world.errands.guide;
  assert.equal(lead(), null);
  use();
  assert.ok(lead(), 'o eco levanta-se quando se aceita');
  const start = distance(lead()!.pos, errand!.stops![0]!);
  wait(1);
  assert.ok(distance(lead()!.pos, errand!.stops![0]!) < start, 'e anda para a primeira pista');
  // A segunda pista não se lê antes da primeira.
  go(errand!.stops![1]!);
  assert.notEqual(world.atHand?.kind, 'clue');
  for (const stop of errand!.stops!) {
    go(stop);
    assert.equal(world.atHand?.kind, 'clue');
    use();
  }
  assert.deepEqual(read, [0, 1, 2]);
  assert.equal(world.chart.state.deed, true);
  assert.equal(lead(), null);
  assert.deepEqual(world.errands.where, errand!.meets);
  assert.ok(distance(errand!.meets!, errand!.stops![2]!) < 2.6);
});

test('quem cumpre um pedido longe de quem o fez tem uma passagem para lá, e outra para voltar', () => {
  const zone = found('find', ({ errand }) => distance(errand!.at, errand!.target) > 45);
  const { world, go, use } = meet(zone);
  const { state } = world.chart;
  use();
  assert.equal(world.folds.all.length, 0, 'antes de se cumprir não há nada');
  go(zone.errand!.target);
  assert.ok(state.deed);
  const { far, near } = world.folds.to('errand')!;
  assert.ok(distance(far, zone.errand!.target) < 6 && distance(near, zone.errand!.at) < 4);
  for (const end of [far, near]) assert.ok(world.terrain.isFree(end, 0.6));
  go(far);
  assert.equal(world.atHand?.kind, 'shortcut');
  use();
  assert.ok(distance(world.player.pos, zone.errand!.at) < 4);
  assert.equal(world.player.echo, null, 'e o Rewind não o leva outra vez para o outro lado');
  world.step(STEP, intent());
  assert.equal(world.atHand?.kind, 'errand', 'sai já ao pé de quem está à espera');
  use();
  assert.equal(state.errand, 'kept');
  assert.ok(world.folds.to('errand'), 'por ela ainda se volta');
  go(near);
  use();
  assert.ok(distance(world.player.pos, far) < 1);
  assert.equal(world.folds.all.length, 0, 'e depois fecha-se');
});

test('a passagem não se abre ao lado de quem pediu, e fecha-se a quem voltou a pé', () => {
  const zone = found('find', ({ errand }) => distance(errand!.at, errand!.target) > 45);
  const beside = { ...zone, errand: { ...zone.errand!, target: { x: zone.errand!.at.x + 3, z: zone.errand!.at.z } } };
  const near = meet(beside);
  near.use();
  near.go(beside.errand.target);
  assert.ok(near.world.chart.state.deed);
  assert.equal(near.world.folds.all.length, 0);
  const walked = meet(zone);
  walked.use();
  walked.go(zone.errand!.target);
  assert.ok(walked.world.folds.to('errand'));
  walked.go(zone.errand!.at);
  walked.use();
  assert.equal(walked.world.chart.state.errand, 'kept');
  assert.equal(walked.world.folds.all.length, 0);
});

test('num mapa já vazio abre-se uma passagem para a saída, se já se souber onde ela é', () => {
  const wide = open.map((place) => place.zone(0, 0)).filter((zone) => zone.wide && zone.happenings?.every(({ kind }) => kind !== 'camp'));
  for (const zone of wide.filter((_, i) => i % 5 === 0)) {
    const world = new World(configFor(zone, newHero()));
    const { exit } = zone;
    const empty = () => {
      world.enemies.length = world.waiting.length = world.memories.length = world.keepsakes.length = 0;
      world.events.emit('zoneCleared', undefined);
    };
    empty();
    assert.equal(world.folds.all.length, 0, `${zone.id}: primeiro é preciso dar com ela`);
    world.chart.reveal();
    world.events.emit('exitFound', { dial: exit });
    const fold = world.folds.to('exit')!;
    assert.ok(fold, `${zone.id}: não se abriu`);
    assert.ok(distance(fold.far, world.player.pos) < 2.2, `${zone.id}: abre-se ao alcance da mão`);
    copy(world.player.pos, fold.far);
    world.step(STEP, intent({ open: true }));
    const off = distance(world.player.pos, exit);
    assert.ok(off > exit.radius + 0.5 && off < exit.radius + 4, `${zone.id}: sai ao pé da saída, e não dentro dela (${off.toFixed(1)} m)`);
    assert.ok(world.terrain.isFree(world.player.pos, 0.3), `${zone.id}: pousa em chão firme`);
    empty();
    assert.equal(world.folds.all.length, 1, 'e só há uma');
  }
});

test('o eco espera por quem se atrasa', () => {
  const { world, use, wait } = meet(found('trail', (zone) => distance(zone.errand!.at, zone.errand!.stops![0]!) > 18));
  use();
  wait(20);
  const { guide, config } = world.errands;
  assert.ok(distance(guide!.pos, world.player.pos) < 13 || distance(guide!.pos, config!.stops![0]!) < 1.5);
  assert.equal(guide!.moving, false);
});

test('três mecanismos só contam a trabalhar ao mesmo tempo, e o tempo para enquanto se luta', () => {
  const { world, go, use, wait } = meet(found('wind'));
  const { stops, seconds } = world.zone.errand!;
  use();
  go(stops![0]!);
  use();
  assert.equal(world.errands.running.count, 1);
  wait(seconds! + 1);
  assert.equal(world.errands.running.count, 0, 'o primeiro parou');
  assert.equal(world.chart.state.deed, false);
  for (const stop of stops!) {
    go(stop);
    use();
  }
  assert.equal(world.chart.state.deed, true);
  assert.equal(world.errands.running.count, 3, 'e depois já não param');
});

test('ninguém fala do quarto mecanismo, mas quem lhe der corda recebe mais por isso', () => {
  const zone = found('wind');
  const hero = newHero();
  const { world, go, use } = meet(zone, hero);
  new Journey(hero, () => 0.5).attach(world);
  use();
  go(zone.errand!.hidden!);
  assert.equal(world.atHand?.kind, 'spring');
  use();
  assert.ok(world.chart.state.fourth && !world.chart.state.deed);
  for (const stop of zone.errand!.stops!) {
    go(stop);
    use();
  }
  go(world.errands.where);
  use();
  const before = world.drops.length;
  world.errands.settle('gone');
  assert.ok(world.drops.filter(({ item }) => item && item.rarity >= 3).length >= 2, `${world.drops.length - before} coisas no chão`);
});

test('quem se ajuda ou vai para Evenfall ou descansa, e as duas coisas valem', () => {
  const zone = found('trail', ({ errand }) => errand!.parting !== undefined);
  const { id, parting, comes } = zone.errand!;
  assert.equal(comes, undefined);
  const finish = (choice: 'home' | 'gone') => {
    const hero = newHero();
    const { world, go, use } = meet(zone, hero);
    new Journey(hero, () => 0.5).attach(world);
    let asked = 0;
    world.events.on('partingReached', () => asked++);
    use();
    for (const stop of zone.errand!.stops!) {
      go(stop);
      use();
    }
    go(world.errands.where);
    use();
    assert.equal(asked, 1);
    assert.equal(world.chart.state.errand, 'asked', 'enquanto não se decide, pode-se voltar a falar');
    world.errands.settle(choice);
    assert.equal(world.chart.state.errand, 'kept');
    world.errands.settle(choice === 'home' ? 'gone' : 'home');
    assert.equal(hero.guests[id!]!.home, choice === 'home', 'e não se volta atrás');
    return { hero, items: world.drops.flatMap(({ item }) => item ?? []) };
  };
  const home = finish('home');
  const gone = finish('gone');
  assert.deepEqual(companyOf(home.hero), [parting!.mods]);
  assert.deepEqual(companyOf(gone.hero), []);
  assert.notDeepEqual(modsFor(home.hero), modsFor(newHero()));
  assert.ok(gone.items.some(({ rarity }) => rarity >= 3));
  assert.equal(home.items.length, 0);
});

test('quem já foi decidido não volta a pedir nada noutro mapa, mas o mapa onde foi fica igual', () => {
  const [place, times] = [0, 1, 2, 3].flatMap((n) => open.map((one) => [one, n] as const)).find(([one, n]) => one.zone(0, n).errand?.id)!;
  const zone = place.zone(0, times);
  const { id } = zone.errand!;
  const met = { [id!]: { home: true, at: `${zone.id}/${zone.seed}` } };
  assert.equal(visit(place, 0, times, 40, 99, false, met).zone.errand?.id, id);
  for (const other of open) for (let n = 0; n < 6; n++) {
    if (other === place && n === times) continue;
    assert.notEqual(visit(other, 0, n, 40, 99, false, met).zone.errand?.id, id, `${other.id}, visita ${n}`);
  }
});

test('em Evenfall cabe quem veio, sem ninguém em cima de ninguém', () => {
  const hero = newHero();
  for (const { id } of STRANGERS) hero.guests[id] = { home: true, at: '' };
  assert.equal(arrived(hero).length, STRANGERS.length);
  assert.ok(nellIsHome(hero));
  const plain = placeOf('evenfall')!.zone(8);
  const zone = peopled(plain, hero);
  const world = new World(configFor(zone, hero));
  const { residents } = zone.haven!;
  assert.ok(residents.some(({ name }) => name.startsWith('Nell')) && residents.some(({ model }) => model === 'quarter'), 'Nell e a mãe estão sempre');
  residents.forEach((one, i) => {
    assert.ok(world.terrain.isFree(one.at, 0.35), `${one.name} está dentro de alguma coisa`);
    for (const other of residents.slice(i + 1)) assert.ok(distance(one.at, other.at) > 1.8, `${one.name} e ${other.name}`);
  });
});

test('cada pedido novo traz tudo o que precisa para se contar', () => {
  const all = Object.values(ERRANDS).flat();
  const ids = STRANGERS.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const one of all.filter(({ kind }) => kind === 'trail')) assert.equal(one.clues?.length, 3, one.who);
  for (const one of all.filter(({ kind }) => kind === 'wind')) assert.ok(one.device && one.fourth?.length, one.who);
  for (const { parting, comes, who } of STRANGERS) {
    assert.ok(parting || comes, who);
    for (const stat of Object.keys(parting?.mods ?? {})) assert.ok(stat in STATS, `${who}: ${stat}`);
  }
});
