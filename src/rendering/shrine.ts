import { AdditiveBlending, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, type Sprite } from 'three';
import { arcOutline, bevelPrism, merge, part, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { floorDialGeometry } from '../assets/props.ts';
import type { MemoryConfig } from '../config/index.ts';
import { damp } from '../core/math.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { inTheAir } from './mist.ts';
import { Pillar } from './vfx/pillar.ts';

const HEIGHT = 1.55;
const RADIUS = 1.7;

/** Uma memória de Lucius à espera dele: um estilhaço a pairar sobre um mostrador, com um risco de luz que se vê ao longe. */
export class Shrine {
  readonly root = new Group();
  readonly #shard = new Group();
  readonly #rings: Mesh[] = [];
  readonly #beam = new Pillar(PALETTE.timeBright, PALETTE.time, 0.9);
  readonly #glow: Sprite;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #dial: Mesh;
  readonly #waste: { dispose(): void }[] = [];
  /** 0 = adormecida, 1 = à espera. */
  #awake = 0;
  #found = 0;

  constructor({ at }: MemoryConfig) {
    const stone = inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true });
    this.#dial = new Mesh(floorDialGeometry(RADIUS, () => 0.5), stone);
    this.#dial.receiveShadow = true;
    this.#dial.rotation.y = Math.PI / 4;
    this.#dial.position.y = 0.015;

    const crystal = toonMaterial({ rimStrength: 0.8 });
    const outline = outlineMaterial(0.022);
    const geometry = withOutlineNormals(merge([
      part(new OctahedronGeometry(0.3).scale(0.72, 1.55, 0.72), PALETTE.time, { glow: 0.55, top: PALETTE.timeBright, flat: true }),
      part(new OctahedronGeometry(0.12).scale(0.7, 1.4, 0.7), PALETTE.violet, { glow: 0.6, at: [0.27, 0.16, 0.05], rotate: [0.3, 0, -0.5], flat: true }),
      part(new OctahedronGeometry(0.09).scale(0.7, 1.4, 0.7), PALETTE.timeBright, { glow: 0.6, at: [-0.24, -0.2, 0.08], rotate: [0, 0, 0.6], flat: true }),
    ]));
    this.#shard.add(new Mesh(geometry, crystal), new Mesh(geometry, outline));
    // Pedaços de aro a girar cada um para seu lado: era um relógio.
    for (const [radius, from, to] of [[0.62, 0.3, 3.5], [0.78, 2.4, 4.6], [0.5, 4, 6]] as const) {
      const arc = withOutlineNormals(part(bevelPrism(arcOutline(radius, radius + 0.045, from, to, 14), 0.035, 0.008), PALETTE.goldBright, { metal: 1, glow: 0.35 }));
      const ring = new Mesh(arc, crystal);
      ring.rotation.set(this.#rings.length * 1.1 + 0.4, 0, this.#rings.length * 0.7);
      this.#rings.push(ring);
      this.#waste.push(arc);
    }
    this.#shard.add(...this.#rings);
    this.#glow = glowSprite(PALETTE.time, 3.2, 0.5);
    const pool = new MeshBasicMaterial({ map: glowTexture(), color: PALETTE.time, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false });
    this.#pool = new Mesh(new PlaneGeometry(RADIUS * 4.4, RADIUS * 4.4).rotateX(-Math.PI / 2), pool);
    this.#pool.position.y = 0.1;
    this.#waste.push(geometry, crystal, outline, stone, this.#dial.geometry, this.#glow.material, pool, this.#pool.geometry);
    this.root.position.set(at.x, 0, at.z);
    this.root.add(this.#dial, this.#shard, this.#beam.mesh, this.#glow, this.#pool);
  }

  /** Lucius recordou-a: o estilhaço vai-se, o mostrador fica. */
  find(): void {
    this.#found = 0.0001;
  }

  update(time: number, dt: number, awake: boolean): void {
    this.#awake += ((awake ? 1 : 0) - this.#awake) * damp(2.4, dt);
    if (this.#found > 0) this.#found = Math.min(1, this.#found + dt * 1.6);
    const rest = (1 - this.#found) ** 2;
    const light = (0.12 + 0.88 * this.#awake) * rest;
    this.#shard.visible = rest > 0.001;
    this.#shard.position.y = HEIGHT + Math.sin(time * 1.4) * 0.09 - (1 - this.#awake) * 0.55 + this.#found * 1.4;
    this.#shard.rotation.y = time * (0.35 + 0.5 * this.#awake) + this.#found * 9;
    this.#shard.scale.setScalar(Math.max(0.001, (0.78 + 0.22 * this.#awake) * rest));
    this.#rings.forEach((ring, i) => (ring.rotation.y += dt * (i % 2 ? -0.9 : 0.7) * (0.2 + this.#awake)));
    this.#beam.mesh.visible = light > 0.01;
    this.#beam.show(time * 0.35, 0.42 + 0.1 * Math.sin(time * 2), 7.5, light * 0.75);
    this.#glow.position.y = this.#shard.position.y;
    this.#glow.material.opacity = 0.5 * light;
    this.#pool.material.opacity = 0.34 * light;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.#beam.dispose();
    for (const thing of this.#waste) thing.dispose();
  }
}
