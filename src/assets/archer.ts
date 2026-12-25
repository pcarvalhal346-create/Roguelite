import { ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { damp, smoothstep } from '../core/math.ts';
import { type Costume, cowl, drape, dress, dyed, legsOf, wrap } from './costume.ts';
import { part, taperedTube } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';

const HOOD = [0x1e3a44, 0x3f7276, 0x7ab8b0] as const;
const LEATHER = 0x6b4a42;
const DARK = 0x2b2944;
const BONE = 0xd9d2de;
const STEEL = 0x9aa3c9;

const BOW_ARM = ['hips', 'spine', 'chest', 'armL', 'foreL'] as const;
const BOW_HALF = 0.92;

/** Vigia Esquecido: magro e curvado, capuz em bico, um só olho aceso e um arco maior do que ele. */
const COSTUME: Costume = { girth: 0.84, lower: 'legs', upper: 'coat', cloth: HOOD, skin: DARK, trim: 0xb8a070, glow: PALETTE.ember, pauldrons: false };
const blueprint = dress(COSTUME, { L: true, R: false })
  .bone('cloak', 'chest', 0, 0.2, -0.13)
  .bone('bow', 'foreL', 0, -0.33, 0)
  .bone('nock', 'bow', 0, 0, -0.17);

blueprint.add('chest', [
  // Romeira curta com debrum, por cima dos ombros.
  dyed(part(wrap([[0.355, 0.045], [0.33, 0.14], [0.22, 0.245], [0.11, 0.315]], { folds: 10, ripple: 0.016, sides: 30, deep: 0.62 }), HOOD[1]), HOOD, 0.02, 0.34, 10),
  part(wrap([[0.355, 0.03], [0.362, 0.042], [0.352, 0.072]], { folds: 10, ripple: 0.016, sides: 30, deep: 0.62 }), 0xb8a070, { metal: 0.6, line: 0.6 }),
  part(taperedTube([[0.05, 0.02, 0.17], [0.09, -0.06, 0.155], [0.06, -0.14, 0.14]], (t) => 0.011 * (1 - t * 0.6), { sides: 4 }), PALETTE.ember, { glow: 1, line: 0 }),
  // Aljava com penas claras.
  part(new CylinderGeometry(0.078, 0.062, 0.5, 12), LEATHER, { at: [-0.12, 0.08, -0.22], rotate: [0.12, 0, 0.42], top: 0xa07850 }),
  ...[[-0.222, 0.31, -0.192], [-0.04, -0.1, -0.24]].map(([x, y, z], i) => part(new TorusGeometry(0.079 - i * 0.012, 0.012, 6, 16), 0xb8a070, { at: [x!, y!, z!], rotate: [Math.PI / 2 + 0.12, 0.42, 0], metal: 0.8 })),
  ...[[-0.035, 0], [0.032, 0.022], [0, -0.035], [0.012, 0.045]].flatMap(([x, z], i) => [
    part(new CylinderGeometry(0.006, 0.006, 0.16, 5), BONE, { at: [-0.245 + x!, 0.36 + i * 0.012, -0.186 + z!], rotate: [0.12, 0, 0.42] }),
    part(new ConeGeometry(0.03, 0.15, 4), i % 2 ? BONE : PALETTE.danger, { at: [-0.275 + x!, 0.43 + i * 0.012, -0.18 + z!], rotate: [0.12, 0, 0.42], scale: [1, 1, 0.35] }),
  ]),
]);
blueprint.add('head', [
  ...cowl(HOOD),
  part(new SphereGeometry(0.03, 12, 9), PALETTE.ember, { at: [-0.042, 0.145, 0.142], scale: [1.4, 0.75, 0.5], glow: 1 }),
  // Uma máscara de osso a tapar o resto.
  part(new SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.32), BONE, { at: [0, 0.108, 0.06], scale: [0.98, 1.1, 0.94], rotate: [0.1, 0, 0] }),
].map((piece) => piece.scale(0.88, 0.88, 0.88)));
blueprint.add('cloak', [dyed(part(drape([0.2, 0.32], 0.92, { folds: 3, depth: 0.035, torn: 0.36 }), HOOD[1], { rotate: [0.08, 0, 0] }), HOOD, -0.9, 0.05)]);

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
    super(blueprint, { outline: 0.0085, silhouette: 0xff9a66 }, 1.04, legsOf(COSTUME));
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
    this.turn('apron', [Math.min(0.02, 0.86 * Math.min(this.bone('legL').rotation.x, this.bone('legR').rotation.x)), 0, 0], 24, dt);
    this.turn('skirt', [0.12 * speed - hips.rotation.x * 0.6, 0, swing * 0.05], 10, dt);
    this.turn('cloak', [0.1 + 0.6 * speed * Math.max(0, pose.forward) + 0.05 * Math.sin(this.time * 2.1), 0, 0], 7, dt);
    return action === 'move' ? bounce : 0;
  }
}
