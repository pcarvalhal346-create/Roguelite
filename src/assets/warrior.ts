import {
  BoxGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, type Euler, type Group, MeshBasicMaterial,
  TetrahedronGeometry, type Vector3,
} from 'three';
import { clamp, damp, smoothstep } from '../core/math.ts';
import { PALETTE } from '../rendering/palette.ts';
import { mesh, part } from './parts.ts';
import { type CharacterPose, joint, ProceduralRig, reach } from './rig.ts';

const STEEL = 0xbcc4de;
const PLATE = 0x8a91ba;
const DARK = 0x54567d;
const CLOTH = 0xa8405a;
const BLADE = 0xeef1fa;

/** Ângulo do braço em que a ponta da espada roça o chão sem o atravessar. */
const SWORD_REST = -0.8;

/** Guarda Esquecido provisório: armadura oca, espada larga e um ombro que se está a desfazer. */
export class WarriorRig extends ProceduralRig {
  readonly #body: Group;
  readonly #torso: Group;
  readonly #head: Group;
  readonly #sword: Group;
  readonly #shield: Group;
  readonly #legs: [Group, Group];
  readonly #shards: Group;
  readonly #glow = new MeshBasicMaterial({ vertexColors: true });
  /** Pose no instante da morte, de onde as peças partem. */
  #rest: { position: Vector3; rotation: Euler }[] | null = null;
  #stride = Math.random() * 6;
  #time = Math.random() * 6;

  constructor() {
    super();
    const m = this.material;
    this.#body = joint(this.root, 0, 0, 0);

    const leg = (x: number): Group => {
      const pivot = joint(this.#body, x, 0.82, 0);
      pivot.add(
        mesh(m, [
          part(new CylinderGeometry(0.17, 0.15, 0.42, 6), DARK, { at: [0, -0.2, 0] }),
          part(new CylinderGeometry(0.16, 0.2, 0.4, 6), PLATE, { at: [0, -0.56, 0] }),
          part(new BoxGeometry(0.28, 0.12, 0.42), STEEL, { at: [0, -0.76, 0.06] }),
        ]),
      );
      return pivot;
    };
    this.#legs = [leg(-0.24), leg(0.24)];

    this.#torso = joint(this.#body, 0, 0.82, 0);
    this.#torso.add(
      mesh(m, [
        part(new CylinderGeometry(0.5, 0.34, 0.72, 6), PLATE, { at: [0, 0.4, 0], scale: [1, 1, 0.78] }),
        part(new CylinderGeometry(0.36, 0.38, 0.14, 6), DARK, { at: [0, 0.02, 0], scale: [1, 1, 0.8] }),
        part(new BoxGeometry(0.34, 0.8, 0.05), CLOTH, { at: [0, -0.1, 0.33], rotate: [-0.05, 0, 0] }),
        part(new BoxGeometry(0.4, 0.95, 0.05), CLOTH, { at: [0, -0.12, -0.33], rotate: [0.08, 0, 0] }),
        part(new BoxGeometry(0.2, 0.34, 0.06), STEEL, { at: [0, 0.5, 0.39], rotate: [-0.15, 0, 0] }),
        part(new DodecahedronGeometry(0.34), STEEL, { at: [0.56, 0.72, 0], scale: [1, 0.85, 1] }),
        part(new ConeGeometry(0.11, 0.3, 5), STEEL, { at: [0.7, 0.98, 0], rotate: [0, 0, -0.5] }),
        part(new DodecahedronGeometry(0.22), DARK, { at: [-0.5, 0.68, 0] }),
      ]),
    );

    this.#head = joint(this.#torso, 0, 0.82, 0.03);
    this.#head.add(
      mesh(m, [
        part(new CylinderGeometry(0.22, 0.26, 0.4, 6), STEEL, { at: [0, 0.18, 0], rotate: [0, Math.PI / 6, 0] }),
        part(new ConeGeometry(0.25, 0.22, 6), STEEL, { at: [0, 0.48, 0], rotate: [0, Math.PI / 6, 0] }),
        part(new BoxGeometry(0.05, 0.3, 0.5), CLOTH, { at: [0, 0.55, -0.06], rotate: [-0.2, 0, 0] }),
      ]),
    );
    this.#head.add(
      mesh(this.#glow, [
        part(new BoxGeometry(0.28, 0.055, 0.03), PALETTE.ember, { at: [0, 0.22, 0.225] }),
        part(new BoxGeometry(0.045, 0.2, 0.03), PALETTE.ember, { at: [0, 0.12, 0.23] }),
      ]),
    );

    // O pulso roda a espada: em repouso arrasta-a, ao preparar levanta-a.
    this.#sword = joint(this.#torso, 0.6, 0.62, 0);
    this.#sword.add(
      mesh(m, [
        part(new CylinderGeometry(0.12, 0.13, 0.58, 6), DARK, { at: [0, -0.28, 0] }),
        part(new CylinderGeometry(0.15, 0.13, 0.24, 6), PLATE, { at: [0, -0.46, 0] }),
        part(new BoxGeometry(0.44, 0.09, 0.12), DARK, { at: [0, -0.62, 0.12], rotate: [0.35, 0, 0] }),
        part(new BoxGeometry(0.22, 1.35, 0.06), BLADE, { at: [0, -1.28, 0.37], rotate: [-0.35, 0, 0] }),
        part(new ConeGeometry(0.155, 0.3, 4), BLADE, { at: [0, -2.05, 0.65], rotate: [Math.PI - 0.35, 0, 0], scale: [1, 1, 0.28] }),
      ]),
    );

    this.#shield = joint(this.#torso, -0.55, 0.6, 0);
    this.#shield.add(
      mesh(m, [
        part(new CylinderGeometry(0.11, 0.12, 0.6, 6), DARK, { at: [0, -0.28, 0] }),
        part(new CylinderGeometry(0.36, 0.36, 0.07, 6), PLATE, { at: [-0.14, -0.46, 0.08], rotate: [0, 0, Math.PI / 2] }),
        part(new CylinderGeometry(0.15, 0.2, 0.08, 6), STEEL, { at: [-0.2, -0.46, 0.08], rotate: [0, 0, Math.PI / 2] }),
      ]),
    );

    this.#shards = joint(this.#torso, -0.58, 0.85, 0);
    this.#shards.add(
      mesh(m, [
        part(new TetrahedronGeometry(0.15), STEEL, { at: [0, 0.05, 0.1] }),
        part(new TetrahedronGeometry(0.11), PLATE, { at: [-0.24, 0.24, -0.06], rotate: [1, 0.4, 0] }),
        part(new TetrahedronGeometry(0.08), STEEL, { at: [-0.1, 0.46, 0.04], rotate: [0.3, 1, 0.6] }),
        part(new TetrahedronGeometry(0.06), PLATE, { at: [-0.32, 0.55, 0.1], rotate: [1.3, 0, 0.6] }),
      ]),
    );

    this.addSilhouette(0xff9a66);
  }

  update(pose: CharacterPose, dt: number): void {
    this.updateFlash(dt);
    this.#time += dt;
    this.#shards.position.y = 0.85 + Math.sin(this.#time * 1.7) * 0.06;
    this.#shards.rotation.y = Math.sin(this.#time * 0.9) * 0.5;

    if (pose.action === 'dead') return this.#dissolve(pose.progress);

    const { speed, action } = pose;
    this.#stride += dt * 9.5 * speed;
    const swing = Math.sin(this.#stride) * speed;
    const settle = Math.sin(this.#time * 1.6);
    let lift = Math.abs(Math.cos(this.#stride)) * 0.08 * speed;
    this.#legs[0].rotation.x = swing * 0.75;
    this.#legs[1].rotation.x = -swing * 0.75;
    this.#glow.color.setScalar(action === 'windup' ? 1.2 + pose.progress * 1.6 : 1);

    if (action === 'windup' && pose.attackId === 'slash') {
      const t = smoothstep(pose.progress * 1.6);
      reach(this.#torso, -0.12 * t, -0.75 * t, 0, 22, dt);
      reach(this.#sword, -2.5 * t, 0, 0.55 * t, 22, dt);
      reach(this.#shield, -0.8 * t, 0, 0, 16, dt);
      reach(this.#body, 0, 0, 0, 14, dt);
    } else if (action === 'windup') {
      // Investida: agacha-se e aponta a lâmina.
      lift = -0.16 * smoothstep(pose.progress * 2);
      reach(this.#body, 0.3, 0, 0, 14, dt);
      reach(this.#torso, 0.15, -0.55, 0, 14, dt);
      reach(this.#sword, -1.3, 0.4, 0.15, 14, dt);
      reach(this.#shield, -1.2, 0, 0, 14, dt);
      this.#legs[0].rotation.x = -0.7;
      this.#legs[1].rotation.x = 0.6;
    } else if (action === 'strike') {
      reach(this.#body, 0.5, 0, 0, 40, dt);
      reach(this.#torso, 0.1, 0.35, 0, 40, dt);
      reach(this.#sword, -1.35, 0, 0, 50, dt);
      reach(this.#shield, 0.8, 0, -0.3, 30, dt);
      this.#legs[0].rotation.x = 0.9;
      this.#legs[1].rotation.x = -0.9;
    } else if (action === 'recover') {
      const back = smoothstep((pose.progress - 0.45) / 0.55);
      const slash = pose.attackId === 'slash' ? 1 : 0;
      reach(this.#body, 0.2 * (1 - back), 0, 0, 24, dt);
      reach(this.#torso, 0.2 * (1 - back), 0.95 * slash * (1 - back), 0, 34, dt);
      reach(this.#sword, SWORD_REST - 0.45 * (1 - back), 0, -0.3 * slash * (1 - back), 38, dt);
      reach(this.#shield, 0, 0, 0, 10, dt);
    } else if (action === 'stunned') {
      reach(this.#body, 0.22, 0, Math.sin(this.#time * 5) * 0.09, 14, dt);
      reach(this.#torso, 0.25, 0, 0, 12, dt);
      reach(this.#sword, SWORD_REST - 0.55, 0, 0.1, 12, dt);
      reach(this.#shield, 0.15, 0, 0, 12, dt);
    } else {
      reach(this.#body, 0.16 * speed, 0, 0, 12, dt);
      reach(this.#torso, 0.02 * settle, swing * 0.14, 0, 14, dt);
      reach(this.#sword, SWORD_REST - 0.2 * speed - swing * 0.12, 0, 0.1, 14, dt);
      reach(this.#shield, -0.45 + swing * 0.35, 0, -0.06, 14, dt);
    }
    this.#head.rotation.x = action === 'stunned' ? 0.45 : settle * 0.03;
    this.#body.position.y += (lift - this.#body.position.y) * damp(24, dt);
  }

  /** Não cai: as peças soltam-se e sobem, como se o guarda nunca tivesse existido. */
  #dissolve(progress: number): void {
    const pieces = [this.#head, this.#sword, this.#shield, this.#shards, ...this.#legs];
    this.#rest ??= pieces.map((p) => ({ position: p.position.clone(), rotation: p.rotation.clone() }));
    const t = smoothstep(progress);
    pieces.forEach((piece, i) => {
      const { position, rotation } = this.#rest![i]!;
      const angle = i * 2.4;
      const rise = progress * (0.8 + i * 0.12);
      piece.position.set(
        position.x + Math.cos(angle) * t * 0.6,
        position.y + rise,
        position.z + Math.sin(angle) * t * 0.6,
      );
      piece.rotation.set(
        rotation.x + Math.cos(angle) * progress * 2.4,
        rotation.y,
        rotation.z + Math.sin(angle) * progress * 2.8,
      );
      piece.scale.setScalar(clamp(1 - t * (1 + i * 0.08), 0.001, 1));
    });
    this.#body.position.y = t * 0.5;
    this.#body.scale.setScalar(clamp(1 - smoothstep((progress - 0.35) / 0.65), 0.001, 1));
    this.#glow.color.setScalar(1 - progress);
  }
}
