import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { clamp, damp, smoothstep } from '../core/math.ts';
import { CharacterBlueprint } from './character-model.ts';
import { lathe, part, taperedTube } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';

const HOOD = 0x3f6f73;
const HOOD_DARK = 0x274750;
const LEATHER = 0x6b4a55;
const DARK = 0x2b2944;
const BONE = 0xd9d2de;
const STEEL = 0x9aa3c9;

const BOW_ARM = ['hips', 'spine', 'chest', 'armL', 'foreL'] as const;
const BOW_HALF = 0.92;

/** Vigia Esquecido: magro e curvado, capuz em bico, um só olho aceso e um arco maior do que ele. */
const blueprint = new CharacterBlueprint()
  .bone('hips', null, 0, 0.98, 0)
  .bone('spine', 'hips', 0, 0.05, 0)
  .bone('chest', 'spine', 0, 0.26, 0)
  .bone('head', 'chest', 0, 0.36, 0.05)
  .bone('cloak', 'chest', 0, 0.26, -0.12)
  .bone('armL', 'chest', 0.23, 0.2, 0)
  .bone('foreL', 'armL', 0, -0.31, 0)
  .bone('bow', 'foreL', 0, -0.33, 0)
  .bone('nock', 'bow', 0, 0, -0.17)
  .bone('armR', 'chest', -0.23, 0.2, 0)
  .bone('foreR', 'armR', 0, -0.31, 0)
  .bone('legL', 'hips', 0.11, -0.02, 0)
  .bone('shinL', 'legL', 0, -0.45, 0)
  .bone('footL', 'shinL', 0, -0.42, 0)
  .bone('legR', 'hips', -0.11, -0.02, 0)
  .bone('shinR', 'legR', 0, -0.45, 0)
  .bone('footR', 'shinR', 0, -0.42, 0);

blueprint.add('hips', [
  part(lathe([[0.25, -0.38], [0.22, -0.2], [0.165, 0.0], [0.15, 0.08]], 14), HOOD_DARK, { scale: [1, 1, 0.8], top: HOOD }),
  part(lathe([[0.166, 0.02], [0.175, 0.045], [0.164, 0.08]], 14), LEATHER, { scale: [1, 1, 0.82] }),
  part(new BoxGeometry(0.1, 0.12, 0.06), LEATHER, { at: [-0.15, 0.0, 0.08], rotate: [0, -0.5, 0] }),
]);
blueprint.add('spine', [part(lathe([[0.15, -0.02], [0.14, 0.1], [0.17, 0.24], [0.18, 0.4], [0.1, 0.48]], 14), LEATHER, { scale: [1, 1, 0.74] })]);
blueprint.add('chest', [
  part(taperedTube([[-0.17, 0.2, 0.08], [-0.02, 0.04, 0.14], [0.13, -0.14, 0.1]], () => 0.02, { sides: 5 }), DARK),
  part(lathe([[0.3, 0.04], [0.27, 0.14], [0.17, 0.26], [0.1, 0.32]], 16), HOOD, { scale: [1, 1, 0.82] }),
  part(taperedTube([[0.05, 0.08, 0.2], [0.09, 0.0, 0.17], [0.06, -0.08, 0.15]], (t) => 0.011 * (1 - t * 0.6), { sides: 4 }), PALETTE.ember, { glow: 1 }),
  // Aljava com penas claras.
  part(new CylinderGeometry(0.075, 0.06, 0.5, 10), LEATHER, { at: [-0.12, 0.1, -0.2], rotate: [0.12, 0, 0.42] }),
  part(new TorusGeometry(0.076, 0.012, 5, 12), STEEL, { at: [-0.222, 0.33, -0.172], rotate: [Math.PI / 2 + 0.12, 0.42, 0], metal: 0.8 }),
  ...[[-0.03, 0], [0.03, 0.02], [0, -0.03], [0.015, 0.045]].map(([x, z], i) =>
    part(new ConeGeometry(0.028, 0.17, 4), i % 2 ? BONE : PALETTE.danger, { at: [-0.27 + x!, 0.42 + i * 0.012, -0.16 + z!], rotate: [0.12, 0, 0.42], scale: [1, 1, 0.4] }),
  ),
]);
blueprint.add('head', [
  part(new SphereGeometry(0.125, 14, 10), DARK, { at: [0, 0.12, 0.01], scale: [0.92, 1.1, 1] }),
  // Capuz: aro à volta da cara e bico caído para trás.
  part(new SphereGeometry(0.185, 18, 12, Math.PI * 0.5 + 0.72, Math.PI * 2 - 1.44), HOOD, { at: [0, 0.13, -0.005], scale: [0.95, 1.15, 1.05] }),
  part(new TorusGeometry(0.135, 0.028, 7, 20), HOOD, { at: [0, 0.12, 0.1], scale: [0.95, 1.25, 1], rotate: [-0.1, 0, 0], top: 0x5b9698 }),
  part(taperedTube([[0, 0.27, 0.05], [0, 0.34, -0.1], [0, 0.3, -0.27], [0, 0.18, -0.38]], (t) => 0.12 * (1 - t) ** 0.8 + 0.004, { segments: 10, sides: 10 }), HOOD),
  part(new SphereGeometry(0.03, 10, 8), PALETTE.ember, { at: [-0.045, 0.13, 0.13], scale: [1.35, 0.7, 0.6], glow: 1 }),
]);
blueprint.add('cloak', Array.from({ length: 5 }, (_, i) => {
  const x = (i - 2) * 0.095;
  return part(taperedTube([[x, 0.02, 0], [x * 1.3, -0.35, -0.05], [x * 1.7, -0.78 - (i % 2) * 0.12, -0.08]], (t) => 0.075 * (1 - t ** 3 * 0.9), { segments: 6, sides: 6, squash: 0.35 }), i % 2 ? HOOD_DARK : HOOD, { top: HOOD });
}));

for (const side of ['L', 'R'] as const) {
  const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.25) / 0.12, 0, 1) };
  blueprint.add(`arm${side}`, [part(taperedTube([[0, 0.02, 0], [0, -0.16, 0], [0, -0.31, 0], [0, -0.56, 0]], (t) => 0.062 - 0.02 * t, { segments: 10, sides: 9 }), HOOD_DARK)], elbow);
  blueprint.add(`fore${side}`, [
    part(lathe([[0.046, -0.26], [0.055, -0.2], [0.066, -0.06], [0.058, -0.02]], 10), LEATHER),
    part(new SphereGeometry(0.046, 10, 8), DARK, { at: [0, -0.32, 0.005], scale: [0.85, 1.15, 1] }),
  ]);
  const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - 0.38) / 0.13, 0, 1) };
  blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.02, 0], [0, -0.22, 0.01], [0, -0.45, 0], [0, -0.66, 0]], (t) => 0.082 - 0.026 * t, { segments: 10, sides: 9 }), DARK)], knee);
  blueprint.add(`shin${side}`, [
    part(lathe([[0.05, -0.44], [0.056, -0.3], [0.072, -0.12], [0.07, -0.04]], 10), LEATHER),
  ]);
  blueprint.add(`foot${side}`, [
    part(new SphereGeometry(0.06, 10, 8), LEATHER, { at: [0, -0.025, 0.045], scale: [0.9, 0.62, 1.75] }),
    part(new BoxGeometry(0.08, 0.03, 0.19), DARK, { at: [0, -0.053, 0.04] }),
  ]);
}

// Arco: dispara para +Z, com os ramos em Y. A corda e a flecha seguem o osso `nock`.
const limbCurve = (s: 1 | -1) =>
  taperedTube([[0, 0.08 * s, 0.02], [0, 0.36 * s, 0.07], [0, 0.68 * s, -0.03], [0, BOW_HALF * s, -0.17], [0, (BOW_HALF + 0.08) * s, -0.12]], (t) => 0.034 * (1 - t * 0.62), { segments: 12, sides: 7 });
blueprint.add('bow', [
  part(new CylinderGeometry(0.036, 0.036, 0.24, 8), LEATHER, { at: [0, 0, 0.02] }),
  part(limbCurve(1), BONE),
  part(limbCurve(-1), BONE),
  part(new TorusGeometry(0.042, 0.012, 5, 10), STEEL, { at: [0, 0.14, 0.035], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  part(new TorusGeometry(0.042, 0.012, 5, 10), STEEL, { at: [0, -0.14, 0.035], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
]);
blueprint.add(
  'bow',
  [part(new CylinderGeometry(0.007, 0.007, BOW_HALF * 2, 4, 12), 0xffd9b8, { at: [0, 0, -0.17], glow: 0.4 })],
  { bone: 'nock', weight: (_x, y) => 1 - Math.min(1, Math.abs(y) / BOW_HALF) },
);
blueprint.add('nock', [
  part(new CylinderGeometry(0.012, 0.012, 0.8, 5), BONE, { at: [0, 0, 0.4], rotate: [Math.PI / 2, 0, 0] }),
  part(new ConeGeometry(0.034, 0.13, 4), PALETTE.ember, { at: [0, 0, 0.85], rotate: [Math.PI / 2, 0, 0], glow: 1 }),
]);

export class ArcherRig extends HumanoidRig {
  constructor() {
    super(blueprint, { outline: 0.012, silhouette: 0xff9a66 }, 1.04, { drop: 0.02, thigh: 0.45, shin: 0.42, sole: 0.068 });
  }

  protected animate(pose: CharacterPose, dt: number): number {
    const { speed, action, progress } = pose;
    this.stride += dt * 11 * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const settle = Math.sin(this.time * 1.8);
    const drawing = action === 'windup';
    const { uHeat } = this.model.material.toon;
    uHeat.value = drawing ? 1 + progress * 0.8 : 0.9 + 0.1 * settle;

    const nock = this.bone('nock');
    const pull = drawing ? smoothstep(progress * 1.5) : 0;
    nock.position.z += (-0.17 - 0.46 * pull - nock.position.z) * damp(drawing ? 26 : 70, dt);
    // A flecha só existe enquanto a corda está puxada; a corda encolhida continua reta.
    nock.scale.setScalar(drawing ? 1 : 0.001);

    const idle = 1 - speed;
    const legs = (left: number, leftBend: number, right: number, rightBend: number) => {
      this.limb('leg', 'L', [[left, 0.1, 0.06], leftBend], 26, dt);
      this.limb('leg', 'R', [[right, -0.1, -0.06], rightBend], 26, dt);
    };
    const bounce = (Math.abs(step) * 0.06 - 0.01) * speed;
    let bowPitch = 0.35;
    if (drawing || (action === 'recover' && progress < 0.4)) {
      this.turn('hips', [0.04, -0.75, 0], 16, dt);
      this.turn('chest', [-0.04, -0.25, 0], 16, dt);
      // O arco fica à frente do alvo; a outra mão acompanha a corda.
      this.turn('armL', [-1.55, 0, 1.0], 18, dt);
      this.turn('foreL', [0, 0, 0], 18, dt);
      this.turn('armR', [-1.5, 0, 1.2 - 0.34 * pull], 18, dt);
      this.turn('foreR', [0, 0, 1.38 * pull], 18, dt);
      legs(-0.42, 0.35, 0.38, 0.3);
      bowPitch = 0;
    } else if (action === 'stunned') {
      this.turn('hips', [0.22, 0, Math.sin(this.time * 5) * 0.1], 14, dt);
      this.turn('chest', [0.35, 0, 0], 12, dt);
      this.limb('arm', 'L', [[-0.3, 0, 0.2], -0.3], 12, dt);
      this.limb('arm', 'R', [[-0.4, 0, -0.15], -0.3], 12, dt);
      legs(-0.4, 0.75, -0.1, 0.5);
      bowPitch = 1.1;
    } else {
      this.turn('hips', [0.24 * speed * Math.sign(pose.forward || 1), swing * 0.1, 0], 14, dt);
      this.turn('chest', [0.14 + 0.03 * settle, -swing * 0.18, 0], 14, dt);
      this.limb('arm', 'L', [[-0.35 - swing * 0.3, 0, 0.22], -0.55], 14, dt);
      this.limb('arm', 'R', [[swing * 0.75, 0, -0.14], -0.3 - 0.8 * speed], 14, dt);
      legs(
        -swing * 0.85 - 0.1 * idle, (0.18 + Math.max(0, step) * 1.2) * speed + 0.16 * idle,
        swing * 0.85 + 0.1 * idle, (0.18 + Math.max(0, -step) * 1.2) * speed + 0.12 * idle,
      );
    }
    this.aimHeld('bow', bowPitch, BOW_ARM, 20, dt);
    const chest = this.bone('chest');
    const hips = this.bone('hips');
    this.turn('head', [-0.08 - chest.rotation.x * 0.5 + settle * 0.03, -(chest.rotation.y + hips.rotation.y) * 0.85, 0], 16, dt);
    this.turn('cloak', [0.1 + 0.6 * speed * Math.max(0, pose.forward) + 0.05 * Math.sin(this.time * 2.1), 0, 0], 7, dt);
    return action === 'move' ? bounce : 0;
  }
}
