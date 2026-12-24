import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapters, evenfall, handAt, placeOf, promises, story, visit } from '../../src/campaign/atlas.ts';
import { asideOf, retold, saidOf, tallerThan, TELLING, tellingRules } from '../../src/campaign/telling.ts';
import { bestiary, configFor } from '../../src/config/index.ts';
import data from '../../src/data/telling.json' with { type: 'json' };
import { newHero } from '../../src/hero/hero.ts';
import { makeItem } from '../../src/hero/items.ts';
import { isOver, loadAll, loadOther, newProgress, newTelling, noStats, type Progress, restored, saveProgress, siteOf, spentHere } from '../../src/progress.ts';
import { World } from '../../src/world/world.ts';
import { passable } from './zones.ts';

/** Quem já acabou a história uma vez. */
function finished(): Progress {
  const progress = newProgress();
  const hero = { ...newHero(), level: 40, tier: 8 };
  hero.bag.push(makeItem({ id: 90, slot: 'ring', tier: 8, rarity: 3 }, Math.random));
  hero.works = { ...hero.works, tick: 3 } as never;
  return {
    ...progress, story: story.length, place: evenfall.id, hero, birds: ['mill'], promises: { tick: 2 }, cleared: { fratura: 1, 'i-1': 2, [promises[0]!.id]: 1 },
    stats: { ...noStats(), time: 50000, rewinds: 300 }, hours: { ...progress.hours, told: true, closed: 40, depth: 6 },
  };
}

test('num mesmo contar, cada capítulo tem uma mudança e nenhuma se repete', () => {
  assert.equal(asideOf(0, 4), null, 'na vida dele ninguém muda nada');
  assert.equal(asideOf(1, 0), null, 'no prólogo Tick ainda está a ouvir');
  const seen = new Set<string>();
  for (let telling = 1; telling <= 40; telling++) {
    const asides = chapters.slice(1).map((_, i) => asideOf(telling, i + 1)!);
    assert.equal(new Set(asides).size, asides.length, `${telling}`);
    for (const aside of asides) {
      seen.add(aside);
      assert.ok(saidOf(aside).length > 8);
      const place = story.find(({ chapter, kind }) => kind === 'story' && chapter === asides.indexOf(aside) + 1)!;
      assert.ok(Object.keys(tellingRules(place, telling).rules).length > 2, `${aside} muda mesmo alguma coisa`);
    }
  }
  assert.equal(seen.size, Object.keys(data.asides).length);
});

test('os sítios ficam mais altos do que Lucius, e mais um pouco de cada vez, até um limite', () => {
  for (const place of story) {
    const levels = [1, 2, 3, 4, 20].map((telling) => tallerThan(place.level, telling));
    assert.ok(levels[0]! >= 41 && levels[0]! <= 50, `${place.name}: ${levels[0]}`);
    levels.forEach((level, i) => assert.ok(i === 0 || level >= levels[i - 1]!));
    assert.ok(levels.at(-1)! <= data.level.most);
  }
});

test('a estrada recontada joga-se do princípio ao fim, com as habilidades todas', () => {
  const progress = newTelling(finished());
  let strangers = 0;
  for (const [i, place] of story.entries()) {
    const site = siteOf({ ...progress, story: i }, place, false);
    const own = visit(place, 0, 0, 40, i).zone;
    passable(site.zone, place.id);
    assert.ok(site.zone.level! > 40, place.id);
    assert.equal(site.zone.enemies.length, own.enemies.length, 'os mesmos encontros');
    site.zone.enemies.forEach((spawn, n) => {
      const before = own.enemies[n]!;
      if (spawn.type === before.type) return;
      strangers++;
      assert.ok(!bestiary[before.type]!.boss && !before.champion, 'guardiões e elites são os mesmos');
      assert.ok(Math.abs(bestiary[spawn.type]!.maxHealth - bestiary[before.type]!.maxHealth) < 45);
    });
    const world = new World({ ...configFor(site.zone, progress.hero), ...(handAt(i, 1) ? { hand: handAt(i, 1)! } : {}) });
    assert.equal(world.player.slots.length, 3, place.id);
  }
  assert.ok(strangers > 40, `${strangers} caras de outros capítulos`);
});

test('cada guardião da história traz uma lendária à primeira, e só à primeira', () => {
  for (const place of story.filter(({ boss, kind }) => boss && kind === 'story')) {
    const { legend } = retold(visit(place, 0, 0, 40, 99), place, 1, 0);
    if (place.boss === 'father') assert.equal(legend, undefined, 'dele não se leva nada');
    else assert.deepEqual([legend?.chance, legend?.deep], [1, true], place.id);
    assert.equal(retold(visit(place, 0, 0, 40, 99), place, 1, 1).legend, visit(place, 0, 0, 40, 99).legend);
  }
  const home = visit(evenfall, 8, 0, 40, story.length);
  assert.equal(retold(home, evenfall, 2, 0).zone, home.zone, 'Evenfall fica como está');
  assert.deepEqual(tellingRules(evenfall, 2), { rules: {}, luck: 0, crack: 0 });
  assert.deepEqual(tellingRules(placeOf('i-1')!, 0).luck, 0);
});

test('começar a contar leva tudo menos a estrada, e não mexe na vida dele', () => {
  const life = finished();
  const copy = structuredClone(life);
  const told = newTelling(life);
  assert.deepEqual([told.story, told.place, told.telling, told.told], [0, 'fratura', 1, 0]);
  assert.deepEqual([told.hero.level, told.hero.bag, told.hero.works, told.birds, told.promises], [40, life.hero.bag, life.hero.works, life.birds, life.promises]);
  assert.deepEqual(told.cleared, { [promises[0]!.id]: 1 }, 'o que prometeu está feito; a estrada não');
  assert.ok(!isOver(told));
  assert.equal(spentHere(told).time, 0);
  told.hero.bag.pop();
  told.stats.time += 60;
  assert.deepEqual(life, copy);
  assert.deepEqual([spentHere(told).time, told.stats.time], [60, 50060]);
});

test('as duas histórias guardam-se em sítios diferentes, e volta-se à última em que se jogou', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) };
  try {
    assert.deepEqual(loadAll(), []);
    const life = finished();
    saveProgress(life);
    assert.equal(loadOther(life), null);
    const told = { ...newTelling(life), story: 9, place: 'ii-2' };
    saveProgress(told);
    assert.deepEqual(loadAll().map(({ telling, place }) => [telling, place]), [[1, 'ii-2'], [0, evenfall.id]]);
    assert.equal(loadOther(told)!.story, story.length);
    saveProgress(life);
    assert.deepEqual(loadAll().map(({ telling }) => telling), [0, 1]);
    assert.equal(loadOther(life)!.place, 'ii-2');
    const again = loadAll()[1]!;
    assert.deepEqual([again.before.time, again.told, again.hero.level], [50000, 0, 40]);
  } finally {
    delete (globalThis as any).localStorage;
  }
});

test('uma gravação de antes disto fica na vida dele, e contagens impossíveis arranjam-se', () => {
  const old = JSON.parse(JSON.stringify(finished()));
  for (const key of ['telling', 'told', 'before', 'calendar', 'honors', 'title', 'dye']) delete old[key];
  const now = restored(old)!;
  assert.deepEqual([now.telling, now.told, now.calendar.total, now.title, now.dye], [0, 0, 0, null, null]);
  assert.ok(now.honors.includes('four'), 'o que já tinha merecido fica apontado');
  assert.equal(restored({ ...old, telling: 1, told: 9 })!.told, 1);
  assert.ok(TELLING.opening.length > 1 && TELLING.closing.length > 1 && TELLING.terms.length === 3);
});
