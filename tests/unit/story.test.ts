import assert from 'node:assert/strict';
import { test } from 'node:test';
import { campaign, gameConfig } from '../../src/config/index.ts';
import audio from '../../src/data/audio.json' with { type: 'json' };
import { startAttack } from '../../src/entities/enemy.ts';
import { World } from '../../src/world/world.ts';
import { STORY } from '../../src/story/index.ts';
import { actorAt, cameraAt, type CameraView, lineAt, trackAt } from '../../src/story/script.ts';

const game: CameraView = { x: 7, y: 0, z: 8, yaw: 45, pitch: 44, size: 7.8, lens: 1.5, spread: 1 };
const near = (a: number, b: number, error = 1e-6) => assert.ok(Math.abs(a - b) < error, `${a} em vez de ${b}`);

test('uma faixa fica no primeiro valor, passa suavemente e fica no último', () => {
  const keys: [number, number][] = [[1, 0], [3, 10]];
  assert.deepEqual([0, 1, 2, 3, 9].map((t) => trackAt(keys, t)), [0, 0, 5, 10, 10]);
  assert.equal(trackAt(undefined, 2, 4), 4);
});

test('a câmara herda da chave anterior, corta quando deve e acaba na câmara do jogo', () => {
  const keys = [
    { at: 0, x: 0, y: 1, z: 0, yaw: 350, pitch: 10, size: 4, lens: 30 },
    { at: 2, yaw: 10 },
    { at: 2, cut: true, x: 20 },
    { at: 4, game: true },
  ];
  const middle = cameraAt(keys, 1, game, 2);
  near(middle.yaw, 360);
  assert.equal(middle.spread, 2);
  assert.equal(cameraAt(keys, 1.999, game).x, 0);
  const cut = cameraAt(keys, 2, game);
  assert.deepEqual([cut.x, cut.y, cut.pitch], [20, 1, 10]);
  assert.deepEqual(cameraAt(keys, 9, game, 2), game);
});

test('quem anda numa cena anda a passo constante, e um corte não é andar', () => {
  const keys = [{ at: 0, x: 0, z: 0 }, { at: 2, x: 4, z: 0 }, { at: 3, cut: true, x: 50, z: 0, act: 'raise' as const }];
  assert.deepEqual(actorAt(keys, 0.5), { x: 1, z: 0, facing: null, vx: 2, vz: 0, act: 'stand', haste: 0 });
  assert.equal(actorAt(keys, 2.5).vx, 0);
  assert.deepEqual([actorAt(keys, 3).x, actorAt(keys, 3).act], [50, 'raise']);
});

for (const [name, script] of Object.entries(STORY)) {
  test(`o guião "${name}" está bem escrito`, () => {
    const { length, camera, lines, cues = [], lucius = [], tracks = {} } = script;
    for (const [label, times] of Object.entries({
      camera: camera.map((k) => k.at), linhas: lines.flatMap((l) => [l.at, l.until]), lucius: lucius.map((k) => k.at),
      ...Object.fromEntries(Object.entries(tracks).map(([track, keys]) => [track, keys.map(([at]) => at)])),
    })) {
      times.forEach((at, i) => assert.ok(at >= (times[i - 1] ?? 0) && at <= length, `${label}: ${at} fora de ordem`));
    }
    assert.equal(camera.at(-1)!.at, length, 'a câmara acaba com a cena');
    for (const cue of cues) {
      assert.ok(cue.at <= length);
      if (cue.do === 'sound') assert.ok(cue.name! in audio.effects, `som desconhecido: ${cue.name}`);
    }
    for (const { at, until, text } of lines) {
      assert.ok(text.length / (until - at) < 19, `"${text}" passa depressa demais`);
      assert.equal(lineAt(lines, at)!.text, text);
    }
    assert.equal(lineAt(lines, length), null, 'nenhuma legenda fica no ar');
    for (const [track, keys] of Object.entries(tracks)) {
      if (track === 'white') assert.equal(keys.at(-1)![1], 0, `${track} tem de acabar apagado`);
    }
  });
}

for (const zone of campaign) {
  const script = STORY[zone.story.start!]!;
  test(`a chegada a "${zone.name}" entrega Lucius onde o jogo começa`, () => {
    const end = actorAt(script.lucius!, script.length);
    assert.deepEqual([end.x, end.z, end.act, end.vx], [zone.playerStart.x, zone.playerStart.z, 'stand', 0]);
    assert.equal(script.camera.at(-1)!.game, true);
  });
}

test('com o último guarda desaparecem as flechas em voo', () => {
  const world = new World(gameConfig);
  const archer = world.enemies.find((e) => e.config.attacks.some((a) => a.kind === 'shot'))!;
  archer.attack = { config: archer.config.attacks.find((a) => a.kind === 'shot')!, phase: 'strike', time: 0, dir: { x: 0, z: 1 }, travelled: 0 } as never;
  world.spawnArrow(archer, startAttack(archer.config.attacks[0]!, archer.pos, { x: 0, z: 1 }), { x: 0, z: 1 });
  let cleared = 0;
  world.events.on('zoneCleared', () => cleared++);
  for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e6, { x: 0, z: 1 }, 0);
  assert.equal(cleared, 1);
  assert.ok(world.projectiles.every((p) => !p.alive));
});
