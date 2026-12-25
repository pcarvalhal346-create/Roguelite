import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configFor } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import items from '../../src/data/items.json' with { type: 'json' };
import data from '../../src/data/relics.json' with { type: 'json' };
import { better, newHero, perksOf, modsFor, plainlyBetter, scrap, stow, type Hero, equip } from '../../src/hero/hero.ts';
import { ALL_LEGENDS, type Family, FAMILIES, type Item, legendOf, legendsFor, makeItem, nameOf, perkOf, SETS, SLOTS } from '../../src/hero/items.ts';
import { type Find, Journey } from '../../src/hero/journey.ts';
import { PERKS } from '../../src/hero/stats.ts';
import type { World } from '../../src/world/world.ts';
import { arena, count, intent, run } from './helpers.ts';

type Options = NonNullable<Parameters<typeof arena>[0]>;
const HUGE = 1e6;
/** Uma arena com estas regras vestidas, e inimigos que aguentam tudo. */
function wearing(perks: string[], { traits, ...options }: Options = {}): World {
  const world = arena({ ...options, traits: { ...traits, perks: new Set(perks) } });
  for (const enemy of world.enemies) enemy.health = HUGE;
  return world;
}
const hit = (world: World, i = 0, amount = 100) => world.hurtEnemy(world.enemies[i]!, amount, vec(0, -1), 0);
const lost = (world: World, i = 0) => HUGE - world.enemies[i]!.health;
/** Longe o bastante para ninguém bater em ninguém enquanto se conta. */
const AWAY = vec(0, -15);
const bolt = (world: World) => world.player.bolt.projectile.damage;

test('Verdigris: rói o que falta aos poucos, soma-se, passa por baixo do vidro e não deixa sarar', () => {
  const world = wearing(['verdigris'], { enemies: [{ at: AWAY }] });
  const seen = count(world, 'enemySeeped', 'enemyHurt');
  hit(world);
  hit(world);
  assert.equal(lost(world), 200);
  run(world, data.verdigris.seconds + 0.5);
  assert.ok(Math.abs(lost(world) - 200 - 200 * data.verdigris.share) < 6, `tirou ${lost(world) - 200}`);
  assert.ok(seen.enemySeeped >= 4 && seen.enemyHurt === 2);
  assert.equal(world.enemies[0]!.rust, null);
  const glass = arena({ traits: { perks: new Set(['verdigris']) }, zone: { enemies: [{ type: 'warrior', group: 1, at: AWAY, patrol: [], elite: true, gifts: ['warded', 'mending'] }] } });
  run(glass, 0.1);
  const [guard] = glass.enemies;
  glass.hurtEnemy(guard!, 30, vec(0, -1), 0);
  const ward = guard!.ward;
  run(glass, data.verdigris.seconds + 0.5);
  assert.equal(guard!.ward, ward, 'o vidro ficou como estava');
  assert.ok(guard!.health < guard!.config.maxHealth);
});

test('Patina: quem cai deixa verdete em quem está perto', () => {
  const world = wearing(['patina'], { enemies: [{ at: AWAY }, { at: vec(2, -15) }, { at: vec(12, 0), group: 2 }] });
  world.hurtEnemy(world.enemies[0]!, HUGE * 2, vec(0, -1), 0);
  const [, near, far] = world.enemies;
  assert.ok(Math.abs(near!.rust!.owed - near!.config.maxHealth * data.patina.share) < 1e-9);
  assert.equal(far!.rust, null);
});

test('Sip e Toll: a lâmina cura, e o golpe final apanha quem ficou de fora do arco', () => {
  const world = wearing(['sip', 'toll'], { enemies: [{ at: vec(0, -1.6) }, { at: vec(0, 4) }] });
  const { player } = world;
  player.health = 50;
  world.cut(vec(0, -1), false);
  const heal = player.config.maxHealth * data.sip.heal;
  assert.ok(Math.abs(player.health - 50 - heal) < 1e-9);
  assert.equal(lost(world, 1), 0);
  world.cut(vec(0, -1), true);
  assert.equal(lost(world, 1), Math.round(bolt(world) * data.toll.share));
});

test('Compass: o estilhaço dobra para quem está à frente, e não para quem está atrás', () => {
  const fire = (perks: string[], at: ReturnType<typeof vec>) => {
    const world = wearing(perks, { enemies: [{ at }] });
    world.spawnBolt(vec(), vec(0, -1));
    run(world, 1);
    return lost(world) > 0;
  };
  assert.deepEqual([fire([], vec(2.6, -6)), fire(['compass'], vec(2.6, -6)), fire(['compass'], vec(0, 5))], [false, true, false]);
});

test('Late Hour: com pouca vida as recargas correm, e só então', () => {
  const left = (share: number) => {
    const world = wearing(['lateHour']);
    world.player.health = world.player.config.maxHealth * share;
    world.player.rewindCooldown = 10;
    // Acabou de levar: não está a recuperar vida.
    world.player.sinceHurt = 0;
    run(world, 1);
    return world.player.rewindCooldown;
  };
  assert.ok(Math.abs(left(0.9) - 9) < 1e-6 && Math.abs(left(0.3) - (10 - data.lateHour.haste)) < 1e-6);
});

test('Certainty e Nerve: o golpe a seguir ao salto é crítico, e a esquiva perfeita dá força', () => {
  const world = wearing(['certainty', 'nerve'], { enemies: [{ at: AWAY }], traits: { critPower: 2 } });
  assert.equal(hit(world), false);
  run(world, 0.05, intent({ dodge: true, dodgeDir: vec(0, 1) }));
  assert.deepEqual([hit(world), hit(world)], [true, false], 'só o primeiro');
  const before = lost(world);
  world.relics.perfect();
  hit(world);
  assert.equal(lost(world) - before, Math.round(100 * data.nerve.force));
});

test('Answer: quem lhe toca leva de volta, e a armadura faz a resposta maior', () => {
  const answer = (armor: number) => {
    const world = wearing(['answer'], { enemies: [{ at: vec(0, -2) }, { at: AWAY }], traits: { armor } });
    world.hurtPlayer(10);
    return [lost(world) / bolt(world), lost(world, 1)];
  };
  assert.deepEqual(answer(0), [1, 0]);
  assert.deepEqual(answer(data.answer.armor), [2, 0]);
});

test('Deep Glass: metade do golpe sai da mana, e sem mana sai tudo da vida', () => {
  const world = wearing(['deepGlass']);
  const { player } = world;
  world.hurtPlayer(20);
  assert.equal(player.config.maxHealth - player.health, 10);
  assert.ok(Math.abs(player.config.maxMana - player.mana - (10 / player.config.maxHealth) * player.config.maxMana) < 1e-6);
  run(world, 2);
  player.mana = 0;
  const { health } = player;
  world.hurtPlayer(20);
  assert.equal(Math.round(health - player.health), 20);
});

test('Tenth Second: um golpe em cada dez segundos não acontece', () => {
  const world = wearing(['tenthSecond']);
  const { player, events } = world;
  let ready = 0;
  events.on('guardReady', () => ready++);
  assert.equal(world.hurtPlayer(30), false);
  assert.equal(player.health, player.config.maxHealth);
  run(world, 1);
  assert.equal(world.hurtPlayer(30), true);
  run(world, data.tenthSecond.every);
  assert.equal(ready, 1);
  assert.equal(world.hurtPlayer(30), false);
});

test('Stand-in: fica alguém onde Lucius estava, dispara, e vai-se embora', () => {
  const world = wearing(['standIn'], { enemies: [{ at: vec(0, -7) }] });
  run(world, 0.05, intent({ dodge: true, dodgeDir: vec(0, 1) }));
  assert.equal(world.relics.standIns.length, 1);
  assert.ok(distance(world.relics.standIns[0]!.at, vec()) < 0.2);
  run(world, 1.6);
  assert.ok(lost(world) > 0);
  run(world, data.standIn.seconds);
  assert.equal(world.relics.standIns.length, 0);
});

test('Guillotine: um crítico leva quem está no fim, mas nunca um guardião', () => {
  const world = arena({ enemies: [{ at: AWAY }, { at: vec(5, -15), type: 'guardian' }], traits: { crit: 1, critPower: 1, perks: new Set(['guillotine']) } });
  const seen = count(world, 'enemyCutShort', 'enemyDied');
  for (const enemy of world.enemies) enemy.health = enemy.config.maxHealth * (data.guillotine.below - 0.01);
  world.enemies[1]!.phase = 2;
  hit(world, 0, 1);
  hit(world, 1, 1);
  assert.deepEqual(seen, { enemyCutShort: 1, enemyDied: 1 });
});

test('Compound: a dívida que leva alguém passa para o vizinho', () => {
  const world = wearing(['compound'], { enemies: [{ at: AWAY }, { at: vec(3, -15) }] });
  const [first, second] = world.enemies;
  first!.health = 80;
  world.lend(first!);
  hit(world, 0, 60);
  run(world, world.player.abilities.debt.term + 0.05);
  assert.equal(first!.alive, false);
  assert.ok(second!.debt && second!.debt.owed > 0);
});

test('Aftershock: o Time Collapse rebenta duas vezes, e só duas', () => {
  const world = wearing(['aftershock', 'undertow'], { enemies: [{ at: vec(0, -6) }], zone: { skills: ['collapse'] } });
  const seen = count(world, 'collapseBurst', 'collapseAgain');
  run(world, 4, intent({ skill: { id: 'collapse', at: vec(0, -6) }, aim: vec(0, -6) }));
  assert.deepEqual(seen, { collapseBurst: 2, collapseAgain: 1 });
});

test('Entourage: a Stasis nasce em Lucius e anda com ele', () => {
  const world = wearing(['entourage'], { zone: { skills: ['stasis'] } });
  run(world, 0.5, intent({ skill: { id: 'stasis', at: vec(0, -6) }, heading: vec(1, 0) }));
  assert.ok(world.player.pos.x > 0.5);
  assert.ok(distance(world.fields[0]!.at, world.player.pos) < 0.2);
});

test('Marginalia: três golpes com tinta depois de uma habilidade', () => {
  const world = wearing(['marginalia'], { enemies: [{ at: vec(0, -1.6) }], zone: { skills: ['stasis'] } });
  world.relics.cast();
  const blows = Array.from({ length: 4 }, () => {
    const before = lost(world);
    world.relics.draw();
    world.cut(vec(0, -1));
    world.relics.sheathe();
    return lost(world) - before;
  });
  const plain = blows[3]!;
  assert.ok(blows.slice(0, 3).every((blow) => Math.abs(blow - plain * data.marginalia.force) <= 1), String(blows));
});

test('Hourglass e Follow Through: a elite deixa uma bênção, o crítico devolve o salto', () => {
  const world = arena({ traits: { crit: 1, perks: new Set(['hourglass', 'followThrough']) }, zone: { enemies: [{ type: 'warrior', group: 1, at: AWAY, patrol: [], elite: true, gifts: [] }] } });
  world.player.dodgeCooldown = 1;
  world.hurtEnemy(world.enemies[0]!, 1e9, vec(0, -1), 0);
  assert.equal(world.player.dodgeCooldown, 1 - data.followThrough.seconds);
  assert.equal(world.boon?.left, data.hourglass.seconds);
});

const outfit = (hero: Hero, family: Family, pieces: number, rarity = 1) => {
  for (const slot of SLOTS.filter((slot) => slot !== 'weapon').slice(0, pieces)) hero.worn[slot] = makeItem({ id: hero.nextId++, tier: 3, rarity, slot, kind: family }, createRandom(3));
};

test('um conjunto dá mais a cada degrau, e uma lendária também conta para a família dela', () => {
  for (const family of FAMILIES) {
    const [first, second, last] = SETS[family];
    const at = (pieces: number) => {
      const hero = newHero();
      outfit(hero, family, pieces);
      return { mods: modsFor(hero), perks: perksOf(hero) };
    };
    const [stat, value] = Object.entries(first!.mods!)[0] as ['skills', number];
    const without = Object.values(at(1).mods).length;
    assert.ok(without >= 0 && (at(first!.pieces).mods[stat] ?? 0) >= value);
    assert.ok(Object.keys(second!.mods!).every((key) => key in at(second!.pieces).mods));
    assert.deepEqual([at(last!.pieces - 1).perks, at(last!.pieces).perks], [[], [last!.perk]]);
  }
  const hero = newHero();
  outfit(hero, 'sentinel', 4, 4);
  assert.ok(perksOf(hero).includes('tenthSecond') && perksOf(hero).length === 5);
});

test('cada lendária tem um nome, um texto e uma regra só dela', () => {
  assert.equal(ALL_LEGENDS.length, 25);
  assert.equal(new Set(ALL_LEGENDS.map(({ name }) => name)).size, ALL_LEGENDS.length);
  assert.equal(new Set(ALL_LEGENDS.map(({ perk }) => perk)).size, ALL_LEGENDS.length);
  for (const { perk, flavor } of ALL_LEGENDS) assert.ok(PERKS[perk] && flavor.length > 10, perk);
  for (const steps of Object.values(items.sets)) assert.ok(steps.every((step) => !('perk' in step) || step.perk! in PERKS));
});

test('uma lendária sabe qual é; as antigas continuam a ser o que eram; as do fundo não caem cá em cima', () => {
  const random = createRandom(11);
  const drawn = Array.from({ length: 400 }, () => makeItem({ id: 1, tier: 5, rarity: 4 }, random));
  assert.ok(drawn.every((item) => item.legend === perkOf(item) && !legendOf(item)!.deep));
  assert.ok(new Set(drawn.map(nameOf)).size >= 20);
  assert.ok(Array.from({ length: 200 }, () => makeItem({ id: 1, tier: 8, rarity: 4, slot: 'ring', deep: true }, random)).some((item) => nameOf(item) === 'Stay Close'));
  const { legend: _, ...old } = makeItem({ id: 1, tier: 5, rarity: 4, slot: 'ring' }, random);
  assert.equal(nameOf(old as Item), 'Four');
  assert.ok(legendsFor('weapon', 'pendulum').every(({ form }) => form === 'pendulum'));
});

test('o que é pior e comum desfaz-se ao apanhar; o resto vai para a mala', () => {
  const world = arena({ zone: { level: 1 } });
  const hero = newHero();
  const ring = (rarity: number) => makeItem({ id: hero.nextId++, tier: 1, rarity, slot: 'ring', kind: 'scholar' }, createRandom(5));
  assert.equal(scrap(hero, ring(0)), false, 'sem anel, qualquer um serve');
  const mine = ring(1);
  stow(hero, mine);
  equip(hero, mine.id);
  const finds: Find[] = [];
  const journey = new Journey(hero, () => 0.5);
  journey.onFind = (find) => finds.push(find);
  journey.attach(world);
  world.events.emit('dropTaken', { drop: { item: ring(0), at: vec(), age: 1 } as never });
  assert.deepEqual([hero.bag.length, hero.dust > 0, finds[0]!.items.length, finds[0]!.gain.dust], [0, true, 0, hero.dust]);
  world.events.emit('dropTaken', { drop: { item: ring(1), at: vec(), age: 1 } as never });
  assert.equal(hero.bag.length, 1);
  hero.sift = 0;
  assert.equal(scrap(hero, ring(0)), false);
});

test('com meio conjunto vestido, o que cai puxa para o resto', () => {
  const hero = newHero();
  outfit(hero, 'wanderer', 5);
  hero.sift = 0;
  const world = arena({ zone: { level: 11 } });
  const journey = new Journey(hero, createRandom(8));
  journey.attach(world);
  for (let i = 0; i < 60; i++) world.events.emit('chestOpened', { chest: { at: vec(), after: 0, worth: 2 } });
  const pieces = world.drops.map(({ item }) => item).filter(({ slot }) => slot !== 'weapon');
  const share = pieces.filter(({ kind }) => kind === 'wanderer').length / pieces.length;
  assert.ok(share > 0.48 && share < 0.75, String(share));
  assert.ok(configFor(world.zone, hero));
});

test('vestir logo ao apanhar: só se oferece o que é melhor sem ter de pensar', () => {
  const hero = newHero();
  let id = 500;
  const piece = (slot: Item['slot'], kind: Item['kind'], rarity: number, more: Partial<Item> = {}): Item => ({ id: id++, slot, kind, tier: 1, rarity, plus: 0, affixes: [], ...more });
  assert.equal(plainlyBetter(hero, piece('ring', 'scholar', 0)), true, 'num lugar vazio, qualquer uma serve');
  hero.worn.ring = piece('ring', 'scholar', 1);
  assert.equal(plainlyBetter(hero, piece('ring', 'scholar', 0)), false);
  assert.equal(plainlyBetter(hero, piece('ring', 'wanderer', 2)), true);
  assert.equal(plainlyBetter(hero, piece('ring', 'wanderer', 3, { crack: { stat: 'health', roll: 0.5 } as never })), false, 'uma rachada tem um preço, e lê-se antes');
  // Duas do mesmo conjunto já valem alguma coisa: trocar uma desfazia-o.
  hero.worn.coat = piece('coat', 'scholar', 1);
  const stranger = piece('ring', 'wanderer', 2);
  assert.equal(better(hero, stranger), true);
  assert.equal(plainlyBetter(hero, stranger), false);
  assert.equal(plainlyBetter(hero, piece('ring', 'scholar', 2)), true);
  hero.worn.hood = piece('hood', 'sentinel', 4);
  assert.equal(plainlyBetter(hero, piece('hood', 'sentinel', 3, { tier: 4 })), false, 'uma lendária não se larga a correr');
});
