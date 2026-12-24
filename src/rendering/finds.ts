import { AdditiveBlending, BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry, type Sprite } from 'three';
import { arcOutline, bevelBox, bevelPrism, lathe, merge, part, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { gear } from '../assets/props.ts';
import type { ChestConfig, GatherConfig } from '../config/index.ts';
import { clamp, damp } from '../core/math.ts';
import { CHEST_YAW } from '../world/collision.ts';
import { glowSprite } from './glow.ts';
import { inTheAir } from './mist.ts';

const TURN = Math.PI * 2;
/** Uma cor por matéria, todas do lado do tempo: laranja é só perigo. */
const HUES: Record<string, number> = { metal: PALETTE.gold, cloth: PALETTE.violet, glass: PALETTE.time };

/** O que fica no chão à espera: um relógio partido, um tear de fio solto ou um veio de vidro. */
const MODELS: Record<string, () => BufferGeometry[]> = {
  metal: () => [
    ...gear(0.62, 0.16, 11, PALETTE.brass, { metal: 1, at: [0, 0, 0] }).map((g) => g.rotateX(-0.5).translate(-0.12, 0.42, 0)),
    ...gear(0.36, 0.13, 8, PALETTE.goldBright, { metal: 1 }).map((g) => g.rotateX(-1.25).rotateY(0.9).translate(0.52, 0.16, 0.32)),
    ...gear(0.27, 0.12, 7, PALETTE.gold, { metal: 1 }).map((g) => g.rotateY(-0.8).translate(-0.62, 0.22, 0.36)),
    part(bevelBox(0.9, 0.3, 0.7, 0.07), PALETTE.rock, { at: [0.05, 0.08, -0.1], top: PALETTE.rockLight }),
  ],
  cloth: () => [
    part(new CylinderGeometry(0.42, 0.46, 0.12, 12), PALETTE.timber, { at: [0, 0.07, 0] }),
    part(new CylinderGeometry(0.4, 0.4, 0.1, 12), PALETTE.barkLight, { at: [0, 0.98, 0] }),
    part(lathe([[0.3, 0.12], [0.36, 0.3], [0.33, 0.55], [0.37, 0.75], [0.3, 0.94]], 14), PALETTE.violet, { top: 0xc9b4ff, glow: 0.25 }),
    ...[0.24, 0.42, 0.6, 0.78].map((y) => part(new CylinderGeometry(0.385, 0.385, 0.045, 14, 1, true), 0xe6dcff, { at: [0, y, 0], rotate: [0.12, y * 3, 0.1], glow: 0.35 })),
    part(new CylinderGeometry(0.2, 0.2, 0.42, 10), 0xb79cff, { at: [0.62, 0.2, 0.28], rotate: [Math.PI / 2, 0, 0.7], glow: 0.2 }),
    part(new CylinderGeometry(0.25, 0.25, 0.06, 10), PALETTE.barkLight, { at: [0.75, 0.2, 0.43], rotate: [Math.PI / 2, 0, 0.7] }),
  ],
  glass: () => [
    ...([[0, 0.55, 0, 0.36, 0], [0.38, 0.34, 0.12, 0.22, -0.5], [-0.34, 0.36, 0.1, 0.25, 0.45], [0.08, 0.26, 0.42, 0.18, 0.2], [-0.1, 0.3, -0.36, 0.2, -0.25]] as const).map(([x, y, z, size, lean]) =>
      part(new OctahedronGeometry(size).scale(0.62, 2, 0.62), PALETTE.time, { at: [x, y, z], rotate: [lean * 0.6, x * 3, -lean], top: PALETTE.timeBright, glow: 0.38, flat: true })),
    part(bevelBox(1, 0.2, 0.8, 0.07), PALETTE.rockDark, { at: [0, 0.05, 0], top: PALETTE.rock }),
  ],
};

const solid = (pieces: BufferGeometry[], width = 0.026): { group: Group; waste: { dispose(): void }[] } => {
  const geometry = withOutlineNormals(merge(pieces));
  const [paint, line] = [inTheAir(toonMaterial({ rimStrength: 0.6 })), inTheAir(outlineMaterial(width))];
  const body = new Mesh(geometry, paint);
  body.castShadow = body.receiveShadow = true;
  const group = new Group();
  group.add(body, new Mesh(geometry, line));
  return { group, waste: [geometry, paint, line] };
};

/** Um sítio de recolha. Enquanto Lucius para ao pé, fecha-se um aro à volta dele. */
export class Deposit {
  readonly root = new Group();
  readonly hue: number;
  readonly #body: Group;
  readonly #glow: Sprite;
  readonly #ring: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly #track: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly #waste: { dispose(): void }[];
  #left = 1;

  constructor({ at, kind }: GatherConfig, index: number) {
    this.hue = HUES[kind] ?? PALETTE.time;
    const { group, waste } = solid(MODELS[kind]!());
    this.#body = group;
    group.rotation.y = index * 2.4;
    this.#glow = glowSprite(this.hue, 2.6, 0.32);
    this.#glow.position.y = 0.7;
    const flat = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false });
    this.#ring = new Mesh(new RingGeometry(1.02, 1.16, 64).rotateX(-Math.PI / 2), flat(this.hue, 0.95));
    this.#track = new Mesh(new RingGeometry(1.07, 1.1, 64).rotateX(-Math.PI / 2), flat(this.hue, 0.3));
    this.#ring.position.y = 0.09;
    this.#track.position.y = 0.08;
    this.#ring.rotation.y = this.#track.rotation.y = Math.PI / 4;
    this.#waste = [...waste, this.#glow.material, this.#ring.geometry, this.#ring.material, this.#track.geometry, this.#track.material];
    this.root.position.set(at.x, 0, at.z);
    this.root.add(group, this.#glow, this.#ring, this.#track);
  }

  update(time: number, dt: number, progress: number): void {
    if (progress >= 1) this.#left = Math.max(0, this.#left - dt * 3.5);
    this.root.visible = this.#left > 0;
    if (!this.root.visible) return;
    const busy = progress > 0 && progress < 1;
    // Cada pancada sacode-o: vê-se que está a ceder.
    const knock = busy ? Math.abs(Math.sin(progress * Math.PI * 4)) : 0;
    this.#body.scale.set(this.#left * (1 + knock * 0.05), this.#left * (1 - knock * 0.09), this.#left * (1 + knock * 0.05));
    this.#glow.material.opacity = (0.24 + 0.1 * Math.sin(time * 2.2 + this.root.position.x) + (busy ? 0.35 : 0)) * this.#left;
    this.#ring.visible = this.#track.visible = busy;
    // Triângulos do aro, desenhados até onde já se recolheu.
    this.#ring.geometry.setDrawRange(0, Math.floor(clamp(progress, 0, 1) * 64) * 6);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}

/** Uma arca de relojoeiro. Presa enquanto a guardam; livre, respira luz; aberta, fica vazia para sempre. */
export class Coffer {
  readonly root = new Group();
  readonly #lid = new Group();
  readonly #lock: Group;
  readonly #glow: Sprite;
  readonly #waste: { dispose(): void }[];
  readonly #worth: number;
  #open = 0;
  #free = 0;

  constructor({ at, worth }: ChestConfig, yaw = CHEST_YAW) {
    this.#worth = worth;
    const trim = [PALETTE.brass, PALETTE.gold, PALETTE.goldBright][worth] ?? PALETTE.gold;
    const wood = [PALETTE.timber, 0x3d3a86, 0x2c2560][worth] ?? PALETTE.timber;
    const band = (x: number, y: number, h: number, d: number, z = 0) => part(new BoxGeometry(0.12, h, d), trim, { at: [x, y, z], metal: 1 });
    const base = solid([
      part(bevelBox(1.5, 0.62, 0.92, 0.05), wood, { at: [0, 0.36, 0], top: PALETTE.barkLight }),
      band(-0.52, 0.36, 0.67, 0.98), band(0.52, 0.36, 0.67, 0.98),
      part(new BoxGeometry(1.6, 0.09, 1), trim, { at: [0, 0.07, 0], metal: 1 }),
    ]);
    const half = Array.from({ length: 9 }, (_, i): [number, number] => [Math.cos((i / 8) * Math.PI) * 0.47, Math.sin((i / 8) * Math.PI) * 0.4]);
    const barrel = (width: number, grow: number, color: number, x: number, metal = 0) =>
      part(bevelPrism(half.map(([a, b]) => [a * grow, b * grow]), width, 0.02), color, { rotate: [0, Math.PI / 2, 0], at: [x - width / 2, 0, 0], metal });
    const lid = solid([barrel(1.5, 1, wood, 0), barrel(0.13, 1.09, trim, -0.52, 1), barrel(0.13, 1.09, trim, 0.52, 1)]);
    // A fechadura é um mostrador: dá uma volta e abre.
    const lock = solid([
      part(new CylinderGeometry(0.25, 0.25, 0.08, 20), trim, { rotate: [Math.PI / 2, 0, 0], metal: 1 }),
      part(new CylinderGeometry(0.19, 0.19, 0.1, 20), 0xf3e9d2, { rotate: [Math.PI / 2, 0, 0], glow: 0.3 }),
      part(new BoxGeometry(0.035, 0.15, 0.03), PALETTE.iron, { at: [0, 0.06, 0.06] }),
      part(new BoxGeometry(0.035, 0.11, 0.03), PALETTE.iron, { at: [0.045, 0.02, 0.06], rotate: [0, 0, -1.2] }),
      part(bevelPrism(arcOutline(0.2, 0.245, 0, TURN * 0.999, 20), 0.03, 0.006), PALETTE.goldBright, { at: [0, 0, 0.04], metal: 1 }),
    ], 0.018);
    this.#lock = lock.group;
    lock.group.position.set(0, 0.66, 0.5);
    this.#lid.position.set(0, 0.68, -0.44);
    lid.group.position.z = 0.44;
    this.#lid.add(lid.group);
    this.#glow = glowSprite(worth === 2 ? PALETTE.violet : PALETTE.gold, 3.6, 0);
    this.#glow.position.y = 0.85;
    this.#waste = [...base.waste, ...lid.waste, ...lock.waste, this.#glow.material];
    this.root.position.set(at.x, 0, at.z);
    this.root.rotation.y = yaw;
    this.root.scale.setScalar(1 + worth * 0.1);
    this.root.add(base.group, this.#lid, lock.group, this.#glow);
  }

  update(time: number, dt: number, free: boolean, open: boolean): void {
    this.#free += ((free ? 1 : 0) - this.#free) * damp(3, dt);
    if (open) this.#open = Math.min(1, this.#open + dt * 1.8);
    const turn = Math.min(1, this.#open * 2.4);
    const swing = clamp((this.#open - 0.3) / 0.45, 0, 1);
    this.#lock.rotation.z = -turn * TURN;
    this.#lock.scale.setScalar(Math.max(0.001, 1 - swing));
    // Passa um pouco do fim e volta: a tampa tem peso.
    this.#lid.rotation.x = -1.9 * (swing + Math.sin(swing * Math.PI) * 0.12);
    const flash = Math.sin(clamp((this.#open - 0.3) / 0.7, 0, 1) * Math.PI);
    this.#glow.material.opacity = this.#open > 0 ? flash : this.#free * (0.3 + this.#worth * 0.08 + 0.12 * Math.sin(time * 2.6));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}
