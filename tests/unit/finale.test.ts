import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { placeOf, places, visit } from '../../src/campaign/atlas.ts';
import { bestiary, configFor } from '../../src/config/index.ts';
import audio from '../../src/data/audio.json' with { type: 'json' };
import scenes from '../../src/data/scenes.json' with { type: 'json' };
import { newHero } from '../../src/hero/hero.ts';
import { STORY } from '../../src/story/index.ts';
import { actorAt, staged } from '../../src/story/script.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const night = () => new World(configFor(placeOf('father')!.zone(1), newHero()));

test('os últimos três segundos recomeçam sozinhos', () => {
  const world = night();
  const seen = count(world, 'looped', 'zoneCompleted');
  run(world, 2.9, intent({ moveTo: world.zone.road[0]! }));
  assert.equal(seen.looped, 0);
  run(world, 0.2);
  assert.equal(seen.looped, 1);
  assert.deepEqual(world.player.pos, world.zone.playerStart, 'volta ao princípio da rua');
  run(world, 9.1);
  assert.deepEqual(seen, { looped: 4, zoneCompleted: 0 });
});

test('quem lhe dá a mão e fica vê passar o quarto segundo', () => {
  const world = night();
  const counted: number[] = [];
  world.events.on('counted', ({ seconds }) => counted.push(seconds));
  const seen = count(world, 'looped', 'zoneCompleted');
  const { at } = world.zone.hand!;
  run(world, 2.6, intent({ moveTo: at }));
  assert.ok(world.last!.holding, 'chega-se a ela antes de a volta acabar');
  run(world, 3.6);
  assert.deepEqual([counted, seen.looped], [[1, 2, 3, 4], 0]);
  assert.equal(seen.zoneCompleted, 1);
});

test('voltar atrás ou largá-la perde o que já tinha passado', () => {
  for (const act of [{ rewind: true }, { dodge: true }, { moveTo: { x: 0, z: 0 } }]) {
    const world = night();
    const seen = count(world, 'looped', 'zoneCompleted');
    run(world, 4.6, intent({ moveTo: world.zone.hand!.at }));
    assert.ok(world.last!.held > 2);
    run(world, 0.4, intent(act));
    assert.deepEqual(seen, { looped: 1, zoneCompleted: 0 }, JSON.stringify(act));
    assert.ok(world.last!.held < 0.5);
  }
});

test('um guião contado a partir de alguém roda com ele', () => {
  const script = {
    length: 1, lines: [], camera: [{ at: 0, x: 0, y: 1, z: 2, yaw: 10 }, { at: 1, on: 'lucius' as const, x: 1, z: 0 }],
    lucius: [{ at: 0, x: 1, z: 3, facing: 0 }],
  };
  // O eixo z do guião passa a apontar para +x.
  const { camera, lucius } = staged(script, { x: 10, z: 5 }, Math.PI / 2);
  assert.deepEqual([camera[0]!.x, camera[0]!.z, camera[0]!.yaw], [12, 5, 100]);
  assert.deepEqual([camera[1]!.x, camera[1]!.z], [0, -1], 'quem se conta a partir de alguém só roda');
  assert.deepEqual([lucius![0]!.x, lucius![0]!.z, lucius![0]!.facing], [13, 4, 90]);
});

test('todas as cenas da campanha existem, passam em sítios que existem, e nenhuma ficou por mostrar', () => {
  const played = new Set<string>();
  const follow = (name: string) => {
    assert.ok(STORY[name], `falta a cena ${name}`);
    played.add(name);
    if (STORY[name].next) follow(STORY[name].next);
  };
  for (const [id, moments] of Object.entries(scenes)) {
    assert.ok(id === 'three-seconds' || placeOf(id), `sítio desconhecido: ${id}`);
    for (const name of Object.values(moments)) follow(name);
  }
  for (const place of places) {
    const { story: moments, memories } = place.zone(place.floors - 1);
    for (const name of [...Object.values(moments), ...memories.map(({ story }) => story)]) follow(name as string);
  }
  assert.deepEqual(Object.keys(STORY).filter((name) => !played.has(name)), []);
});

test('cada chegada larga Lucius onde o jogo começa', () => {
  for (const { start } of Object.values(scenes) as { start?: string }[]) {
    const script = start && STORY[start]!;
    if (!script || script.frame !== 'start') continue;
    const end = actorAt(script.lucius!, script.length);
    assert.deepEqual([end.x, end.z, end.vx, end.vz, end.act], [0, 0, 0, 0, 'stand'], start);
    assert.equal(script.camera.at(-1)!.game, true, start);
  }
});

test('toda a gente tem voz, e todos os sons pedidos estão no banco', () => {
  const bank = new Set(readdirSync('src/audio/bank').map((file) => file.replace(/(-\d+)?\.mp3$/, '')));
  // As partes das músicas acabam em número.
  for (const file of readdirSync('src/audio/bank')) bank.add(file.replace('.mp3', ''));
  const cast = audio.cast as Record<string, Record<string, string>>;
  for (const [type, { model }] of Object.entries(bestiary)) assert.ok(cast[model], `${type} (${model}) está calado`);
  const speakers = audio.speakers as unknown as Record<string, string | [string, number]>;
  const talking = Object.values(STORY).flatMap(({ lines, whole }) => [...lines, ...(whole?.lines ?? [])]).flatMap(({ who }) => who ?? []);
  for (const who of new Set(talking)) assert.ok(speakers[who] || ['Lucius', 'The Note'].includes(who), `${who} não tem voz`);
  const wanted = [
    ...Object.values(cast).flatMap((voices) => Object.values(voices)), ...Object.values(speakers).map((voice) => (typeof voice === 'string' ? voice : voice[0])),
    ...Object.values(audio.effects as Record<string, { clip?: string }>).flatMap(({ clip }) => clip ?? []),
    ...Object.keys(audio.music.loops), ...Object.values(audio.music.looks).flatMap(({ around }) => around.map(([clip]) => clip as string)),
  ];
  for (const clip of new Set(wanted)) assert.ok(bank.has(clip), `falta a gravação ${clip}`);
});

test('Lucius pensa alto depois de cada combate, por ordem, e nunca duas vezes no mesmo sítio', () => {
  const { whispers } = placeOf('i-1')!.zone(0);
  const world = arena({ enemies: [{ x: 14, z: 0 }, { x: -14, z: 0 }, { x: 0, z: 14 }].map((at, i) => ({ at, group: i + 1 })), zone: { whispers: whispers! } });
  const heard: string[] = [];
  world.events.on('whispered', ({ text }) => heard.push(text));
  run(world, 1);
  for (const enemy of [...world.enemies]) {
    world.alertGroup(enemy.group);
    run(world, 0.1);
    world.hurtEnemy(enemy, 1e6, { x: 0, z: 1 }, 0);
    run(world, 2.5);
  }
  assert.deepEqual(heard, whispers!.map(({ text }) => text));
  assert.deepEqual(visit(placeOf('i-1')!, 0, 1, 5).zone.whispers, []);
});

test('há um pensamento em cada etapa, lê-se depressa, e o nome dela só aparece quando ele o descobre', () => {
  for (const { id, chapter, zone, kind, boss, twist } of places) {
    // Nas promessas quem fala são as coisas que se encontram.
    if (kind === 'promise') continue;
    if (!twist && kind !== 'wild' && kind !== 'lair') continue;
    const said = zone(0).whispers ?? [];
    assert.ok(said.length > 0, `${id} está calado`);
    for (const { text } of said) {
      assert.ok(text.length <= 112, `${id}: ${text}`);
      if (chapter <= 5) assert.doesNotMatch(text, /\bWren\b|daughter/, `${id}: ${text}`);
      if (chapter <= 4 && !boss) assert.doesNotMatch(text, /little girl|my girl/, `${id}: ${text}`);
    }
  }
});

test('diante dela e em casa, Lucius não levanta a arma', () => {
  for (const zone of [placeOf('father')!.zone(1), placeOf('evenfall')!.zone(3)]) {
    const world = new World(configFor(zone, newHero()));
    const seen = count(world, 'playerCast', 'skillUsed');
    run(world, 1, intent({ attack: true, skill: { id: 'collapse', at: { x: 0, z: 0 } } }));
    assert.deepEqual([seen, world.projectiles.length], [{ playerCast: 0, skillUsed: 0 }, 0]);
  }
});

test('toda a música pedida existe e sabe onde recomeça', () => {
  const bank = new Set(readdirSync(new URL('../../src/audio/bank', import.meta.url)));
  const { loops, looks, bosses } = audio.music;
  const asked = [...Object.values(looks), ...Object.values(bosses)].flatMap((zone) => ['calm', 'fight', 'second', 'after'].map((mood) => (zone as Record<string, unknown>)[mood]));
  const scores = Object.values(STORY).flatMap(({ cues = [] }) => cues.filter((cue) => cue.do === 'score').map(({ name }) => name));
  assert.ok(scores.includes('fim') && scores.includes('lembranca'));
  for (const name of [...asked, ...scores]) if (name) assert.ok((loops as Record<string, number>)[name as string]! > 30 && bank.has(`${name as string}.mp3`), `falta a peça ${name as string}`);
});
