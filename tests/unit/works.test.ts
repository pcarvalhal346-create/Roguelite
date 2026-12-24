import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evenfall } from '../../src/campaign/atlas.ts';
import { rebuilt } from '../../src/campaign/evenfall.ts';
import { workPieces } from '../../src/assets/works.ts';
import { amount, earn, modsFor, newHero } from '../../src/hero/hero.ts';
import { MATERIALS, TOP_TIER } from '../../src/hero/items.ts';
import { build, built, canBuild, STAGES, tierFor, TOTAL_STAGES, whole, workCost, workOf } from '../../src/hero/works.ts';
import { newProgress, restored } from '../../src/progress.ts';
import { raising, wholeAgain } from '../../src/story/works.ts';

const people = evenfall.zone(8).haven!.residents;
const steps = people.flatMap(({ model }) => Array.from({ length: STAGES }, (_, stage) => ({ who: model, stage })));

function rich() {
  const hero = newHero();
  for (let tier = 1; tier <= TOP_TIER; tier++) earn(hero, { metal: 999, cloth: 999, glass: 999 }, tier);
  earn(hero, { dust: 1e6 });
  return hero;
}

test('cada casa tem três degraus, com nome, fala e peças que se veem', () => {
  assert.equal(people.length * STAGES, TOTAL_STAGES);
  for (const { who, stage } of steps) {
    const { name, line } = workOf(who)!.stages[stage]!;
    assert.ok(name.length > 4 && name.length < 24, `${who}: ${name}`);
    assert.ok(line.length > 10 && line.length < 100, `${who}: ${line}`);
    const geometry = workPieces(who, stage + 1);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    assert.ok(geometry.getAttribute('position').count > 100, `${who} ${stage}`);
    // Só os pássaros de Maren saem do espaço que a casa ocupa.
    if (who !== 'maren' || stage < 2) assert.ok(min.x > -4.2 && max.x < 3.6 && max.z < 3.4 && min.z > -1.2 && min.y > -0.1, `${who} ${stage}: ${JSON.stringify([min, max])}`);
  }
});

test('uma obra paga-se, sente-se e só se faz uma vez', () => {
  const poor = newHero();
  assert.ok(!canBuild(poor, 'tamsin') && !build(poor, 'tamsin'));
  assert.deepEqual(poor.works, {});
  const hero = rich();
  const cost = workCost('tamsin', 0);
  const before = modsFor(hero).power ?? 0;
  assert.ok(build(hero, 'tamsin'));
  for (const name of MATERIALS) assert.equal(amount(hero, name, tierFor('tamsin', 0)), 999 - cost[name]!);
  assert.equal(modsFor(hero).power, before + workOf('tamsin')!.mods.power!);
  assert.ok(build(hero, 'tamsin') && build(hero, 'tamsin'));
  assert.ok(!build(hero, 'tamsin'));
  assert.equal(built(hero), STAGES);
});

test('a cidade inteira cabe no que sobra a quem joga, e ensina alguma coisa a Lucius', () => {
  const need = new Map<string, number>();
  for (const { who, stage } of steps) {
    const tier = tierFor(who, stage);
    // Uma casa só pede metais que a história já abriu, ou vai abrir nos dois capítulos seguintes.
    assert.ok(tier >= 1 && tier <= TOP_TIER && tier <= people.findIndex(({ model }) => model === who) + 1 + stage, `${who} ${stage}`);
    for (const name of MATERIALS) need.set(`${name}${tier}`, (need.get(`${name}${tier}`) ?? 0) + workCost(who, stage)[name]!);
  }
  // Um jogador competente acaba cada capítulo com cerca de 500 de cada (`npm run journey`).
  for (const [what, n] of need) assert.ok(n <= 420, `${what}: ${n}`);
  const hero = rich();
  for (const { who } of steps) assert.ok(build(hero, who));
  assert.ok(whole(hero));
  assert.equal(hero.gifts, 1);
});

test('as obras guardam-se e aparecem na cidade', () => {
  const progress = { ...newProgress(), story: 100 };
  progress.hero.works = { june: 2 };
  assert.deepEqual(restored(JSON.parse(JSON.stringify(progress)))!.hero.works, { june: 2 });
  const old = JSON.parse(JSON.stringify(progress));
  delete old.hero.works;
  assert.deepEqual(restored(old)!.hero.works, {});
  const { homes } = rebuilt(evenfall.zone(8), progress.hero.works).haven!;
  assert.deepEqual(homes.map(({ stage }) => stage), people.map(({ model }) => (model === 'june' ? 2 : 0)));
  assert.ok(evenfall.zone(8).haven!.homes.every(({ stage }) => stage === 0));
});

test('as cenas das obras têm tempo para se ler, e a última acaba no jogo', () => {
  const all = [wholeAgain, ...steps.flatMap(({ who, stage }) => [-1.1, 1.1].map((x) => raising({ who, name: who, eyes: 1.6, x }, workOf(who)!.stages[stage]!.line)))];
  for (const { lines, length, camera, cues = [] } of all) {
    for (const { at, until, text } of lines) assert.ok(until - at >= Math.max(1.1, text.length / 19) && until < length, text);
    camera.slice(1).forEach((key, i) => assert.ok(key.at >= camera[i]!.at));
    assert.equal(camera.at(-1)!.game, true);
    assert.equal(camera.at(-1)!.at, length);
    assert.deepEqual(cues.filter((cue) => cue.do === 'hush').map(({ amount }) => amount), [1, 0]);
  }
});
