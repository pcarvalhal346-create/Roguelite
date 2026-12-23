import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedMesh,
  type Material, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, PointLight,
  Quaternion, ShaderMaterial, Vector3,
} from 'three';
import {
  bushGeometry, clockFaceGeometry, clockHandGeometry, lampGeometry, OBSTACLE_MODELS, RUIN_MODELS, treeGeometry,
} from '../assets/props.ts';
import { merge, part } from '../assets/geometry.ts';
import { NOISE_GLSL, toonMaterial, windUniforms } from '../assets/materials.ts';
import type { Capsule, ZoneConfig } from '../config/index.ts';
import { distance, lerpVec, smoothstep, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { closestOnSegment, distanceToUnion } from '../world/collision.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { createMist, fadeIntoMist } from './mist.ts';
import { PALETTE } from '../assets/palette.ts';

const GRID = 0.85;
/** O chão visível passa um pouco da linha pisável, para Lucius não ficar com os pés no ar. */
const RIM = 0.4;

/** Todo o cenário de uma zona, construído a partir dos dados. */
export class ZoneView {
  readonly root = new Group();
  readonly #zone: ZoneConfig;
  readonly #land: Capsule[];
  readonly #random: () => number;
  readonly #mist = createMist();
  readonly #solid = fadeIntoMist(toonMaterial());
  readonly #hands: [Mesh, Mesh];
  readonly #rift: { mesh: Mesh; material: ShaderMaterial; light: PointLight };
  #open = 0;

  constructor(zone: ZoneConfig) {
    this.#zone = zone;
    this.#random = createRandom(zone.seed);
    this.#land = [...zone.ground, ...zone.scenery.groves.map((g) => ({ a: vec(g.x, g.z), b: vec(g.x, g.z), radius: g.radius }))];
    this.root.add(this.#mist.mesh);
    this.#addGround();
    this.#addRoad();
    this.#addObstacles();
    this.#addGroves();
    this.#addGrass();
    this.#addLamps();
    this.#addRuins();
    this.#hands = this.#addClock();
    this.#rift = this.#addRift();
  }

  update(time: number, dt: number, focus: Vec2, exitOpen: boolean): void {
    windUniforms.uWindTime.value = time;
    this.#mist.update(time, focus.x, focus.z);
    this.#open += ((exitOpen ? 1 : 0) - this.#open) * Math.min(1, dt * 1.8);
    // O relógio está parado. Quando o caminho abre, anda para trás.
    this.#hands[0].rotation.z += dt * 0.6 * this.#open;
    this.#hands[1].rotation.z += dt * 3.4 * this.#open;
    const { mesh, material, light } = this.#rift;
    material.uniforms.uTime!.value = time;
    material.uniforms.uOpen!.value = this.#open;
    mesh.scale.set(0.35 + 0.65 * smoothstep(this.#open), 1, 1);
    light.intensity = 14 + 60 * this.#open + Math.sin(time * 3) * 4;
  }

  reset(): void {
    this.#open = 0;
    this.#hands[0].rotation.z = 0.32;
    this.#hands[1].rotation.z = -0.22;
  }

  #add(geometry: BufferGeometry, at: Vector3, yaw = 0, scale = 1, tilt = 0, material: Material = this.#solid): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.copy(at);
    mesh.rotation.set(tilt, yaw, tilt * 0.6);
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  /** Malha em grelha irregular: plana onde se anda, a cair em falésia fora da borda. */
  #addGround(): void {
    const xs = this.#land.flatMap((g) => [Math.min(g.a.x, g.b.x) - g.radius, Math.max(g.a.x, g.b.x) + g.radius]);
    const zs = this.#land.flatMap((g) => [Math.min(g.a.z, g.b.z) - g.radius, Math.max(g.a.z, g.b.z) + g.radius]);
    const [x0, x1, z0, z1] = [Math.min(...xs) - 4, Math.max(...xs) + 4, Math.min(...zs) - 4, Math.max(...zs) + 4];
    const columns = Math.ceil((x1 - x0) / GRID);
    const rows = Math.ceil((z1 - z0) / GRID);
    const points: { p: Vector3; edge: number }[] = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= columns; c++) {
        const p = vec(x0 + (c + (this.#random() - 0.5) * 0.6) * GRID, z0 + (r + (this.#random() - 0.5) * 0.6) * GRID);
        const edge = distanceToUnion(p, this.#land) - RIM;
        const rough = this.#random();
        const y = edge < 0 ? 0 : -Math.min(9, edge * (3.4 + rough * 2.4) + rough * 0.5);
        points.push({ p: new Vector3(p.x, y, p.z), edge });
      }
    }

    const positions: number[] = [];
    const colors: number[] = [];
    const face = (ia: number, ib: number, ic: number) => {
      const corners = [points[ia]!, points[ib]!, points[ic]!];
      if (corners.every((v) => v.p.y < -8.5)) return;
      const color = this.#groundColor(corners.map((v) => v.p), Math.max(...corners.map((v) => v.edge)));
      for (const { p } of corners) {
        positions.push(p.x, p.y, p.z);
        colors.push(color.r, color.g, color.b);
      }
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const i = r * (columns + 1) + c;
        const below = i + columns + 1;
        face(i, below, i + 1);
        face(i + 1, below, below + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    geometry.setAttribute('aFx', new BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
    geometry.computeVertexNormals();
    const ground = new Mesh(geometry, this.#solid);
    ground.receiveShadow = true;
    this.root.add(ground);
  }

  #groundColor(corners: Vector3[], edge: number): Color {
    const centre = vec((corners[0]!.x + corners[1]!.x + corners[2]!.x) / 3, (corners[0]!.z + corners[1]!.z + corners[2]!.z) / 3);
    const roll = this.#random();
    const choose = (list: readonly number[]) => new Color(list[Math.floor(roll * list.length)]!);
    if (edge > 0) return choose([PALETTE.rock, PALETTE.rockLight]);
    const road = this.#distanceToRoad(centre);
    const color = road < 1.5 + roll * 0.9 ? choose([PALETTE.dirt, PALETTE.dirtLight]) : choose([PALETTE.grassMid, PALETTE.grassDeep, PALETTE.grassMid]);
    // Perto da Fratura a terra perde a cor e fica violeta.
    const corruption = 1 - smoothstep((distance(centre, this.#zone.exit) - 2) / 8);
    return color.lerp(new Color(PALETTE.rock), corruption * 0.85);
  }

  #distanceToRoad(p: Vec2): number {
    const { road } = this.#zone;
    let best = Infinity;
    for (let i = 1; i < road.length; i++) best = Math.min(best, distance(p, closestOnSegment(p, road[i - 1]!, road[i]!)));
    return best;
  }

  /** Lajes da rua, com falhas. Para lá da saída continuam, soltas, em direção ao relógio. */
  #addRoad(): void {
    const { road, exit, scenery } = this.#zone;
    const matrices: Matrix4[] = [];
    const tint: Color[] = [];
    const place = (at: Vector3, yaw: number, tilt: number, size: number) => {
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0.4).normalize(), tilt));
      matrices.push(new Matrix4().compose(at, q, new Vector3(size, 1, size)));
      tint.push(new Color(PALETTE.stone[Math.floor(this.#random() * 3)]!).lerp(new Color(PALETTE.stoneDark), 0.35 + this.#random() * 0.3));
    };
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1]!;
      const b = road[i]!;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const count = Math.floor(distance(a, b) / 0.8);
      for (let k = 0; k < count; k++) {
        for (const lane of [-1, 0, 1]) {
          if (this.#random() < 0.24) continue;
          const c = lerpVec(a, b, (k + 0.5) / count);
          const offset = lane * 0.86 + (this.#random() - 0.5) * 0.12;
          const p = vec(c.x + Math.cos(yaw) * offset, c.z - Math.sin(yaw) * offset);
          if (distanceToUnion(p, this.#zone.ground) > -0.3) continue;
          place(new Vector3(p.x, 0.015, p.z), yaw + (this.#random() - 0.5) * 0.14, 0, 0.86 + this.#random() * 0.2);
        }
      }
    }
    for (let k = 0; k < 14; k++) {
      const t = 0.24 + k / 17;
      const p = lerpVec(exit, scenery.clock, t);
      const spread = (this.#random() - 0.5) * 2.4;
      place(new Vector3(p.x + spread, 0.1 + t * 1.6 + this.#random() * 0.5, p.z - spread), this.#random() * 3, 0.15 + this.#random() * 0.5, 0.7 + this.#random() * 0.4);
    }
    const slab = part(new BoxGeometry(0.78, 0.09, 0.74), 0xffffff);
    const slabs = new InstancedMesh(slab, this.#solid, matrices.length);
    matrices.forEach((m, i) => {
      slabs.setMatrixAt(i, m);
      slabs.setColorAt(i, tint[i]!);
    });
    slabs.receiveShadow = true;
    slabs.castShadow = true;
    slabs.frustumCulled = false;
    this.root.add(slabs);
  }

  #addObstacles(): void {
    for (const o of this.#zone.obstacles) {
      const model = OBSTACLE_MODELS[o.model];
      if (!model) throw new Error(`Obstáculo sem modelo: "${o.model}"`);
      const b = o.b ?? o.a;
      const yaw = o.b ? -Math.atan2(b.z - o.a.z, b.x - o.a.x) : this.#random() * 6;
      this.#add(model(o, this.#random), new Vector3((o.a.x + b.x) / 2, 0, (o.a.z + b.z) / 2), yaw);
    }
  }

  #addGroves(): void {
    const taken: Vec2[] = [];
    for (const grove of this.#zone.scenery.groves) {
      for (let i = 0; i < 26; i++) {
        const angle = this.#random() * Math.PI * 2;
        const d = Math.sqrt(this.#random()) * (grove.radius - 0.3);
        const p = vec(grove.x + Math.cos(angle) * d, grove.z + Math.sin(angle) * d);
        const fromPath = distanceToUnion(p, this.#zone.ground);
        const tree = fromPath > 1.1;
        if (fromPath < 0.35 || taken.some((q) => distance(p, q) < (tree ? 1.5 : 0.9))) continue;
        taken.push(p);
        const at = new Vector3(p.x, 0, p.z);
        if (tree) this.#add(treeGeometry(this.#random, this.#random() < 0.2), at, 0, 0.85 + this.#random() * 0.5);
        else this.#add(bushGeometry(this.#random), at, this.#random() * 6, 0.9 + this.#random() * 0.5);
      }
    }
  }

  #addGrass(): void {
    const blade = (x: number, lean: number) =>
      part(new ConeGeometry(0.045, 0.34, 3), 0xffffff, { at: [x, 0.15, 0], rotate: [0, 0, lean] });
    const tuft = merge([blade(-0.08, 0.3), blade(0, 0), blade(0.08, -0.32)]);
    const flower = merge([
      part(new ConeGeometry(0.02, 0.3, 3), PALETTE.grassMid, { at: [0, 0.15, 0] }),
      part(new ConeGeometry(0.075, 0.12, 5), PALETTE.time, { at: [0, 0.34, 0], rotate: [Math.PI, 0, 0] }),
    ]);
    const scatter = (count: number, minRoad: number): Matrix4[] => {
      const list: Matrix4[] = [];
      for (let tries = 0; list.length < count && tries < count * 12; tries++) {
        const g = this.#land[Math.floor(this.#random() * this.#land.length)]!;
        const c = lerpVec(g.a, g.b, this.#random());
        const p = vec(c.x + (this.#random() - 0.5) * 2 * g.radius, c.z + (this.#random() - 0.5) * 2 * g.radius);
        if (distanceToUnion(p, this.#land) > 0 || this.#distanceToRoad(p) < minRoad) continue;
        const size = 0.7 + this.#random() * 0.7;
        const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), this.#random() * 6);
        list.push(new Matrix4().compose(new Vector3(p.x, 0, p.z), spin, new Vector3(size, size, size)));
      }
      return list;
    };
    const tufts = scatter(520, 2);
    const grass = new InstancedMesh(tuft, this.#solid, tufts.length);
    tufts.forEach((m, i) => {
      grass.setMatrixAt(i, m);
      grass.setColorAt(i, new Color(i % 3 ? PALETTE.grassMid : PALETTE.grassLight).multiplyScalar(1.25));
    });
    const blooms = scatter(70, 2.2);
    const flowers = new InstancedMesh(flower, new MeshBasicMaterial({ vertexColors: true }), blooms.length);
    blooms.forEach((m, i) => flowers.setMatrixAt(i, m));
    for (const mesh of [grass, flowers]) {
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
  }

  #addLamps(): void {
    const pole = lampGeometry();
    const flame = part(new BoxGeometry(0.24, 0.34, 0.24), 0xffe2a0);
    const lit = new MeshBasicMaterial({ vertexColors: true });
    const poolGeometry = new PlaneGeometry(6, 6).rotateX(-Math.PI / 2);
    const poolMaterial = new MeshBasicMaterial({
      map: glowTexture(),
      color: PALETTE.gold,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    for (const { x, z } of this.#zone.scenery.lamps) {
      this.#add(pole, new Vector3(x, 0, z), this.#random());
      this.#add(flame, new Vector3(x, 2.6, z), 0, 1, 0, lit).castShadow = false;
      const glow = glowSprite(PALETTE.gold, 3.4, 0.5);
      glow.position.set(x, 2.6, z);
      const pool = new Mesh(poolGeometry, poolMaterial);
      pool.position.set(x, 0.09, z);
      this.root.add(glow, pool);
    }
  }

  #addRuins(): void {
    for (const r of this.#zone.scenery.ruins) {
      const model = RUIN_MODELS[r.model];
      if (!model) throw new Error(`Ruína sem modelo: "${r.model}"`);
      this.#add(model(), new Vector3(r.x, r.y, r.z), MathUtils.degToRad(r.yaw), r.scale, MathUtils.degToRad(r.tilt));
    }
  }

  #addClock(): [Mesh, Mesh] {
    const { x, y, z, radius } = this.#zone.scenery.clock;
    const face = new Group();
    face.position.set(x, y, z);
    face.rotation.set(-0.42, Math.PI / 4, 0.12, 'YXZ');
    const metal = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x7a4c12, emissiveIntensity: 0.7 });
    const hour = new Mesh(clockHandGeometry(radius * 0.5, radius * 0.06), metal);
    const minute = new Mesh(clockHandGeometry(radius * 0.76, radius * 0.045), metal);
    hour.position.z = 0.1;
    minute.position.z = 0.25;
    const glow = glowSprite(PALETTE.violet, radius * 4.4, 0.55);
    glow.position.z = -1.5;
    face.add(glow, new Mesh(clockFaceGeometry(radius), metal), hour, minute);
    this.root.add(face);
    return [hour, minute];
  }

  /** A Fratura: uma fenda fechada que se abre quando a zona fica segura. */
  #addRift(): { mesh: Mesh; material: ShaderMaterial; light: PointLight } {
    const { x, z } = this.#zone.exit;
    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpen: { value: 0 },
        uViolet: { value: new Color(PALETTE.violet) },
        uGold: { value: new Color(PALETTE.gold) },
        uBlue: { value: new Color(PALETTE.timeBright) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uOpen; uniform vec3 uViolet, uGold, uBlue;
        varying vec2 vUv;
        ${NOISE_GLSL}
        void main() {
          // Borda rasgada: ruído que sobe devagar, como vidro a partir ao contrário.
          float jag = (noise(vec2(vUv.y * 5.0, uTime * 0.7)) - 0.5) * 0.3 + (noise(vec2(vUv.y * 17.0, uTime * 1.6)) - 0.5) * 0.14;
          float width = (1.0 - vUv.y * vUv.y) * 0.74;
          float d = abs(vUv.x + jag * 0.7) / max(width, 0.001);
          float depths = fbm(vec2(vUv.x * 1.6 + jag, vUv.y * 2.2 + uTime * 0.35));
          vec3 inside = mix(uViolet * 0.16, uViolet, smoothstep(0.3, 0.7, depths));
          inside += uBlue * smoothstep(0.62, 0.8, depths) * 0.7;
          float rim = smoothstep(0.72, 0.93, d);
          vec3 color = mix(inside, mix(uGold, uBlue, 0.3), rim);
          float alpha = smoothstep(1.0, 0.93, d) * (0.75 + 0.25 * uOpen);
          gl_FragColor = vec4(color * (0.75 + 0.45 * uOpen), alpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    const mesh = new Mesh(new PlaneGeometry(2.6, 4.6), material);
    mesh.position.set(x, 2.3, z);
    mesh.rotation.y = Math.PI / 4;
    const glow = glowSprite(PALETTE.violet, 7, 0.5);
    glow.position.set(x, 2, z);
    const light = new PointLight(PALETTE.violet, 14, 14, 1.6);
    light.position.set(x + 0.8, 2.2, z + 0.8);
    this.root.add(mesh, glow, light);
    return { mesh, material, light };
  }
}
