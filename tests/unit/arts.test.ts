import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type AbilitiesConfig, baseLucius, configFor, type GameConfig, gameConfig, type SkillId } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { ART_IDS, ARTS, type Arts, assign, branchOf, hurdle, learn, lessonsLeft, newArts, PRICE, recollect, reshape, restoredArts, shaped, unlearn } from '../../src/hero/arts.ts';
import { newHero, outfitOf } from '../../src/hero/hero.ts';
import { complete, newProgress, restored } from '../../src/progress.ts';
import { story } from '../../src/campaign/atlas.ts';
import { World } from '../../src/world/world.ts';
import { count, intent, run, windup } from './helpers.ts';

type Foe = { at: ReturnType<typeof vec>; type?: string; group?: number };

/** Uma arena redonda com Lucius a levar esta habilidade, feita desta maneira. */
function practice(id: SkillId, form: string | null, enemies: Foe[] = [], change: Partial<GameConfig> = {}): World {
  const arts: Arts = { ...newArts(), slots: [id, null, null], known: [id, ...(form ? [`${id}.${form}`] : [])], forms: form ? { [id]: form } : {} };
  const world = new World({
    ...gameConfig,
    abilities: shaped(gameConfig.abilities, arts),
    traits: { ...gameConfig.traits, crit: 0 },
    loadout: arts.slots,
    zone: {
      ...gameConfig.zone, playerStart: vec(), exit: { x: 18, z: 0, radius: 1 }, ground: [{ a: vec(), b: vec(), radius: 20 }], obstacles: [], chests: [], gather: [], skills: ['debt', 'stasis', 'collapse'],
      enemies: enemies.map(({ at, type = 'warrior', group = 1 }) => ({ type, group, at, patrol: [] })),
    },
    ...change,
    // Uma cópia: há testes que mexem nos números deles.
    enemies: structuredClone(change.enemies ?? gameConfig.enemies),
  });
  world.player.mana = 100;
  return world;
}
const cast = (world: World, at = vec(0, -5), seconds = 1 / 60) => run(world, seconds, intent({ skill: { id: world.player.slots[0]!, at }, aim: at }));
const lost = ({ enemies }: World) => enemies.map(({ config, health }) => config.maxHealth - health);
/** Sem se mexerem nem baterem, para as contas serem só da habilidade. */
const still = (world: World): World => {
  for (const enemy of world.enemies) Object.assign(enemy.config, { chaseSpeed: 0.0001, patrolSpeed: 0.0001, attacks: [] });
  return world;
};
const soft = (type = 'warrior') => ({ enemies: { ...gameConfig.enemies, [type]: { ...gameConfig.enemies[type]!, maxHealth: 5000 } } });

test('a segunda árvore tem quatro habilidades por classe, cada uma com duas variantes', () => {
  assert.equal(ART_IDS.length, 12);
  for (const cls of ['chronomancer', 'keeper', 'weaver'] as const) assert.equal(branchOf(cls).length, 4);
  for (const id of ART_IDS) {
    const { forms } = ARTS[id];
    assert.equal(Object.keys(forms).length, 2, id);
    const known = Object.keys((baseLucius.abilities as unknown as AbilitiesConfig)[id]);
    const optional: Record<string, string[]> = { hands: ['orbit'], stasis: ['breaks'], debt: ['call'] };
    // Um nome mal escrito não mudava nada, e ninguém dava por isso.
    for (const { set } of Object.values(forms)) for (const key of Object.keys(set)) assert.ok(known.includes(key) || optional[id]?.includes(key), `${id}: ${key}`);
  }
});

test('aprende-se por ordem, com lições, e as três da história não se compram', () => {
  const hero = { ...newHero(), level: 6 };
  assert.equal(lessonsLeft(hero), 3);
  assert.match(hurdle(hero, 'collapse')!, /remembered/);
  assert.match(hurdle(hero, 'hands')!, /Time Collapse/);
  recollect(hero, 'collapse');
  assert.equal(lessonsLeft(hero), 3, 'o que a história devolve não custa nada');
  assert.equal(hurdle(hero, 'hands'), null);
  assert.ok(learn(hero, 'hands'));
  assert.equal(lessonsLeft(hero), 3 - PRICE.art);
  assert.match(hurdle(hero, 'lance')!, /Needs 1 more lesson\./);
  assert.ok(learn(hero, 'hands.fan'));
  assert.equal(hero.arts.forms.hands, 'fan', 'a primeira variante fica logo escolhida');
  assert.ok(!learn(hero, 'hands.orbit'), 'já não há lições');
  assert.ok(!reshape(hero, 'hands', 'orbit'));
  assert.ok(reshape(hero, 'hands', null));
  unlearn(hero);
  assert.deepEqual([hero.arts.known, lessonsLeft(hero)], [['collapse'], 3]);
});

test('os três lugares trocam entre si, e só levam o que se sabe', () => {
  const hero = { ...newHero(), level: 20 };
  for (const id of ['debt', 'stasis', 'collapse'] as const) recollect(hero, id);
  learn(hero, 'room');
  assert.ok(!assign(hero, 0, 'parry'));
  assert.ok(assign(hero, 0, 'room'));
  assert.deepEqual(hero.arts.slots, ['room', 'stasis', 'collapse']);
  assign(hero, 2, 'room');
  assert.deepEqual(hero.arts.slots, ['collapse', 'stasis', 'room']);
  const world = new World(configFor({ ...gameConfig.zone, skills: ['stasis'] }, hero));
  assert.deepEqual([...world.player.skills], ['stasis', 'room'], 'as da história só depois de a história as devolver');
  world.player.recall('collapse');
  assert.deepEqual([...world.player.skills], ['collapse', 'stasis', 'room']);
});

test('uma gravação antiga recebe as lições dos guardiões que já venceu, e uma estragada não entra', () => {
  const bosses = story.filter(({ boss }) => boss);
  const { version: _, ...before } = newProgress();
  const saved = { ...before, story: 12, place: 'i-1', cleared: { [bosses[0]!.id]: 3, 'i-1': 2 } };
  delete (saved.hero as Partial<typeof saved.hero>).arts;
  assert.equal(restored(saved)!.hero.arts.lessons, 1);
  const odd = restoredArts({ known: ['hands', 'nada', 'lance.nada', 'hands.fan'], slots: ['hands', 'hands', 'parry'] as SkillId[], forms: { hands: 'fan', lance: 'prism' }, lessons: 4 }, 0);
  assert.deepEqual(odd, { known: ['hands', 'hands.fan'], slots: ['hands', null, 'collapse'], forms: { hands: 'fan' }, lessons: 4 });
});

test('de cada guardião aprende-se uma vez', () => {
  const progress = newProgress();
  const place = story.find(({ boss }) => boss)!;
  complete(progress, place);
  complete(progress, place);
  assert.equal(progress.hero.arts.lessons, 1);
});

test('as habilidades novas crescem com a arma e com a pressa', () => {
  const base = outfitOf(newHero(), baseLucius).abilities;
  const hero = newHero();
  hero.worn.weapon!.tier = 5;
  const grown = outfitOf(hero, baseLucius).abilities;
  for (const id of ['hands', 'lance', 'parry', 'autumn'] as const) assert.ok(grown[id].damage > base[id].damage, id);
  assert.equal(grown.quicken.haste, base.quicken.haste, 'o que não é dano fica como está');
});

test('Twelve Hands corta à ida e à volta, mesmo por trás de uma pedra', () => {
  const world = still(practice('hands', null, [{ at: vec(0, -4) }], soft()));
  cast(world, vec(0, -5));
  assert.equal(world.projectiles.length, 12);
  run(world, 0.3);
  const once = lost(world)[0]!;
  assert.ok(once >= world.player.abilities.hands.damage);
  run(world, 1.2);
  assert.equal(lost(world)[0], once * 2, 'e outra vez ao voltar');
  assert.equal(world.projectiles.length, 0, 'voltaram todos');
});

test('Narrow Hour vai toda para o mesmo lado, e Around the Clock fica à volta dele', () => {
  const fan = still(practice('hands', 'fan', [{ at: vec(0, -7) }, { at: vec(0, 5) }], soft()));
  cast(fan, vec(0, -8), 1.6);
  assert.ok(lost(fan)[0]! > 0 && lost(fan)[1] === 0);
  const orbit = still(practice('hands', 'orbit', [{ at: vec(0, -2.2) }, { at: vec(0, -6) }], soft()));
  cast(orbit, vec(0, -8), 3);
  assert.ok(lost(orbit)[0]! > orbit.player.abilities.hands.damage * 3 && lost(orbit)[1] === 0);
  for (const hand of orbit.projectiles) assert.ok(Math.abs(distance(hand.pos, orbit.player.pos) - 2.2) < 0.1);
  run(orbit, 5);
  assert.equal(orbit.projectiles.length, 0);
});

test('Long Second passa por todos os que estão em linha, depois de um instante', () => {
  const world = still(practice('lance', null, [{ at: vec(0, -3) }, { at: vec(0, -9) }, { at: vec(4, -4) }], soft()));
  cast(world, vec(0, -5), 0.2);
  assert.deepEqual(lost(world), [0, 0, 0]);
  run(world, 0.4);
  const { damage } = world.player.abilities.lance;
  assert.deepEqual(lost(world), [damage, damage, 0].map(Math.round));
});

test('Three Ways abre em leque, e Said Twice repete a linha onde ela estava', () => {
  const three = still(practice('lance', 'prism', [{ at: vec(0, -6) }, { at: vec(Math.sin(0.384) * 6, -Math.cos(0.384) * 6) }], soft()));
  cast(three, vec(0, -5), 0.6);
  assert.ok(lost(three).every((n) => n > 0));
  const twice = still(practice('lance', 'again', [{ at: vec(0, -6) }], soft()));
  cast(twice, vec(0, -5), 0.6);
  const once = lost(twice)[0]!;
  // Mesmo que ele já lá não esteja.
  Object.assign(twice.player.pos, vec(8, 8));
  run(twice, 1.2);
  assert.equal(lost(twice)[0], once + Math.round(twice.player.abilities.lance.damage * 0.7));
});

test('Quicken ataca mais depressa, e só enquanto dura', () => {
  const shots = (quick: boolean) => {
    const world = practice('quicken', null);
    if (quick) cast(world);
    run(world, 4, intent({ attack: true }));
    return world.stats.shots;
  };
  const [slow, fast] = [shots(false), shots(true)];
  assert.ok(fast / slow > 1.45, `${slow} contra ${fast}`);
});

test('Paid in Blood custa vida em vez de mana, e nunca o mata', () => {
  const world = still(practice('quicken', 'blood', [{ at: vec(0, -4) }], soft()));
  world.player.mana = 0;
  const { health } = world.player;
  cast(world);
  assert.ok(world.player.quickLeft > 0 && world.player.health < health);
  world.hurtEnemy(world.enemies[0]!, 100, vec(0, -1), 0);
  assert.equal(lost(world)[0], 125);
  Object.assign(world.player, { health: 1 });
  world.player.skillCooldowns.quicken = 0;
  cast(world);
  assert.ok(world.player.alive && world.player.health === 1);
});

test('com Don’t Stop, cada um que cai acrescenta tempo', () => {
  const world = still(practice('quicken', 'rolling', [{ at: vec(0, -4) }]));
  cast(world);
  const left = world.player.quickLeft;
  world.hurtEnemy(world.enemies[0]!, 1e5, vec(0, -1), 0);
  assert.ok(world.player.quickLeft > left + 1);
});

test('no Quiet Room as flechas não entram, os golpes doem menos de metade, e recupera-se', () => {
  const world = practice('room', null);
  world.player.health = 50;
  const twin = practice('room', null);
  cast(world);
  world.hurtPlayer(40);
  twin.hurtPlayer(40);
  const [inside, outside] = [50 - world.player.health, twin.player.config.maxHealth - twin.player.health];
  assert.ok(Math.abs(inside - outside * world.player.abilities.room.ease) <= 1.5, `${inside} contra ${outside}`);
  const { health } = world.player;
  run(world, 3);
  assert.ok(world.player.health > health + 5);
  assert.ok(world.fields[0]!.at.x === 0);

  const archer = practice('room', null, [{ at: vec(0, -8), type: 'archer' }]);
  cast(archer);
  const seen = count(archer, 'enemyStrike', 'playerHurt');
  run(archer, 5);
  assert.ok(seen.enemyStrike > 0 && seen.playerHurt === 0, 'o arqueiro bem tentou');
});

test('Open Door anda com ele, e Mirror Glass devolve as flechas', () => {
  const door = practice('room', 'walk');
  cast(door);
  run(door, 1, intent({ heading: vec(1, 0) }));
  door.step(1 / 60, intent());
  assert.ok(distance(door.fields[0]!.at, door.player.pos) < 0.3 && door.player.pos.x > 2);
  const glass = practice('room', 'mirror', [{ at: vec(0, -8), type: 'archer' }], soft('archer'));
  const seen = count(glass, 'arrowTurned', 'playerHurt');
  cast(glass, vec(0, -5), 5);
  assert.ok(seen.arrowTurned > 0 && seen.playerHurt === 0);
  assert.ok(lost(glass)[0]! >= 36, 'e acertam em quem as mandou');
});

test('Not Yet para um golpe, e quem está perto leva a resposta', () => {
  const world = practice('parry', null, [{ at: vec(0, -1.8) }, { at: vec(0, 9), group: 2 }], soft());
  windup(world, world.enemies[0]!, world.enemies[0]!.config.attacks[0]!.id, 0.4);
  const seen = count(world, 'parried', 'playerHurt');
  cast(world, vec(0, -5), 0.7);
  assert.deepEqual(seen, { parried: 1, playerHurt: 0 });
  assert.equal(lost(world)[0], Math.round(world.player.abilities.parry.damage));
  assert.equal(lost(world)[1], 0);
  assert.equal(world.player.guard, null);
  assert.equal(world.enemies[0]!.state, 'stunned');
  run(world, 0.6);
  assert.ok(world.hurtPlayer(10), 'o segundo já dói');
});

test('Not Yet acaba sozinho, And Again para três, e Come Here chama-os', () => {
  const late = practice('parry', null);
  cast(late, vec(0, -5), 1.5);
  assert.ok(late.hurtPlayer(10));
  const three = practice('parry', 'chain');
  cast(three);
  for (let i = 0; i < 3; i++) {
    assert.ok(!three.hurtPlayer(10));
    run(three, 0.5);
  }
  assert.ok(three.hurtPlayer(10));
  const near = still(practice('parry', 'dare', [{ at: vec(0, -4.4) }], soft()));
  cast(near, vec(0, -5), 0.6);
  assert.ok(distance(near.enemies[0]!.pos, near.player.pos) < 2);
});

test('Unhurt fecha as feridas dos últimos seis segundos, e só essas', () => {
  const fresh = practice('mend', null);
  fresh.player.hurt(30, fresh);
  run(fresh, 1);
  cast(fresh);
  assert.equal(fresh.player.health, fresh.player.config.maxHealth);
  const old = practice('mend', null);
  old.player.hurt(90, old);
  run(old, 7);
  // Entretanto recompôs-se sozinho: põe-se outra vez ferido, mas de há muito tempo.
  const before = (old.player.health = 40);
  cast(old);
  const { least } = old.player.abilities.mend;
  assert.ok(Math.abs(old.player.health - before - old.player.config.maxHealth * least) < 1, 'das antigas, só um bocado');
});

test('Take It Back passa a ferida aos outros, e Slow Stitches cura mais, mas devagar', () => {
  const share = still(practice('mend', 'share', [{ at: vec(0, -3) }], soft()));
  share.player.hurt(45, share);
  cast(share);
  assert.ok(share.player.health > 55 && share.player.health < 100);
  assert.ok(lost(share)[0]! > 80);
  const slow = practice('mend', 'stitch');
  slow.player.hurt(60, slow);
  cast(slow);
  assert.ok(slow.player.health < 45);
  run(slow, 5.2);
  assert.ok(slow.player.health > 99);
});

test('Another Me dispara por ele, e não gasta o lugar de quem ficou para trás num salto', () => {
  const world = still(practice('double', null, [{ at: vec(0, -8) }], soft()));
  cast(world, vec(0, -4), 3);
  assert.equal(world.relics.standIns.length, 1);
  assert.ok(lost(world)[0]! > 0);
  run(world, 4);
  assert.equal(world.relics.standIns.length, 0);
  const crowd = practice('double', 'crowd');
  cast(crowd, vec(0, -4));
  assert.equal(crowd.relics.standIns.length, 3);
});

test('The Wrong One chama os inimigos, e rebenta com eles à volta', () => {
  const world = practice('double', 'bait', [{ at: vec(5, -6) }, { at: vec(-5, -6) }], soft());
  const seen = count(world, 'playerHurt', 'doubleBurst');
  cast(world, vec(0, -7), 2.8);
  for (const enemy of world.enemies) assert.ok(distance(enemy.pos, vec(0, -7)) < 2.2, 'foram ter com o outro');
  run(world, 1.2);
  assert.deepEqual(seen, { playerHurt: 0, doubleBurst: 1 });
  assert.ok(lost(world).every((n) => n >= world.player.abilities.double.damage));
});

test('Tangle: o que dói a um dói aos outros, e a mais ninguém', () => {
  const world = still(practice('tangle', null, [{ at: vec(0, -4) }, { at: vec(1.5, -5) }, { at: vec(9, 9), group: 2 }], soft()));
  cast(world, vec(0, -5));
  world.hurtEnemy(world.enemies[0]!, 100, vec(0, -1), 0);
  assert.deepEqual(lost(world), [100, 35, 0]);
  run(world, 7.1);
  world.hurtEnemy(world.enemies[0]!, 100, vec(0, -1), 0);
  assert.deepEqual(lost(world), [200, 35, 0], 'o fio acabou');
});

test('Tight Knot junta-os, e com Loose End quem cai leva os outros um bocado', () => {
  const tight = still(practice('tangle', 'knot', [{ at: vec(-3, -5) }, { at: vec(3, -5) }], soft()));
  cast(tight, vec(0, -5), 0.6);
  assert.ok(distance(tight.enemies[0]!.pos, tight.enemies[1]!.pos) < 1.8);
  const loose = still(practice('tangle', 'loose', [{ at: vec(0, -4) }, { at: vec(1.5, -5) }]));
  const [one, other] = loose.enemies as [(typeof loose.enemies)[0], (typeof loose.enemies)[0]];
  cast(loose, vec(0, -5));
  loose.hurtEnemy(one, 1e6, vec(0, -1), 0);
  assert.ok(!other.alive || other.config.maxHealth - other.health >= one.config.maxHealth * 0.2);
});

test('no Autumn anda-se devagar e perde-se vida; um guardião sente menos', () => {
  const world = practice('autumn', null, [{ at: vec(0, -6) }], soft());
  cast(world, vec(0, -6), 2);
  assert.ok(lost(world)[0]! >= world.player.abilities.autumn.damage * 3);
  assert.equal(world.paceAt(vec(0, -6)), 0.6);
  assert.equal(world.paceAt(vec(0, -6), true), 0.85);
  assert.equal(world.paceAt(vec(8, 8)), 1);
  run(world, 5);
  assert.equal(world.paceAt(vec(0, -6)), 1);
});

test('Falling Leaves vai atrás de alguém, e Harvest cresce com quem cai lá dentro', () => {
  const leaves = still(practice('autumn', 'drift', [{ at: vec(6, -6) }], soft()));
  leaves.alertGroup(1);
  cast(leaves, vec(0, -6), 3);
  assert.ok(distance(leaves.fields[0]!.at, leaves.enemies[0]!.pos) < 0.5);
  const harvest = still(practice('autumn', 'harvest', [{ at: vec(0, -6) }]));
  cast(harvest, vec(0, -6));
  const { radius, duration } = harvest.fields[0]!;
  harvest.hurtEnemy(harvest.enemies[0]!, 1e6, vec(0, -1), 0);
  assert.ok(harvest.fields[0]!.radius > radius && harvest.fields[0]!.duration > duration);
});

test('com On Demand, usar outra vez cobra logo a todos', () => {
  const world = still(practice('debt', 'call', [{ at: vec(0, -5) }], soft()));
  cast(world, vec(0, -5));
  world.hurtEnemy(world.enemies[0]!, 200, vec(0, -1), 0);
  run(world, 1);
  const before = lost(world)[0]!;
  const seen = count(world, 'debtDue', 'debtsCalled');
  assert.ok(world.player.skillCooldowns.debt > 0);
  cast(world, vec(0, -5), 0.1);
  assert.deepEqual(seen, { debtDue: 1, debtsCalled: 1 });
  assert.ok(lost(world)[0]! > before);
});

test('Thin Glass parte-se com eles dentro, e White Night não espera', () => {
  const glass = still(practice('stasis', 'thin', [{ at: vec(0, -5) }], soft()));
  cast(glass, vec(0, -5), 2.4);
  assert.equal(lost(glass)[0], Math.round(glass.player.abilities.stasis.breaks!));
  const white = still(practice('collapse', 'white', [{ at: vec(0, -5) }], soft()));
  cast(white, vec(0, -5), 0.15);
  assert.ok(lost(white)[0]! >= 92);
});

test('de mão dada, as novas também ficam mais fortes', () => {
  const calm = practice('lance', null, [], { hand: 'cold' });
  const { damage, cooldown } = calm.player.abilities.lance;
  calm.player.cold.charge = 1;
  run(calm, 0.1, intent({ grasp: true }));
  assert.ok(calm.player.abilities.lance.damage > damage && calm.player.abilities.lance.cooldown < cooldown);
});
