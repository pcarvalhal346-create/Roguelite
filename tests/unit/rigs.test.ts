import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, type Mesh } from 'three';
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

const OWN: Record<string, [string, Partial<CharacterPose>][]> = {
  lucius: SCENES,
  errant: [['encolhido antes do salto', { action: 'windup', attackId: 'pounce', progress: 0.9 }], ['de garras cravadas', { action: 'recover', attackId: 'pounce', progress: 0.1 }]],
  guardian: [
    ['de martelo ao alto', { action: 'windup', attackId: 'hammer', progress: 0.9 }],
    ['a tocar o sino', { action: 'strike', attackId: 'chase', progress: 0.5 }],
    ['a carregar', { action: 'strike', attackId: 'rush', progress: 0.5 }],
    ['de martelo cravado', { action: 'recover', attackId: 'hammer', progress: 0.1 }],
    ['a virar o relógio', { action: 'turning', progress: 0.5 }],
  ],
};

for (const name of ['lucius', 'warrior', 'archer', 'errant', 'guardian']) {
  for (const [label, partial] of [...POSES, ...(OWN[name] ?? [])]) {
    test(`${name} ${label} não atravessa o chão`, () => {
      const y = lowest(name, partial);
      assert.ok(y > -0.16, `ponto mais baixo: ${y.toFixed(2)} m`);
    });
  }
}

test('a capa cai da mesma maneira num ecrã lento, num rápido e num que soluça', () => {
  /** Até onde sobe a bainha em quatro segundos a correr e a parar. */
  const hem = (frame: (i: number) => number): number => {
    const rig = createCharacter('lucius');
    const cloth = rig.loose!.children[0] as Mesh;
    let [time, highest] = [0, 0];
    for (let i = 0; time < 4; i++) {
      const dt = frame(i);
      time += dt;
      const running = time % 2 < 1;
      if (running) rig.root.position.x += dt * 5;
      rig.root.rotation.y = Math.PI / 2;
      rig.update({ action: 'move', progress: 0, speed: running ? 1 : 0, forward: 1 }, dt);
      const { array, count } = cloth.geometry.getAttribute('position');
      if (time > 0.5) for (let k = count - 13; k < count; k++) highest = Math.max(highest, array[k * 3 + 1]!);
    }
    return highest;
  };
  const steady = hem(() => 1 / 60);
  assert.ok(steady < 1.7, `a 60 por segundo: ${steady}`);
  assert.ok(Math.abs(hem(() => 1 / 144) - steady) < 0.35);
  const hiccup = hem((i) => (i % 30 ? 1 / 144 : 1 / 12));
  assert.ok(hiccup < steady + 0.15, `aos soluços: ${hiccup}, contra ${steady}`);
});
