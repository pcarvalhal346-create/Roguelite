import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baseLucius, gameConfig } from '../../src/config/index.ts';
import { createRandom } from '../../src/core/random.ts';
import weave from '../../src/data/weave.json' with { type: 'json' };
import {
  affords, BAG_SIZE, canTake, craft, earn, equip, freshness, gainXp, type Hero, itemOf, MAX_LEVEL, modsFor, newHero, outfitOf, pointsLeft, reforge, salvage, take, threatAt, tierAt, unequip,
  unweave, upgrade, xpFor, xpToNext,
} from '../../src/hero/hero.ts';
import { craftCost, FAMILIES, FORMS, makeItem, modsOf, nameOf, powerOf, RARITIES, ratingOf, rollRarity, SLOTS, TOP_TIER } from '../../src/hero/items.ts';
import { Journey } from '../../src/hero/journey.ts';
import { PERKS, STATS } from '../../src/hero/stats.ts';
import { classOf, LINKS, NODES, priceOf, reachable } from '../../src/hero/weave.ts';
import { World } from '../../src/world/world.ts';

const rich = (): Hero => {
  const hero = newHero();
  hero.tier = TOP_TIER;
  for (let tier = 1; tier <= TOP_TIER; tier++) earn(hero, { metal: 500, cloth: 500, glass: 500, dust: 5000 }, tier);
  return hero;
};

test('Lucius sem nada joga com os números de origem', () => {
  const { player, abilities, traits } = outfitOf(newHero(), baseLucius);
  assert.deepEqual(player, baseLucius.player);
  assert.deepEqual(abilities, baseLucius.abilities);
  assert.deepEqual([traits.armor, traits.crit, traits.perks.size], [0, 0.05, 0]);
});

test('a experiência sobe de nível, dá um ponto por nível e para no máximo', () => {
  const hero = newHero();
  assert.equal(gainXp(hero, xpToNext(1) - 1), 0);
  assert.equal(gainXp(hero, 1), 1);
  assert.deepEqual([hero.level, hero.xp, pointsLeft(hero)], [2, 0, 1]);
  assert.equal(gainXp(hero, 1e9), MAX_LEVEL - 2);
  assert.equal(hero.xp, 0);
  for (let level = 2; level < MAX_LEVEL; level++) assert.ok(xpToNext(level) > xpToNext(level - 1), 'cada nível custa mais');
});

test('inimigos muito abaixo do nível de Lucius quase não ensinam', () => {
  assert.ok(xpFor(10, 10, 10) > xpFor(10, 10, 15));
  assert.ok(xpFor(10, 10, 30) * 9 <= xpFor(10, 10, 10));
  assert.ok(xpFor(10, 5, 5, 'elite') > 3 * xpFor(10, 5, 5));
});

test('o pó cobre o material que falta, e só esse', () => {
  const hero = newHero();
  hero.tier = 3;
  const cost = craftCost('coat', 3, 0);
  earn(hero, { ...cost, dust: 0 }, 3);
  hero.stock.cloth3! -= 2;
  hero.dust = cost.dust! + 2 * 40 * 3 - 1;
  assert.ok(!affords(hero, cost, 3));
  assert.equal(craft(hero, { slot: 'coat', kind: 'scholar', tier: 3 }, 0, () => 0.5), null);
  hero.dust++;
  assert.ok(craft(hero, { slot: 'coat', kind: 'scholar', tier: 3 }, 0, () => 0.5));
  assert.deepEqual([hero.dust, hero.stock.cloth3], [0, 0]);
});

test('quem se adianta à história aprende menos com tudo, e quem se atrasa apanha-a', () => {
  assert.equal(freshness(10, 10), 1);
  assert.ok(freshness(10, 14) <= 0.3, 'quatro níveis à frente quase não se aprende');
  assert.ok(freshness(10, 7) > 1.3);
  const taught = (level: number): number => {
    const hero = newHero();
    hero.level = level;
    const world = new World({ ...gameConfig, zone: { ...gameConfig.zone, level: 10, enemies: [] } });
    new Journey(hero, () => 0.99).attach(world);
    world.events.emit('zoneCompleted', undefined);
    return hero.xp;
  };
  assert.ok(taught(14) < taught(10) * 0.3, 'acabar um mapa também conta');
});

test('a força dos inimigos cresce depressa até meio da história, e a partir daí ao ritmo de Lucius', () => {
  const pace = (level: number) => threatAt(level + 1).damage / threatAt(level).damage;
  assert.equal(threatAt(1).damage, 1);
  assert.ok(pace(8) > pace(30) + 0.01);
  for (let level = 1; level < 60; level++) assert.ok(pace(level) > 1.05 && pace(level) < 1.09, `nível ${level}`);
});

test('a grelha está bem escrita: todos os nós se alcançam e fazem alguma coisa', () => {
  assert.equal(new Set(NODES.map(({ id }) => id)).size, NODES.length);
  for (const node of NODES) {
    assert.ok(node.perk ? node.perk in PERKS : node.mods && Object.keys(node.mods).length > 0, `${node.id} não faz nada`);
    for (const stat of Object.keys(node.mods ?? {})) assert.ok(stat in STATS, `${node.id}: atributo desconhecido ${stat}`);
    assert.ok(node.cls in weave.classes);
  }
  const taken = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of NODES) if (reachable(node, taken)) grew = Boolean(taken.add(node.id));
  }
  assert.equal(taken.size, NODES.length, 'há nós isolados');
  assert.ok(LINKS.length > NODES.length, 'há mais do que um caminho');
  const total = NODES.reduce((sum, node) => sum + priceOf(node), 0);
  assert.ok(total > (MAX_LEVEL + 8) * 1.3, 'não dá para ter tudo');
});

test('só se avança para nós vizinhos, com pontos', () => {
  const hero = newHero();
  assert.ok(!take(hero, '0.1'), 'sem pontos');
  gainXp(hero, 1e9);
  assert.ok(!canTake(hero, '0.2'), 'longe do centro');
  assert.ok(take(hero, '0.1') && take(hero, '0.2'));
  assert.ok(!take(hero, '0.2'), 'não se tira duas vezes');
  assert.ok(take(hero, '1.2'), 'o arco liga horas vizinhas');
  assert.ok(!canTake(hero, '1.1') === false);
  assert.equal(classOf(hero.weave), 'chronomancer');
  assert.equal(pointsLeft(hero), MAX_LEVEL - 1 - 3);
  assert.ok(!unweave(hero), 'desfazer custa pó');
  earn(hero, { dust: 1e5 });
  assert.ok(unweave(hero) && pointsLeft(hero) === MAX_LEVEL - 1);
});

test('todas as peças possíveis têm nome, valor e atributos conhecidos', () => {
  const random = createRandom(3);
  for (const slot of SLOTS) {
    for (const kind of slot === 'weapon' ? FORMS : FAMILIES) {
      let last = 0;
      for (let tier = 1; tier <= TOP_TIER; tier++) {
        const scores = RARITIES.map((_, rarity) => {
          const item = makeItem({ id: 1, slot, kind, tier, rarity }, random);
          assert.match(nameOf(item), /^[A-Z]/);
          assert.equal(new Set(item.affixes.map(({ stat }) => stat)).size, item.affixes.length, 'atributos repetidos');
          for (const mods of Object.values(modsOf(item))) for (const [stat, value] of Object.entries(mods)) assert.ok(stat in STATS && value > 0, `${stat} ${value}`);
          return ratingOf(item);
        });
        for (let i = 1; i < scores.length; i++) assert.ok(scores[i]! > scores[i - 1]!, 'mais rara, melhor');
        assert.ok(scores[0]! > last, 'mais tier, melhor');
        last = scores[0]!;
      }
    }
  }
});

test('a raridade segue os pesos, e a sorte só ajuda', () => {
  const many = (luck: number) => {
    const random = createRandom(9);
    const seen = RARITIES.map(() => 0);
    for (let i = 0; i < 20000; i++) seen[rollRarity(random, luck)]!++;
    return seen;
  };
  const [plain, lucky] = [many(0), many(100)];
  for (let i = 1; i < plain.length; i++) {
    assert.ok(plain[i]! < plain[i - 1]! && plain[i]! > 0);
    assert.ok(lucky[i]! > plain[i]!);
  }
  const random = createRandom(4);
  for (let i = 0; i < 500; i++) assert.ok(rollRarity(random, 0, 2) >= 2);
});

test('fabricar gasta material, respeita o tier da história e a mala', () => {
  const hero = newHero();
  const order = { slot: 'coat', kind: 'sentinel', tier: 1 } as const;
  const random = createRandom(5);
  assert.equal(craft(hero, order, 0, random), null, 'sem material');
  earn(hero, craftCost('coat', 1, 0), 1);
  const coat = craft(hero, order, 0, random)!;
  assert.deepEqual([coat.slot, coat.kind, coat.tier], ['coat', 'sentinel', 1]);
  assert.ok(!affords(hero, craftCost('coat', 1, 0), 1), 'gastou');
  const wealthy = rich();
  wealthy.tier = 2;
  assert.equal(craft(wealthy, { ...order, tier: 3 }, 0, random), null, 'a história ainda não chegou lá');
  for (let i = 0; i < 30; i++) assert.ok(craft(wealthy, order, 2, random)!.rarity >= 2, 'afinada, sai pelo menos rara');
  while (wealthy.bag.length < BAG_SIZE) craft(wealthy, order, 0, random);
  assert.equal(craft(wealthy, order, 0, random), null, 'mala cheia');
});

test('vestir, melhorar, passar de tier e desfazer', () => {
  const hero = rich();
  const random = createRandom(6);
  const blade = craft(hero, { slot: 'weapon', kind: 'pendulum', tier: 1 }, 1, random)!;
  assert.ok(equip(hero, blade.id));
  assert.equal(hero.bag.length, 1, 'a antiga foi para a mala');
  assert.ok(!unequip(hero, 'weapon'), 'nunca fica desarmado');
  const { abilities } = outfitOf(hero, baseLucius);
  assert.equal(abilities.temporalBolt.pierce, 2);
  assert.ok(abilities.temporalBolt.projectile.damage > 1.9 * baseLucius.abilities.temporalBolt.projectile.damage);

  const before = powerOf(blade);
  assert.ok(upgrade(hero, blade.id) && powerOf(blade) > before);
  for (let i = 0; i < 9; i++) upgrade(hero, blade.id);
  assert.equal(blade.plus, 5, 'há um limite');
  const kept = structuredClone(blade.affixes);
  assert.ok(reforge(hero, blade.id));
  assert.deepEqual([blade.tier, blade.plus, blade.affixes], [2, 0, kept]);
  assert.equal(salvage(hero, blade.id), null, 'o que está vestido não se desfaz');
  const dust = hero.dust;
  assert.ok(salvage(hero, hero.bag[0]!.id) && hero.dust > dust);
});

test('uma peça de um tier acima, simples, vale mais do que a anterior melhorada ao máximo só até certo ponto', () => {
  // Trocar de tier tem de compensar sempre, mas não deitar fora uma peça boa.
  const at = (tier: number, plus: number, rarity: number) => powerOf({ id: 1, slot: 'weapon', kind: 'hand', tier, rarity, plus, affixes: [] });
  assert.ok(at(3, 0, 0) > at(2, 0, 4));
  assert.ok(at(3, 0, 2) > at(2, 5, 2));
});

test('o equipamento e a grelha somam-se, e nada passa dos limites', () => {
  const hero = rich();
  gainXp(hero, 1e9);
  const random = createRandom(8);
  for (const slot of SLOTS) equip(hero, craft(hero, { slot, kind: slot === 'weapon' ? 'hands' : 'wanderer', tier: 8 }, 2, random)!.id);
  for (let i = 0; i < 60; i++) for (const { id } of NODES) take(hero, id);
  const mods = modsFor(hero);
  for (const [stat, value] of Object.entries(mods)) assert.ok(Number.isFinite(value), stat);
  const { player, abilities, traits } = outfitOf(hero, baseLucius);
  assert.ok(player.maxHealth > 250 && player.maxHealth < 1200, `vida ${player.maxHealth}`);
  assert.ok(abilities.debt.cooldown >= baseLucius.abilities.debt.cooldown * 0.45);
  assert.ok(player.moveSpeed < 9.5, `velocidade ${player.moveSpeed}`);
  assert.ok(traits.crit <= 0.75);
  assert.equal(tierAt(1), 1);
  assert.equal(tierAt(MAX_LEVEL), TOP_TIER);
  assert.equal(itemOf(hero, hero.worn.ring!.id), hero.worn.ring);
});
