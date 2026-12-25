import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { clamp, smoothstep } from '../core/math.ts';
import { CharacterBlueprint } from './character-model.ts';
import { arcOutline, bevelPrism, lathe, part, taperedTube, type Triple } from './geometry.ts';
import { HumanoidRig } from './humanoid.ts';
import { PALETTE } from './palette.ts';
import type { CharacterPose } from './rig.ts';

const BARK = 0x3d3358;
const BARK_LIGHT = 0x7a6a92;
const BARK_DARK = 0x262040;
const HORN = 0xb9aebb;
const HORN_LIGHT = 0xece2dc;
const MASK = 0xe6dccb;

/** Eco Errante: o que restou de alguém depois de muitas voltas ao mesmo dia. Casca, galhada e meia máscara de mostrador. */
const blueprint = new CharacterBlueprint()
  .bone('hips', null, 0, 0.8, 0)
  .bone('spine', 'hips', 0, 0.06, 0)
  .bone('chest', 'spine', 0, 0.26, 0.02)
  .bone('head', 'chest', 0, 0.32, 0.14)
  .bone('mane', 'chest', 0, 0.24, -0.1)
  .bone('tail', 'hips', 0, 0.02, -0.12)
  .bone('armL', 'chest', 0.27, 0.18, 0)
  .bone('foreL', 'armL', 0, -0.4, 0)
  .bone('armR', 'chest', -0.27, 0.18, 0)
  .bone('foreR', 'armR', 0, -0.4, 0)
  .bone('legL', 'hips', 0.12, -0.02, 0)
  .bone('shinL', 'legL', 0, -0.36, 0)
  .bone('footL', 'shinL', 0, -0.34, 0)
  .bone('legR', 'hips', -0.12, -0.02, 0)
  .bone('shinR', 'legR', 0, -0.36, 0)
  .bone('footR', 'shinR', 0, -0.34, 0);

blueprint.add('hips', [part(lathe([[0.1, -0.14], [0.17, -0.06], [0.16, 0.06], [0.11, 0.12]], 10), BARK, { scale: [1, 1, 0.85], flat: true })]);
blueprint.add('spine', [part(taperedTube([[0, -0.02, -0.02], [0, 0.12, -0.05], [0, 0.26, -0.01]], (t) => 0.1 + 0.05 * t, { segments: 6, sides: 8 }), BARK_DARK)]);
blueprint.add('chest', [
  // Costelas abertas à volta de um resto de brasa.
  part(new IcosahedronGeometry(0.11, 0), PALETTE.ember, { at: [0, 0.06, 0.06], glow: 1, scale: [0.8, 1.2, 0.8] }),
  ...[-0.06, 0.05, 0.16].flatMap((y, i) => [-1, 1].map((side) => part(taperedTube([[0, y + 0.05, -0.17], [side * 0.22, y + 0.03, -0.08], [side * 0.22, y - 0.02, 0.1], [side * 0.05, y - 0.05, 0.2]], (t) => 0.036 - 0.018 * t + i * 0.003, { segments: 9, sides: 6 }), BARK, { top: BARK_LIGHT }))),
  part(taperedTube([[0, -0.12, -0.17], [0, 0.08, -0.21], [0, 0.26, -0.14], [0, 0.34, 0.02]], (t) => 0.075 - 0.02 * t, { segments: 8, sides: 7 }), BARK, { top: BARK_LIGHT }),
  part(taperedTube([[-0.3, 0.2, 0], [0, 0.28, -0.04], [0.3, 0.2, 0]], (t) => 0.05 + 0.04 * Math.sin(t * Math.PI), { segments: 8, sides: 7 }), BARK, { top: BARK_LIGHT }),
  // Espinhos nas costas, como ponteiros partidos.
  ...[[0, 0.3, 0.3], [-0.1, 0.2, 0.22], [0.11, 0.16, 0.24], [0.02, 0.04, 0.18]].map(([x, y, h]) => part(new ConeGeometry(0.035, h!, 4), HORN, { at: [x!, y! + 0.03, -0.24], rotate: [-0.95, 0, x! * -2.4], flat: true, top: HORN_LIGHT })),
]);

const antler = (side: 1 | -1): ReturnType<typeof part>[] => {
  const beam: Triple[] = [[side * 0.06, 0.2, -0.02], [side * 0.2, 0.36, -0.1], [side * 0.27, 0.56, -0.08], [side * 0.2, 0.76, 0.02]];
  const tine = (from: Triple, to: Triple, r: number) => part(taperedTube([from, [(from[0] + to[0]) / 2 + side * 0.03, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], (t) => r * (1 - t * 0.86), { segments: 5, sides: 5 }), HORN, { top: HORN_LIGHT });
  return [
    part(taperedTube(beam, (t) => 0.034 * (1 - t * 0.8), { segments: 12, sides: 6 }), HORN, { top: HORN_LIGHT }),
    tine([side * 0.17, 0.33, -0.08], [side * 0.22, 0.44, 0.13], 0.024),
    tine([side * 0.25, 0.5, -0.09], [side * 0.44, 0.62, -0.06], 0.024),
    tine([side * 0.26, 0.6, -0.07], [side * 0.36, 0.8, -0.14], 0.02),
  ];
};
blueprint.add('head', [
  part(lathe([[0.04, -0.12], [0.1, -0.05], [0.125, 0.06], [0.11, 0.17], [0.05, 0.23]], 9), BARK_DARK, { scale: [0.92, 1, 1.15], flat: true }),
  // Meia máscara: um mostrador rachado, com o buraco de um só olho.
  part(bevelPrism(arcOutline(0.035, 0.135, 0.5, 5.1, 12), 0.03, 0.006), MASK, { at: [0.012, 0.07, 0.115], rotate: [-0.12, 0, 0] }),
  ...Array.from({ length: 7 }, (_, i) => {
    const a = 0.75 + i * 0.62;
    return part(new BoxGeometry(0.03, 0.009, 0.012), PALETTE.brass, { at: [0.012 + Math.cos(a) * 0.112, 0.07 + Math.sin(a) * 0.112, 0.148], rotate: [0, 0, a], metal: 0.8 });
  }),
  part(new SphereGeometry(0.03, 10, 8), PALETTE.ember, { at: [0.012, 0.07, 0.13], glow: 1, scale: [1, 1, 0.7] }),
  part(new SphereGeometry(0.018, 8, 6), PALETTE.ember, { at: [0.098, 0.1, 0.105], glow: 1 }),
  part(taperedTube([[-0.05, -0.06, 0.12], [0, -0.1, 0.17], [0.05, -0.06, 0.12]], () => 0.013, { segments: 5, sides: 4 }), HORN),
  ...antler(1),
  ...antler(-1),
]);
blueprint.add('mane', Array.from({ length: 6 }, (_, i) => {
  const x = (i - 2.5) * 0.08;
  return part(taperedTube([[x, 0.02, 0], [x * 1.5, -0.16, -0.13], [x * 1.9, -0.42 - (i % 2) * 0.14, -0.16]], (t) => 0.05 * (1 - t ** 2 * 0.94), { segments: 6, sides: 5, squash: 0.5 }), i % 2 ? 0x8a5a3c : 0xb9773c, { top: 0xe0a24c });
}));
blueprint.add('tail', Array.from({ length: 4 }, (_, i) => {
  const x = (i - 1.5) * 0.075;
  return part(taperedTube([[x, 0, 0], [x * 1.4, -0.2, -0.07], [x * 2, -0.46 - (i % 2) * 0.08, -0.05]], (t) => 0.055 * (1 - t ** 2 * 0.92), { segments: 5, sides: 5, squash: 0.4 }), i % 2 ? BARK_DARK : 0x8a5a3c, { top: 0xb9773c });
}));

for (const side of ['L', 'R'] as const) {
  const sign = side === 'L' ? 1 : -1;
  const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.33) / 0.13, 0, 1) };
  blueprint.add(`arm${side}`, [
    part(taperedTube([[0, 0.04, 0], [sign * 0.02, -0.18, -0.02], [0, -0.4, 0], [0, -0.72, 0.03]], (t) => 0.07 - 0.02 * t + 0.02 * Math.sin(t * 9) * (1 - t), { segments: 12, sides: 7 }), BARK, { top: BARK_LIGHT }),
  ], elbow);
  blueprint.add(`fore${side}`, [
    part(new ConeGeometry(0.03, 0.2, 4), HORN, { at: [sign * 0.02, 0.02, -0.1], rotate: [-1.9, 0, 0], flat: true }),
    // Mãos grandes demais, com dedos de raiz.
    part(new SphereGeometry(0.07, 9, 7), BARK, { at: [0, -0.38, 0.03], scale: [0.95, 1.1, 0.8] }),
    ...[-1, 0, 1].map((k) => part(taperedTube([[k * 0.035, -0.4, 0.05], [k * 0.07, -0.5, 0.11], [k * 0.075, -0.63, 0.08]], (t) => 0.026 * (1 - t * 0.9), { segments: 5, sides: 5 }), HORN, { top: HORN_LIGHT })),
    part(taperedTube([[sign * -0.06, -0.36, 0.04], [sign * -0.12, -0.44, 0.09], [sign * -0.09, -0.53, 0.1]], (t) => 0.022 * (1 - t * 0.9), { segments: 4, sides: 5 }), HORN),
  ]);
  const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - 0.3) / 0.12, 0, 1) };
  blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.04, 0], [0, -0.16, 0.02], [0, -0.36, 0], [0, -0.56, 0]], (t) => 0.095 - 0.05 * t, { segments: 9, sides: 7 }), BARK, { top: BARK_LIGHT })], knee);
  blueprint.add(`shin${side}`, [part(taperedTube([[0, 0, 0.01], [0, -0.18, -0.02], [0, -0.34, 0]], (t) => 0.056 - 0.02 * t, { segments: 6, sides: 6 }), BARK_DARK)]);
  blueprint.add(`foot${side}`, [
    part(new SphereGeometry(0.055, 9, 6), BARK, { at: [0, -0.02, 0.03], scale: [1, 0.7, 1.5] }),
    ...[-1, 0, 1].map((k) => part(new ConeGeometry(0.02, 0.12, 4), HORN, { at: [k * 0.035, -0.035, 0.13], rotate: [Math.PI / 2, 0, 0], flat: true })),
  ]);
}
blueprint.add('hips', [part(new CylinderGeometry(0.02, 0.02, 0.02, 4), BARK_DARK, { at: [0, 0, 0] })]);
blueprint.add('chest', [part(new TorusGeometry(0.1, 0.012, 5, 14, 4.2), PALETTE.brass, { at: [0, 0.06, 0.12], metal: 0.8 })]);

export class ErrantRig extends HumanoidRig {
  constructor() {
    super(blueprint, { outline: 0.0085, silhouette: 0xff9a66 }, 1.16, { drop: 0.02, thigh: 0.36, shin: 0.34, sole: 0.058 });
  }

  protected animate(pose: CharacterPose, dt: number): number {
    const { speed, action, progress } = pose;
    this.stride += dt * 13 * speed * (pose.forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.stride) * speed;
    const step = Math.cos(this.stride);
    const breath = Math.sin(this.time * 2.6);
    const { uHeat } = this.model.material.toon;
    uHeat.value = action === 'windup' ? 1 + progress * 1.2 : 0.85 + 0.2 * breath;

    const legs = (left: number, leftBend: number, right: number, rightBend: number, rate = 24) => {
      this.limb('leg', 'L', [[left, 0.16, 0.1], leftBend], rate, dt);
      this.limb('leg', 'R', [[right, -0.16, -0.1], rightBend], rate, dt);
    };
    const idle = 1 - speed;
    let lift = 0;
    if (action === 'windup') {
      // Encolhe-se até quase tocar no chão, com os braços atrás, e treme.
      const t = smoothstep(progress * 1.5);
      const shake = Math.sin(this.time * 46) * 0.04 * t;
      this.turn('hips', [0.75 * t, shake, 0], 20, dt);
      this.turn('chest', [0.3 * t, 0, shake], 20, dt);
      this.limb('arm', 'L', [[1.25 * t, 0, 0.55], -0.5], 18, dt);
      this.limb('arm', 'R', [[1.25 * t, 0, -0.55], -0.5], 18, dt);
      legs(-1.5 * t, 2 * t, -1.1 * t, 2 * t);
    } else if (action === 'recover') {
      // Cai com as duas garras cravadas e demora a arrancá-las.
      const left = 1 - smoothstep((progress - 0.5) / 0.5);
      this.turn('hips', [0.9 * left + 0.2, 0, 0], 40, dt);
      this.turn('chest', [0.35 * left, 0, 0], 40, dt);
      this.limb('arm', 'L', [[-2.15 * left - 0.2, 0, 0.35], -0.3], 45, dt);
      this.limb('arm', 'R', [[-2.05 * left - 0.2, 0, -0.35], -0.3], 45, dt);
      legs(-1.2 * left, 1.7 * left, 0.5 * left, 0.9 * left, 36);
    } else if (action === 'stunned') {
      this.turn('hips', [0.3, 0, Math.sin(this.time * 6) * 0.12], 14, dt);
      this.turn('chest', [0.3, Math.sin(this.time * 3) * 0.2, 0], 12, dt);
      this.limb('arm', 'L', [[-0.5, 0, 0.3], -0.4], 12, dt);
      this.limb('arm', 'R', [[-0.4, 0, -0.3], -0.4], 12, dt);
      legs(-0.55, 0.9, -0.2, 0.6);
    } else {
      // Corre quase de gatas.
      this.turn('hips', [0.3 + 0.42 * speed * Math.sign(pose.forward || 1), swing * 0.14, 0], 14, dt);
      this.turn('chest', [0.16 + 0.05 * breath, -swing * 0.2, 0.05 * Math.sin(this.time * 0.9) * idle], 12, dt);
      this.limb('arm', 'L', [[-0.62 - 0.35 * speed + swing * 0.95, 0, 0.2 + 0.06 * breath], -0.42 - 0.3 * speed], 14, dt);
      this.limb('arm', 'R', [[-0.62 - 0.35 * speed - swing * 0.95, 0, -0.2 - 0.06 * breath], -0.42 - 0.3 * speed], 14, dt);
      legs(
        -0.45 - swing * 0.95, 0.75 + Math.max(0, step) * 0.9 * speed,
        -0.32 + swing * 0.95, 0.7 + Math.max(0, -step) * 0.9 * speed,
      );
      lift = Math.abs(step) * 0.08 * speed;
    }
    const lean = this.bone('hips').rotation.x + this.bone('chest').rotation.x;
    // A cabeça fica sempre a olhar em frente, e de vez em quando dá um esticão, como um ponteiro.
    const twitch = Math.sin(this.time * 1.3) ** 21 * 0.6;
    this.turn('head', [-lean * 0.85, 0, 0.12 * breath + twitch], 20, dt);
    this.turn('mane', [0.15 + 0.7 * speed + 0.05 * breath, 0, 0], 7, dt);
    this.turn('tail', [0.1 + 0.6 * speed - this.bone('hips').rotation.x * 0.4, 0, 0], 7, dt);
    return lift;
  }
}
