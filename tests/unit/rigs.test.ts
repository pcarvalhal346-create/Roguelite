import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3 } from 'three';
import { createCharacter } from '../../src/assets/index.ts';
import type { CharacterPose } from '../../src/assets/rig.ts';

const pose = (partial: Partial<CharacterPose>): CharacterPose => ({
  action: 'move', progress: 0, speed: 0, forward: 1, ...partial,
});

/** Ponto mais baixo do modelo ao longo de um segundo e meio na mesma pose. */
function lowest(name: string, partial: Partial<CharacterPose>): number {
  const rig = createCharacter(name);
  let min = Infinity;
  for (let i = 0; i < 90; i++) {
    rig.update(pose(partial), 1 / 60);
    // Dá meio segundo para a pose assentar.
    if (i > 30) min = Math.min(min, new Box3().setFromObject(rig.root, true).min.y);
  }
  return min;
}

const POSES: [string, Partial<CharacterPose>][] = [
  ['parado', {}],
  ['a correr', { speed: 1 }],
  ['atordoado', { action: 'stunned' }],
  ['a preparar o golpe', { action: 'windup', attackId: 'slash', progress: 0.8 }],
  ['a recuperar', { action: 'recover', attackId: 'slash', progress: 0.2 }],
  ['a acabar de recuperar', { action: 'recover', attackId: 'slash', progress: 1 }],
];

/** Só Lucius tem poses de cutscene. */
const SCENES: [string, Partial<CharacterPose>][] = [
  ['a erguer o braço', { action: 'raise' }],
  ['a aguentar a Fratura', { action: 'brace' }],
  ['a aterrar', { action: 'land' }],
];

for (const name of ['lucius', 'warrior', 'archer']) {
  for (const [label, partial] of name === 'lucius' ? [...POSES, ...SCENES] : POSES) {
    test(`${name} ${label} não atravessa o chão`, () => {
      const y = lowest(name, partial);
      assert.ok(y > -0.16, `ponto mais baixo: ${y.toFixed(2)} m`);
    });
  }
}
