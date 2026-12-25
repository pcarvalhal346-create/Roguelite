import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, SphereGeometry } from 'three';
import { indexed, merge, part, withOutlineNormals } from '../../src/assets/geometry.ts';

test('juntar vértices iguais não muda triângulo nenhum', () => {
  const make = () => merge([part(new SphereGeometry(0.4, 12, 9), 0xff8844, { top: 0x2244ff }), part(new BoxGeometry(1, 0.2, 0.5), 0x44ff88, { at: [0.3, 1, 0], metal: 1 })]);
  const [loose, packed] = [make(), indexed(make())];
  const count = loose.getAttribute('position').count;
  assert.equal(packed.index!.count, count);
  assert.ok(packed.getAttribute('position').count < count / 2, 'uma esfera lisa partilha quase tudo');
  for (const name of Object.keys(loose.attributes)) {
    const [a, b] = [loose.getAttribute(name), packed.getAttribute(name)];
    for (let i = 0; i < count; i++) for (let k = 0; k < a.itemSize; k++) {
      assert.ok(Math.abs(a.getComponent(i, k) - b.getComponent(packed.index!.getX(i), k)) < 1 / 2048, `${name} ${i}`);
    }
  }
});

test('o contorno já vem com os vértices juntos', () => {
  const geometry = withOutlineNormals(part(new BoxGeometry(1, 1, 1), 0xffffff));
  assert.equal(geometry.index!.count, 36);
  assert.equal(geometry.getAttribute('position').count, 24, 'cada face guarda a sua normal');
  assert.ok(geometry.getAttribute('aSmooth'));
});
