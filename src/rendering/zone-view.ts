import {
  AdditiveBlending, type BufferGeometry, CatmullRomCurve3, Color, Euler, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  PlaneGeometry, Quaternion, Vector3,
} from 'three';
import { merge, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial, windUniforms } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { floorDialGeometry, LAMP_LIGHT, lampGeometry, OBSTACLE_MODELS, RUIN_MODELS, slabGeometry } from '../assets/props.ts';
import type { ZoneConfig } from '../config/index.ts';
import { distance, lerpVec, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { distanceToUnion } from '../world/collision.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { type Contact, Land } from './land.ts';
import { createMist, inTheAir } from './mist.ts';
import { createMotes, Monument } from './monument.ts';
import { contactsOf, plantGroves, Vegetation } from './vegetation.ts';

const OUTLINE = 0.03;
/** Fiadas de lajes por metro de rua, e lajes por fiada. */
const ROW = 0.86;
const LANES = 4;
const SLAB_KINDS = 3;

/** Todo o cenário de uma zona, construído a partir dos dados. Peças paradas juntam-se em poucas malhas. */
export class ZoneView {
  readonly root = new Group();
  /** O que resta hoje. Esconde-se quando uma cutscene mostra a cidade de antes. */
  readonly present = new Group();
  readonly #zone: ZoneConfig;
  readonly #random: () => number;
  readonly #mist = createMist();
  readonly #motes = createMotes();
  readonly #land: Land;
  readonly #vegetation: Vegetation;
  readonly #monument: Monument;
  /** Pedra e madeira pousadas no chão, e a dos destroços que flutuam. */
  readonly #grounded = inTheAir(toonMaterial(), { painted: true, grounded: true });
  readonly #floating = inTheAir(toonMaterial(), { painted: true });

  constructor(zone: ZoneConfig) {
    this.#zone = zone;
    this.#random = createRandom(zone.seed);
    const { groves, lamps } = zone.scenery;
    const growths = plantGroves(zone, this.#random);
    const contacts: Contact[] = [
      ...contactsOf(growths),
      ...lamps.map((p) => ({ ...p, radius: 0.3 })),
      ...zone.obstacles.flatMap(({ a, b, radius }) => (b ? [0, 0.25, 0.5, 0.75, 1].map((t) => ({ ...lerpVec(a, b, t), radius })) : [{ ...a, radius: radius * 1.1 }])),
    ];
    this.#land = new Land(zone, groves.map((g) => ({ a: vec(g.x, g.z), b: vec(g.x, g.z), radius: g.radius })), contacts);
    this.#vegetation = new Vegetation(zone, this.#land, growths, this.#random);
    this.#monument = new Monument(zone, this.#floating, this.#random);
    this.present.add(this.#land.mesh, this.#vegetation.root, this.#monument.root);
    this.root.add(this.#mist.root, this.present, this.#motes.mesh);
    this.#addRoad();
    this.#addObstacles();
    this.#addLamps();
    this.#addRuins();
  }

  /** O céu só faz falta quando a câmara desce. */
  set sky(visible: boolean) {
    this.#mist.sky.visible = visible;
  }

  /** Quanta relva se desenha, de 0 a 1. */
  set density(value: number) {
    this.#vegetation.density = value;
  }

  update(time: number, dt: number, focus: Vec2, exitOpen: boolean): void {
    windUniforms.uWindTime.value = time;
    this.#mist.update(focus.x, focus.z);
    this.#motes.update(time, focus.x, focus.z);
    this.#monument.update(time, dt, exitOpen);
    this.#land.uniforms.uFracture.value.z = this.#monument.open;
  }

  reset(): void {
    this.#monument.reset();
  }

  /** Uma malha com contorno para muitas peças que nunca se mexem. */
  #addSolid(pieces: BufferGeometry[], floating = false): void {
    const geometry = withOutlineNormals(merge(pieces));
    const mesh = new Mesh(geometry, floating ? this.#floating : this.#grounded);
    mesh.castShadow = mesh.receiveShadow = true;
    this.present.add(mesh, new Mesh(geometry, inTheAir(outlineMaterial(OUTLINE))));
  }

  /** Lajes da rua, mais soltas nas margens. Para lá da saída continuam, a pairar, em direção ao relógio. */
  #addRoad(): void {
    const { road, exit, scenery, ground } = this.#zone;
    const random = this.#random;
    const kinds = Array.from({ length: SLAB_KINDS }, () => ({ matrices: [] as Matrix4[], tints: [] as Color[] }));
    const place = (at: Vector3, yaw: number, tilt: number, width: number, length: number, tint: Color) => {
      const kind = kinds[Math.floor(random() * SLAB_KINDS)]!;
      const turn = new Quaternion().setFromEuler(new Euler((random() - 0.5) * tilt, yaw, (random() - 0.5) * tilt, 'YXZ'));
      kind.matrices.push(new Matrix4().compose(at, turn, new Vector3(width, 1, length)));
      kind.tints.push(tint);
    };
    const tone = (): Color => new Color(PALETTE.stone[Math.floor(random() * 3)]!).lerp(new Color(PALETTE.stoneDark), 0.12 + random() * 0.34);

    const curve = new CatmullRomCurve3(road.map((p) => new Vector3(p.x, 0, p.z)), false, 'centripetal');
    const rows = Math.floor(curve.getLength() / ROW);
    for (let row = 0; row < rows; row++) {
      const t = (row + 0.5) / rows;
      const [c, ahead] = [curve.getPointAt(t), curve.getTangentAt(t)];
      const yaw = Math.atan2(ahead.x, ahead.z);
      let across = -LANES / 2 + (row % 2 ? 0.28 : -0.1);
      for (let lane = 0; lane < LANES; lane++) {
        const width = 0.8 + random() * 0.32;
        const middle = across + width / 2;
        across += width + 0.05;
        const margin = Math.abs(middle) / (LANES / 2);
        const p = vec(c.x + Math.cos(yaw) * middle, c.z - Math.sin(yaw) * middle);
        if (random() < 0.06 + 0.42 * margin ** 3) continue;
        if (distanceToUnion(p, ground) > -0.35 || distance(p, scenery.dial) < scenery.dial.radius + 0.45) continue;
        const sunk = random() * 0.03 * (1 + margin);
        place(new Vector3(p.x, 0.012 - sunk, p.z), yaw + (random() - 0.5) * 0.05, 0.02 + 0.03 * margin, width, ROW - 0.05, tone());
      }
    }
    for (let k = 0; k < 16; k++) {
      const t = 0.3 + (k / 16) * 0.9;
      const p = lerpVec(exit, scenery.clock, t);
      const side = (random() - 0.5) * 2.6;
      place(new Vector3(p.x + side, 0.1 + t * 1.5 + random() * 0.6, p.z - side), random() * 3, 0.3 + t * 0.6, 0.7 + random() * 0.5, 0.7 + random() * 0.4, tone());
    }
    for (const { matrices, tints } of kinds) {
      const slabs = new InstancedMesh(slabGeometry(random), inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true }), matrices.length);
      matrices.forEach((m, i) => {
        slabs.setMatrixAt(i, m);
        slabs.setColorAt(i, tints[i]!);
      });
      slabs.receiveShadow = true;
      slabs.computeBoundingSphere();
      this.present.add(slabs);
    }

    const dial = new Mesh(floorDialGeometry(scenery.dial.radius, random), inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true }));
    dial.position.set(scenery.dial.x, 0, scenery.dial.z);
    dial.rotation.y = Math.PI / 4;
    dial.receiveShadow = true;
    this.present.add(dial);
  }

  #addObstacles(): void {
    this.#addSolid(
      this.#zone.obstacles.map((o) => {
        const model = OBSTACLE_MODELS[o.model];
        if (!model) throw new Error(`Obstáculo sem modelo: "${o.model}"`);
        const b = o.b ?? o.a;
        const yaw = o.b ? -Math.atan2(b.z - o.a.z, b.x - o.a.x) : this.#random() * 6;
        return model(o, this.#random).rotateY(yaw).translate((o.a.x + b.x) / 2, 0, (o.a.z + b.z) / 2);
      }),
    );
  }

  #addLamps(): void {
    const { lamps } = this.#zone.scenery;
    const lamp = lampGeometry();
    this.#addSolid(lamps.map(({ x, z }) => lamp.clone().rotateY(this.#random() * 6).translate(x, 0, z)));
    const poolGeometry = new PlaneGeometry(7, 7).rotateX(-Math.PI / 2);
    const poolMaterial = new MeshBasicMaterial({
      map: glowTexture(),
      color: PALETTE.gold,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    for (const { x, z } of lamps) {
      const glow = glowSprite(PALETTE.gold, 3, 0.34);
      glow.position.set(x, LAMP_LIGHT, z);
      const pool = new Mesh(poolGeometry, poolMaterial);
      pool.position.set(x, 0.1, z);
      this.present.add(glow, pool);
    }
  }

  #addRuins(): void {
    this.#addSolid(
      this.#zone.scenery.ruins.map((r) => {
        const model = RUIN_MODELS[r.model];
        if (!model) throw new Error(`Ruína sem modelo: "${r.model}"`);
        const tilt = MathUtils.degToRad(r.tilt) * 0.6;
        const turn = new Quaternion().setFromEuler(new Euler(tilt, MathUtils.degToRad(r.yaw), tilt * 0.6));
        return model(this.#random).applyMatrix4(new Matrix4().compose(new Vector3(r.x, r.y, r.z), turn, new Vector3(r.scale, r.scale, r.scale)));
      }),
      true,
    );
  }
}
