import { BoxGeometry, ConeGeometry, IcosahedronGeometry, SphereGeometry, TetrahedronGeometry, TorusGeometry } from 'three';
import { smoothstep } from '../core/math.ts';
import { type Costume, drape, dress, dyed, legsOf, pauldron } from './costume.ts';
import { lock } from './face.ts';
import { bevelPrism, lathe, part, taperedTube } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';
import { blendOf } from './sculpt.ts';

const STEEL = 0x9aa3c9;
const STEEL_LIGHT = 0xc6cde6;
const DARK = 0x34335a;
const CLOTH = [0x5a1a38, 0xa02c4c, 0xd85070] as const;
const BLADE = 0xdfe5f5;

const SWORD_ARM = ['hips', 'spine', 'chest', 'armR', 'foreR'] as const;

/** Guarda Esquecido: armadura oca e pesada, brasas por dentro, montante e um ombro que se desfaz. */
const COSTUME: Costume = { girth: 1.24, lower: 'legs', upper: 'plates', cloth: CLOTH, skin: DARK, trim: STEEL_LIGHT, glow: PALETTE.ember, pauldrons: false };
const blueprint = dress(COSTUME, { L: false, R: true })
  .bone('shards', 'chest', 0.44, 0.36, 0)
  .bone('cloak', 'chest', 0, 0.24, -0.17)
  .bone('sword', 'foreR', 0, -0.34, 0.03);

// Ombro direito inteiro, em quatro lâminas com espigões; do esquerdo só resta o toco, com a fratura acesa.
blueprint.add('armR', [
  ...pauldron(-1, 0.2, 4, [blendOf(DARK, STEEL, 0.4), STEEL, STEEL_LIGHT], PALETTE.brass, 1),
  ...[[-0.05, 0.6], [-0.13, 0.95]].map(([x, turn]) => part(new ConeGeometry(0.036, 0.2, 7), STEEL_LIGHT, { at: [x!, 0.21 + x! * 0.5, 0], rotate: [0, 0, turn!], metal: 1 })),
]);
blueprint.add('armL', [
  part(new IcosahedronGeometry(0.128, 1), DARK, { at: [0.0, 0.0, 0], flat: true, top: 0x4a4870 }),
  part(new TorusGeometry(0.108, 0.015, 6, 14, 4.4), PALETTE.ember, { at: [0.012, 0.062, 0], rotate: [Math.PI / 2, -0.4, 0.4], glow: 1, line: 0 }),
]);
blueprint.add('shards', [
  part(new TetrahedronGeometry(0.12), STEEL, { at: [0.02, 0.06, 0.08], rotate: [0.4, 0.2, 0], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.1), STEEL_LIGHT, { at: [0.16, 0.18, -0.08], rotate: [1, 0.4, 0], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.08), STEEL, { at: [0.06, 0.34, 0.03], rotate: [0.3, 1, 0.6], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.055), STEEL_LIGHT, { at: [0.22, 0.42, 0.08], rotate: [1.3, 0, 0.6], metal: 0.8, flat: true }),
]);

// Elmo fechado: por dentro não há ninguém.
blueprint.add('head', [
  part(lathe([[0.12, -0.07], [0.158, -0.02], [0.17, 0.08], [0.168, 0.2], [0.135, 0.29], [0.06, 0.34], [0.0, 0.348]], 20), STEEL, { scale: [0.95, 1, 1.1], metal: 0.9, top: STEEL_LIGHT }),
  // Viseira em bico, com a fenda acesa e furos para respirar.
  part(bevelPrism([[-0.128, 0.115], [0, 0.135], [0.128, 0.115], [0.1, -0.045], [0, -0.115], [-0.1, -0.045]], 0.05, 0.016), STEEL_LIGHT, { at: [0, 0.03, 0.15], metal: 0.9, top: 0xe6eaf8 }),
  part(new BoxGeometry(0.235, 0.03, 0.05), PALETTE.ember, { at: [0, 0.175, 0.166], glow: 1, line: 0.5 }),
  ...[-1, 1].flatMap((side) => [0.075, 0.045, 0.015].map((y) => part(new BoxGeometry(0.05, 0.011, 0.02), 0x1a1530, { at: [side * 0.052, y, 0.178], rotate: [0, 0, side * 0.3], line: 0 }))),
  part(bevelPrism([[-0.014, -0.1], [0.014, -0.1], [0.02, 0.2], [-0.02, 0.2]], 0.05, 0.01), PALETTE.brass, { at: [0, 0.09, 0.168], rotate: [-0.1, 0, 0], metal: 1 }),
  part(lathe([[0.168, 0.19], [0.184, 0.2], [0.182, 0.226], [0.166, 0.236]], 20), PALETTE.brass, { scale: [0.95, 1, 1.1], metal: 1, line: 0.6 }),
  ...[-1, 1].map((side) => part(new SphereGeometry(0.034, 10, 7), PALETTE.brass, { at: [side * 0.162, 0.14, 0], scale: [0.6, 1, 1], metal: 1 })),
  // Crina: tufos grossos, a cair para trás.
  ...Array.from({ length: 9 }, (_, i) => {
    const [side, t] = [((i % 3) - 1) * 0.026, Math.floor(i / 3) / 2];
    const root = [side, 0.335 - 0.05 * t, 0.075 - 0.13 * t] as const;
    return lock([root, [side * 1.4, 0.455 - 0.07 * t, 0.02 - 0.17 * t], [side * 1.8, 0.4 - 0.1 * t, -0.17 - 0.13 * t], [side * 2.2, 0.2 - 0.12 * t, -0.29 - 0.08 * t]], 0.052, i % 2 ? CLOTH[2] : CLOTH[1], { segments: 9 });
  }),
].map((piece) => piece.scale(0.98, 0.98, 0.98)));

blueprint.add('cloak', [dyed(part(drape([0.3, 0.44], 1.02, { folds: 4, depth: 0.04, torn: 0.4 }), CLOTH[1], { rotate: [0.06, 0, 0] }), CLOTH, -1, 0.05)]);

// Montante: a lâmina sai em frente da mão (+Z), com um veio de brasa.
blueprint.add('sword', [
  part(lathe([[0.026, -0.29], [0.031, -0.22], [0.026, -0.12], [0.031, 0.0], [0.027, 0.12]], 10), CLOTH[0], { rotate: [Math.PI / 2, 0, 0], top: CLOTH[1] }),
  part(new SphereGeometry(0.052, 12, 9), PALETTE.brass, { at: [0, 0, -0.31], metal: 1 }),
  part(bevelPrism([[-0.27, 0.02], [-0.22, -0.045], [0, -0.03], [0.22, -0.045], [0.27, 0.02], [0.2, 0.03], [0, 0.055], [-0.2, 0.03]], 0.06, 0.016), PALETTE.brass, { at: [0, 0, 0.15], rotate: [Math.PI / 2, Math.PI / 2, 0], metal: 1 }),
  part(bevelPrism([[-0.095, 0], [0.095, 0], [0.105, 0.2], [0.088, 0.9], [0.1, 1.28], [0, 1.62], [-0.1, 1.28], [-0.088, 0.9], [-0.105, 0.2]], 0.044, 0.018), BLADE, { at: [0, 0, 0.17], rotate: [Math.PI / 2, Math.PI / 2, 0], metal: 1 }),
  part(new BoxGeometry(0.052, 0.022, 0.95), PALETTE.ember, { at: [0, 0, 0.72], glow: 0.9, line: 0 }),
  ...[-1, 1].map((side) => part(taperedTube([[0, side * 0.03, 0.3], [0, side * 0.018, 0.5], [0, side * 0.03, 0.72]], () => 0.026, { segments: 4, sides: 4 }), PALETTE.ember, { glow: 0.5, line: 0, scale: [0.6, 0.2, 1] })),
]);

export class WarriorRig extends HumanoidRig {
  constructor() {
    super(blueprint, { outline: 0.0085, silhouette: 0xff9a66 }, 1.1, legsOf(COSTUME));
  }

  protected animate(pose: CharacterPose, dt: number): number {
    const { speed, action, progress } = pose;
    this.stride += dt * 9.5 * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const settle = Math.sin(this.time * 1.6);
    const { uHeat } = this.model.material.toon;
    uHeat.value = action === 'windup' ? 1 + progress * 0.7 : 0.85 + 0.15 * settle;

    const shards = this.bone('shards');
    shards.position.y = 0.36 + Math.sin(this.time * 1.7) * 0.05;
    shards.rotation.y = Math.sin(this.time * 0.9) * 0.4;

    const legs = (left: number, leftBend: number, right: number, rightBend: number, rate = 26) => {
      this.limb('leg', 'L', [[left, 0.08, 0.05], leftBend], rate, dt);
      this.limb('leg', 'R', [[right, -0.08, -0.05], rightBend], rate, dt);
    };
    const bounce = (Math.abs(step) * 0.06 - 0.01) * speed;
    let blade = 0.5 - 0.16 * speed;
    let bladeRate = 14;

    if (action === 'windup' && pose.attackId === 'slash') {
      const t = smoothstep(progress * 1.6);
      this.turn('hips', [0, -0.3 * t, 0], 20, dt);
      this.turn('chest', [-0.12 * t, -0.75 * t, 0], 22, dt);
      this.limb('arm', 'R', [[-2.35 * t, 0, -0.5 * t], -0.75 * t - 0.2], 22, dt);
      this.limb('arm', 'L', [[-1.0 * t, 0, 0.35], -0.5], 16, dt);
      legs(-0.42 * t, 0.35 * t, 0.35 * t, 0.3 * t);
      blade = -1.9;
      bladeRate = 20;
    } else if (action === 'windup') {
      // Investida: baixa-se atrás da lâmina, já apontada.
      const t = smoothstep(progress * 2);
      this.turn('hips', [0.3 * t, 0, 0], 14, dt);
      this.turn('chest', [0.12, -0.55 * t, 0], 14, dt);
      this.limb('arm', 'R', [[0.55, 0.3, -0.25], -1.9], 14, dt);
      this.limb('arm', 'L', [[-1.25, -0.4, 0.1], -0.35], 14, dt);
      legs(-1.0 * t, 1.25 * t, 0.35 * t, 0.75 * t);
      blade = 0.04;
    } else if (action === 'strike') {
      this.turn('hips', [0.55, 0, 0], 40, dt);
      this.turn('chest', [0.05, 0.5, 0], 40, dt);
      this.limb('arm', 'R', [[-1.95, 0, 0.1], -0.05], 50, dt);
      this.limb('arm', 'L', [[0.9, 0, 0.35], -0.5], 30, dt);
      legs(0.7, 0.7, -1.3, 0.5, 40);
      blade = 0.02;
      bladeRate = 50;
    } else if (action === 'recover') {
      const back = smoothstep((progress - 0.45) / 0.55);
      const slash = pose.attackId === 'slash' ? 1 - back : 0;
      const left = 1 - back;
      this.turn('hips', [0.2 * left, 0.3 * slash, 0], 24, dt);
      this.turn('chest', [0.16 * left, 1.0 * slash, 0], 38, dt);
      this.limb('arm', 'R', [[-0.35 - 0.7 * left, 0, 0.75 * slash - 0.12 * back], -0.35], 38, dt);
      this.limb('arm', 'L', [[0.1 * left, 0, 0.3], -0.35], 10, dt);
      legs(0.35 * left, 0.3 * left, -0.55 * left, 0.45 * left);
      blade = 0.5 - 0.3 * slash;
      bladeRate = 34;
    } else if (action === 'stunned') {
      this.turn('hips', [0.2, 0, Math.sin(this.time * 5) * 0.09], 14, dt);
      this.turn('chest', [0.34, 0, 0], 12, dt);
      this.limb('arm', 'R', [[-0.3, 0, -0.18], -0.25], 12, dt);
      this.limb('arm', 'L', [[-0.35, 0, 0.18], -0.3], 12, dt);
      legs(-0.45, 0.6, -0.2, 0.15);
      blade = 0.2;
    } else {
      this.turn('hips', [0.18 * speed, swing * 0.1, 0], 14, dt);
      this.turn('chest', [0.03 * settle, -0.18 * (1 - speed) - swing * 0.16, 0], 14, dt);
      this.limb('arm', 'R', [[-0.25 + 0.2 * swing, 0, -0.2], -0.45 - 0.25 * speed], 14, dt);
      this.limb('arm', 'L', [[-0.15 - swing * 0.6, 0, 0.22], -0.4 - 0.5 * speed], 14, dt);
      const idle = 1 - speed;
      legs(
        -swing * 0.75 - 0.12 * idle, (0.15 + Math.max(0, step) * 1.05) * speed + 0.15 * idle,
        swing * 0.75 + 0.1 * idle, (0.15 + Math.max(0, -step) * 1.05) * speed + 0.12 * idle,
      );
    }
    this.aimHeld('sword', blade, SWORD_ARM, bladeRate, dt);
    this.turn('head', [action === 'stunned' ? 0.4 : settle * 0.03 - this.bone('chest').rotation.x * 0.5, -this.bone('chest').rotation.y * 0.75, 0], 16, dt);
    const drag = 0.12 + 0.5 * speed + (action === 'strike' ? 0.8 : 0);
    this.turn('cloak', [drag + 0.05 * Math.sin(this.time * 2.3), 0, 0], 7, dt);
    this.turn('apron', [Math.min(0.02, 0.86 * Math.min(this.bone('legL').rotation.x, this.bone('legR').rotation.x)), 0, 0], 24, dt);
    this.turn('skirt', [-this.bone('hips').rotation.x * 0.6, 0, 0], 12, dt);
    return action === 'move' ? bounce : 0;
  }
}
