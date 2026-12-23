import {
  BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TetrahedronGeometry, TorusGeometry,
} from 'three';
import { clamp, damp, smoothstep } from '../core/math.ts';
import { CharacterBlueprint } from './character-model.ts';
import { lathe, part, taperedTube } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';

const STEEL = 0x9aa3c9;
const STEEL_LIGHT = 0xc6cde6;
const PLATE = 0x6a6f9c;
const DARK = 0x34335a;
const CLOTH = 0x9c2f4c;
const CLOTH_DARK = 0x64213f;
const BLADE = 0xdfe5f5;

const SWORD_ARM = ['hips', 'spine', 'chest', 'armR', 'foreR'] as const;

/** Guarda Esquecido: armadura oca e pesada, brasas por dentro, montante e um ombro que se desfaz. */
const blueprint = new CharacterBlueprint()
  .bone('hips', null, 0, 0.98, 0)
  .bone('spine', 'hips', 0, 0.05, 0)
  .bone('chest', 'spine', 0, 0.28, 0)
  .bone('head', 'chest', 0, 0.43, 0.04)
  .bone('shards', 'chest', 0.46, 0.4, 0)
  .bone('tabard', 'hips', 0, 0.02, 0.17)
  .bone('cloak', 'chest', 0, 0.3, -0.24)
  .bone('armR', 'chest', -0.43, 0.24, 0)
  .bone('foreR', 'armR', 0, -0.32, 0)
  .bone('sword', 'foreR', 0, -0.34, 0.02)
  .bone('armL', 'chest', 0.43, 0.24, 0)
  .bone('foreL', 'armL', 0, -0.32, 0)
  .bone('legR', 'hips', -0.18, -0.04, 0)
  .bone('shinR', 'legR', 0, -0.44, 0)
  .bone('legL', 'hips', 0.18, -0.04, 0)
  .bone('shinL', 'legL', 0, -0.44, 0);

blueprint.add('hips', [
  part(lathe([[0.22, -0.14], [0.27, -0.06], [0.25, 0.08], [0.2, 0.12]], 14), DARK, { scale: [1, 1, 0.78] }),
  part(lathe([[0.272, 0.0], [0.285, 0.03], [0.272, 0.07]], 14), PLATE, { scale: [1, 1, 0.8], metal: 0.8 }),
  // Saiote de lâminas sobrepostas.
  ...Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return part(new BoxGeometry(0.2, 0.3, 0.035), i % 2 ? STEEL : PLATE, {
      at: [Math.sin(a) * 0.29, -0.13, Math.cos(a) * 0.24],
      rotate: [Math.cos(a) * -0.3, 0, Math.sin(a) * 0.3],
      metal: 0.6,
      flat: true,
    });
  }),
]);
blueprint.add('spine', [part(new CylinderGeometry(0.23, 0.21, 0.34, 12), DARK, { at: [0, 0.14, 0], scale: [1, 1, 0.75] })]);
blueprint.add('chest', [
  part(lathe([[0.2, -0.16], [0.27, -0.08], [0.36, 0.08], [0.385, 0.2], [0.34, 0.31], [0.2, 0.4], [0.13, 0.42]], 18), PLATE, { scale: [1, 1, 0.76], metal: 0.9, top: STEEL }),
  part(lathe([[0.15, 0.36], [0.2, 0.38], [0.21, 0.46], [0.17, 0.48]], 14), STEEL, { metal: 0.8 }),
  // Quilha ao centro do peito e fendas por onde se vê a brasa.
  part(new ConeGeometry(0.075, 0.3, 4), STEEL, { at: [0, 0.13, 0.262], rotate: [Math.PI - 0.12, Math.PI / 4, 0], scale: [1, 1, 0.45], metal: 0.8, flat: true }),
  part(taperedTube([[0.1, 0.27, 0.262], [0.16, 0.2, 0.262], [0.14, 0.13, 0.272], [0.21, 0.04, 0.228]], (t) => 0.014 * (1 - t * 0.6), { sides: 4 }), PALETTE.ember, { glow: 1 }),
  part(taperedTube([[0.16, 0.2, 0.262], [0.23, 0.22, 0.226], [0.28, 0.18, 0.2]], (t) => 0.011 * (1 - t * 0.7), { sides: 4 }), PALETTE.ember, { glow: 1 }),
  // Ombro direito inteiro, em três placas com espigões.
  part(new SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), STEEL, { at: [-0.45, 0.25, 0], rotate: [0, 0, 0.38], scale: [1.05, 0.95, 1.05], metal: 1 }),
  part(new TorusGeometry(0.235, 0.024, 6, 18), STEEL_LIGHT, { at: [-0.466, 0.225, 0], rotate: [Math.PI / 2, 0.38, 0], scale: [1.05, 1.05, 1], metal: 1 }),
  part(new ConeGeometry(0.055, 0.24, 6), STEEL_LIGHT, { at: [-0.58, 0.5, 0], rotate: [0, 0, 0.55], metal: 1 }),
  part(new ConeGeometry(0.045, 0.18, 6), STEEL_LIGHT, { at: [-0.45, 0.54, 0.05], rotate: [0.15, 0, 0.2], metal: 1 }),
  // Ombro esquerdo: só o toco, com a fratura acesa.
  part(new IcosahedronGeometry(0.16, 1), DARK, { at: [0.41, 0.24, 0], flat: true }),
  part(new TorusGeometry(0.13, 0.018, 5, 12, 4.4), PALETTE.ember, { at: [0.44, 0.31, 0], rotate: [Math.PI / 2, -0.5, 0.4], glow: 1 }),
]);
blueprint.add('shards', [
  part(new TetrahedronGeometry(0.15), STEEL, { at: [0.02, 0.08, 0.08], rotate: [0.4, 0.2, 0], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.12), STEEL_LIGHT, { at: [0.18, 0.2, -0.08], rotate: [1, 0.4, 0], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.09), STEEL, { at: [0.06, 0.38, 0.03], rotate: [0.3, 1, 0.6], metal: 0.8, flat: true }),
  part(new TetrahedronGeometry(0.06), STEEL_LIGHT, { at: [0.25, 0.46, 0.08], rotate: [1.3, 0, 0.6], metal: 0.8, flat: true }),
]);

// Elmo fechado: por dentro não há ninguém.
blueprint.add('head', [
  part(lathe([[0.13, -0.05], [0.175, 0.0], [0.19, 0.12], [0.185, 0.24], [0.14, 0.34], [0.05, 0.39], [0.0, 0.395]], 18), STEEL, { scale: [0.95, 1, 1.08], metal: 1 }),
  part(lathe([[0.194, 0.225], [0.205, 0.245], [0.192, 0.27]], 18), STEEL_LIGHT, { scale: [0.95, 1, 1.08], metal: 1 }),
  part(new ConeGeometry(0.1, 0.24, 4), STEEL_LIGHT, { at: [0, 0.045, 0.165], rotate: [Math.PI + 0.25, Math.PI / 4, 0], scale: [1, 1, 0.6], metal: 1, flat: true }),
  part(new BoxGeometry(0.245, 0.034, 0.03), PALETTE.ember, { at: [0, 0.175, 0.188], glow: 1 }),
  part(new BoxGeometry(0.03, 0.11, 0.03), PALETTE.ember, { at: [0, 0.1, 0.204], glow: 1 }),
  part(taperedTube([[0, 0.34, 0.13], [0, 0.52, 0.04], [0, 0.5, -0.18], [0, 0.28, -0.33], [0, 0.05, -0.34]], (t) => 0.07 * Math.sin((t * 0.8 + 0.2) * Math.PI) + 0.012, { segments: 14, sides: 8, squash: 0.55 }), CLOTH, { top: 0xd0476a }),
]);

const hang = (width: number, length: number, back: boolean) => {
  const rows = 4;
  return Array.from({ length: rows }, (_, i) => {
    const w = width * (1 + 0.08 * i);
    return part(new BoxGeometry(w, length / rows + 0.02, 0.03), i % 2 ? CLOTH_DARK : CLOTH, {
      at: [0, -length * ((i + 0.5) / rows), (back ? -1 : 1) * 0.02 * i],
      top: CLOTH,
    });
  }).concat(
    // Bainha rasgada.
    [-0.36, -0.08, 0.26].map((x, i) => part(new ConeGeometry(width * 0.2, 0.16 + 0.07 * i, 3), CLOTH_DARK, { at: [x * width, -length - 0.05, (back ? -1 : 1) * 0.07], rotate: [Math.PI, 0, 0], scale: [1, 1, 0.2] })),
  );
};
blueprint.add('tabard', hang(0.26, 0.5, false));
blueprint.add('cloak', hang(0.56, 0.82, true));

for (const side of ['L', 'R'] as const) {
  const sign = side === 'L' ? 1 : -1;
  const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.24) / 0.14, 0, 1) };
  blueprint.add(`arm${side}`, [part(taperedTube([[0, 0.02, 0], [0, -0.16, 0], [0, -0.32, 0], [0, -0.52, 0]], (t) => 0.098 - 0.02 * t, { segments: 10, sides: 10 }), DARK)], elbow);
  blueprint.add(`fore${side}`, [
    part(lathe([[0.078, -0.3], [0.098, -0.24], [0.122, -0.08], [0.135, 0.0], [0.11, 0.03]], 12), PLATE, { metal: 0.9, top: STEEL }),
    part(new ConeGeometry(0.05, 0.16, 5), STEEL_LIGHT, { at: [sign * 0.09, 0.05, -0.06], rotate: [-0.7, 0, -sign * 0.5], metal: 1 }),
    part(new SphereGeometry(0.082, 12, 8), DARK, { at: [0, -0.35, 0.015], scale: [0.85, 1.05, 1.1] }),
    part(new BoxGeometry(0.13, 0.08, 0.05), STEEL, { at: [0, -0.33, 0.075], metal: 0.8 }),
  ]);
  const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - 0.37) / 0.13, 0, 1) };
  blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.04, 0], [0, -0.2, 0.01], [0, -0.44, 0], [0, -0.62, 0]], (t) => 0.128 - 0.035 * t, { segments: 10, sides: 10 }), DARK)], knee);
  blueprint.add(`leg${side}`, [part(lathe([[0.13, -0.32], [0.152, -0.24], [0.158, -0.08], [0.14, -0.02]], 12), PLATE, { metal: 0.8 })]);
  blueprint.add(`shin${side}`, [
    part(lathe([[0.1, -0.44], [0.102, -0.34], [0.132, -0.14], [0.125, 0.0]], 12), STEEL, { metal: 0.9 }),
    part(new SphereGeometry(0.115, 12, 8), STEEL_LIGHT, { at: [0, 0.01, 0.045], scale: [0.95, 1, 0.85], metal: 1 }),
    part(new ConeGeometry(0.04, 0.12, 5), STEEL_LIGHT, { at: [0, 0.04, 0.15], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    part(new SphereGeometry(0.1, 12, 8), PLATE, { at: [0, -0.44, 0.065], scale: [1.05, 0.65, 1.8], metal: 0.8 }),
    part(new BoxGeometry(0.17, 0.05, 0.34), DARK, { at: [0, -0.475, 0.06] }),
  ]);
}

// Montante: a lâmina sai em frente da mão (+Z), com um veio de brasa.
blueprint.add('sword', [
  part(new CylinderGeometry(0.03, 0.03, 0.42, 8), CLOTH_DARK, { at: [0, 0, -0.08], rotate: [Math.PI / 2, 0, 0] }),
  part(new SphereGeometry(0.055, 10, 8), STEEL_LIGHT, { at: [0, 0, -0.3], metal: 1 }),
  part(new BoxGeometry(0.09, 0.5, 0.08), STEEL, { at: [0, 0, 0.14], metal: 1 }),
  part(new ConeGeometry(0.05, 0.12, 4), STEEL, { at: [0, 0.3, 0.14], metal: 1 }),
  part(new ConeGeometry(0.05, 0.12, 4), STEEL, { at: [0, -0.3, 0.14], rotate: [Math.PI, 0, 0], metal: 1 }),
  part(new CylinderGeometry(0.112, 0.13, 1.3, 4), BLADE, { at: [0, 0, 0.82], rotate: [Math.PI / 2, 0, 0], scale: [0.3, 1, 1], metal: 1, flat: true }),
  part(new ConeGeometry(0.112, 0.3, 4), BLADE, { at: [0, 0, 1.62], rotate: [Math.PI / 2, 0, 0], scale: [0.3, 1, 1], metal: 1, flat: true }),
  part(new BoxGeometry(0.085, 0.022, 0.85), PALETTE.ember, { at: [0, 0, 0.66], glow: 0.9 }),
]);

export class WarriorRig extends HumanoidRig {
  constructor() {
    super(blueprint, { outline: 0.014, silhouette: 0xff9a66 }, 1.06);
  }

  protected animate(pose: CharacterPose, dt: number): void {
    const { speed, action, progress } = pose;
    this.stride += dt * 9.5 * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const settle = Math.sin(this.time * 1.6);
    const { uHeat } = this.model.material.toon;
    uHeat.value = action === 'windup' ? 1 + progress * 0.7 : 0.85 + 0.15 * settle;

    const shards = this.bone('shards');
    shards.position.y = 0.4 + Math.sin(this.time * 1.7) * 0.05;
    shards.rotation.y = Math.sin(this.time * 0.9) * 0.4;

    const legs = (left: number, leftBend: number, right: number, rightBend: number, rate = 26) => {
      this.limb('leg', 'L', [[left, 0.08, 0.05], leftBend], rate, dt);
      this.limb('leg', 'R', [[right, -0.08, -0.05], rightBend], rate, dt);
    };
    let height = 0.98 + Math.abs(step) * 0.07 * speed - 0.04 * speed;
    let blade = 0.52;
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
      height = 0.98 - 0.2 * t;
      this.turn('hips', [0.3 * t, 0, 0], 14, dt);
      this.turn('chest', [0.12, -0.55 * t, 0], 14, dt);
      this.limb('arm', 'R', [[0.55, 0.3, -0.25], -1.9], 14, dt);
      this.limb('arm', 'L', [[-1.25, -0.4, 0.1], -0.35], 14, dt);
      legs(-1.0 * t, 1.25 * t, 0.35 * t, 0.75 * t);
      blade = 0.04;
    } else if (action === 'strike') {
      height = 0.86;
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
      height = 0.98 - 0.1 * left;
      this.turn('hips', [0.2 * left, 0.3 * slash, 0], 24, dt);
      this.turn('chest', [0.16 * left, 1.0 * slash, 0], 38, dt);
      this.limb('arm', 'R', [[-0.35 - 0.7 * left, 0, 0.75 * slash - 0.12 * back], -0.35], 38, dt);
      this.limb('arm', 'L', [[0.1 * left, 0, 0.3], -0.35], 10, dt);
      legs(0.35 * left, 0.3 * left, -0.55 * left, 0.45 * left);
      blade = 0.52 - 0.32 * slash;
      bladeRate = 34;
    } else if (action === 'stunned') {
      height = 0.94;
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
    this.turn('tabard', [-0.1 - this.bone('hips').rotation.x + Math.min(0, -Math.abs(swing) * 0.4), 0, 0], 12, dt);
    const hips = this.bone('hips');
    hips.position.y += (height - hips.position.y) * damp(24, dt);
  }
}
