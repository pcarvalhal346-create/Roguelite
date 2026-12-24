import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realms, story } from '../../src/campaign/atlas.ts';
import {
  BORROWED, closeHour, dropHour, floorsOf, FOCUS, type Hour, hourFrom, type HourMode, hourRules, hourZone, lentAt, levelOf, MAX_DEPTH, MODES, modifiers, newHours, nightsLeft, offersAt, parOf, piecesFor, restoredHours,
} from '../../src/campaign/hours.ts';
import { bestiary, configFor, type Rules } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import data from '../../src/data/hours.json' with { type: 'json' };
import { modsFor, newHero } from '../../src/hero/hero.ts';
import { RARITIES } from '../../src/hero/items.ts';
import { STATS } from '../../src/hero/stats.ts';
import { newProgress, restored, VERSION } from '../../src/progress.ts';
import { recounted } from '../../src/story/script.ts';
import { STORY } from '../../src/story/index.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';
import { passable } from './zones.ts';

const modes = Object.keys(MODES) as HourMode[];
const looks = realms.map(({ look }) => look);
const LEGENDARY = RARITIES.length - 1;

/** Cada género em cada ambiente, a profundidades diferentes. */
const nights = modes.flatMap((mode, m) => looks.map((look, l) => hourFrom(7919 * (m + 1) + l * 131, 1 + ((m * 8 + l) % MAX_DEPTH), { mode, look })));
for (let part = 0; part < 4; part++) {
  test(`em todas as noites se chega a tudo o que há para fazer (${part + 1} de 4)`, () => {
    for (const hour of nights.filter((_, i) => i % 4 === part)) {
      for (let floor = 0; floor < floorsOf(hour); floor++) {
        const world = passable(hourZone(hour, floor), `${hour.mode}, ${hour.look}, profundidade ${hour.depth}, andar ${floor}, semente ${hour.seed}`);
        assert.equal(world.boss !== null, MODES[hour.mode].boss === true && floor + 1 === floorsOf(hour));
        assert.equal(world.zone.level, levelOf(hour.depth));
      }
    }
  });
}

test('as propostas são sempre as mesmas até se fechar uma, e nunca há duas parecidas', () => {
  for (let turn = 0; turn < 60; turn++) {
    const depth = 1 + (turn % MAX_DEPTH);
    const offers = offersAt({ turn }, depth);
    assert.deepEqual(offers, offersAt({ turn }, depth));
    for (const key of ['mode', 'look', 'focus'] as const) assert.equal(new Set(offers.map((hour) => hour[key])).size, offers.length, `${key} repetido na volta ${turn}`);
    for (const { modifiers: ids, mode, boss } of offers) {
      assert.equal(ids.length, data.depth.twists.filter(([from]) => depth >= from!).at(-1)![1]);
      for (const pair of data.clash) assert.ok(!pair.every((id) => ids.includes(id)), `${pair} juntos`);
      for (const { id, wide } of modifiers) assert.ok(!(wide && ids.includes(id) && !MODES[mode].wide), `${id} onde não faz sentido`);
      assert.ok(!boss || bestiary[boss]?.boss);
      assert.notEqual(boss, 'father', 'o último já descansou');
    }
  }
  assert.notDeepEqual(offersAt({ turn: 0 }, 1), offersAt({ turn: 1 }, 1));
});

test('mais fundo há mais regras, mais dons, e guardiões que voltam atrás', () => {
  const rulesAt = (depth: number) => hourRules({ depth, mode: 'hunt', modifiers: [] }).rules;
  assert.deepEqual(rulesAt(1), { gifts: 0, returns: 0 });
  assert.ok(rulesAt(MAX_DEPTH).gifts! > 0 && rulesAt(MAX_DEPTH).returns === 2);
  const hour = hourFrom(5, MAX_DEPTH, { mode: 'clock' });
  const rules = { ...hourRules(hour).rules, returns: 2 };
  const world = new World({ ...configFor(hourZone({ ...hour, boss: 'guardian' })), rules });
  assert.equal(world.boss!.config.boss!.rewindsAt!.length, 2);
  assert.equal(bestiary.guardian!.boss!.rewindsAt, undefined, 'o da história fica como estava');
});

test('fechar uma noite dá peças, noites a menos e a profundidade seguinte; cair tira peças, mas nunca a última', () => {
  const hero = { ...newHero(), level: 40, tier: 8 };
  const hours = newHours();
  const before = nightsLeft(hours, 0);
  assert.equal(before, data.tries);
  hours.now = { ...offersAt(hours, 1)[0]!, rewinds: 7 };
  const { slots } = FOCUS[hours.now.focus];
  const closing = closeHour(hours, hero);
  assert.equal(closing.items.length, 3);
  assert.equal(new Set(closing.items.map(({ id }) => id)).size, 3);
  for (const { slot, rarity, tier } of closing.items) assert.ok(slots.includes(slot) && rarity >= LEGENDARY - 1 && tier === 8);
  assert.deepEqual([hours.now, hours.depth, hours.turn, closing.deeper, closing.opened], [null, 2, 1, 2, 7]);
  assert.equal(nightsLeft(hours, 7), before - closing.nights + 7);
  assert.ok(hero.spare > 0 && hero.dust > 0);
  for (const falls of [0, 1, 2, 3, 9]) assert.equal(piecesFor({ falls }), Math.max(1, 3 - falls));
  // A mesma profundidade não abre a seguinte duas vezes.
  hours.now = { ...offersAt(hours, 1)[1]!, falls: 9 };
  const again = closeHour(hours, hero);
  assert.deepEqual([hours.depth, again.deeper, again.items.length], [2, null, 1]);
  hours.now = offersAt(hours, 2)[0]!;
  hero.borrowed = ['coat'];
  dropHour(hours, hero);
  assert.deepEqual([hours.now, hours.turn, hours.depth, hero.borrowed], [null, 3, 2, []]);
});

test('ninguém fica muito tempo sem uma lendária à escolha', () => {
  const hero = { ...newHero(), level: 40, tier: 8 };
  const hours = newHours();
  let longest = 0;
  let found = 0;
  for (let night = 0; night < 120; night++) {
    hours.now = offersAt(hours, 1)[night % 3]!;
    const { items } = closeHour(hours, hero);
    if (items.some(({ rarity }) => rarity === LEGENDARY)) found++;
    longest = Math.max(longest, hours.dry);
  }
  assert.ok(longest < data.prize.sure, `${longest} noites seguidas sem nenhuma`);
  assert.ok(found > 30 && found < 90, `${found} em 120`);
});

test('chegar a tempo melhora o prémio, e atrasar-se só o deixa como estava', () => {
  const hour = hourFrom(11, 4, { mode: 'clock' });
  const spare = (time: number) => {
    const hours = { ...newHours(), depth: 4, now: { ...hour, time } };
    return closeHour(hours, newHero());
  };
  const [early, late] = [spare(10), spare(parOf(hour)! + 1)];
  assert.deepEqual([early.early, late.early, early.items.length, late.items.length], [true, false, 3, 3]);
  assert.ok(early.spare > late.spare);
  assert.equal(hourZone({ ...hour, time: 40 }).par, parOf(hour)! - 40, 'quem retoma não ganha tempo');
  const world = new World(configFor({ ...hourZone(hour), par: 0.5, enemies: [] }));
  const seen = count(world, 'parMissed', 'playerDied');
  run(world, 1);
  assert.deepEqual([seen.parMissed, seen.playerDied, world.phase], [1, 0, 'playing']);
});

test('nos patamares há três coisas diferentes para levar, e contam até ao fim', () => {
  const hour = hourFrom(3, 2, { mode: 'descent' });
  const first = lentAt(hour, 0, []);
  assert.equal(new Set(first.map(({ id }) => id)).size, 3);
  assert.ok(lentAt(hour, 1, [first[0]!.id]).every(({ id }) => id !== first[0]!.id));
  for (const { id, mods } of BORROWED) {
    for (const stat of Object.keys(mods)) assert.ok(stat in STATS, `${id}: "${stat}" não existe`);
    const hero = newHero();
    const [stat, value] = Object.entries(mods)[0]! as [keyof typeof mods, number];
    const before = modsFor(hero)[stat] ?? 0;
    hero.borrowed = [id];
    assert.equal(modsFor(hero)[stat], before + value);
  }
});

test('uma noite a meio guarda-se inteira, e o que não faz sentido deita-se fora', () => {
  const hour: Hour = { ...hourFrom(77, 6, { mode: 'descent' }), falls: 1, time: 83.5, rewinds: 4 };
  const hero = { ...newHero(), level: 40, borrowed: ['nap'] };
  const saved = { ...newProgress(), story: story.length, place: 'unwritten', floor: 1, hero, hours: { ...newHours(), told: true, depth: 6, now: hour } };
  const back = restored(JSON.parse(JSON.stringify(saved)))!;
  assert.deepEqual([back.place, back.floor, back.hours, back.hero.borrowed], ['unwritten', 1, saved.hours, ['nap']]);
  assert.deepEqual(hourZone(back.hours.now!, 1), hourZone(hour, 1));
  const lost = restored({ ...saved, hours: { ...saved.hours, now: { mode: 'mentira', seed: 1 } } } as never)!;
  assert.deepEqual([lost.place, lost.floor, lost.hours.now, lost.hero.borrowed], ['evenfall', 0, null, []]);
  assert.deepEqual(restoredHours({ depth: 999, closed: -4, log: 'x', prize: null, best: { nada: 1 } } as never), { ...newHours(), depth: MAX_DEPTH });
});

test('uma gravação de antes disto continua a servir, e uma de depois não se estraga', () => {
  const { hours: _, version: __, ...old } = { ...newProgress(), story: story.length, place: 'evenfall', hero: { ...newHero(), level: 40 } };
  const { arts: ___, borrowed: ____, spare: _____, ...hero } = old.hero;
  const back = restored(JSON.parse(JSON.stringify({ ...old, hero, stats: { time: 9000, shots: 5, hits: 5, damageTaken: 1, evaded: 2 } })))!;
  assert.deepEqual([back.version, back.hours, back.stats.rewinds, back.stats.time, back.hero.spare], [VERSION, newHours(), 0, 9000, 0]);
  assert.equal(restored({ ...newProgress(), story: 5, version: VERSION + 3 })!.version, VERSION + 3);
});

const withRules = (rules: Partial<Rules>, options: Parameters<typeof arena>[0]): World => {
  const { zone } = arena(options);
  return new World({ ...configFor(zone), rules });
};

test('numa hora partida, quem cai rebenta um instante depois', () => {
  const world = withRules({ broken: true }, { enemies: [{ at: vec(0, -6) }] });
  const seen = count(world, 'hazardPlaced');
  const enemy = world.enemies[0]!;
  world.hurtEnemy(enemy, 1e6, vec(0, -1), 0);
  assert.equal(seen.hazardPlaced, 1);
  assert.ok(distance(world.hazards[0]!.at, enemy.pos) < 1);
});

test('há alguém atrás de Lucius que volta sempre, mas só a primeira vez vale alguma coisa', () => {
  const world = withRules({ follow: true }, { enemies: [{ at: vec(0, -19), group: 1 }] });
  world.events.on('playerHurt', () => (world.player.health = world.player.config.maxHealth));
  const seen = count(world, 'followed', 'zoneCleared');
  run(world, data.strains.follow.first + 0.5);
  const stalker = world.strains.stalker!;
  assert.equal(seen.followed, 1);
  assert.ok(stalker.config.name === data.strains.follow.name && !stalker.spawn.thin && world.terrain.isFree(stalker.pos, 0.4));
  run(world, 1);
  assert.ok(stalker.engaged, 'sabe sempre onde ele está');
  world.hurtEnemy(stalker, 1e6, vec(0, -1), 0);
  run(world, data.strains.follow.again + 0.5);
  assert.equal(seen.followed, 2);
  assert.ok(world.strains.stalker!.spawn.thin, 'não se fica ali a apanhar coisas');
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(0, -1), 0);
  assert.equal(seen.zoneCleared, 1, 'a saída não espera por ele');
});

test('uma coisa de cada vez: as outras habilidades esperam', () => {
  const world = withRules({ single: 4 }, { zone: { skills: ['debt', 'stasis', 'collapse'] } });
  world.player.gainMana(1000);
  run(world, 0.1, intent({ skill: { id: 'stasis', at: vec(0, -4) } }));
  const { debt, stasis, collapse } = world.player.skillCooldowns;
  assert.ok(stasis > 4 && Math.abs(debt - 4) < 0.2 && Math.abs(collapse - 4) < 0.2, `${debt} ${stasis} ${collapse}`);
});

test('às escuras eles também veem menos', () => {
  const heard = (dark: boolean) => {
    const world = withRules({ dark }, { enemies: [{ at: vec(0, -(bestiary.warrior!.aggroRange * 0.85)) }] });
    run(world, 2);
    return world.enemies[0]!.engaged;
  };
  assert.deepEqual([heard(false), heard(true)], [true, false]);
});

test('no fundo da escada, o giz fresco conta os Rewinds de quem joga', () => {
  const said = (rewinds: number) => recounted(STORY['vii-conta']!, rewinds).lines.map(({ text }) => text).join(' ');
  assert.match(said(1234), /And 1,234 more/);
  assert.ok(!said(0).includes('{') && !/ 0 /.test(said(0)), 'quem não os tem contados não ouve zero');
});
