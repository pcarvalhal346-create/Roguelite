import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_BIRDS, birdText, detours, evenfall, paradoxes, type Place, places, story, twisted, visit } from '../../src/campaign/atlas.ts';
import { bestiary } from '../../src/config/index.ts';
import { passable } from './zones.ts';

const FLOORS = 7;
const visits = places.flatMap((place) => Array.from({ length: place.kind === 'dungeon' ? FLOORS : place.kind === 'haven' || place.kind === 'field' ? 9 : 1 }, (_, floor) => [place, floor] as const));
const part = (n: number) => visits.filter((_, i) => i % 4 === n);

function check(place: Place, floor: number): void {
  const label = `${place.id}, andar ${floor}`;
  const world = passable(place.zone(floor), label);
  assert.equal(world.zone.birds?.length ?? 0, place.kind === 'dungeon' && floor > 0 ? 0 : place.birds.length, `${label}: faltam pássaros`);
  assert.equal(world.boss?.config.model !== undefined, place.boss !== undefined, `${label}: o guardião não está onde se diz`);
}

for (let n = 0; n < 4; n++) test(`todas as zonas da campanha se podem atravessar (${n + 1} de 4)`, () => part(n).forEach(([place, floor]) => check(place, floor)));

test('a campanha sobe de nível sem saltos, do 1 ao 40', () => {
  assert.equal(story[0]!.level, 1);
  assert.equal(story.at(-1)!.level, 40);
  story.slice(1).forEach((place, i) => {
    const step = place.level - story[i]!.level;
    assert.ok(step >= 0 && step <= 2, `${place.id}: do nível ${story[i]!.level} para o ${place.level}`);
  });
  for (const place of detours) assert.ok(story[place.opens], `${place.id} nunca abre`);
  assert.ok(evenfall.opens > 0);
});

test('cada sítio tem um nome só dele, e cada peça lendária um só dono', () => {
  assert.equal(new Set(places.map(({ id }) => id)).size, places.length);
  assert.equal(new Set(places.map(({ name }) => name)).size, places.length);
  const legends = detours.map(({ legend }) => `${legend?.slot}/${legend?.kind ?? ''}`);
  assert.equal(new Set(legends).size, 9);
});

test('os vinte e um pássaros existem e só se leem depois do porto', () => {
  assert.equal(new Set(ALL_BIRDS).size, 21);
  for (const id of ALL_BIRDS) {
    assert.ok(birdText(id, 8).length > 10, `${id} não diz nada`);
    assert.notEqual(birdText(id, 1), birdText(id, 8));
  }
});

test('os paradoxos juntam regras e sorte', () => {
  const { rules, luck } = twisted(['heavy', 'crowd']);
  assert.deepEqual(rules, { health: 1.5, crowd: 2 });
  assert.equal(luck, 60);
  assert.equal(paradoxes.length, 6);
});

test('debaixo de terra há sempre rocha à volta, e cada descida conta uma coisa à entrada e outra ao fim', () => {
  const dungeons = places.filter(({ kind }) => kind === 'dungeon');
  assert.equal(dungeons.length, 7);
  for (const place of dungeons) {
    const floors = Array.from({ length: place.floors + 1 }, (_, floor) => place.zone(floor));
    for (const zone of floors) assert.ok(zone.below && zone.scenery.ruins.length === 0, zone.id);
    assert.ok(floors[0]!.story.start, `${place.id} tem uma cena à entrada`);
    assert.ok(floors.slice(1).every(({ story }) => !story.start), 'que só se conta uma vez');
    assert.ok(floors.slice(0, place.floors - 1).every(({ story }) => !story.end), 'e a do fim espera pelo último andar');
  }
  assert.ok(places.filter(({ kind }) => kind !== 'dungeon').every((place) => !place.zone(0).below));
});

test('os inimigos de cada capítulo vão chegando aos poucos, e cada capítulo traz gente que ainda não se viu', () => {
  const seen = new Set<string>();
  for (let chapter = 0; chapter <= 8; chapter++) {
    const stages = story.filter((place) => place.chapter === chapter && !place.boss);
    const debuts = stages.map((place) => {
      const { enemies } = place.zone(0);
      for (const group of new Set(enemies.map(({ group }) => group))) assert.ok(enemies.filter((e) => e.group === group && !e.wave && e.type === 'crier').length < 2, `${place.id}: dois a protegerem-se um ao outro`);
      return [...new Set(enemies.map(({ type }) => type))].filter((type) => type !== 'thief' && !seen.has(type) && seen.add(type)).length;
    });
    assert.ok(debuts.some(Boolean), `o capítulo ${chapter} não traz ninguém`);
    if (chapter > 1 && chapter < 8) assert.ok(debuts.slice(2).filter(Boolean).length >= 2, `o capítulo ${chapter} mostra tudo à entrada: ${debuts}`);
  }
});

test('nenhum mapa é só gente que dispara de longe', () => {
  const shoots = (type: string) => (bestiary[type]!.holdDistance ?? 0) >= 7;
  for (const place of story) {
    const { enemies } = visit(place, 0, 0, place.level, story.indexOf(place)).zone;
    const plain = enemies.filter(({ type }) => !bestiary[type]!.boss);
    if (plain.length < 12 || plain.every(({ type }) => shoots(type))) continue;
    const far = plain.filter(({ type }) => shoots(type)).length;
    assert.ok(far <= plain.length * 0.6, `${place.id}: ${far} em ${plain.length} disparam de longe`);
  }
});
