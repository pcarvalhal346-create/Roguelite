import assert from 'node:assert/strict';
import { test } from 'node:test';
import { story, visit } from '../../src/campaign/atlas.ts';
import { Chart } from '../../src/world/chart.ts';

const { zone } = visit(story.find(({ id }) => id === 'ii-2')!, 0, 0, 10);

test('o mapa diz quanto do chão já se viu, e só chega a tudo com tudo andado', () => {
  const chart = new Chart(zone);
  assert.equal(chart.share, 0, 'antes de dar um passo não se conhece nada');
  let last = 0;
  for (const { at } of zone.wide!) {
    chart.tread(at, 0);
    assert.ok(chart.share >= last, 'o que já se viu não torna a esconder-se');
    last = chart.share;
  }
  assert.ok(last > 0.5 && last <= 1, `ficou em ${last}`);
  for (const { a, b } of zone.ground) for (let t = 0; t <= 1; t += 0.05) chart.tread({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0);
  assert.equal(chart.share, 1);
});

test('quem volta com o mapa guardado encontra-o como o deixou', () => {
  const before = new Chart(zone);
  for (const { at } of zone.wide!.slice(0, 3)) before.tread(at, 0);
  assert.equal(new Chart(zone, structuredClone(before.state)).share, before.share);
});
