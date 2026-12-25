import {
  type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3,
} from 'three';
import { type CaveKind, cavePlant } from '../assets/cavern.ts';
import { outlineMaterial, swayWithWind, toonMaterial } from '../assets/materials.ts';
import { sampleNoise } from '../assets/noise.ts';
import { PALETTE } from '../assets/palette.ts';
import { bushPlant, flowerCluster, grassTuft, type Plant, rockCluster, treePlant, type TreeKind } from '../assets/plants.ts';
import type { ZoneConfig } from '../config/index.ts';
import { clamp, distance, lerpVec, type Vec2, vec } from '../core/math.ts';
import { torn } from '../worldgen/passage.ts';
import { distanceToUnion } from '../world/collision.ts';
import type { Contact, Land } from './land.ts';
import type { LookSettings } from './looks.ts';
import { inTheAir } from './mist.ts';

type Random = () => number;

interface Growth extends Vec2 {
  kind: TreeKind | CaveKind;
  tree: boolean;
  size: number;
  spin: number;
  grove: number;
}

const UP = new Vector3(0, 1, 0);
/** Lado de cada mancha de relva: o que está fora do ecrã não se desenha. */
const PATCH = 9;
const FLOWER_PATCH = 18;
const TREES = { sway: 0.028, swayFrom: 0.9 };

/** Onde nasce cada árvore e arbusto. Decide-se antes do chão, que escurece à volta deles. */
export function plantGroves(zone: ZoneConfig, look: LookSettings, random: Random): Growth[] {
  const growths: Growth[] = [];
  zone.scenery.groves.forEach((grove, index) => {
    // Só uma Fratura tira a cor ao que tem à volta.
    const near = torn(zone) && distance(grove, zone.exit) < 12.5;
    for (let i = 0; i < 40; i++) {
      const angle = random() * Math.PI * 2;
      const d = Math.sqrt(random()) * (grove.radius - 0.2);
      const p = vec(grove.x + Math.cos(angle) * d, grove.z + Math.sin(angle) * d);
      const fromPath = distanceToUnion(p, zone.ground);
      const tree = fromPath > 1.15;
      if (fromPath < 0.45 || growths.some((q) => distance(p, q) < (tree && q.tree ? 1.65 : 0.85))) continue;
      const kinds: readonly (readonly [Growth['kind'], number])[] = look.cave ? look.cave.kinds : near ? look.nearExit : look.trees;
      let roll = random();
      const [kind] = kinds.find(([, share]) => (roll -= share) < 0) ?? kinds[0]!;
      const [small, large] = look.treeSize;
      growths.push({ ...p, kind, tree, size: tree ? small + random() * (large - small) : 0.85 + random() * 0.6, spin: random() * 6, grove: index });
    }
  });
  if (!look.cave) fringe(zone, look, growths, random);
  return growths;
}

/** Metros entre dois arbustos da orla, em média. */
const FRINGE = 3.4;

/** Arbustos pela borda das ilhas, já fora do que se pisa: sem eles o chão acabava de repente. */
function fringe(zone: ZoneConfig, look: LookSettings, growths: Growth[], random: Random): void {
  const kinds = look.trees;
  for (const { a, b, radius } of zone.ground) {
    const length = distance(a, b) * 2 + radius * Math.PI * 2;
    for (let i = 0; i < length / FRINGE; i++) {
      const at = lerpVec(a, b, random());
      const angle = random() * Math.PI * 2;
      const p = vec(at.x + Math.cos(angle) * (radius + 0.34), at.z + Math.sin(angle) * (radius + 0.34));
      const out = distanceToUnion(p, zone.ground);
      if (out < 0.2 || out > 0.6 || [zone.exit, zone.back?.at, zone.way?.at].some((q) => q && distance(p, q) < 3.4) || growths.some((q) => distance(p, q) < 1.1)) continue;
      let roll = random();
      const [kind] = kinds.find(([, share]) => (roll -= share) < 0) ?? kinds[0]!;
      growths.push({ ...p, kind, tree: false, size: 0.6 + random() * 0.65, spin: random() * 6, grove: 1000 + Math.floor(p.x / 14) * 64 + Math.floor(p.z / 14) });
    }
  }
}

export const contactsOf = (growths: readonly Growth[]): Contact[] =>
  growths.map(({ x, z, tree, size }) => ({ x, z, radius: (tree ? 0.62 : 0.5) * size }));

function instances(geometry: BufferGeometry, material: Material, matrices: readonly Matrix4[], shadow: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const placed = ({ x, z }: Vec2, spin: number, size: number, y = 0): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, spin), new Vector3(size, size, size));

/** Reparte pontos por quadrados com este lado. */
function inPatches(spots: readonly Vec2[], size: number): Iterable<Vec2[]> {
  const patches = new Map<string, Vec2[]>();
  for (const p of spots) {
    const key = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    const patch = patches.get(key);
    if (patch) patch.push(p);
    else patches.set(key, [p]);
  }
  return patches.values();
}

/** Árvores, arbustos, relva e flores: poucas formas, muitas cópias. */
export class Vegetation {
  readonly root = new Group();
  readonly #grass: InstancedMesh[] = [];
  readonly #random: Random;
  readonly #zone: ZoneConfig;
  readonly #land: Land;
  readonly #look: LookSettings;

  constructor(zone: ZoneConfig, look: LookSettings, land: Land, growths: readonly Growth[], random: Random) {
    this.#zone = zone;
    this.#land = land;
    this.#look = look;
    this.#random = random;
    this.#addTrees(growths);
    if (look.cave) return;
    this.#addGrass();
    this.#addFlowers();
    this.#addRocks();
  }

  /** Fração da relva a desenhar. Os tufos estão baralhados, por isso ralea por igual. */
  set density(value: number) {
    for (const mesh of this.#grass) mesh.count = Math.ceil(mesh.instanceMatrix.count * value);
  }

  #addTrees(growths: readonly Growth[]): void {
    const { cave } = this.#look;
    const leaf = cave ? inTheAir(toonMaterial(), { painted: true, grounded: true }) : inTheAir(toonMaterial({ leafy: true, rimStrength: 0.3, ...TREES }), { grounded: true });
    const line = cave ? inTheAir(outlineMaterial(0.024)) : swayWithWind(inTheAir(outlineMaterial(0.022)), TREES.sway, TREES.swayFrom);
    const models = new Map<string, Plant>();
    const batches = new Map<string, Growth[]>();
    for (const growth of growths) {
      const model = `${growth.tree ? 'tree' : 'bush'}-${growth.kind}`;
      if (!models.has(model)) {
        models.set(model, cave ? cavePlant(growth.kind as CaveKind, cave.tones, this.#random, !growth.tree) : (growth.tree ? treePlant : bushPlant)(growth.kind as TreeKind, this.#random));
      }
      const key = `${model}|${growth.grove}`;
      batches.set(key, [...(batches.get(key) ?? []), growth]);
    }
    for (const [key, batch] of batches) {
      const { solid, full } = models.get(key.split('|')[0]!)!;
      const matrices = batch.map((g) => placed(g, g.spin, g.size));
      this.root.add(instances(full, leaf, matrices, true), instances(solid, line, matrices, false));
    }
  }

  /** Pontos ao acaso em cima do chão, `count` por cada mil metros quadrados. `keep` devolve a probabilidade de ficar. */
  #scatter(rate: number, keep: (p: Vec2, edge: number) => number): Vec2[] {
    const areas = [...this.#zone.ground, ...this.#zone.scenery.groves.map((g) => ({ a: g, b: g, radius: g.radius }))];
    const weights = areas.map((g) => g.radius * (g.radius * 3.1 + 2 * distance(g.a, g.b)));
    const total = weights.reduce((a, b) => a + b, 0);
    const random = this.#random;
    const found: Vec2[] = [];
    for (let i = 0, count = (rate * total) / 1000; i < count; i++) {
      let roll = random() * total;
      const area = areas.find((_, k) => (roll -= weights[k]!) < 0) ?? areas[0]!;
      const c = lerpVec(area.a, area.b, random());
      const [angle, d] = [random() * Math.PI * 2, Math.sqrt(random()) * (area.radius + 0.9)];
      const p = vec(c.x + Math.cos(angle) * d, c.z + Math.sin(angle) * d);
      const edge = this.#land.edgeAt(p);
      if (edge < 0.05 && random() < keep(p, -edge)) found.push(p);
    }
    return found;
  }

  #addGrass(): void {
    const random = this.#random;
    const dial = this.#zone.scenery.dial;
    const spots = this.#scatter(12853 * this.#look.grass, (p, edge) => {
      if (this.#land.bareAt(p) < 0.12 || distance(p, dial) < dial.radius + 0.15) return 0;
      // Tufos em manchas, cerrados junto às margens; o meio fica aberto, que é onde se luta.
      const clump = clamp((sampleNoise(0, p.x * 0.055 + 0.4, p.z * 0.055) - 0.4) * 4.5, 0, 1);
      const margin = clamp(1.25 - edge / 1.7, 0, 1);
      return Math.max(0.1 + clump * 0.75, margin);
    });
    // Pestana de relva mesmo na borda.
    for (const loop of this.#land.rims) {
      loop.forEach((p, i) => {
        const next = loop[(i + 1) % loop.length]!;
        for (let k = 0; k < 5; k++) {
          const at = lerpVec(p, next, random());
          if (this.#land.bareAt(at) > 0) spots.push(vec(at.x + (random() - 0.5) * 0.24, at.z + (random() - 0.5) * 0.24));
        }
      });
    }
    const material = this.#land.paint(
      inTheAir(toonMaterial({ leafy: true, rimStrength: 0, sway: 0.32, swayFrom: 0.05 })),
      'vertex',
      'grass',
      /* glsl */ `
      vec2 root = instanceMatrix[3].xz;
      vec3 ground = paintGround(root, faded, bare);
      float height = color.r;
      vec3 tip = mix(ground * 1.35 + uGrassTip * 0.16, uGrassTip, 0.22);
      tip = mix(tip, ground * 1.3 + uFadedLight * 0.2, faded);
      vColor.rgb = mix(ground * 0.94, tip, height * height);`,
    );
    const tuft = grassTuft(random);
    for (const patch of inPatches(spots, PATCH)) {
      const matrices = patch.map((p) => placed(p, random() * 6, 0.75 + sampleNoise(1, p.x * 0.07, p.z * 0.07) * 0.7 + random() * 0.3));
      const mesh = instances(tuft, material, matrices, false);
      this.#grass.push(mesh);
      this.root.add(mesh);
    }
  }

  /** Pedras caídas pela orla, da cor da falésia de onde vieram. */
  #addRocks(): void {
    const random = this.#random;
    const { rock, rockLight } = this.#look.colors;
    const [from, to] = [new Color(rock), new Color(rockLight)];
    const { exit, back, way, ground } = this.#zone;
    const gates = [exit, back?.at, way?.at].filter((q) => q !== undefined);
    const spots = this.#land.rims.flatMap((loop) => loop.flatMap((p) => {
      if (random() > 0.2) return [];
      const at = vec(p.x + (random() - 0.5) * 1.5, p.z + (random() - 0.5) * 1.5);
      const edge = this.#land.edgeAt(at);
      return edge < -0.12 && edge > -1.1 && distanceToUnion(at, ground) > -0.15 && gates.every((q) => distance(at, q) > 2.8) ? [at] : [];
    }));
    const [fill, line] = [inTheAir(toonMaterial({ rimStrength: 0.25 }), { painted: true, grounded: true }), inTheAir(outlineMaterial(0.022))];
    const shape = rockCluster(random);
    for (const patch of inPatches(spots, FLOWER_PATCH)) {
      const matrices = patch.map((p) => placed(p, random() * 6, 0.45 + random() ** 2 * 0.95));
      const mesh = instances(shape, fill, matrices, true);
      patch.forEach((_, i) => mesh.setColorAt(i, from.clone().lerp(to, 0.25 + random() * 0.6)));
      this.root.add(mesh, instances(shape, line, matrices, false));
    }
  }

  #addFlowers(): void {
    const material = inTheAir(toonMaterial({ leafy: true, rimStrength: 0, sway: 0.25, swayFrom: 0.05 }));
    const kinds = [
      { geometry: flowerCluster(PALETTE.time, 0xfff2c0, this.#random), seed: 0.1 },
      { geometry: flowerCluster(0xffe08a, 0xfffbe0, this.#random), seed: 0.45 },
      { geometry: flowerCluster(0xc6a8ff, 0xffffff, this.#random), seed: 0.8 },
    ];
    for (const { geometry, seed } of kinds) {
      const spots = this.#scatter(1134 * this.#look.flowers, (p, edge) => {
        if (this.#land.bareAt(p) < 0.3 || edge < 0.2 || distance(p, this.#zone.scenery.dial) < this.#zone.scenery.dial.radius + 0.4) return 0;
        // Cada cor tem os seus canteiros, quase sempre nas margens.
        const bed = sampleNoise(1, p.x * 0.05 + seed, p.z * 0.05 + seed) > 0.68;
        return bed ? clamp(1.1 - edge / 3.5, 0.08, 0.7) : 0.003;
      });
      for (const patch of inPatches(spots, FLOWER_PATCH)) {
        this.root.add(instances(geometry, material, patch.map((p) => placed(p, this.#random() * 6, 0.8 + this.#random() * 0.5)), false));
      }
    }
  }
}
