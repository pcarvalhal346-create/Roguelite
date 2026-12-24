import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detours, evenfall, placeOf, residents, roamerOf, story, visit } from '../../src/campaign/atlas.ts';
import { configFor } from '../../src/config/index.ts';
import { forfeit, newHaul, newHero, pocket, stow } from '../../src/hero/hero.ts';
import { Journey } from '../../src/hero/journey.ts';
import { makeItem } from '../../src/hero/items.ts';
import { chaptersDone, complete, copyOfSaves, isOpen, loadAll, loadCopy, newProgress, nextPlace, restored, saveProgress } from '../../src/progress.ts';
import { World } from '../../src/world/world.ts';
import { STEP } from '../../src/core/loop.ts';
import { intent as idle } from './helpers.ts';

const at = (id: string) => story.findIndex((place) => place.id === id);
const lucky = () => 0.01;

test('uma gravação antiga retoma na zona certa, e uma estragada não rebenta', () => {
  const hero = { ...newHero(), level: 3 };
  assert.equal(restored({ zone: 1, recalled: 1, hero } as never)!.place, 'bosque');
  assert.equal(restored({ zone: 2, hero } as never)!.story, at('adro'));
  assert.equal(restored({ zone: 0, recalled: 0 } as never), null, 'quem não saiu do princípio começa de novo');
  const odd = restored({ story: 9999, place: 'nada', hero: { level: 2 } as never, trail: { groups: 'x' } as never, birds: ['mill', 'mentira'], stats: { time: NaN } as never })!;
  assert.equal(odd.place, 'father');
  assert.deepEqual([odd.trail, odd.birds, odd.stats.time], [null, ['mill'], 0]);
  assert.ok(odd.hero.worn.weapon);
});

test('a gravação leva-se num ficheiro e volta igual, e um ficheiro qualquer não estraga nada', () => {
  assert.equal(copyOfSaves(), null, 'sem jogo não há nada para levar');
  const life = { ...newProgress(), place: 'i-3', story: at('i-3'), hero: { ...newHero(), level: 7 } };
  saveProgress({ ...life, telling: 1, told: 0, hero: { ...life.hero, level: 40 } });
  saveProgress(life);
  const copy = copyOfSaves()!;
  assert.equal(copy.name, 'count-to-four-level-7.json');
  saveProgress({ ...life, place: 'i-1', story: at('i-1'), hero: { ...life.hero, level: 3 } });
  for (const wrong of ['', '{', 'null', '[]', '{"game":"lucius"}', '{"game":"lucius","saves":{"campanha":5}}', JSON.stringify({ game: 'outro', saves: JSON.parse(copy.text).saves })]) assert.equal(loadCopy(wrong), false, wrong);
  assert.equal(loadAll()[0]!.hero.level, 3, 'o que não serve não mexe em nada');
  assert.ok(loadCopy(copy.text));
  assert.deepEqual(loadAll().map(({ place, telling, hero }) => [place, telling, hero.level]), [['i-3', 0, 7], ['i-3', 1, 40]]);
});

test('a história anda um passo de cada vez, e as masmorras pedem os andares todos', () => {
  const progress = newProgress();
  const dungeon = placeOf('woods-below')!;
  progress.story = at('woods-below');
  assert.equal(dungeon.floors, 5);
  for (; progress.floor < dungeon.floors - 1; progress.floor++) assert.ok(!complete(progress, dungeon).advanced);
  assert.deepEqual(complete(progress, dungeon), { advanced: true, chapter: false, first: false });
  assert.equal(complete(progress, placeOf('fratura')!).advanced, false, 'repetir não faz andar');
  assert.ok(isOpen(dungeon, progress));
});

test('acabar um capítulo abre o tier seguinte e traz alguém para casa', () => {
  const progress = newProgress();
  progress.story = at('adro');
  assert.ok(!isOpen(evenfall, progress));
  assert.ok(complete(progress, placeOf('adro')!).chapter);
  assert.ok(isOpen(evenfall, progress));
  assert.equal(progress.hero.tier, 2);
  assert.equal(chaptersDone(progress.story), 1);
  assert.equal(evenfall.zone(1).haven!.residents[0]!.model, residents[1]);
  progress.story = story.length;
  assert.equal(chaptersDone(progress.story), 8);
  assert.equal(nextPlace(progress), evenfall);
});

test('cair numa masmorra deixa lá metade, mas nunca o que se tem vestido', () => {
  const hero = newHero();
  const haul = newHaul();
  const old = makeItem({ id: hero.nextId++, tier: 1, rarity: 0 }, Math.random);
  stow(hero, old);
  const found = Array.from({ length: 6 }, () => makeItem({ id: hero.nextId++, tier: 1, rarity: 1 }, Math.random));
  for (const item of found) stow(hero, item);
  pocket(haul, found, { dust: 11, metal: 5 }, 1);
  Object.assign(hero, { dust: 20, stock: { metal1: 9 } });
  hero.worn.ring = hero.bag.splice(hero.bag.findIndex(({ id }) => id === found[0]!.id), 1)[0]!;
  assert.equal(forfeit(hero, haul, Math.random), 2);
  assert.equal(hero.bag.length, 4);
  assert.ok(hero.bag.includes(old));
  assert.deepEqual([hero.dust, hero.stock.metal1, haul.items.length], [15, 7, 0]);
});

test('o guardião de um covil larga sempre a peça lendária à primeira', () => {
  for (const place of detours) {
    const { zone, legend } = visit(place, 0, 0, 1);
    const world = new World(configFor(zone));
    const hero = newHero();
    const finds: { slot: string; kind: string; rarity: number }[] = [];
    const journey = new Journey(hero, lucky, legend ? { legend } : {});
    journey.onFind = ({ items }) => finds.push(...items);
    journey.attach(world);
    // Muda de fase a meio, e há quem volte atrás: um golpe só não chega.
    for (let i = 0; i < 900 && world.boss!.alive; i++) {
      world.player.health = 100;
      if (i % 20 === 0 && world.boss!.state !== 'turning') world.hurtEnemy(world.boss!, 1e9, { x: 0, z: 1 }, 0);
      world.step(STEP, idle());
    }
    world.collect();
    const best = finds.find(({ rarity }) => rarity === 4);
    assert.equal(best?.slot, place.legend!.slot, place.id);
    if (place.legend!.kind) assert.equal(best?.kind, place.legend!.kind, place.id);
  }
});

test('num sítio já vencido anda um eco à solta, e a saída abre sem ele', () => {
  const place = placeOf('iii-3')!;
  const roamer = roamerOf(place, 1)!;
  const { zone, legend } = visit(place, 0, 1, 22, story.length);
  assert.equal(zone.level, 21);
  assert.ok(legend!.chance < 1);
  const world = new World(configFor(zone));
  assert.equal(world.boss!.config.model, configFor(roamer.zone(0)).enemies[roamer.boss!]!.model);
  assert.ok(world.boss!.optional);
  assert.equal(visit(place, 0, 0, 22).zone.enemies.some(({ type }) => type === roamer.boss), false);
});

test('uma sala em paz fica em paz: recomeça-se nela', () => {
  const zone = placeOf('ii-2')!.zone(0);
  const config = configFor(zone);
  const world = new World(config);
  assert.deepEqual(world.trail?.groups ?? [], []);
  const first = Math.min(...zone.enemies.filter(({ optional }) => !optional).map(({ group }) => group));
  for (let i = 0; i < 600 && world.guarded((group) => group === first); i++) {
    world.player.health = 100;
    for (const enemy of [...world.enemies]) if (enemy.alive && enemy.group === first && enemy.state !== 'turning') world.hurtEnemy(enemy, 1e9, { x: 0, z: 1 }, 0);
    world.step(STEP, idle());
  }
  assert.deepEqual(world.trail!.groups, [first]);
  const again = new World(config, 0, world.trail);
  assert.ok(!again.guarded((group) => group === first));
  assert.ok(again.enemiesLeft < new World(config).enemiesLeft);
  assert.deepEqual(again.player.pos, world.trail!.at);
});

test('em Evenfall ouve-se quem está perto, e o portão chama uma vez', () => {
  const world = new World(configFor(evenfall.zone(4)));
  const heard: (string | null)[] = [];
  let gates = 0;
  world.events.on('greeted', ({ resident }) => heard.push(resident?.name ?? null));
  world.events.on('gateReached', () => gates++);
  const stand = (pos: { x: number; z: number }) => {
    Object.assign(world.player.pos, pos);
    for (let i = 0; i < 5; i++) world.step(STEP, idle());
  };
  const [tamsin] = world.zone.haven!.residents;
  stand({ x: tamsin!.at.x + 1, z: tamsin!.at.z + 1 });
  stand({ x: 0, z: 0 });
  stand(world.zone.exit);
  assert.deepEqual(heard, ['Tamsin', null]);
  assert.equal(gates, 1);
  assert.equal(world.phase, 'playing');
});
