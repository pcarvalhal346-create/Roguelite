import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRandom } from '../../src/core/random.ts';
import { type Spot, stack } from '../../src/ui/stacking.ts';

test('os nomes das peças empilham-se sem se taparem, e a conta acaba sempre', () => {
  // Acima da borda do ecrã as contas arredondam-se: dois nomes à distância certa pareciam sempre sobrepostos, e o jogo prendia.
  const random = createRandom(11);
  for (const line of [21, 24, 26, 30.3]) for (let round = 0; round < 3000; round++) {
    const taken: Spot[] = [];
    for (let i = 0; i < 14; i++) {
      // Umas caem no mesmo sítio, outras perto, outras a uma linha certa das que já lá estão.
      const near = taken[Math.floor(random() * taken.length)];
      const y = near && random() < 0.5 ? near.y + line * Math.round(random() * 4 - 2) : (round % 2 ? -50 : 200) + random() * 90;
      stack(taken, { x: 300 + random() * 60, y, half: 40 + random() * 60 }, line);
    }
    for (const [i, a] of taken.entries()) for (const b of taken.slice(i + 1)) assert.ok(Math.abs(a.y - b.y) > line - 1 || Math.abs(a.x - b.x) >= a.half + b.half);
  }
  const lone = stack([], { x: 1, y: 2, half: 3 }, 20);
  assert.deepEqual(lone, { x: 1, y: 2, half: 3 });
});
