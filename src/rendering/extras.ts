import { CapsuleGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, type Object3D, OctahedronGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { capturePose, PoseGhost } from '../assets/character-model.ts';
import { bevelBox, bevelPrism, lathe, part } from '../assets/geometry.ts';
import { createCharacter } from '../assets/index.ts';
import { hologramMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import type { CharacterRig } from '../assets/rig.ts';
import { damp, lerpAngle } from '../core/math.ts';
import { actorAt, type CameraView, type ExtraConfig, type PropConfig, type PropKind, type Script } from '../story/script.ts';
import { glowSprite } from './glow.ts';
import { birdPieces } from '../assets/paper-bird.ts';
import { solid } from './tokens.ts';

/** Quanto tempo leva um eco a aparecer e a desaparecer. */
const FADE = 0.7;
const TURN = 10;

const within = (time: number, from = 0, until = Infinity): number => Math.min(1, Math.max(0, (time - from) / FADE), Math.max(0, (until - time) / FADE));

/** Alguém que só está em cena enquanto a cena dura. */
export class Extra {
  readonly config: ExtraConfig;
  readonly rig: CharacterRig;
  readonly #ghost: PoseGhost | null = null;
  readonly #hologram = hologramMaterial();
  #facing: number | null = null;

  constructor(parent: Object3D, config: ExtraConfig) {
    this.config = config;
    this.rig = createCharacter(config.model);
    this.rig.root.scale.multiplyScalar(config.size ?? 1);
    if (config.ghost) {
      this.#ghost = new PoseGhost(this.rig.body, this.#hologram.material);
      this.#ghost.mesh.renderOrder = 3;
      parent.add(this.#ghost.mesh);
    }
    parent.add(this.rig.root);
    if (this.rig.loose) parent.add(this.rig.loose);
  }

  update(time: number, dt: number): void {
    const { keys, from, until, ghost } = this.config;
    const { x, z, facing, vx, vz, act, haste } = actorAt(keys, time);
    const { root, body, loose } = this.rig;
    const shown = act === 'hidden' ? 0 : within(time, from, until);
    const moving = Math.hypot(vx, vz) > 0.05;
    const wanted = facing ?? (moving ? Math.atan2(vx, vz) : (this.#facing ?? 0));
    this.#facing = this.#facing === null ? wanted : lerpAngle(this.#facing, wanted, damp(TURN, dt));
    root.position.set(x, 0, z);
    root.rotation.y = this.#facing;
    const action = act === 'stand' || act === 'hold' || act === 'hidden' ? 'move' : act;
    this.rig.update({ action, progress: 1, speed: moving ? 0.5 + 0.5 * haste : 0, forward: 1, hand: act === 'hold' ? 1 : 0 }, dt);
    if (!ghost) {
      root.visible = shown > 0;
      if (loose) loose.visible = shown > 0;
      return;
    }
    root.updateWorldMatrix(true, true);
    this.#ghost!.show(capturePose(body));
    this.#ghost!.mesh.visible = shown > 0.01;
    root.visible = false;
    if (loose) loose.visible = false;
    this.#hologram.uniforms.uTime.value = time;
    this.#hologram.uniforms.uShown.value = shown;
  }

  dispose(): void {
    this.#ghost?.dispose();
    this.#hologram.material.dispose();
    this.rig.dispose();
  }
}

const PAPER = 0xf4e8cf;
const INK = 0x3a3056;

/** Um objeto por capítulo, a fazer o trabalho de um discurso. Medem-se em metros e olham para +z. */
const PROPS: Record<PropKind, () => ReturnType<typeof solid>> = {
  // Uma folha arrancada de um livro, com a margem escrita.
  page: () => solid([
    part(bevelPrism([[-0.19, -0.26], [0.14, -0.27], [0.2, -0.2], [0.17, -0.06], [0.2, 0.08], [0.17, 0.27], [-0.19, 0.26]], 0.008, 0.002), PAPER),
    ...[0.18, 0.13, 0.08, 0.03, -0.02, -0.07, -0.12].map((y, i) => part(bevelBox(0.2 - (i % 3) * 0.03, 0.008, 0.004, 0.001), INK, { at: [-0.05 - (i % 3) * 0.015, y, 0.012] })),
    ...[0.1, 0.06, 0.02].map((y) => part(bevelBox(0.05, 0.007, 0.004, 0.001), PALETTE.violet, { at: [0.115, y, 0.012], rotate: [0, 0, 0.2] })),
  ], 0.006),
  bird: () => solid(birdPieces(), 0.014),
  // Um sino de mesa, com sete velas gravadas à volta.
  bell: () => solid([
    part(lathe([[0.17, 0], [0.155, 0.05], [0.11, 0.17], [0.09, 0.24], [0.04, 0.28], [0, 0.285]], 22), PALETTE.brass, { metal: 1, top: PALETTE.goldBright }),
    part(new TorusGeometry(0.168, 0.012, 6, 26), PALETTE.goldBright, { rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    part(new CapsuleGeometry(0.022, 0.12, 4, 8), PALETTE.timber, { at: [0, 0.37, 0] }),
    ...Array.from({ length: 7 }, (_, i) => {
      const angle = (i - 3) * 0.36;
      return part(new CapsuleGeometry(0.0065, 0.035, 3, 6), PALETTE.goldBright, { at: [Math.sin(angle) * 0.152, 0.075, Math.cos(angle) * 0.152], glow: 0.7 });
    }),
  ], 0.008),
  mitten: () => solid([
    part(new SphereGeometry(0.1, 14, 10), 0xc8475a, { at: [0, 0.1, 0], scale: [0.82, 1.2, 0.5], top: 0xe87a80 }),
    part(new SphereGeometry(0.045, 10, 8), 0xc8475a, { at: [0.088, 0.06, 0.005], rotate: [0, 0, -0.7], scale: [0.7, 1.4, 0.7], top: 0xe87a80 }),
    part(new CylinderGeometry(0.066, 0.07, 0.07, 14), 0xf0dcc8, { at: [0, -0.035, 0], scale: [1, 1, 0.66] }),
    ...[-0.045, 0, 0.045].map((x) => part(new SphereGeometry(0.014, 6, 5), 0xf8f0ff, { at: [x, 0.11 + Math.abs(x), 0.05] })),
  ], 0.008),
  apple: () => solid([
    part(lathe([[0, 0], [0.05, -0.005], [0.105, 0.04], [0.125, 0.11], [0.1, 0.18], [0.05, 0.2], [0, 0.175]], 18), 0xc23a4c, { top: 0xf08a5a }),
    part(new CylinderGeometry(0.008, 0.011, 0.09, 5), PALETTE.timber, { at: [0.01, 0.215, 0], rotate: [0, 0, -0.25] }),
    part(bevelPrism([[0, 0], [0.06, 0.035], [0.12, 0.01], [0.06, -0.02]], 0.006, 0.002), 0x6fae6a, { at: [0.02, 0.23, 0] }),
  ], 0.008),
  // Dois bilhetes presos um ao outro; um deles rasgado.
  ticket: () => solid([
    part(bevelPrism([[-0.3, -0.08], [-0.01, -0.08], [-0.01, 0.08], [-0.3, 0.08], [-0.3, 0.025], [-0.27, 0], [-0.3, -0.025]], 0.008, 0.002), 0xf0c56a),
    part(bevelPrism([[0.01, -0.08], [0.17, -0.08], [0.14, -0.03], [0.19, 0.01], [0.15, 0.05], [0.18, 0.08], [0.01, 0.08]], 0.008, 0.002), 0xe8a45a, { rotate: [0, 0, -0.06] }),
    ...[-0.22, -0.15, -0.08].map((x) => part(bevelBox(0.045, 0.06, 0.004, 0.001), 0x8a2f58, { at: [x, 0, 0.012] })),
    part(bevelBox(0.05, 0.06, 0.004, 0.001), 0x8a2f58, { at: [0.08, 0, 0.012], rotate: [0, 0, -0.06] }),
  ], 0.006),
  // Pegadas na neve: umas grandes, e umas pequenas ao lado que às vezes saltam.
  steps: () => solid(Array.from({ length: 9 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const print = (x: number, z: number, size: number, turn = 0) => part(new CylinderGeometry(0.13 * size, 0.13 * size, 0.03, 14), 0x3c4c90, { at: [x, 0.09, z], scale: [0.72, 1, 1.5], rotate: [0, turn, 0] });
    return [print(-0.35 + side * 0.13, i * 0.62, 1), print(0.32 + side * 0.08, i * 0.62 + 0.2, 0.55, side * 0.2), print(0.32 - side * 0.08, i * 0.62 + 0.5, 0.55, side * -0.2)];
  }).flat(), 0.001),
  // Uma laje com riscos a contar: quatro e um atravessado, vezes sem conta.
  slate: () => solid([
    part(bevelPrism([[-0.6, 0], [0.62, 0], [0.55, 0.9], [0.2, 1.05], [-0.5, 0.94]], 0.14, 0.03), 0x4a4378, { top: 0x7a70b4 }),
    ...Array.from({ length: 5 }, (_, row) => Array.from({ length: 7 }, (_, column) => {
      const [x, y] = [-0.46 + column * 0.135, 0.14 + row * 0.16];
      return [
        ...[0, 1, 2, 3].map((i) => part(bevelBox(0.008, 0.09, 0.008, 0.002), 0xe8e0ff, { at: [x + i * 0.022, y, 0.15], glow: 0.7 })),
        part(bevelBox(0.1, 0.008, 0.008, 0.002), 0xe8e0ff, { at: [x + 0.033, y, 0.154], rotate: [0, 0, 0.6], glow: 0.7 }),
      ];
    }).flat()).flat(),
  ], 0.018),
};

/** Pássaros de papel largados de uma vez: sobem às voltas e vão-se embora. */
export class Flock {
  readonly #root = new Group();
  readonly #birds: { body: Object3D; delay: number; side: number; rise: number; turn: number }[] = [];
  readonly #waste: { dispose(): void }[];
  readonly #at: number;

  constructor(parent: Object3D, { at, x, y, z, facing }: NonNullable<Script['flock']>, count = 22) {
    this.#at = at;
    const { group, waste } = solid(birdPieces(), 0.012);
    this.#waste = waste;
    for (let i = 0; i < count; i++) {
      const body = i ? group.clone() : group;
      // Sem sorte: o ângulo de ouro espalha-os por igual, e a cena é sempre a mesma.
      const share = (i * 0.618) % 1;
      this.#birds.push({ body, delay: i * 0.13 + share * 0.2, side: share * 2 - 1, rise: 1.2 + ((i * 0.382) % 1) * 1.1, turn: i * 2.4 });
      body.scale.setScalar(0.5 + share * 0.25);
      this.#root.add(body);
    }
    this.#root.position.set(x, y, z);
    this.#root.rotation.y = (facing * Math.PI) / 180;
    parent.add(this.#root);
  }

  update(time: number): void {
    for (const { body, delay, side, rise, turn } of this.#birds) {
      const t = time - this.#at - delay;
      body.visible = t > 0;
      if (t <= 0) continue;
      const out = Math.min(1, t / 1.4);
      body.position.set(side * (0.3 + t * 0.75) + Math.sin(t * 1.3 + turn) * 0.35 * out, rise * t * 0.55 + Math.sin(t * 5 + turn) * 0.09, t * 0.5 + t * t * 0.34);
      body.rotation.set(-0.35 - Math.cos(t * 5 + turn) * 0.12, side * 0.7 + Math.cos(t * 1.3 + turn) * 0.4, Math.sin(t * 7 + turn) * 0.42);
    }
  }

  dispose(): void {
    this.#root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}

/** Neve só para uma cena: cai, para no ar, e volta para cima. O vento diz quanto e para que lado. */
export class Snow {
  readonly #flakes: InstancedMesh;
  readonly #offset = new Vector3();
  #time = 0;

  constructor(parent: Object3D, count = 420) {
    this.#flakes = new InstancedMesh(new OctahedronGeometry(0.014), new MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, depthWrite: false }), count);
    this.#flakes.frustumCulled = false;
    parent.add(this.#flakes);
  }

  update(dt: number, { x, y, z, size }: CameraView, amount: number, wind: number): void {
    this.#time += dt * Math.abs(wind);
    this.#offset.y -= dt * wind * 0.62;
    this.#offset.x -= dt * wind * 0.16;
    (this.#flakes.material as MeshBasicMaterial).opacity = amount;
    this.#flakes.visible = amount > 0.01;
    // A caixa segue o plano: num rosto há flocos perto, num plano geral há neve até ao fundo.
    const box = Math.max(3.2, size * 3.4);
    const wrap = (value: number, span: number) => value - Math.floor(value / span) * span - span / 2;
    for (let i = 0; i < this.#flakes.count; i++) {
      const [a, b, c] = [(i * 0.7548776662) % 1, (i * 0.5698402909) % 1, (i * 0.3617) % 1];
      const sway = Math.sin(this.#time * (0.7 + a) + i) * 0.12;
      MATRIX.makeScale(1, 1, 1).setPosition(x + wrap(a * box + this.#offset.x + sway - x, box), y + wrap(b * box + this.#offset.y * (0.7 + c * 0.6) - y, box), z + wrap(c * box + sway * 0.6 - z, box));
      const scale = (0.55 + a * 0.9) * Math.min(1.7, 0.6 + size * 0.22);
      MATRIX.scale(new Vector3(scale, scale, scale));
      this.#flakes.setMatrixAt(i, MATRIX);
    }
    this.#flakes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.#flakes.removeFromParent();
    this.#flakes.geometry.dispose();
    (this.#flakes.material as MeshBasicMaterial).dispose();
    this.#flakes.dispose();
  }
}

const MATRIX = new Matrix4();

/** Um objeto em grande plano, a pairar como se estivesse na mão de alguém. */
export class Prop {
  readonly config: PropConfig;
  readonly #root: Group;
  readonly #waste: { dispose(): void }[];

  constructor(parent: Object3D, config: PropConfig) {
    this.config = config;
    const { group, waste } = PROPS[config.kind]();
    const glow = glowSprite(0xffe9b0, 0.9, config.kind === 'steps' ? 0 : 0.35);
    glow.position.set(0, 0.1, -0.12);
    group.add(glow);
    this.#root = group;
    this.#waste = [...waste, glow.material];
    group.scale.setScalar(config.size ?? 1);
    group.rotation.y = ((config.facing ?? 0) * Math.PI) / 180;
    parent.add(group);
  }

  update(time: number): void {
    const { x, y, z, from = 0, until = Infinity, kind, facing = 0 } = this.config;
    this.#root.visible = time >= from && time < until;
    // A laje e as pegadas estão no chão; o resto treme como numa mão.
    const alive = kind === 'slate' || kind === 'steps' ? 0 : 1;
    this.#root.position.set(x, y + Math.sin(time * 1.5) * 0.012 * alive, z);
    this.#root.rotation.y = (facing * Math.PI) / 180 + Math.sin(time * 0.8) * 0.12 * alive;
    this.#root.rotation.z = Math.sin(time * 1.1) * 0.03 * alive;
  }

  dispose(): void {
    this.#root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}
