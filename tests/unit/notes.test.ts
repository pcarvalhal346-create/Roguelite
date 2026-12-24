import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guardians, placeOf, story, visit } from '../../src/campaign/atlas.ts';
import { doorHour, legendChance, restoredHour } from '../../src/campaign/hours.ts';
import { type Board, isDone, looseAt, newBoard, type Note, payOf, pin, redeem, restoredBoard, tally, trackOf, unpin, watchBoard, wordsOf } from '../../src/campaign/notes.ts';
import { bestiary, configFor } from '../../src/config/index.ts';
import data from '../../src/data/notes.json' with { type: 'json' };
import folk from '../../src/data/evenfall.json' with { type: 'json' };
import { newHero } from '../../src/hero/hero.ts';
import { newProgress, restored } from '../../src/progress.ts';
import { World } from '../../src/world/world.ts';
import { STEP } from '../../src/core/loop.ts';
import { intent } from './helpers.ts';
import { passable } from './zones.ts';

const after = story.length;
const board = (): Board => pin(newBoard());
const all = (count: number): Note[] => {
  const one = board();
  const seen: Note[] = [];
  for (let i = 0; i < count; i++) {
    seen.push(...one.notes.map((note) => ({ ...note })));
    unpin(one, one.notes[i % 3]!);
  }
  return seen;
};

test('há sempre três papéis, um deles é um boato, e nenhum género se repete', () => {
  const one = board();
  for (let i = 0; i < 60; i++) {
    assert.equal(one.notes.length, data.open);
    assert.equal(one.notes.filter(({ kind }) => kind === 'stray').length, 1);
    assert.equal(new Set(one.notes.map(({ kind }) => kind)).size, data.open);
    unpin(one, one.notes[i % 3]!);
  }
});

test('com o tempo aparecem todos os papéis, todos os guardiões e quem os viu', () => {
  const seen = all(900);
  const errands = seen.filter(({ kind }) => kind !== 'stray');
  assert.equal(new Set(errands.map(({ id }) => id)).size, data.notes.length);
  assert.equal(new Set(seen.flatMap(({ boss }) => boss ?? [])).size, guardians.length);
  assert.ok(new Set(seen.flatMap(({ place }) => place ?? [])).size > 15, 'andam por muitos sítios');
});

test('o que está escrito lê-se bem: nomes no sítio e sem chavetas por preencher', () => {
  const people = new Set(folk.residents.map(({ model }) => model));
  for (const { who, kind } of data.notes) assert.ok(people.has(who) && kind in data.kinds, who);
  for (const { who } of data.rumors) assert.ok(people.has(who), who);
  for (const note of all(300)) {
    const { text, thanks } = wordsOf(note);
    assert.doesNotMatch(text + thanks + trackOf(note), /[{}]|undefined/);
    assert.doesNotMatch(text, /[a-z,] The |^[a-z]|[.!?] [a-z]/, text);
  }
});

test('conta-se o que se faz, e só fica feito quando chega', () => {
  const one = board();
  const note = one.notes[1]!;
  assert.deepEqual(tally(one, note.kind, note.need - 1), []);
  assert.equal(isDone(note), false);
  assert.deepEqual(tally(one, note.kind), [note]);
  assert.deepEqual(tally(one, note.kind), [], 'só se avisa uma vez');
});

test('tirar um papel feito paga e traz outro; por fazer, não paga', () => {
  const one = board();
  const hero = newHero();
  const note = one.notes[0]!;
  assert.equal(redeem(one, hero, note), null);
  note.have = note.need;
  const got = redeem(one, hero, note)!;
  assert.deepEqual(got.gain, payOf(note));
  assert.equal(hero.spare, got.gain.spare);
  assert.equal(one.done, 1);
  assert.equal(one.notes.length, data.open);
  assert.ok(!one.notes.includes(note));
  assert.equal(redeem(one, hero, note), null, 'não se recebe duas vezes');
});

test('quem alguém viu à solta está mesmo lá, mais forte, e o papel fica feito quando cai', () => {
  const one = board();
  const [note] = one.notes as [Note];
  const place = placeOf(note.place!)!;
  const loose = looseAt(one, place.id, 5)!;
  assert.equal(loose.chance, 1, 'da primeira vez larga de certeza');
  assert.equal(looseAt(one, 'outro', 5), null);
  const { zone, legend } = visit(place, 0, 1, 40, after, false, {}, loose);
  assert.equal(legend!.chance, 1);
  const world = new World(configFor(zone, newHero()));
  const stray = world.enemies.find(({ spawn }) => spawn.stray)!;
  assert.equal(stray.config.boss!.rewindsAt?.length ?? 2, 2);
  const home = new World(configFor({ ...zone, enemies: [{ ...stray.spawn, stray: false }] }, newHero())).enemies[0]!;
  assert.ok(stray.config.maxHealth > home.config.maxHealth);
  const done: Note[] = [];
  watchBoard(one, world, (each) => done.push(each));
  // Levanta-se duas vezes, e alguns ainda mudam a meio.
  for (let i = 0; i < 600 && stray.alive; i++) {
    world.hurtEnemy(stray, 1e9, { x: 0, z: 1 }, 0);
    world.player.health = world.player.config.maxHealth;
    world.step(STEP, intent());
  }
  assert.equal(stray.alive, false);
  assert.deepEqual(done, [note]);
  assert.equal(one.strays[note.boss!], 1);
  assert.equal(looseAt(one, place.id, 5), null, 'já descansou');
});

test('nenhum guardião à solta deixa um mapa sem saída', () => {
  for (const [i, { boss }] of guardians.entries()) {
    const place = story.filter(({ id, boss: own }) => /-\d+$/.test(id) && !own)[(i * 3) % 20]!;
    passable(visit(place, 0, 1 + (i % 3), 40, after, false, {}, { boss, level: 46, chance: 1 }).zone, `${place.id} com ${boss}`);
    assert.ok(bestiary[boss]!.boss);
  }
});

test('depois do fim há portas nalguns mapas, e amanhece', () => {
  const maps = story.filter(({ id, boss }) => /-\d+$/.test(id) && !boss);
  const doors = (reached: number, times: number) => maps.filter((place) => visit(place, 0, times, 40, reached).zone.happenings?.some(({ kind }) => kind === 'door')).length;
  assert.equal(doors(after - 1, 1), 0, 'antes do fim não há nenhuma');
  assert.equal(doors(after, 0), 0);
  assert.ok(doors(after, 1) >= maps.length * 0.3 && doors(after, 1) <= maps.length * 0.7);
  const airs = maps.map((place) => visit(place, 0, 1, 40, after).zone.air);
  assert.ok(airs.filter((air) => air === 'dawn' || air === 'bloom').length > maps.length * 0.6);
});

test('a noite de uma porta vale mais, e guarda-se que foi encontrada', () => {
  const hour = doorHour({ turn: 4, depth: 7 }, 'ii-2');
  assert.deepEqual(doorHour({ turn: 4, depth: 7 }, 'ii-2'), hour);
  assert.notEqual(doorHour({ turn: 5, depth: 7 }, 'ii-2').seed, hour.seed);
  assert.ok(legendChance(hour) > legendChance({ ...hour, found: false }));
  assert.deepEqual(restoredHour(JSON.parse(JSON.stringify(hour))), hour);
});

test('o quadro guarda-se; o que estiver estragado sai, e o lugar enche-se', () => {
  const one = board();
  one.notes[1]!.have = 1;
  assert.deepEqual(restoredBoard(JSON.parse(JSON.stringify(one))), one);
  assert.deepEqual(restoredBoard(undefined), newBoard());
  assert.deepEqual(restoredBoard({ notes: [null, { id: 99, kind: 'foes' }, { id: 0, kind: 'stray', boss: 'warrior', place: 'nada' }], strays: { warrior: 3, guardian: -1 } } as never), newBoard());
  const saved = { ...newProgress(), story: after, place: 'evenfall', hours: { ...newProgress().hours, told: true } };
  assert.equal(restored(JSON.parse(JSON.stringify({ ...saved, board: undefined })))!.board.notes.length, data.open, 'quem já tinha acabado o jogo encontra-o cheio');
});
