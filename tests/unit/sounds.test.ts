import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { ARTS } from '../../src/hero/arts.ts';
import audio from '../../src/data/audio.json' with { type: 'json' };
import items from '../../src/data/items.json' with { type: 'json' };
import { gameConfig } from '../../src/config/index.ts';
import { vec } from '../../src/core/math.ts';
import { arena, count, intent, run } from './helpers.ts';

const files = readdirSync(new URL('../../src/audio/bank/', import.meta.url)).map((file) => file.replace(/(-\d+)?\.mp3$/, ''));
const bank = new Set(files);
const effects = audio.effects as Record<string, { clip?: string }>;
const blows = audio.blows as Record<string, string[]>;

test('cada golpe de cada arma tem o seu som, e nenhum se repete', () => {
  assert.deepEqual(Object.keys(blows).sort(), Object.keys(items.forms).sort());
  for (const [arm, form] of Object.entries(items.forms)) {
    const hits = (form.finish as { hits?: number }).hits ?? gameConfig.abilities.temporalBolt.finish.hits;
    assert.equal(blows[arm]!.length, hits, `${arm}: ${hits} golpes`);
  }
  const all = Object.values(blows).flat();
  assert.equal(new Set(all).size, all.length);
  for (const clip of all) assert.ok(files.filter((file) => file === clip).length >= 2, `${clip}: pelo menos duas tomadas, que se ouvem a toda a hora`);
});

test('cada habilidade tem o seu som, e não o empresta a ninguém', () => {
  const phases = ['rewind', 'rewindBurst', 'dodge', 'perfect', 'owed', 'due', 'taken', 'stasisEnded', 'stasisBroke', 'collapseBurst', 'lanceFired', 'parried', 'doubleBurst', 'autumnTick', 'arrowTurned', 'handReady', 'handTaken', 'handLet', 'handStruck'];
  const mine = [...Object.keys(ARTS), ...phases].map((name) => effects[name]!.clip!);
  assert.equal(new Set(mine).size, mine.length);
  const others = [
    ...Object.entries(effects).filter(([name]) => !(name in ARTS) && !phases.includes(name)).map(([, { clip }]) => clip),
    ...Object.values(audio.cast).flatMap((voice) => Object.values(voice)),
  ];
  for (const clip of mine) assert.ok(!others.includes(clip), `${clip} também é de outro`);
});

test('todas as gravações de que os dados falam existem', () => {
  const asked = [...Object.values(effects).map(({ clip }) => clip), ...Object.values(blows).flat(), ...Object.values(audio.cast).flatMap((voice) => Object.values(voice))];
  for (const clip of asked) assert.ok(!clip || bank.has(clip), `falta ${clip}`);
});

test('o golpe diz em que passo da sequência vai, e recomeça depois do último', () => {
  const world = arena();
  const steps: number[] = [];
  world.events.on('playerCast', ({ step, finisher }) => {
    assert.equal(finisher, step === world.player.bolt.finish.hits - 1);
    steps.push(step);
  });
  run(world, 1.8, intent({ attack: true }));
  assert.deepEqual(steps.slice(0, 4), [0, 1, 2, 0]);
});

test('o Stasis avisa quando acaba, uma vez só', () => {
  const world = arena();
  const seen = count(world, 'stasisEnded', 'stasisBroke');
  world.fields.push({ kind: 'stasis', at: vec(0, 3), radius: 3, time: 0, duration: 1 });
  run(world, 0.9);
  assert.equal(seen.stasisEnded, 0);
  run(world, 1);
  assert.deepEqual(seen, { stasisEnded: 1, stasisBroke: 0 });
  world.fields.push({ kind: 'stasis', at: vec(0, 3), radius: 3, time: 0, duration: 0.5, breaks: 10 });
  run(world, 1);
  assert.deepEqual(seen, { stasisEnded: 1, stasisBroke: 1 });
});
