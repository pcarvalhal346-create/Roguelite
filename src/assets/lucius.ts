import {
  BoxGeometry, ConeGeometry, CylinderGeometry, type Group, IcosahedronGeometry, MeshLambertMaterial, TorusGeometry,
} from 'three';
import { damp } from '../core/math.ts';
import { mesh, part } from './parts.ts';
import { type CharacterPose, joint, ProceduralRig, reach } from './rig.ts';

const COAT = 0x4f6fe0;
const COAT_DARK = 0x3d56bd;
const MANTLE = 0x8b68f0;
const TRIM = 0xe9b955;
const SKIN = 0xeebf9d;
const HAIR = 0xe6ecfa;
const BOOT = 0x6b5078;
const TROUSERS = 0x7075ad;

/** Lucius provisório: casaco azul, cabelo prateado e um mostrador partido a flutuar nas costas. */
export class LuciusRig extends ProceduralRig {
  readonly #body: Group;
  readonly #torso: Group;
  readonly #head: Group;
  readonly #skirt: Group;
  readonly #scarf: Group;
  readonly #dial: Group;
  readonly #arms: [Group, Group];
  readonly #legs: [Group, Group];
  #stride = 0;
  #time = 0;
  #castLeft = 0;
  #castArm: 0 | 1 = 0;
  #dialSpin = 0;

  constructor() {
    super();
    const m = this.material;
    this.#body = joint(this.root, 0, 0, 0);

    const leg = (x: number): Group => {
      const pivot = joint(this.#body, x, 0.74, 0);
      pivot.add(
        mesh(m, [
          part(new CylinderGeometry(0.12, 0.1, 0.42, 6), TROUSERS, { at: [0, -0.2, 0] }),
          part(new CylinderGeometry(0.14, 0.12, 0.34, 6), BOOT, { at: [0, -0.54, 0] }),
          part(new CylinderGeometry(0.155, 0.155, 0.05, 6), TRIM, { at: [0, -0.38, 0] }),
          part(new BoxGeometry(0.2, 0.1, 0.32), BOOT, { at: [0, -0.69, 0.06] }),
        ]),
      );
      return pivot;
    };
    this.#legs = [leg(-0.15), leg(0.15)];

    this.#torso = joint(this.#body, 0, 0.74, 0);
    this.#torso.add(
      mesh(m, [
        part(new CylinderGeometry(0.27, 0.21, 0.52, 7), COAT, { at: [0, 0.27, 0] }),
        part(new CylinderGeometry(0.225, 0.225, 0.07, 7), TRIM, { at: [0, 0.03, 0] }),
        part(new BoxGeometry(0.07, 0.44, 0.03), TRIM, { at: [0, 0.27, 0.235], rotate: [0.1, 0, 0] }),
        part(new CylinderGeometry(0.17, 0.42, 0.24, 7), MANTLE, { at: [0, 0.49, -0.01] }),
        part(new CylinderGeometry(0.43, 0.44, 0.04, 7), TRIM, { at: [0, 0.36, -0.01] }),
        part(new CylinderGeometry(0.2, 0.2, 0.13, 7), MANTLE, { at: [0, 0.63, 0] }),
      ]),
    );

    this.#skirt = joint(this.#torso, 0, 0.02, 0);
    this.#skirt.add(
      mesh(m, [
        // Aba aberta à frente, para as pernas se lerem em corrida.
        part(new CylinderGeometry(0.23, 0.4, 0.5, 7, 1, false, 0.55, Math.PI * 2 - 1.1), COAT_DARK, { at: [0, -0.24, 0] }),
        part(new CylinderGeometry(0.4, 0.41, 0.045, 7, 1, false, 0.55, Math.PI * 2 - 1.1), TRIM, { at: [0, -0.48, 0] }),
      ]),
    );

    this.#scarf = joint(this.#torso, 0, 0.6, -0.17);
    this.#scarf.add(
      mesh(m, [
        part(new BoxGeometry(0.15, 0.62, 0.04), MANTLE, { at: [-0.1, -0.31, -0.02], rotate: [0, 0, -0.12] }),
        part(new BoxGeometry(0.13, 0.48, 0.04), MANTLE, { at: [0.1, -0.24, -0.03], rotate: [0, 0, 0.16] }),
      ]),
    );

    this.#head = joint(this.#torso, 0, 0.72, 0);
    const spikes: [number, number, number, number, number][] = [
      [0, 0.38, -0.06, -0.35, 0], [-0.16, 0.34, -0.02, -0.2, 0.5], [0.17, 0.33, -0.04, -0.3, -0.55],
      [0, 0.24, -0.25, -1.5, 0], [-0.19, 0.16, -0.18, -1.7, 0.6], [0.2, 0.17, -0.17, -1.6, -0.6],
      [0.08, 0.35, 0.16, 0.9, -0.3], [-0.12, 0.33, 0.17, 1.0, 0.35],
    ];
    this.#head.add(
      mesh(m, [
        part(new IcosahedronGeometry(0.245, 1), SKIN, { at: [0, 0.18, 0.02], scale: [0.95, 1, 0.95] }),
        part(new IcosahedronGeometry(0.275, 1), HAIR, { at: [0, 0.27, -0.07], scale: [1, 0.86, 0.95] }),
        ...spikes.map(([x, y, z, rx, rz]) =>
          part(new ConeGeometry(0.095, 0.26, 5), HAIR, { at: [x, y, z], rotate: [rx, 0, rz] }),
        ),
        part(new BoxGeometry(0.045, 0.07, 0.02), 0x2b2f55, { at: [-0.09, 0.17, 0.245] }),
        part(new BoxGeometry(0.045, 0.07, 0.02), 0xe0a030, { at: [0.09, 0.17, 0.245] }),
      ]),
    );

    const arm = (x: number): Group => {
      const pivot = joint(this.#torso, x, 0.44, 0);
      pivot.add(
        mesh(m, [
          part(new CylinderGeometry(0.085, 0.1, 0.4, 6), COAT, { at: [0, -0.2, 0] }),
          part(new CylinderGeometry(0.115, 0.115, 0.06, 6), TRIM, { at: [0, -0.39, 0] }),
          part(new IcosahedronGeometry(0.075, 0), SKIN, { at: [0, -0.47, 0] }),
        ]),
      );
      return pivot;
    };
    this.#arms = [arm(-0.32), arm(0.32)];

    this.#dial = joint(this.#torso, 0, 0.42, -0.42);
    this.#dial.rotation.x = -0.12;
    const gold = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xc07a18, emissiveIntensity: 0.75 });
    const ticks = Array.from({ length: 10 }, (_, i) => {
      const a = 0.35 + (i / 12) * Math.PI * 2;
      const long = i % 3 === 0;
      return part(new BoxGeometry(0.035, long ? 0.16 : 0.09, 0.035), TRIM, {
        at: [Math.cos(a) * (long ? 0.4 : 0.43), Math.sin(a) * (long ? 0.4 : 0.43), 0],
        rotate: [0, 0, a - Math.PI / 2],
      });
    });
    this.#dial.add(
      mesh(gold, [
        part(new TorusGeometry(0.5, 0.028, 4, 26, Math.PI * 1.62), TRIM, { rotate: [0, 0, 0.35] }),
        ...ticks,
        part(new BoxGeometry(0.035, 0.34, 0.03), 0xfff0c0, { at: [0, 0.13, 0] }),
        part(new BoxGeometry(0.035, 0.22, 0.03), 0xfff0c0, { at: [0.09, 0.03, 0], rotate: [0, 0, -1.2] }),
      ]),
    );

    this.root.scale.setScalar(1.12);
    this.addSilhouette(0x8fb8ff);
  }

  cast(): void {
    this.#castLeft = 1;
    this.#castArm = this.#castArm === 0 ? 1 : 0;
    this.#dialSpin += 7;
  }

  update(pose: CharacterPose, dt: number): void {
    this.updateFlash(dt);
    this.#time += dt;
    this.#castLeft = Math.max(0, this.#castLeft - dt * 3.4);
    this.#dialSpin *= 1 - damp(3, dt);
    this.#dial.rotation.z += (0.25 + this.#dialSpin) * dt;

    const breathe = Math.sin(this.#time * 2.2);
    if (pose.action === 'dead') {
      reach(this.#body, -1.45, 0, 0.2, 6, dt);
      this.#body.position.y += (0.18 - this.#body.position.y) * damp(6, dt);
      for (const limb of [...this.#arms, ...this.#legs]) reach(limb, 0.3, 0, 0, 5, dt);
      return;
    }

    if (pose.action === 'dodge') {
      reach(this.#body, 0.75, 0, 0, 40, dt);
      this.#body.position.y = -0.12;
      reach(this.#torso, 0.2, 0, 0, 40, dt);
      this.#arms.forEach((arm, i) => reach(arm, 1.3, 0, i ? 0.4 : -0.4, 40, dt));
      reach(this.#legs[0], 0.9, 0, 0, 40, dt);
      reach(this.#legs[1], -0.7, 0, 0, 40, dt);
      reach(this.#scarf, 1.5, 0, 0, 40, dt);
      reach(this.#skirt, 0.5, 0, 0, 40, dt);
      return;
    }

    const { speed, forward } = pose;
    this.#stride += dt * 13.5 * speed * (forward < -0.2 ? -1 : 1);
    const swing = Math.sin(this.#stride) * speed;
    reach(this.#body, 0.14 * speed * forward, 0, 0, 18, dt);
    this.#body.position.y = Math.abs(Math.cos(this.#stride)) * 0.075 * speed + breathe * 0.008;
    this.#legs[0].rotation.set(swing * 0.95, 0, 0);
    this.#legs[1].rotation.set(-swing * 0.95, 0, 0);

    const cast = this.#castLeft ** 1.5;
    const twist = (this.#castArm ? 0.5 : -0.5) * cast;
    reach(this.#torso, 0.03 * breathe, twist + swing * 0.12, 0, 30, dt);
    this.#arms.forEach((arm, i) => {
      const casting = i === this.#castArm && this.#castLeft > 0.08;
      const side = i ? 1 : -1;
      if (casting) reach(arm, -1.65, 0, side * 0.1, 60, dt);
      else reach(arm, (i ? 1 : -1) * swing * 0.8 - 0.1, 0, side * (0.2 + breathe * 0.02), 22, dt);
    });
    this.#head.rotation.x = -0.1 * speed + breathe * 0.02;
    this.#scarf.rotation.x = 0.25 + speed * 0.85 + Math.sin(this.#time * 9) * 0.1 * speed + breathe * 0.04;
    this.#skirt.rotation.x = 0.05 + speed * 0.28 + Math.sin(this.#stride * 2) * 0.05 * speed;
  }
}
