import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART_IDS, ARTS } from '../../src/hero/arts.ts';
import { newHero } from '../../src/hero/hero.ts';
import { Rehearsal } from '../../src/rehearsal.ts';
import { type GameEvents } from '../../src/world/world.ts';

/** O que tem de se ver em cada ensaio: sem isto, a janela mostrava Lucius parado. */
const SHOWS: Partial<Record<string, keyof GameEvents>> = {
  collapse: 'collapseBurst', lance: 'lanceFired', stasis: 'skillUsed', 'stasis.thin': 'stasisBroke', parry: 'parried', mend: 'mended', debt: 'debtDue', 'debt.call': 'debtsCalled',
  double: 'enemyHurt', 'double.bait': 'doubleBurst', 'room.mirror': 'arrowTurned', tangle: 'enemySeeped', autumn: 'autumnTick', 'autumn.harvest': 'enemyDied', 'quicken.rolling': 'enemyDied', 'tangle.loose': 'enemyDied',
};

for (const id of ART_IDS) {
  test(`o ensaio de ${ARTS[id].name} mostra o que ela faz, em todas as variantes`, () => {
    for (const form of [null, ...Object.keys(ARTS[id].forms)]) {
      const rehearsal = new Rehearsal({ ...newHero(), level: 12 }, id, form);
      const { world } = rehearsal;
      const key = form ? `${id}.${form}` : id;
      const seen = { used: 0, shown: 0, hurt: 0 };
      world.events.on('skillUsed', (event) => event.id === id && seen.used++);
      const event = SHOWS[key] ?? SHOWS[id];
      if (event) world.events.on(event, () => seen.shown++);
      world.events.on('enemyHurt', () => seen.hurt++);
      while (!rehearsal.done) rehearsal.step();
      assert.ok(seen.used >= 1, `${key} nunca se usou`);
      if (event) assert.ok(seen.shown > 0, `${key}: faltou ${event}`);
      if (!['room', 'mend'].includes(id) && key !== 'stasis') assert.ok(seen.hurt > 0, `${key} não acertou em ninguém`);
      assert.ok(world.player.alive, `${key}: Lucius caiu`);
      assert.equal(world.phase, 'playing');
    }
  });
}

test('ensaiar não muda nada no Lucius a sério', () => {
  const hero = { ...newHero(), level: 9 };
  const before = JSON.stringify(hero);
  const rehearsal = new Rehearsal(hero, 'hands', 'orbit');
  while (!rehearsal.done) rehearsal.step();
  assert.equal(JSON.stringify(hero), before);
});
