import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_BIRDS, detours, evenfall, guardians, realms, story } from '../../src/campaign/atlas.ts';
import { bestiary } from '../../src/config/index.ts';
import data from '../../src/data/journal.json' with { type: 'json' };
import { ALL_LEGENDS } from '../../src/hero/items.ts';
import { calledBy, dyeOf, DYES, earned, HONORS, honorOf, towards } from '../../src/honors.ts';
import { newProgress, type Progress, restored } from '../../src/progress.ts';

test('todos os inimigos e guardiões do jogo têm lugar no diário', () => {
  const roaming = new Set(realms.flatMap(({ foes }) => Object.keys(foes)));
  for (const id of roaming) assert.ok(id in data.foes, id);
  const bosses = new Set([...guardians.map(({ boss }) => boss), 'father']);
  assert.deepEqual(new Set(Object.keys(data.guardians)), bosses);
  for (const id of [...Object.keys(data.foes), ...bosses]) assert.ok(bestiary[id], `${id} existe`);
  for (const [id, lines] of Object.entries(data.foes)) for (const line of lines) assert.match(line, /[.?!”]$/, id);
  assert.equal(new Set(Object.values(data.guardians)).size, bosses.size);
});

test('cada feito tem nome, conta qualquer coisa e nunca está feito à partida', () => {
  assert.equal(new Set(HONORS.map(({ id }) => id)).size, HONORS.length);
  assert.equal(new Set(HONORS.map(({ name }) => name)).size, HONORS.length);
  const fresh = newProgress();
  for (const honor of HONORS) {
    const [have, need] = towards(fresh, honor);
    assert.ok(need > 0 && have < need, `${honor.id}: ${have} de ${need}`);
    if (honor.dye) assert.ok(honor.dye in DYES);
  }
  assert.deepEqual(earned(fresh), []);
  assert.deepEqual(new Set(HONORS.flatMap(({ dye }) => (dye ? [dye] : []))), new Set(Object.keys(DYES)), 'todas as cores se conseguem ganhar');
});

/** Alguém que fez tudo o que há para fazer. */
function everything(): Progress {
  const progress = newProgress();
  const many = (names: readonly string[], n = 40) => Object.fromEntries(names.map((name) => [name, n]));
  Object.assign(progress, { story: story.length, place: evenfall.id, birds: [...ALL_BIRDS], cleared: many(detours.map(({ id }) => id), 1), told: 3, telling: 0 });
  Object.assign(progress.memoir, { foes: many(Object.keys(data.foes)), legends: ALL_LEGENDS.map(({ name }) => name) });
  return progress;
}

test('o que se fez aponta-se uma vez, e nunca se tira', () => {
  const progress = everything();
  const first = earned(progress).map(({ id }) => id);
  for (const id of ['out', 'half', 'four', 'birds', 'goodbyes', 'detours', 'legend', 'legends', 'told', 'heart']) assert.ok(first.includes(id), id);
  assert.deepEqual(earned(progress), []);
  progress.birds = [];
  progress.memoir.legends = [];
  assert.deepEqual(earned(progress), []);
  assert.ok(progress.honors.includes('birds'));
});

test('só se usa o nome e a cor que se ganhou', () => {
  const progress = newProgress();
  Object.assign(progress, { title: 'told', dye: 'paper' });
  assert.deepEqual([calledBy(progress), dyeOf(progress)], ['Lucius', null]);
  progress.honors.push('told', 'birds');
  assert.deepEqual([calledBy(progress), dyeOf(progress)], [`Lucius, ${honorOf('told')!.title}`, 'paper']);
  const saved = JSON.parse(JSON.stringify({ ...everything(), telling: 3, honors: ['birds', 'inventado'], title: 'heart', dye: 'dawn' }));
  const now = restored(saved)!;
  assert.ok(!now.honors.includes('inventado'));
  assert.equal(now.dye, null, 'esta cor ainda não é dele');
  assert.equal(now.title, 'heart', 'este nome já o merecia');
});
