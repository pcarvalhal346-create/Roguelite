import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALL_LEGENDS, FAMILIES, FORMS, SLOTS } from '../../src/hero/items.ts';
import { FAMILY_ART, FAMILY_INK, FORM_ART, LEGEND_ART, LEGEND_INK } from '../../src/ui/folio/gear-art.ts';

test('cada peça tem o seu desenho, e cada lendária um só dela', () => {
  const pieces = SLOTS.flatMap((slot) => (slot === 'weapon' ? FORMS.map((form) => FORM_ART[form]) : FAMILIES.map((family) => FAMILY_ART[slot][family])));
  const legends = ALL_LEGENDS.map(({ perk, name }) => {
    assert.ok(LEGEND_ART[perk], `${name} sem desenho`);
    assert.equal(LEGEND_INK[perk]?.length, 3, `${name} sem tintas`);
    return LEGEND_ART[perk]!;
  });
  const all = [...pieces, ...legends];
  assert.equal(new Set(all).size, all.length);
  // Cada etiqueta que se abre fecha-se, e o vermelho e o laranja são só do perigo.
  for (const drawing of all) assert.equal((drawing.match(/<g[ >]/g) ?? []).length, (drawing.match(/<\/g>/g) ?? []).length);
  for (const ink of [...Object.values(FAMILY_INK), ...Object.values(LEGEND_INK).flat()]) {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16)) as [number, number, number];
    assert.ok(!(r > 200 && g < 120), `${ink} parece perigo`);
    assert.ok(Math.max(r, g, b) > 60);
  }
});
