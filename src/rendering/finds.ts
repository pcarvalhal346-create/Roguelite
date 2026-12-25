import { AdditiveBlending, BoxGeometry, type BufferGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, type Sprite } from 'three';
import { arcOutline, bevelBox, bevelPrism, merge, part, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import type { ChestConfig } from '../config/index.ts';
import { clamp, damp, normalize, sub, type Vec2, vec } from '../core/math.ts';
import { CHEST_YAW } from '../world/collision.ts';
import type { GatherNode } from '../world/harvest.ts';
import { glowSprite } from './glow.ts';
import { inTheAir } from './mist.ts';
import { GROWTHS } from './node-models.ts';

const TURN = Math.PI * 2;
const solid = (pieces: BufferGeometry[], width = 0.026): { group: Group; waste: { dispose(): void }[] } => {
  const geometry = withOutlineNormals(merge(pieces));
  const [paint, line] = [inTheAir(toonMaterial({ rimStrength: 0.6 })), inTheAir(outlineMaterial(width))];
  const body = new Mesh(geometry, paint);
  body.castShadow = body.receiveShadow = true;
  const group = new Group();
  group.add(body, new Mesh(geometry, line));
  return { group, waste: [geometry, paint, line] };
};

/** Quanto demora a tombar uma árvore, e a desfazer-se o que caiu. */
const FALLS = 0.62;
const FADES = 0.3;

/**
 * Um sítio de recolha. Cada golpe sacode-o; ao último, uma árvore tomba para longe de Lucius, e o resto parte-se.
 * Fica lá a marca de que já ali se esteve. Um bicho não tem corpo aqui: só o aro, que anda atrás dele.
 */
export class Deposit {
  readonly root = new Group();
  readonly hue: number;
  readonly #at: Vec2;
  readonly #tall: boolean;
  readonly #whole: Group | null;
  readonly #rest: Group | null;
  readonly #glow: Sprite;
  readonly #ring: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly #track: Mesh<RingGeometry, MeshBasicMaterial>;
  readonly #waste: { dispose(): void }[];
  /** Segundos desde que se acabou; `null` enquanto está de pé. */
  #gone: number | null = null;
  #shock = 0;
  #away = vec(0, 1);

  constructor({ config: { at, kind }, source, progress }: GatherNode, index: number) {
    const growth = GROWTHS[source];
    this.hue = growth?.hue ?? (kind === 'cloth' ? PALETTE.violet : PALETTE.gold);
    this.#at = at;
    this.#tall = source === 'tree';
    const parts = growth ? [solid(growth.whole()), solid(growth.rest(), 0.018)] : [];
    [this.#whole, this.#rest] = [parts[0]?.group ?? null, parts[1]?.group ?? null];
    for (const { group } of parts) {
      group.rotation.order = 'ZXY';
      group.rotation.y = index * 2.4;
    }
    this.#glow = glowSprite(this.hue, 2.6, 0.32);
    this.#glow.position.y = this.#tall ? 1.6 : 0.7;
    const flat = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false });
    this.#ring = new Mesh(new RingGeometry(1.02, 1.16, 64).rotateX(-Math.PI / 2), flat(this.hue, 0.95));
    this.#track = new Mesh(new RingGeometry(1.07, 1.1, 64).rotateX(-Math.PI / 2), flat(this.hue, 0.3));
    this.#ring.position.y = 0.09;
    this.#track.position.y = 0.08;
    this.#ring.rotation.y = this.#track.rotation.y = Math.PI / 4;
    this.#waste = [...parts.flatMap(({ waste }) => waste), this.#glow.material, this.#ring.geometry, this.#ring.material, this.#track.geometry, this.#track.material];
    this.root.position.set(at.x, 0, at.z);
    this.root.add(...parts.map(({ group }) => group), this.#glow, this.#ring, this.#track);
    if (progress >= 1) this.#gone = Infinity;
  }

  /** Levou um golpe vindo de `from`. */
  knock(from: Vec2): void {
    this.#shock = 1;
    this.#away = normalize(sub(this.#at, from), this.#away);
  }

  update(time: number, dt: number, progress: number): void {
    if (progress >= 1 && this.#gone === null) this.#gone = 0;
    if (this.#gone !== null) this.#gone += dt;
    const { x, z } = this.#at;
    this.root.position.set(x, 0, z);
    const busy = progress > 0 && progress < 1;
    const fallen = this.#gone === null ? 0 : this.#tall ? clamp(this.#gone / FALLS, 0, 1) : 1;
    const left = this.#gone === null ? 1 : clamp(1 - (this.#gone - (this.#tall ? FALLS : 0)) / FADES, 0, 1);
    this.#shock *= 1 - damp(9, dt);
    if (this.#whole) {
      this.#whole.visible = left > 0;
      // Estremece para longe do golpe, e cai no mesmo sentido.
      const lean = 0.1 * this.#shock * Math.sin(this.#shock * 22) * (this.#tall ? 0.6 : 1) + 1.5 * fallen ** 2.6 * (this.#tall ? 1 : 0);
      this.#whole.rotation.x = this.#away.z * lean;
      this.#whole.rotation.z = -this.#away.x * lean;
      this.#whole.scale.set(1 + 0.05 * this.#shock, Math.max(0.001, left) * (1 - 0.06 * this.#shock), 1 + 0.05 * this.#shock);
    }
    if (this.#rest) this.#rest.visible = this.#gone !== null;
    this.#glow.visible = left > 0 && this.#whole !== null;
    this.#glow.material.opacity = (0.2 + 0.08 * Math.sin(time * 2.2 + x) + (busy ? 0.3 : 0)) * left * (1 - fallen);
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
