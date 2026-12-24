import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tailor } from '../../src/assets/lucius-body.ts';
import audio from '../../src/data/audio.json' with { type: 'json' };
import { COLD_LINES, COLD_VOICE, ColdVoice } from '../../src/story/cold-voice.ts';
import { handAt, story, visit } from '../../src/campaign/atlas.ts';
import { configFor, gameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, vec } from '../../src/core/math.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

const { cold, rewind } = gameConfig.player;

/** Uma arena onde Lucius já aceitou a mão, e com ela cheia. */
function gripped(options: Parameters<typeof arena>[0] = {}): World {
  const world = arena(options);
  world.player.cold.known = true;
  world.player.cold.charge = 1;
  return world;
}

test('a mão só se dá depois de a ter aceitado, e cheia', () => {
  const world = arena();
  const seen = count(world, 'handTaken', 'handDenied');
  world.player.cold.charge = 1;
  run(world, 0.1, intent({ grasp: true }));
  assert.equal(seen.handTaken, 0);
  world.player.cold.known = true;
  world.player.cold.charge = 0.98;
  run(world, 0.1, intent({ grasp: true }));
  assert.deepEqual(seen, { handTaken: 0, handDenied: 1 });
  world.player.cold.charge = 1;
  run(world, 0.1, intent({ grasp: true }));
  assert.equal(seen.handTaken, 1);
  assert.ok(world.player.cold.held);
});

test('de mão dada não há Rewind nem holograma atrás; o que a segura vai à frente', () => {
  const world = gripped();
  run(world, 1, intent({ heading: vec(0, -1) }));
  assert.ok(world.player.echo);
  const seen = count(world, 'rewindStarted', 'neverBack');
  world.step(STEP, intent({ grasp: true, heading: vec(0, -1) }));
  run(world, 1, intent({ heading: vec(0, -1) }));
  world.step(STEP, intent({ rewind: true, heading: vec(0, -1) }));
  assert.deepEqual(seen, { rewindStarted: 0, neverBack: 1 });
  assert.equal(world.player.echo, null);
  const { pos, cold: hand } = world.player;
  assert.ok(hand.pos.z < pos.z - 1, 'vai à frente');
});

test('bate primeiro do que Lucius, e em quem está longe dele', () => {
  const world = gripped({ enemies: [{ at: vec(0, -6) }] });
  const [enemy] = world.enemies;
  world.step(STEP, intent({ grasp: true }));
  const health = enemy!.health;
  let early = 0;
  world.events.on('playerCut', () => (early ||= health - enemy!.health));
  run(world, 0.3, intent({ attack: true, aim: vec(0, -6) }));
  assert.ok(early >= Math.floor(gameConfig.abilities.temporalBolt.projectile.damage * cold.share), `tirou ${early} antes do golpe`);
});

test('quem se agarra até ao fim espera pelo Rewind; quem larga tem-no logo', () => {
  const held = gripped();
  const seen = count(held, 'handLet');
  run(held, cold.seconds + 0.1, intent({ grasp: true }));
  assert.equal(seen.handLet, 1);
  assert.ok(held.player.rewindCooldown > rewind.cooldown - 0.3);
  assert.equal(held.player.cold.charge, 0);

  const wise = gripped();
  run(wise, 5, intent({ grasp: true }));
  wise.step(STEP, intent({ grasp: true }));
  assert.ok(!wise.player.cold.held);
  assert.equal(wise.player.rewindCooldown, 0);
  run(wise, 1);
  assert.ok(wise.player.echo, 'o holograma volta a segui-lo');
});

test('um toque a dobrar não gasta a mão', () => {
  const world = gripped();
  run(world, 0.2, intent({ grasp: true }));
  run(world, 0.2, intent({ grasp: true }));
  assert.ok(world.player.cold.held);
});

test('as habilidades crescem com a mão dada, e voltam ao que eram', () => {
  const world = gripped();
  const { sweep, collapse } = world.player.abilities;
  world.step(STEP, intent({ grasp: true }));
  assert.ok(world.player.abilities.collapse.radius > collapse.radius && world.player.abilities.sweep.cooldown < sweep.cooldown);
  // Mudar de equipamento a meio não a apaga.
  world.player.retune(gameConfig);
  assert.ok(world.player.abilities.collapse.radius > collapse.radius);
  run(world, cold.seconds);
  assert.deepEqual(world.player.abilities.collapse, collapse);
});

test('a Stasis dela parte-se no fim e magoa quem lá estava', () => {
  const world = gripped({ enemies: [{ at: vec(0, -5) }] });
  world.player.skills.add('stasis');
  const [enemy] = world.enemies;
  world.step(STEP, intent({ grasp: true }));
  const { health } = enemy!;
  const seen = count(world, 'stasisBroke');
  run(world, 2, intent({ skill: { id: 'stasis', at: vec(0, -5) } }));
  assert.equal(enemy!.health, health);
  run(world, 1.2);
  assert.equal(seen.stasisBroke, 1);
  assert.ok(enemy!.health < health);
});

test('enche-se a lutar, e mais a quem arrisca', () => {
  const world = arena({ enemies: [{ at: vec(0, -4) }] });
  world.player.cold.known = true;
  const [enemy] = world.enemies;
  world.hurtEnemy(enemy!, 12, vec(0, -1), 0);
  const once = world.player.cold.charge;
  assert.ok(once > 0 && once < 0.02);
  // Um golpe enorme não a enche de uma vez.
  world.hurtEnemy(enemy!, 1e4, vec(0, -1), 0);
  assert.ok(world.player.cold.charge < 0.1);
  const before = world.player.cold.charge;
  world.hurtPlayer(5);
  assert.ok(world.player.cold.charge > before);
});

test('acorda com o nome dela, e aquece quando o Pai descansa', () => {
  const at = (id: string) => story.findIndex((place) => place.id === id);
  assert.equal(handAt(at('gardener')), undefined);
  assert.equal(handAt(at('gardener') + 1), 'cold');
  assert.equal(handAt(at('father')), 'cold');
  assert.equal(handAt(at('father') + 1), 'warm');
});

test('contra o Pai, a mão dá-lhe vida e não deixa contar', () => {
  const place = story.find(({ id }) => id === 'father')!;
  const world = new World({ ...configFor(visit(place, 0, 0, 38, 99).zone), hand: 'cold' });
  const { boss, player } = world;
  boss!.health = boss!.config.maxHealth * 0.6;
  player.pos.x = boss!.pos.x + 2;
  player.pos.z = boss!.pos.z;
  player.cold.charge = 1;
  const seen = count(world, 'handFed');
  world.step(STEP, intent({ grasp: true }));
  assert.equal(seen.handFed, 1);
  assert.ok(boss!.health > boss!.config.maxHealth * 0.6);
  world.vigil = 0;
  player.sinceActed = 10;
  assert.ok(!world.keeping);
  player.cold.letGo();
  assert.ok(distance(player.pos, boss!.pos) < 3 && world.keeping);
});

test('a voz fria tem voz, lê-se depressa, e não repete frases', () => {
  const speakers = audio.speakers as Record<string, unknown>;
  for (const { who, text } of COLD_LINES) {
    if (who) assert.ok(speakers[who], `${who} não tem voz`);
    assert.ok(text.length <= 60, `"${text}" é comprida demais para o meio de um combate`);
  }
  assert.equal(new Set(COLD_LINES.map(({ text }) => text)).size, COLD_LINES.length);
  const voice = new ColdVoice();
  assert.equal(voice.taken(5)!.who, COLD_VOICE);
  assert.notEqual(voice.taken(5)!.text, new ColdVoice().taken(5)!.text);
  assert.deepEqual([voice.back()?.who, voice.back()], [COLD_VOICE, null], 'dita uma vez, não se diz outra');
});

test('o outro corpo tem os mesmos ossos, para fazer os mesmos gestos', () => {
  const names = (guise?: 'cold' | 'warm') => tailor({}, guise).boneNames;
  assert.deepEqual(names('cold'), names());
  assert.deepEqual(names('warm'), names());
});
