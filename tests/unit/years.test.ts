import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baseLucius } from '../../src/config/index.ts';
import data from '../../src/data/items.json' with { type: 'json' };
import { draft, earn, gainXp, type Hero, MAX_LEVEL, mend, modsFor, newHero, nextCost, outfitOf, recall, rewrite, yearCost } from '../../src/hero/hero.ts';
import { crackChance, flawOf, type Item, legendsFor, makeItem, modsOf, nameOf, perkOf, powerOf, RARITIES, ratingOf, rewriteCost, SLOTS, whole } from '../../src/hero/items.ts';
import { STATS, type Stat } from '../../src/hero/stats.ts';
import { ALL_VIRTUES, LIFETIME, live, MOST, newYears, restoredYears, virtueMods, VIRTUES, yearsLeft } from '../../src/hero/years.ts';
import { createRandom as rng } from '../../src/core/random.ts';
import { newProgress, restored } from '../../src/progress.ts';

const veteran = (): Hero => Object.assign(newHero(), { level: MAX_LEVEL, xp: 0, tier: 8 });
const rich = (hero: Hero, tier = 8): Hero => {
  earn(hero, { metal: 500, cloth: 500, glass: 500, dust: 90000, spare: 400 }, tier);
  return hero;
};
const piece = (seed: number, order: Partial<Parameters<typeof makeItem>[0]> = {}): Item => makeItem({ id: 900 + seed, tier: 8, rarity: 3, ...order }, rng(seed));

test('depois do último nível a experiência passa a contar anos', () => {
  const hero = veteran();
  hero.level = MAX_LEVEL - 1;
  assert.equal(gainXp(hero, nextCost(hero)), 1);
  assert.equal(hero.level, MAX_LEVEL);
  assert.equal(hero.years.lived, 0, 'chegar ao último nível ainda não é um ano');
  const first = yearCost(hero);
  gainXp(hero, first);
  assert.deepEqual([hero.years.lived, hero.xp], [1, 0]);
  assert.ok(yearCost(hero) > first, 'o seguinte custa mais');
});

test('uma noite grande pode valer vários anos, e uma vida tem fim', () => {
  const hero = veteran();
  gainXp(hero, yearCost(hero) * 5);
  assert.ok(hero.years.lived >= 3);
  gainXp(hero, 1e9);
  assert.deepEqual([hero.years.lived, hero.xp], [LIFETIME, 0]);
});

test('as virtudes: não se gasta o que não se viveu, nem mais do que cabe, e muda-se de ideias de graça', () => {
  const years = { ...newYears(), lived: 30 };
  assert.ok(live(years, 'nerve', 25));
  assert.equal(years.spent.nerve, MOST);
  assert.equal(yearsLeft(years), 30 - MOST);
  assert.equal(live(years, 'nerve', 1), false);
  assert.ok(live(years, 'study', 99));
  assert.equal(yearsLeft(years), 0);
  assert.equal(live(years, 'curiosity', 1), false);
  assert.ok(live(years, 'nerve', -MOST));
  assert.equal(yearsLeft(years), MOST);
});

test('cada ano vale menos do que o anterior, mas todos valem alguma coisa', () => {
  for (const virtue of ALL_VIRTUES) {
    for (const stat of Object.keys(VIRTUES[virtue].mods) as Stat[]) {
      assert.ok(stat in STATS, stat);
      const steps = Array.from({ length: MOST }, (_, i) => virtueMods(virtue, i + 1)[stat]! - (virtueMods(virtue, i)[stat] ?? 0));
      assert.ok(steps.every((step) => step > 0), `${virtue}: ${stat}`);
      assert.ok(steps[0]! > steps.at(-1)! * 2);
    }
  }
});

test('uma vida inteira ajuda, mas não chega a dobrar quem ele era', () => {
  const hero = veteran();
  const before = outfitOf(hero, baseLucius);
  hero.years.lived = LIFETIME;
  for (const virtue of ALL_VIRTUES) live(hero.years, virtue, MOST);
  const after = outfitOf(hero, baseLucius);
  const more = (pick: (outfit: typeof after) => number) => pick(after) / pick(before);
  assert.ok(more(({ abilities }) => abilities.temporalBolt.projectile.damage) < 1.6);
  assert.ok(more(({ player }) => player.maxHealth) < 1.4);
  assert.ok(more(({ player }) => player.moveSpeed) < 1.1);
  assert.ok(more(({ player }) => player.moveSpeed) > 1);
});

test('uma peça rachada dá mais do que a mesma inteira, traz mais uma linha, e tira alguma coisa', () => {
  for (let seed = 0; seed < 60; seed++) {
    const slot = SLOTS[seed % SLOTS.length]!;
    const item = piece(seed, { slot, cracked: true });
    const twin = whole(item);
    assert.equal(item.affixes.length, RARITIES[3]!.affixes + 1);
    assert.ok(ratingOf(item) > ratingOf(twin) && powerOf(item) > powerOf(twin));
    const [stat, less] = Object.entries(flawOf(item)!)[0]!;
    assert.ok(less < 0 && stat in STATS && stat in data.crack.flaws);
    assert.match(nameOf(item), /^Cracked /);
    assert.equal(flawOf(twin), null);
  }
  assert.ok(crackChance(1) < 0.1 && crackChance(20) > 0.2 && crackChance(20) < 0.4);
});

test('fechar a racha tira o que ela tirava e deixa a linha a mais', () => {
  const hero = rich(veteran());
  const item = piece(4, { slot: 'coat', cracked: true });
  hero.bag.push(item);
  const lines = item.affixes.length;
  assert.ok(mend(hero, item.id));
  assert.equal(item.crack, undefined);
  assert.equal(item.affixes.length, lines);
  assert.ok(Object.values(modsOf(item).extra).every((value) => value > 0));
  assert.equal(mend(hero, item.id), false);
});

test('reescrever: paga-se para ver, só troca quem quer, e só numa linha', () => {
  const hero = rich(veteran());
  const item = piece(7, { slot: 'ring' });
  hero.worn.ring = item;
  const before = structuredClone(item.affixes);
  const { spare } = hero;
  const next = draft(hero, item.id, 1, rng(1))!;
  assert.deepEqual(item.affixes, before, 'ver não muda nada');
  assert.ok(hero.spare < spare);
  assert.equal(draft(hero, item.id, 0, rng(1)), null, 'as outras linhas ficam presas');
  rewrite(hero, item.id, next);
  assert.deepEqual(item.affixes, [before[0], next, before[2]]);
  assert.equal(new Set(item.affixes.map(({ stat }) => stat)).size, 3, 'nenhuma se repete');
});

test('reescrever custa cada vez mais, até um limite, e sem Segundos não se faz', () => {
  const hero = rich(veteran());
  const item = piece(9, { slot: 'amulet' });
  hero.bag.push(item);
  const prices = Array.from({ length: 9 }, () => {
    const { spare } = rewriteCost(item);
    const next = draft(hero, item.id, 2, rng(3))!;
    assert.ok(![item.affixes[0]!.stat, item.affixes[1]!.stat].includes(next.stat));
    assert.ok(next.roll >= data.rework.least && next.roll <= 1);
    return spare!;
  });
  assert.deepEqual(prices, [2, 3, 4, 5, 6, 6, 6, 6, 6]);
  hero.spare = 0;
  assert.equal(draft(hero, item.id, 2, rng(3)), null);
  assert.equal(item.rewritten!.times, 9);
});

test('voltar a fazer uma lendária: sai a que se pediu', () => {
  const hero = rich(veteran());
  for (const slot of SLOTS) {
    const kind = slot === 'weapon' ? 'pendulum' : 'scholar';
    for (const { perk } of legendsFor(slot, kind)) {
      const item = recall(hero, { slot, kind, tier: 8, legend: perk }, rng(5))!;
      assert.equal(perkOf(item), perk);
    }
  }
  hero.spare = 0;
  assert.equal(recall(hero, { slot: 'ring', kind: 'scholar', tier: 8, legend: legendsFor('ring')[0]!.perk }, rng(5)), null);
});

test('os anos e as rachas guardam-se, e uma gravação antiga ou estragada não estraga nada', () => {
  const hero = rich(veteran());
  hero.years.lived = 12;
  live(hero.years, 'footwork', 7);
  hero.worn.ring = piece(2, { slot: 'ring', cracked: true });
  const back = restored(JSON.parse(JSON.stringify({ ...newProgress(), hero })))!;
  assert.deepEqual(back.hero.years, hero.years);
  assert.deepEqual(modsFor(back.hero), modsFor(hero));
  assert.deepEqual(restoredYears(JSON.parse(JSON.stringify(hero.years))), hero.years);
  assert.deepEqual(restoredYears(undefined), newYears());
  assert.deepEqual(restoredYears({ lived: 4, spent: { nerve: 9, nada: 3 } as never }), { lived: 4, spent: { nerve: 4 } });
  assert.deepEqual(restoredYears({ lived: 'x' as never, spent: null as never }), newYears());
  const { years: _, ...older } = hero;
  assert.deepEqual(restored(JSON.parse(JSON.stringify({ ...newProgress(), hero: older })))!.hero.years, newYears());
});
