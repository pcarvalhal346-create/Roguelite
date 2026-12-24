import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CALENDAR, newCalendar, pageHour, pagePar, pagesOn, restoredCalendar, sign, STAMPS, stampsFor } from '../../src/campaign/calendar.ts';
import { closeHour, hourName, hourRules, hourZone, MODES, newHours, restoredHour } from '../../src/campaign/hours.ts';
import data from '../../src/data/calendar.json' with { type: 'json' };
import { dateOf, dayId, pageName, weekId } from '../../src/core/dates.ts';
import { newHero } from '../../src/hero/hero.ts';
import { passable } from './zones.ts';

const year = (from: Date): Date[] => Array.from({ length: 366 }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 23, 59));

test('cada dia e cada semana têm um nome só, e o nome diz que dia é', () => {
  assert.deepEqual([dayId(new Date(2026, 11, 24)), weekId(new Date(2026, 11, 24))], ['2026-12-24', 'W-2026-12-21']);
  assert.equal(weekId(new Date(2026, 11, 27, 23)), 'W-2026-12-21', 'o domingo ainda é da semana que acaba');
  assert.equal(weekId(new Date(2027, 0, 1)), 'W-2026-12-28', 'uma semana pode passar de um ano para o outro');
  assert.equal(pageName('2026-12-24'), 'Thursday, December 24');
  assert.equal(pageName('W-2026-12-21'), 'The Week of December 21');
  for (const day of year(new Date(2027, 0, 1))) for (const id of pagesOn(day)) assert.ok(dateOf(id), id);
  for (const id of ['', '2026-02-30', 'W-2026-12-24', '24-12-2026', null, undefined, 7]) assert.equal(dateOf(id), null, String(id));
});

test('no mesmo dia a noite é a mesma, a que horas for, e ao longo do ano há de tudo', () => {
  assert.deepEqual(pageHour(pagesOn(new Date(2027, 4, 3, 0, 1))[0]), pageHour(pagesOn(new Date(2027, 4, 3, 23, 58))[0]));
  const nights = year(new Date(2027, 0, 1)).map((day) => pageHour(dayId(day)));
  assert.equal(new Set(nights.map(({ mode }) => mode)).size, Object.keys(MODES).length);
  assert.ok(new Set(nights.map(({ look }) => look)).size >= 7);
  assert.ok(new Set(nights.map(({ seed }) => seed)).size > 340, 'não se repetem');
  assert.deepEqual(new Set(nights.map(({ depth }) => depth)), new Set(data.days));
  const week = pageHour('W-2026-12-21');
  assert.equal(week.depth, data.week.depth);
  assert.ok(week.modifiers.length > pageHour('2026-12-24').modifiers.length, 'a da semana é mais torta do que a do dia');
});

test('todas as noites de um mês, e as semanas, se conseguem acabar', () => {
  for (const id of [...year(new Date(2027, 0, 1)).slice(0, 31).map(dayId), 'W-2026-12-21', 'W-2027-01-04']) {
    const hour = pageHour(id);
    passable(hourZone(hour, 0), id);
    assert.ok(hourRules(hour));
    assert.ok(pagePar(hour) > 30, `${id}: há tempo para o carimbo`);
    assert.equal(hourName(hour), pageName(id));
    assert.deepEqual(restoredHour(JSON.parse(JSON.stringify(hour)))?.page, id, 'quem fecha o jogo a meio volta à mesma folha');
  }
});

test('uma folha paga uma vez, e os carimbos juntam-se de noite para noite', () => {
  const calendar = newCalendar();
  const id = '2026-12-24';
  const slow = { ...pageHour(id), time: 9999, falls: 0 };
  assert.deepEqual(sign(calendar, slow), ['done', 'clean']);
  assert.deepEqual([calendar.total, calendar.clean], [1, 0]);
  assert.deepEqual(sign(calendar, { ...slow, time: 40, falls: 3 }), ['quick'], 'só o que é novo');
  assert.deepEqual(calendar.pages[id], { time: 40, stamps: ['done', 'clean', 'quick'] });
  assert.deepEqual([calendar.total, calendar.clean], [1, 1]);
  assert.deepEqual(sign(calendar, { ...slow, time: 30 }), []);
  assert.equal(calendar.clean, 1, 'não conta duas vezes');
  assert.deepEqual(stampsFor({ ...slow, falls: 1 }), ['done']);

  const [hours, hero] = [newHours(), newHero()];
  hours.now = pageHour(id);
  const before = structuredClone({ hours, hero });
  const again = closeHour(hours, hero, true);
  assert.deepEqual([again.items, again.nights, again.spare, again.dust, hours.now, hours.prize], [[], 0, 0, 0, null, []]);
  assert.deepEqual([hero.dust, hero.xp, hours.closed, hours.turn, hours.best], [before.hero.dust, before.hero.xp, 0, before.hours.turn, {}]);
  hours.now = pageHour(id);
  assert.ok(closeHour(hours, hero).items.length > 0, 'a primeira vez paga como as outras noites');
});

test('as folhas antigas arrancam-se sem se perder a conta, e uma gravação estragada não rebenta', () => {
  const calendar = newCalendar();
  for (const day of year(new Date(2027, 0, 1))) sign(calendar, { ...pageHour(dayId(day)), time: 10 });
  assert.equal(Object.keys(calendar.pages).length, data.keep);
  assert.deepEqual([calendar.total, calendar.clean], [366, 366]);
  assert.deepEqual(restoredCalendar(JSON.parse(JSON.stringify(calendar))), calendar);
  const odd = restoredCalendar({ total: -4, clean: 'x', pages: { ontem: { time: 3, stamps: ['done'] }, '2026-12-24': { time: 90, stamps: ['done', 'ouro'] }, '2026-12-25': null, '2026-12-26': { time: 'x', stamps: ['done'] } } } as never);
  assert.deepEqual(odd, { total: 1, clean: 0, pages: { '2026-12-24': { time: 90, stamps: ['done'] } } });
  assert.deepEqual(restoredCalendar(undefined), newCalendar());
  assert.equal(STAMPS.length, 3);
  assert.ok(CALENDAR.name && CALENDAR.text);
});
