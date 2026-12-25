import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { clamp, damp, smoothstep } from '../core/math.ts';
import { type Costume, drape, dress, dyed, legsOf, wrap } from './costume.ts';
import { arcOutline, bevelBox, bevelPrism, lathe, part, taperedTube } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import { gear } from './props.ts';
import type { CharacterPose } from './rig.ts';

const NIGHT_LIGHT = 0x7a84c8;
const NIGHT_DARK = 0x20224a;
const GOLD = 0xb98f58;
const CLOTH = [0x3a1430, 0x7c2c50, 0xb84a70] as const;
/** Bronze de sino velho, já esverdeado: o dourado vivo é de Lucius. */
const BRONZE = 0x3f6666;
const BRONZE_LIGHT = 0x86a08a;

const HAMMER_ARM = ['hips', 'spine', 'chest', 'armR', 'foreR'] as const;
const TURN = Math.PI * 2;
/** Mostrador de doze horas que lhe paira atrás da cabeça. */
const HALO = 0.62;
const HAND = new Vector3();

/** Guardião da Meia-Noite: a armadura do sineiro da torre. Um sino por elmo, um pêndulo no lugar do coração. */
const COSTUME: Costume = { girth: 1.52, lower: 'legs', upper: 'plates', cloth: CLOTH, skin: NIGHT_DARK, trim: NIGHT_LIGHT, glow: PALETTE.ember, pauldrons: false };
const blueprint = dress(COSTUME, { L: true, R: true })
  .bone('pendulum', 'chest', 0, 0.3, 0.0)
  .bone('halo', 'chest', 0, 0.6, -0.26)
  .bone('hand1', 'halo', 0, 0, 0)
  .bone('cloak', 'chest', 0, 0.26, -0.23)
  .bone('hammer', 'foreR', 0, -0.34, 0.03);

blueprint.add('chest', [
  // Peito aberto como a caixa de um relógio de sala, com luz lá dentro.
  part(bevelPrism([[-0.15, -0.16], [0.15, -0.16], [0.17, 0.1], [0.1, 0.25], [0, 0.3], [-0.1, 0.25], [-0.17, 0.1]], 0.12, 0.012), NIGHT_DARK, { at: [0, -0.02, 0.19] }),
  part(bevelPrism([[-0.115, -0.12], [0.115, -0.12], [0.13, 0.09], [0.075, 0.2], [0, 0.24], [-0.075, 0.2], [-0.13, 0.09]], 0.03, 0.004), PALETTE.ember, { at: [0, -0.02, 0.244], glow: 0.55, line: 0 }),
  part(taperedTube([[-0.165, -0.18, 0.258], [-0.185, 0.09, 0.258], [-0.1, 0.25, 0.25], [0, 0.31, 0.24], [0.1, 0.25, 0.25], [0.185, 0.09, 0.258], [0.165, -0.18, 0.258], [0, -0.2, 0.262], [-0.165, -0.18, 0.258]], () => 0.021, { segments: 30, sides: 6 }), GOLD, { metal: 1 }),
  part(lathe([[0.19, 0.28], [0.25, 0.31], [0.262, 0.4], [0.24, 0.42], [0.2, 0.4]], 18), GOLD, { metal: 1 }),
]);
// Ombros: duas campânulas de sino, uma delas rachada.
for (const side of ['L', 'R'] as const) {
  const sign = side === 'L' ? 1 : -1;
  blueprint.add(`arm${side}`, [
    part(lathe([[0.265, -0.15], [0.252, -0.1], [0.212, 0.02], [0.155, 0.115], [0.05, 0.16], [0, 0.165]], 18), BRONZE, { at: [sign * 0.02, 0.02, 0], rotate: [0, 0, sign * -0.42], metal: 0.9, top: BRONZE_LIGHT }),
    ...[[0.262, -0.15, 0.024], [0.214, 0.015, 0.013]].map(([radius, y, thick]) => part(new TorusGeometry(radius!, thick!, 6, 22).rotateX(Math.PI / 2).translate(0, y!, 0), GOLD, { at: [sign * 0.02, 0.02, 0], rotate: [0, 0, sign * -0.42], metal: 1 })),
    part(new ConeGeometry(0.05, 0.27, 8), GOLD, { at: [sign * 0.12, 0.27, 0], rotate: [0, 0, sign * -0.42], metal: 1 }),
    part(new TorusGeometry(0.07, 0.022, 6, 14), GOLD, { at: [sign * 0.088, 0.18, 0], rotate: [Math.PI / 2, sign * -0.42, 0], metal: 1 }),
  ]);
}
blueprint.add('armL', [part(taperedTube([[0.02, 0.15, 0.13], [0.09, 0.05, 0.19], [0.06, -0.02, 0.225], [0.13, -0.1, 0.215]], (t) => 0.016 * (1 - t * 0.6), { sides: 4 }), PALETTE.ember, { glow: 1, line: 0 })]);
blueprint.add('pendulum', [
  part(new CylinderGeometry(0.011, 0.011, 0.26, 5), PALETTE.goldBright, { at: [0, -0.17, 0.275], metal: 1 }),
  part(new CylinderGeometry(0.066, 0.066, 0.03, 16), PALETTE.goldBright, { at: [0, -0.32, 0.28], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  part(new CylinderGeometry(0.03, 0.03, 0.036, 10), PALETTE.ember, { at: [0, -0.32, 0.28], rotate: [Math.PI / 2, 0, 0], glow: 1 }),
]);
// Elmo: um sino, com uma fenda por onde se vê a brasa.
blueprint.add('head', [
  part(lathe([[0.27, -0.12], [0.255, -0.06], [0.205, 0.06], [0.185, 0.2], [0.16, 0.32], [0.09, 0.4], [0, 0.42]], 22), BRONZE, { metal: 1, top: BRONZE_LIGHT }),
  part(new TorusGeometry(0.262, 0.022, 6, 24), GOLD, { at: [0, -0.105, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  part(new TorusGeometry(0.195, 0.012, 5, 22), GOLD, { at: [0, 0.14, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  part(bevelBox(0.3, 0.06, 0.07, 0.012), PALETTE.ember, { at: [0, 0.085, 0.18], glow: 1 }),
  part(bevelBox(0.05, 0.17, 0.05, 0.012), PALETTE.ember, { at: [0, 0, 0.21], glow: 1 }),
  part(new TorusGeometry(0.06, 0.02, 6, 12), GOLD, { at: [0, 0.46, 0], metal: 1 }),
  ...[-1, 1].map((side) => part(taperedTube([[side * 0.15, 0.26, 0], [side * 0.3, 0.36, -0.03], [side * 0.36, 0.56, -0.02], [side * 0.29, 0.74, 0.03]], (t) => 0.045 * (1 - t * 0.9), { segments: 9, sides: 6 }), NIGHT_LIGHT, { metal: 0.8, top: GOLD })),
]);
blueprint.add('halo', [
  ...Array.from({ length: 12 }, (_, i) => {
    const a = Math.PI / 2 - (i / 12) * TURN;
    const long = i % 3 === 0;
    return part(new BoxGeometry(long ? 0.2 : 0.11, long ? 0.05 : 0.03, 0.03), i ? PALETTE.ember : PALETTE.dangerBright, { at: [Math.cos(a) * HALO, Math.sin(a) * HALO, 0], rotate: [0, 0, a], glow: 1 });
  }),
  ...[0, 1, 2].map((i) => part(bevelPrism(arcOutline(HALO - 0.17, HALO - 0.145, (i / 3) * TURN + 0.25, ((i + 1) / 3) * TURN - 0.25, 12), 0.02, 0.003), GOLD, { metal: 1 })),
]);
blueprint.add('hand1', [part(bevelPrism([[-0.02, -0.08], [0.02, -0.08], [0.014, 0.3], [0.045, 0.36], [0, 0.52], [-0.045, 0.36], [-0.014, 0.3]], 0.02, 0.004), PALETTE.dangerBright, { glow: 1, at: [0, 0, -0.03] })]);

blueprint.add('cloak', [
  dyed(part(drape([0.4, 0.58], 1.12, { folds: 5, depth: 0.045, torn: 0.36, curve: 0.1 }), CLOTH[1], { rotate: [0.07, 0, 0] }), CLOTH, -1.1, 0.05),
  part(taperedTube([[-0.4, 0, -0.09], [0, 0, 0.0], [0.4, 0, -0.09]], () => 0.024, { segments: 8, sides: 6 }), GOLD, { metal: 1 }),
]);
// Bordas de ouro no saiote, e joelheiras de roda dentada.
blueprint.add('skirt', [part(wrap([[0.4, -0.235], [0.412, -0.222], [0.4, -0.2]], { open: 0.42, sides: 26 }), GOLD, { metal: 1 })]);
for (const side of ['L', 'R'] as const) blueprint.add(`shin${side}`, gear(0.1, 0.05, 9, GOLD, { metal: 1 }).map((g) => g.translate(0, 0.01, 0.15)));

// Martelo de sineiro: a cabeça é um sino deitado, com uma roda dentada de cada lado.
blueprint.add('hammer', [
  part(new CylinderGeometry(0.034, 0.034, 1.9, 9), 0x5c4150, { at: [0, 0, 0.42], rotate: [Math.PI / 2, 0, 0] }),
  part(new SphereGeometry(0.07, 10, 8), GOLD, { at: [0, 0, -0.55], metal: 1 }),
  ...[-0.2, 0.12, 0.9].map((z) => part(new CylinderGeometry(0.048, 0.048, 0.06, 10), GOLD, { at: [0, 0, z], rotate: [Math.PI / 2, 0, 0], metal: 1 })),
  part(lathe([[0.27, -0.34], [0.255, -0.28], [0.2, -0.12], [0.18, 0.08], [0.2, 0.26], [0.25, 0.34]], 18), BRONZE, { at: [0, 0, 1.28], metal: 1, top: BRONZE_LIGHT }),
  part(new CylinderGeometry(0.2, 0.2, 0.05, 18), NIGHT_LIGHT, { at: [0, 0.34, 1.28], metal: 1 }),
  part(new CylinderGeometry(0.22, 0.22, 0.05, 18), PALETTE.ember, { at: [0, -0.33, 1.28], glow: 0.8 }),
  part(new TorusGeometry(0.262, 0.026, 6, 22), GOLD, { at: [0, -0.32, 1.28], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  part(new TorusGeometry(0.19, 0.02, 6, 20), GOLD, { at: [0, 0.06, 1.28], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
  ...gear(0.17, 0.05, 10, GOLD, { metal: 1 }).map((g) => g.rotateY(Math.PI / 2).translate(0.18, 0, 1.28)),
  part(new ConeGeometry(0.07, 0.26, 6), GOLD, { at: [0, 0, 1.62], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
]);

export class GuardianRig extends HumanoidRig {
  #turned = 0;

  constructor() {
    super(blueprint, { outline: 0.007, silhouette: 0xff9a66 }, 1.8, legsOf(COSTUME));
  }

  protected animate(pose: CharacterPose, dt: number): number {
    const { speed, action, progress, attackId, phase = 1 } = pose;
    this.stride += dt * 6.4 * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const settle = Math.sin(this.time * 1.3);
    const second = phase > 1 ? 1 : 0;
    const { uHeat } = this.model.material.toon;
    uHeat.value = (action === 'windup' ? 1 + progress * 0.9 : 0.9 + 0.12 * settle) + second * 0.45;

    // O pêndulo marca o passo do combate; na segunda fase corre ao dobro.
    this.bone('pendulum').rotation.z = Math.sin(this.time * (2.6 + 3 * second)) * 0.24;
    this.#turned += dt * (action === 'turning' ? -9 : second ? 1.6 : 0.25);
    this.bone('hand1').rotation.z = -this.#turned;
    const halo = this.bone('halo');
    halo.position.y = 0.6 + 0.03 * Math.sin(this.time * 1.1);
    halo.rotation.z += dt * second * 0.35;
    const size = 0.86 + 0.26 * second + (action === 'windup' || action === 'turning' ? 0.12 : 0);
    halo.scale.setScalar(halo.scale.x + (size - halo.scale.x) * damp(5, dt));

    const legs = (left: number, leftBend: number, right: number, rightBend: number, rate = 18) => {
      this.limb('leg', 'L', [[left, 0.12, 0.08], leftBend], rate, dt);
      this.limb('leg', 'R', [[right, -0.12, -0.08], rightBend], rate, dt);
    };
    const bounce = (Math.abs(step) * 0.05 - 0.01) * speed;
    let hammer = 0.5;
    let rate = 12;
    const planted = action === 'strike' && (attackId === 'chase' || attackId === 'hours');

    if (action === 'windup' && attackId === 'rush') {
      // Baixa-se atrás do martelo.
      const t = smoothstep(progress * 1.8);
      this.turn('hips', [0.4 * t, 0, 0], 12, dt);
      this.turn('chest', [0.14, -0.6 * t, 0], 12, dt);
      this.limb('arm', 'R', [[0.7, 0.3, -0.35], -1.9], 12, dt);
      this.limb('arm', 'L', [[-1.35, -0.4, 0.15], -0.4], 12, dt);
      legs(-1.0 * t, 1.25 * t, 0.4 * t, 0.8 * t);
      hammer = 0.05;
    } else if (action === 'strike' && attackId === 'rush') {
      this.turn('hips', [0.62, 0, 0], 40, dt);
      this.turn('chest', [0.08, 0.45, 0], 40, dt);
      this.limb('arm', 'R', [[-1.7, 0, 0.1], -0.15], 40, dt);
      this.limb('arm', 'L', [[0.9, 0, 0.4], -0.6], 30, dt);
      const run = 0.75 * Math.sin(this.time * 16);
      legs(run - 0.55, 0.55, -run - 0.55, 0.55, 40);
      hammer = 0.04;
      rate = 40;
    } else if (action === 'windup') {
      // Martelo ao alto com as duas mãos: é o gesto de tocar o sino.
      const t = smoothstep(progress * 1.5);
      this.turn('hips', [-0.12 * t, 0, 0], 14, dt);
      this.turn('chest', [-0.32 * t, -0.18 * t, 0], 14, dt);
      this.limb('arm', 'R', [[-2.75 * t, 0, -0.12], -0.35 * t - 0.2], 16, dt);
      this.limb('arm', 'L', [[-2.55 * t, 0, 0.1 - 0.45 * t], -0.55 * t], 16, dt);
      legs(-0.45 * t, 0.4 * t, 0.42 * t, 0.35 * t);
      hammer = -2.1;
      rate = 16;
    } else if (planted || action === 'recover') {
      // O martelo cai e fica cravado; a cada badalada o corpo todo estremece.
      const left = action === 'recover' ? 1 - smoothstep((progress - 0.55) / 0.45) : 1;
      const toll = planted ? Math.sin(this.time * 15) * 0.03 : 0;
      this.turn('hips', [0.55 * left + toll, 0, 0], 26, dt);
      this.turn('chest', [0.42 * left, 0.12 * left, toll], 30, dt);
      this.limb('arm', 'R', [[-1.2 * left - 0.2, 0, -0.05], -0.25], 34, dt);
      this.limb('arm', 'L', [[-1.1 * left - 0.1, 0, 0.25 - 0.4 * left], -0.4], 34, dt);
      legs(-0.85 * left, 0.95 * left, 0.35 * left, 0.5 * left, 26);
      hammer = 0.5 + 0.38 * left;
      rate = 34;
    } else if (action === 'turning') {
      // Levanta-se do chão de braços abertos enquanto os ponteiros correm para trás.
      const t = smoothstep(progress * 3) * (1 - smoothstep((progress - 0.85) / 0.15));
      this.turn('hips', [-0.16 * t, 0, 0], 10, dt);
      this.turn('chest', [-0.4 * t, Math.sin(this.time * 24) * 0.03, 0], 10, dt);
      this.limb('arm', 'R', [[-0.7 * t, 0, -1.25 * t], -0.3], 10, dt);
      this.limb('arm', 'L', [[-0.7 * t, 0, 1.25 * t], -0.3], 10, dt);
      legs(0.12 * t, 0.35 * t, -0.1 * t, 0.5 * t);
      this.aimHeld('hammer', 0.9, HAMMER_ARM, 10, dt);
      this.turn('head', [-0.35 * t, 0, 0], 10, dt);
      this.turn('cloak', [0.5 * t + 0.08 * Math.sin(this.time * 7), 0, 0], 7, dt);
      this.turn('apron', [Math.min(0.02, 0.86 * Math.min(this.bone('legL').rotation.x, this.bone('legR').rotation.x)), 0, 0], 24, dt);
    this.turn('skirt', [-this.bone('hips').rotation.x * 0.6, 0, 0], 12, dt);
      return 0.42 * t;
    } else if (action === 'stunned') {
      this.turn('hips', [0.3, 0, Math.sin(this.time * 4) * 0.07], 12, dt);
      this.turn('chest', [0.42, 0, 0], 10, dt);
      this.limb('arm', 'R', [[-0.35, 0, -0.2], -0.25], 10, dt);
      this.limb('arm', 'L', [[-0.9, 0, -0.1], -1.1], 10, dt);
      legs(-0.75, 0.95, 0.1, 0.5);
      hammer = 0.7;
    } else {
      // Passo pesado, com o martelo ao ombro.
      const idle = 1 - speed;
      this.turn('hips', [0.12 * speed, swing * 0.1, swing * 0.04], 12, dt);
      this.turn('chest', [0.05 + 0.03 * settle, -0.14 * idle - swing * 0.14, 0], 12, dt);
      this.limb('arm', 'R', [[-0.5 + 0.15 * swing, 0.1, -0.16], -1.25], 12, dt);
      this.limb('arm', 'L', [[-0.12 - swing * 0.6, 0, 0.26], -0.35 - 0.3 * speed], 12, dt);
      legs(
        -swing * 0.68 - 0.14 * idle, (0.14 + Math.max(0, step) * 0.95) * speed + 0.16 * idle,
        swing * 0.68 + 0.12 * idle, (0.14 + Math.max(0, -step) * 0.95) * speed + 0.13 * idle,
      );
      hammer = -0.75;
    }
    this.aimHeld('hammer', Math.min(hammer, this.#steepest()), HAMMER_ARM, rate, dt);
    this.turn('head', [action === 'stunned' ? 0.35 : settle * 0.03 - this.bone('chest').rotation.x * 0.6, -this.bone('chest').rotation.y * 0.75, 0], 12, dt);
    this.turn('cloak', [0.1 + 0.4 * speed + (action === 'strike' && attackId === 'rush' ? 0.8 : 0) + 0.05 * Math.sin(this.time * 1.9), 0, 0], 6, dt);
    this.turn('apron', [Math.min(0.02, 0.86 * Math.min(this.bone('legL').rotation.x, this.bone('legR').rotation.x)), 0, 0], 24, dt);
    this.turn('skirt', [-this.bone('hips').rotation.x * 0.6, 0, 0], 12, dt);
    return action === 'move' ? bounce : 0;
  }

  /** A inclinação a que a cabeça do martelo pousa no chão, à altura a que a mão está. */
  #steepest(): number {
    const hand = this.root.worldToLocal(this.bone('hammer').getWorldPosition(HAND));
    const drop = (length: number, tilt: number) => Math.asin(clamp((hand.y - 0.02) / length, -0.9, 0.95)) - tilt;
    // Ou pousa a boca do sino, ou o espigão da ponta.
    return Math.min(drop(1.6, 0.25), drop(1.76, 0));
  }
}
