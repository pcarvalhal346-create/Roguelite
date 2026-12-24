import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configFor, gameConfig } from '../../src/config/index.ts';
import { distance, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { newHero } from '../../src/hero/hero.ts';
import { type Find, Journey } from '../../src/hero/journey.ts';
import { World } from '../../src/world/world.ts';
import { arena, count, intent, run, windup } from './helpers.ts';

const perks = (...names: string[]) => ({ perks: new Set(names) });
const still = { maxHealth: 1e6 };
/** Uma arena em que os inimigos aguentam tudo. */
const sturdy = (options: Parameters<typeof arena>[0]) => {
  const world = arena(options);
  for (const enemy of world.enemies) enemy.health = still.maxHealth;
  return world;
};

test('um golpe crítico tira mais, e só acontece com sorte', () => {
  const sure = sturdy({ enemies: [{ at: vec(0, -4) }], traits: { crit: 1, critPower: 2 } });
  const [enemy] = sure.enemies;
  const seen: boolean[] = [];
  sure.events.on('enemyHurt', ({ critical }) => seen.push(critical));
  sure.hurtEnemy(enemy!, 10, vec(0, 1), 0);
  assert.deepEqual([still.maxHealth - enemy!.health, seen], [20, [true]]);
});

test('a armadura abate o dano sem nunca o anular', () => {
  const world = arena({ traits: { armor: 100 } });
  world.hurtPlayer(20);
  assert.equal(world.player.health, world.player.config.maxHealth - 10);
  const iron = arena({ traits: { armor: 1e9 } });
  iron.hurtPlayer(20);
  assert.equal(iron.player.health, iron.player.config.maxHealth - 1);
});

test('Splinter: um crítico parte o estilhaço em dois, e esses já não se partem', () => {
  const world = sturdy({ enemies: [{ at: vec(0, -4) }], traits: { crit: 1, ...perks('splinter') } });
  world.spawnBolt(vec(0, -2), vec(0, -1));
  let most = 0;
  for (let i = 0; i < 40; i++) {
    run(world, 1 / 60);
    most = Math.max(most, world.projectiles.length);
  }
  assert.equal(most, 2);
});

test('Overflow: com a mana cheia os estilhaços batem mais', () => {
  const world = arena({ traits: perks('overflow') });
  world.spawnBolt(vec(), vec(0, -1));
  world.player.mana = 10;
  world.spawnBolt(vec(), vec(0, -1));
  const [full, spent] = world.projectiles.map((p) => p.config.damage);
  assert.ok(Math.abs(full! / spent! - 1.3) < 1e-9);
});

test('atravessar: o estilhaço acerta em dois inimigos em fila, uma vez em cada', () => {
  const world = sturdy({ enemies: [{ at: vec(0, -4) }, { at: vec(0, -7) }] });
  world.player.abilities = { ...world.player.abilities, temporalBolt: { ...world.player.bolt, pierce: 1 } };
  const hits: number[] = [];
  world.events.on('enemyHurt', ({ enemy }) => hits.push(enemy.id));
  world.spawnBolt(vec(0, -1), vec(0, -1));
  run(world, 0.6);
  assert.deepEqual(hits, [0, 1]);
});

test('um leque lança três estilhaços de uma vez, e conta como um disparo', () => {
  const world = arena();
  world.player.abilities = { ...world.player.abilities, temporalBolt: { ...world.player.bolt, count: 3, spread: 30 } };
  world.spawnBolt(vec(), vec(0, -1));
  assert.equal(world.projectiles.length, 3);
  assert.equal(world.stats.shots, 1);
  assert.ok(Math.abs(world.projectiles[0]!.dir.x + world.projectiles[2]!.dir.x) < 1e-9, 'aberto para os dois lados');
  assert.ok(world.projectiles[1]!.dir.z < -0.999);
});

test('Blood Clock: derrotar alguém adianta as recargas, e a vida por morte cura', () => {
  const world = arena({ enemies: [{ at: vec(0, -4) }], traits: { ...perks('bloodclock'), leech: 0.1 } });
  const { player } = world;
  player.rewindCooldown = 5;
  player.health = 50;
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(0, 1), 0);
  assert.equal(player.rewindCooldown, 4);
  assert.equal(player.health, 60);
});

test('The Second Voice: o holograma repete os disparos, três segundos depois e de onde estava', () => {
  const world = arena({ traits: perks('echoShots') });
  run(world, 0.4, intent({ attack: true, aim: vec(0, -10) }));
  const fired = world.stats.shots;
  assert.equal(fired, 1);
  run(world, 2, intent({ heading: vec(1, 0) }));
  assert.equal(world.projectiles.length, 0, 'o primeiro já acabou');
  let echoed = 0;
  let from = Infinity;
  for (let i = 0; i < 90; i++) {
    run(world, 1 / 60, intent({ heading: vec(1, 0) }));
    if (world.projectiles.length > 0 && echoed === 0) {
      echoed = world.projectiles.length;
      from = Math.abs(world.projectiles[0]!.pos.x);
    }
  }
  assert.equal(echoed, 1);
  assert.ok(from < 1.2, `saiu do sítio antigo (${from})`);
  assert.ok(world.player.pos.x > 8, 'e Lucius já lá não está');
  assert.equal(world.stats.shots, 1, 'não conta para a pontaria');
});

test('Shelter: depois de um Rewind o dano é menor, durante três segundos', () => {
  const world = arena({ traits: perks('shelter') });
  run(world, 1);
  run(world, 1, intent({ rewind: true }));
  world.hurtPlayer(20);
  assert.equal(world.player.health, world.player.config.maxHealth - 12);
  run(world, 3);
  const before = world.player.health;
  world.hurtPlayer(20);
  assert.equal(world.player.health, before - 20);
});

test('Afterglow e Flicker: a esquiva perfeita cura e devolve o Time Shift', () => {
  const world = arena({ enemies: [{ at: vec(0, -2) }], traits: perks('afterglow', 'flicker') });
  const { player } = world;
  player.skills.add('shift');
  player.skillCooldowns.shift = 6;
  player.health = 40;
  windup(world, world.enemies[0]!, 'slash', 0.1);
  run(world, 1 / 60, intent({ dodge: true, dodgeDir: vec(0, 1) }));
  assert.ok(world.slowLeft > 0, 'foi perfeita');
  assert.equal(player.skillCooldowns.shift, 0);
  assert.equal(player.health, 46);
});

test('Hold the Line: com Stasis no chão, os golpes tiram menos', () => {
  const world = arena({ traits: perks('holdTheLine') });
  world.player.skills.add('stasis');
  run(world, 1 / 60, intent({ skill: { id: 'stasis', at: vec(0, -5) } }));
  world.hurtPlayer(20);
  assert.equal(world.player.health, world.player.config.maxHealth - 15);
});

test('The Last Second: o golpe que o matava manda-o para trás, se o Rewind estiver pronto', () => {
  const world = arena({ traits: perks('lastSecond') });
  const { player } = world;
  run(world, 2);
  player.mana = 0;
  const deaths = count(world, 'playerDied', 'playerRewound');
  world.hurtPlayer(1000);
  assert.ok(player.alive && player.rewinding);
  run(world, 1);
  assert.deepEqual(deaths, { playerDied: 0, playerRewound: 1 });
  world.hurtPlayer(1000);
  assert.ok(!player.alive, 'só há uma última oportunidade de cada vez');
});

test('Shatterpoint: quem está em Stasis leva mais', () => {
  const world = sturdy({ enemies: [{ at: vec(0, -5) }], traits: perks('shatterpoint') });
  const [enemy] = world.enemies;
  world.player.skills.add('stasis');
  run(world, 1 / 60, intent({ skill: { id: 'stasis', at: vec(0, -5) } }));
  const before = enemy!.health;
  world.hurtEnemy(enemy!, 100, vec(0, 1), 0);
  assert.equal(before - enemy!.health, 135);
});

test('Twice Over: dois Time Shift seguidos antes de recarregar', () => {
  const world = arena({ traits: perks('doubleShift') });
  const { player } = world;
  player.skills.add('shift');
  const jumps = count(world, 'skillUsed');
  for (let i = 0; i < 3; i++) {
    player.mana = 100;
    run(world, 0.4, intent({ skill: { id: 'shift', at: vec(player.pos.x + 3, 0) } }));
  }
  assert.equal(jumps.skillUsed, 2);
  assert.ok(player.skillCooldowns.shift > 5);
});

test('Undertow: o Time Collapse deixa Stasis para trás', () => {
  const world = arena({ traits: perks('undertow') });
  world.player.skills.add('collapse');
  run(world, 0.9, intent({ skill: { id: 'collapse', at: vec(0, -5) } }));
  assert.deepEqual(world.fields.map(({ kind }) => kind), ['stasis']);
  assert.equal(world.paceAt(vec(0, -5)), 0);
  run(world, 1.6);
  assert.equal(world.fields.length, 0);
});

test('mudar de equipamento a meio mantém a proporção da vida', () => {
  const world = arena();
  world.player.health = 50;
  const { player, abilities, traits } = gameConfig;
  world.player.retune({ player: { ...player, maxHealth: 300 }, abilities, traits });
  assert.equal(world.player.health, 150);
});

test('recolher: só parado e com calma, e afastar-se desfaz o que estava a meio', () => {
  const world = arena({ zone: { gather: [{ at: vec(1, 0), kind: 'metal' }] } });
  const seen = count(world, 'gatherStarted', 'gathered');
  run(world, 0.5);
  assert.ok(world.nodes[0]!.progress > 0.4);
  run(world, 1, intent({ heading: vec(-1, 0) }));
  assert.equal(world.nodes[0]!.progress, 0);
  Object.assign(world.player.pos, vec(0, 0));
  run(world, 1.5);
  assert.deepEqual(seen, { gatherStarted: 2, gathered: 1 });
});

test('uma arca só abre depois de cair quem a guarda', () => {
  const world = arena({ enemies: [{ at: vec(0, -14), group: 4 }], start: vec(0, 0), zone: { chests: [{ at: vec(1, 0), after: 4, worth: 0 }] } });
  const seen = count(world, 'chestOpened');
  run(world, 0.2);
  assert.equal(seen.chestOpened, 0);
  world.hurtEnemy(world.enemies[0]!, 1e6, vec(0, 1), 0);
  run(world, 0.2);
  assert.equal(seen.chestOpened, 1);
  assert.equal(world.chests.length, 0);
});

test('os de elite são maiores e aguentam mais; o nível da zona endurece todos', () => {
  const base = gameConfig.enemies.warrior!;
  const spawn = { type: 'warrior', group: 1, at: vec(0, -6), patrol: [] };
  const config = configFor({ ...gameConfig.zone, level: 11, enemies: [spawn, { ...spawn, at: vec(0, -9), elite: true }] });
  const [plain, elder] = new World(config).enemies;
  assert.ok(plain!.config.maxHealth > base.maxHealth * 1.8);
  assert.ok(elder!.config.maxHealth > plain!.config.maxHealth * 2 && elder!.config.radius > base.radius);
  assert.match(elder!.config.name, /^Elder /);
  assert.equal(base.maxHealth, 96, 'os números de origem não mudam');
});

test('uma viagem dá experiência, saque e níveis, e a mala não perde nada', () => {
  const zone = { ...gameConfig.zone, level: 6 };
  const hero = newHero();
  const journey = new Journey(hero, createRandom(2));
  const finds: Find[] = [];
  let levels = 0;
  journey.onFind = (find) => finds.push(find);
  journey.onLevel = (n) => (levels += n);
  for (let i = 0; i < 12; i++) {
    const world = new World(configFor(zone, hero));
    journey.attach(world);
    for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e6, vec(0, 1), 0);
  }
  assert.ok(levels >= 3 && hero.level === 1 + levels, `subiu ${levels}`);
  const items = finds.flatMap((find) => find.items);
  assert.ok(items.length > 0 && items.every(({ tier }) => tier === 2), 'o saque é do tier da zona');
  assert.equal(new Set(items.map(({ id }) => id)).size, items.length);
  assert.equal(hero.bag.length, Math.min(40, items.length));
  assert.ok(hero.dust > 0 && Object.keys(hero.stock).length === 3);
  assert.ok(finds.every(({ at }) => distance(at, vec()) < 100));
});
