import assert from 'node:assert/strict';
import { test } from 'node:test';
import { common, evenfall, placeOf, places, story } from '../../src/campaign/atlas.ts';
import { gameConfig } from '../../src/config/index.ts';
import { length, vec } from '../../src/core/math.ts';
import { CALL_TIME, RIDE_PACE } from '../../src/entities/mount.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

/** Céu aberto e ninguém por perto, com Tock já conhecido. */
function field(enemies: Parameters<typeof arena>[0] = {}): World {
  const world = arena({ zone: { wide: [] }, ...enemies });
  world.player.mount.known = true;
  return world;
}

const mounted = (enemies?: Parameters<typeof arena>[0]): World => {
  const world = field(enemies);
  run(world, CALL_TIME + 0.1, intent({ ride: true }));
  assert.ok(world.player.mount.riding);
  return world;
};

test('Tock vem quando o chamam, demora um instante, e leva Lucius muito mais depressa', () => {
  const world = field();
  const seen = count(world, 'mountCalled', 'mounted', 'dismounted');
  const east = intent({ heading: vec(1, 0) });
  run(world, 0.6, east);
  const onFoot = length(world.player.velocity);
  run(world, CALL_TIME * 0.6, { ...east, ride: true });
  assert.ok(!world.player.mount.riding);
  assert.ok(length(world.player.velocity) < onFoot * 0.7, 'a chamar anda devagar');
  run(world, CALL_TIME * 0.6, intent({ heading: vec(-1, 0) }));
  assert.ok(world.player.mount.riding);
  run(world, 1, intent({ heading: vec(-1, 0) }));
  assert.ok(length(world.player.velocity) > onFoot * RIDE_PACE * 0.9);
  assert.equal(world.player.stride, 0, 'a passada larga é de quem vai a pé');
  run(world, 0.1, intent({ ride: true }));
  assert.ok(!world.player.mount.riding, 'chamar outra vez é descer');
  assert.deepEqual(seen, { mountCalled: 1, mounted: 1, dismounted: 1 });
});

test('atacar, saltar ou usar uma habilidade desce-o, e o gesto sai no mesmo instante', () => {
  for (const act of [intent({ attack: true, aim: vec(0, 9) }), intent({ dodge: true, dodgeDir: vec(1, 0) })]) {
    const world = mounted();
    const seen = count(world, 'playerCast', 'playerDodged');
    run(world, 0.3, act);
    assert.ok(!world.player.mount.riding);
    assert.ok(seen.playerCast + seen.playerDodged > 0, 'não se perde o golpe a descer');
  }
});

test('um golpe deita-o abaixo, e a lutar não se monta', () => {
  const world = mounted();
  world.player.hurt(5, world);
  assert.ok(!world.player.mount.riding);

  const fight = field({ enemies: [{ at: vec(0, 5) }] });
  Object.assign(fight.enemies[0]!, { config: { ...fight.enemies[0]!.config, chaseSpeed: 0, attacks: [] } });
  run(fight, 1);
  assert.ok(fight.inCombat);
  const seen = count(fight, 'mountDenied');
  run(fight, CALL_TIME + 0.2, intent({ ride: true }));
  assert.ok(!fight.player.mount.riding);
  assert.equal(seen.mountDenied, 1);
});

test('quem é visto a meio da chamada fica a pé', () => {
  const world = field({ enemies: [{ at: vec(0, 16) }] });
  run(world, 0.2, intent({ ride: true }));
  assert.notEqual(world.player.mount.calling, null);
  Object.assign(world.enemies[0]!.pos, vec(0, 4));
  run(world, CALL_TIME);
  assert.ok(!world.player.mount.riding);
});

test('uma cena apeia-o, e o holograma recomeça do zero ao descer', () => {
  const world = mounted();
  assert.equal(world.player.echo, null);
  run(world, 1, intent({ ride: true }));
  assert.ok(world.player.echo, 'a pé volta a haver passado');
  const scene = mounted();
  scene.player.halt();
  assert.ok(!scene.player.mount.riding);
});

test('só vem onde há céu: nem em grutas, nem em masmorras, nem à frente de um guardião', () => {
  const at = (zone: ReturnType<typeof common.zone>) => new World({ ...gameConfig, zone }).outdoors;
  assert.ok(at(common.zone(0)));
  assert.ok(at(evenfall.zone(0)));
  assert.ok(at(placeOf('i-1')!.zone(0)));
  assert.ok(!at(story.find(({ boss }) => boss)!.zone(0)), 'um guardião enfrenta-se a pé');
  assert.ok(!at(places.find(({ kind }) => kind === 'dungeon')!.zone(0)));
  assert.ok(!at(story.find(({ cave }) => cave)!.cave!(0)));
});
