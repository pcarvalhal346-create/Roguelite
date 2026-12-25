import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evenfall, oathOf, places, promises, visit } from '../../src/campaign/atlas.ts';
import { calls, gathered, keep, kept, listen, standingOf } from '../../src/campaign/promises.ts';
import { configFor } from '../../src/config/index.ts';
import { createRandom } from '../../src/core/random.ts';
import { modsFor, newHero } from '../../src/hero/hero.ts';
import { makeItem, SLOTS } from '../../src/hero/items.ts';
import { newProgress, type Progress, restored } from '../../src/progress.ts';
import { type Script, staged } from '../../src/story/script.ts';
import { conversation, parted } from '../../src/story/talk.ts';
import { World } from '../../src/world/world.ts';
import { createBot, SKILLS } from '../balance/bots.ts';

const folk = evenfall.zone(8).haven!.residents;
const people = folk.map(({ model }) => model);
const episodes = people.flatMap((who) => oathOf(who)!.episodes.map((episode, i) => ({ who, episode, id: `${who}-${i + 1}` })));
const at = (story: number): Progress => ({ ...newProgress(), story });

/** Joga um sítio até ao fim. */
function play(id: string, seed: number, seconds: number): World {
  const place = places.find((one) => one.id === id)!;
  const hero = newHero();
  hero.level = place.level;
  const random = createRandom(seed);
  for (const slot of SLOTS) hero.worn[slot] = { ...makeItem({ id: 0, slot, tier: Math.min(8, Math.ceil(place.level / 5)), rarity: 2 }, random), plus: 2 };
  const world = new World(configFor(visit(place, 0, 0, place.level).zone, hero));
  const bot = createBot({ ...SKILLS.competente!, explores: true }, createRandom(seed));
  for (let t = 0; t < seconds && world.phase === 'playing'; t += 1 / 60) world.step(1 / 60, bot(world, 1 / 60));
  return world;
}

test('cada habitante tem quatro promessas, e cada uma um sítio, o que se procura e as duas conversas', () => {
  assert.equal(people.length, 8);
  assert.equal(promises.length, 32);
  for (const { who, episode, id } of episodes) {
    const { zone, twist, whose } = promises.find((place) => place.id === id)!;
    const { keepsakes = [], rush, company } = zone(0);
    assert.equal(whose, who);
    assert.equal(keepsakes.length, twist === 'race' ? 0 : episode.finds.length, id);
    assert.equal(rush !== undefined, twist === 'race', id);
    assert.equal(company, twist === 'quiet' ? who : undefined, id);
    if (twist !== 'race') assert.ok(keepsakes.length >= 3, id);
    for (const { name, text } of keepsakes) assert.ok(name && text.length > 10 && text.length < 170, `${id}: ${name}`);
  }
  for (const who of people) {
    const { episodes, heirloom } = oathOf(who)!;
    assert.deepEqual(episodes.map(({ from }) => from), episodes.map(({ from }) => from).sort(), who);
    assert.ok(heirloom.name && heirloom.text && Object.keys(heirloom.mods).length > 0, who);
  }
});

test('ouvir, partir, encontrar, voltar e receber, por esta ordem e uma vez cada', () => {
  const progress = at(0);
  assert.equal(standingOf(progress, 'tamsin').stage, 'waiting');
  progress.story = 100;
  const [first, second] = promises.filter(({ whose }) => whose === 'tamsin');
  assert.ok(calls(progress, 'tamsin'));
  assert.equal(gathered(progress, first!), false);
  assert.equal(keep(progress, 'tamsin', Math.random), null);
  assert.ok(listen(progress, 'tamsin'));
  assert.equal(listen(progress, 'tamsin'), false);
  assert.equal(standingOf(progress, 'tamsin').place, first);
  assert.equal(gathered(progress, second!), false);
  assert.ok(gathered(progress, first!));
  assert.equal(gathered(progress, first!), false);
  const thanks = keep(progress, 'tamsin', createRandom(1))!;
  assert.equal(thanks.items.length, 1);
  assert.equal(thanks.heirloom, false);
  assert.ok(progress.hero.xp > 0 || thanks.levels > 0);
  assert.equal(standingOf(progress, 'tamsin').index, 1);
  assert.deepEqual(kept(progress, people), [1, 32]);
});

test('a quarta promessa deixa uma herança, que se guarda e se sente', () => {
  for (const who of people) {
    const progress = at(100);
    const before = JSON.stringify(modsFor(progress.hero));
    const { gifts } = progress.hero;
    progress.promises[who] = 11;
    assert.ok(keep(progress, who, Math.random)!.heirloom);
    assert.deepEqual(progress.hero.heirlooms, [who]);
    assert.equal(progress.hero.gifts, gifts + 1);
    assert.notEqual(JSON.stringify(modsFor(progress.hero)), before, who);
    assert.equal(standingOf(progress, who).stage, 'over');
    const back = restored(JSON.parse(JSON.stringify(progress)))!;
    assert.deepEqual([back.promises, back.hero.heirlooms], [progress.promises, [who]]);
  }
});

test('um progresso antigo ou estragado não perde o jogo', () => {
  const old = JSON.parse(JSON.stringify(at(5))) as Record<string, unknown>;
  delete old.promises;
  assert.deepEqual(restored(old)!.promises, {});
  assert.deepEqual(restored({ ...old, promises: { tamsin: 99, nobody: 4, june: 'x' as unknown as number, tick: 2 } })!.promises, { tamsin: 12, tick: 2 });
});

test('as conversas filmam-se: planos seguidos, falas legíveis e ninguém a falar por cima de ninguém', () => {
  const { haven } = evenfall.zone(8);
  for (const { who, episode, id } of episodes) for (const kind of ['ask', 'kept'] as const) {
    const said = episode[kind];
    const { at: home, facing } = haven!.residents.find(({ model }) => model === who)!;
    const script: Script = staged(conversation(said, { name: who, eyes: 1.6 }, { kind, theme: true, echo: episode.echo, flock: kind === 'kept' ? episode.flock : undefined }), home, facing * Math.PI / 180);
    const label = `${id} (${kind})`;
    assert.deepEqual(script.lines.map(({ text }) => text), said.map((line) => parted(line).text), label);
    assert.ok(script.length > 6 && script.length < 75, `${label}: ${script.length} s`);
    assert.equal(script.camera.at(-1)!.game, true, label);
    let last = 0;
    for (const { at, until, text } of script.lines) {
      assert.ok(at >= last, `${label}: "${text}" começa cedo`);
      assert.ok(until - at >= Math.max(1.6, text.length / 19), `${label}: "${text}" passa depressa demais`);
      last = until;
    }
    assert.ok(last <= script.length, label);
    script.camera.slice(1).forEach((key, i) => assert.ok(key.at >= script.camera[i]!.at, label));
    if (episode.flock !== undefined && kind === 'kept') assert.ok(script.flock, label);
  }
});

test('só falam as duas pessoas da promessa, e ninguém explica demais', () => {
  for (const { who, episode, id } of episodes) for (const line of [...episode.ask, ...episode.kept]) {
    const { who: speaker, text } = parted(line);
    assert.ok(speaker === 'Lucius' || speaker === folk.find(({ model }) => model === who)!.name, `${id}: ${line}`);
    assert.ok(text.length <= 150, `${id}: "${text}" tem ${text.length} letras`);
  }
});

test('a correr chega-se a tempo; parado, o tempo acaba e perde-se', () => {
  for (const id of ['tick-1', 'tick-4']) {
    const world = play(id, 3, 90);
    assert.equal(world.phase, 'won', id);
    assert.ok(world.rushLeft! > 3 && world.rushLeft! < world.zone.rush! * 0.5, `${id}: sobraram ${world.rushLeft!.toFixed(1)} s de ${world.zone.rush}`);
  }
  const world = new World(configFor(visit(promises.find(({ id }) => id === 'tick-1')!, 0, 0, 30).zone, newHero()));
  let out = 0;
  world.events.on('timeRanOut', () => out++);
  const idle = { moveTo: null, steering: false, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, skill: null, aim: { x: 0, z: 0 } } as const;
  for (let t = 0; t < world.zone.rush! + 1; t += 1 / 60) world.step(1 / 60, idle);
  assert.deepEqual([world.phase, out], ['lost', 1]);
});

test('a última volta com Maren faz-se sem um único golpe', () => {
  const world = play('maren-4', 1, 120);
  assert.equal(world.phase, 'won');
  assert.equal(world.enemies.length, 0);
  assert.ok(world.peaceful);
  assert.equal(world.keepsakes.length, 0);
});

for (const id of ['tamsin-1', 'finch-4', 'oriole-3', 'maren-1']) test(`${id} joga-se até ao fim com tudo encontrado`, () => {
  const world = play(id, 2, 600);
  assert.equal(world.phase, 'won', `faltam ${world.keepsakes.length} coisas e ${world.enemiesLeft} inimigos`);
  assert.equal(world.keepsakes.length, 0);
});
