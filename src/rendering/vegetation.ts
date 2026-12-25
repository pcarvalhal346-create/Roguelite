import {
  type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Quaternion, Vector3,
} from 'three';
import { type CaveKind, cavePlant } from '../assets/cavern.ts';
import { outlineMaterial, swayWithWind, toonMaterial } from '../assets/materials.ts';
import { sampleNoise } from '../assets/noise.ts';
import { PALETTE } from '../assets/palette.ts';
import { bushPlant, coverPlant, FOLIAGE, flowerCluster, grassTuft, type Plant, rockCluster, treePlant, type TreeKind } from '../assets/plants.ts';
import type { ZoneConfig } from '../config/index.ts';
import { clamp, distance, lerpVec, smoothstep, type Vec2, vec } from '../core/math.ts';
import { torn } from '../worldgen/passage.ts';
import { distanceToUnion } from '../world/collision.ts';
import type { Contact, Land } from './land.ts';
import type { LookSettings } from './looks.ts';
import { inTheAir } from './mist.ts';
import { cleared, type Relief, WATER } from './relief.ts';

type Random = () => number;

interface Growth extends Vec2 {
  kind: TreeKind | CaveKind;
  tree: boolean;
  size: number;
  spin: number;
  grove: number;
  /** Altura do chão onde nasce, quando não é a do que se pisa. */
  y?: number;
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

/** Lado de um quarteirão de mata, e quantas árvores se tentam por cada cem metros quadrados. */
const STAND = 19;
const THICK = 3.1;
/** Uma árvore com contorno e sombra custa: ao longe, na névoa, há menos. */
const DEEP = 24;
/** Altura de uma árvore, por cada unidade de tamanho. */
const CROWN = 3.6;

/** As matas das serras e dos vales à volta: em manchas, só onde não tapam nada. */
function outback(relief: Relief, land: Land, look: LookSettings, random: Random, town?: Vec2 & { radius: number }): Growth[] {
  const { x, z, width, depth } = relief.area;
  const found: Growth[] = [];
  const near = new Map<string, Growth[]>();
  const cell = (p: Vec2, i = 0, j = 0) => `${Math.floor(p.x / 3) + i},${Math.floor(p.z / 3) + j}`;
  for (let i = 0, count = (width * depth * THICK) / 100; i < count; i++) {
    const p = vec(x + random() * width, z + random() * depth);
    const off = land.edgeAt(p);
    if (off < 1.3 || off > DEEP || random() < off / 40 || (town && distance(p, town) < town.radius + 2)) continue;
    const y = relief.heightAt(p);
    const wood = sampleNoise(1, p.x * 0.019 + 0.7, p.z * 0.019);
    const tree = random() < 0.72 && relief.roomAt(p) > CROWN * look.treeSize[1];
    if (y < WATER + 0.55 || relief.slopeAt(p) > 0.62 || random() > smoothstep((wood - 0.34) / 0.22) || (!tree && relief.roomAt(p) < 1.1)) continue;
    const apart = tree ? 2.1 : 1.2;
    if ([-1, 0, 1].some((a) => [-1, 0, 1].some((b) => near.get(cell(p, a, b))?.some((q) => distance(p, q) < (q.tree ? apart : 1.1))))) continue;
    let roll = random();
    const [kind] = look.trees.find(([, share]) => (roll -= share) < 0) ?? look.trees[0]!;
    const [small, large] = look.treeSize;
    const one = { ...p, y: y - 0.12, kind, tree, size: tree ? small + random() * (large - small) : 0.7 + random() * 0.7, spin: random() * 6, grove: 5000 + Math.floor((p.x - x) / STAND) * 64 + Math.floor((p.z - z) / STAND) };
    near.set(cell(p), [...(near.get(cell(p)) ?? []), one]);
    found.push(one);
  }
  return found;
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

/** Quanta relva alta há aqui: 0 no prado liso, 1 no meio de uma ilha dela. */
const meadow = ({ x, z }: Vec2): number => smoothstep((sampleNoise(0, x * 0.047 + 0.4, z * 0.047) * 0.7 + sampleNoise(1, x * 0.12, z * 0.12) * 0.3 - 0.52) / 0.1);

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
    if (land.relief) this.#addTrees(outback(land.relief, land, look, random, zone.scenery.town), true);
    this.#addGrass();
    if (land.relief) this.#addCover();
    this.#addFlowers();
    this.#addRocks();
  }

  /** Fração da relva a desenhar. Os tufos estão baralhados, por isso ralea por igual. */
  set density(value: number) {
    for (const mesh of this.#grass) mesh.count = Math.ceil(mesh.instanceMatrix.count * value);
  }

  /** `out`: as que ficam na terra que não se pisa. Numa cena não podem tapar a câmara. */
  #addTrees(growths: readonly Growth[], out = false): void {
    const { cave } = this.#look;
    const clear = out ? cleared : <M>(material: M) => material;
    const leaf = clear(cave ? inTheAir(toonMaterial(), { painted: true, grounded: true }) : inTheAir(toonMaterial({ leafy: true, rimStrength: 0.3, ...TREES }), { grounded: !out }));
    const line = clear(cave ? inTheAir(outlineMaterial(0.024)) : swayWithWind(inTheAir(outlineMaterial(0.022)), TREES.sway, TREES.swayFrom));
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
      const matrices = batch.map((g) => placed(g, g.spin, g.size, g.y));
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
    const field = this.#land.relief !== null;
    const dial = this.#zone.scenery.dial;
    const spots = this.#scatter(12853 * this.#look.grass, (p, edge) => {
      if (this.#land.bareAt(p) < 0.12 || distance(p, dial) < dial.radius + 0.15) return 0;
      // Tufos em manchas, cerrados junto às margens; o meio fica aberto, que é onde se luta.
      const clump = clamp((sampleNoise(0, p.x * 0.055 + 0.4, p.z * 0.055) - 0.4) * 4.5, 0, 1);
      const margin = clamp(1.25 - edge / 1.7, 0, 1);
      // Num campo a relva alta junta-se em ilhas bem marcadas, e entre elas o prado é liso.
      if (field) return Math.max(0.03 + meadow(p) * 0.8, margin * 0.75);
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
      const matrices = patch.map((p) => placed(p, random() * 6, 0.75 + sampleNoise(1, p.x * 0.07, p.z * 0.07) * 0.7 + random() * 0.3 + (field ? meadow(p) * 0.45 : 0)));
      const mesh = instances(tuft, material, matrices, false);
      this.#grass.push(mesh);
      this.root.add(mesh);
    }
  }

  /** Mato de folha larga, em ilhas: ao pé das árvores, das encostas e pelo meio do campo. */
  #addCover(): void {
    const random = this.#random;
    const { colors, trees } = this.#look;
    const [from, to] = [new Color(colors.grassMid), new Color(colors.grassTip)];
    const second = new Color(FOLIAGE[trees[0]![0]].high);
    const spots = this.#scatter(620, (p, edge) => {
      if (this.#land.bareAt(p) < 0.7 || edge < 0.3) return 0;
      const bed = sampleNoise(1, p.x * 0.041 + 0.23, p.z * 0.041 + 0.61);
      return smoothstep((bed - 0.63) / 0.07) * (edge < 3 ? 0.62 : 0.4);
    });
    const material = inTheAir(toonMaterial({ leafy: true, rimStrength: 0.1, sway: 0.1, swayFrom: 0.05 }), { painted: true });
    const shape = coverPlant(random);
    for (const patch of inPatches(spots, FLOWER_PATCH)) {
      const mesh = instances(shape, material, patch.map((p) => placed(p, random() * 6, 0.85 + random() * 0.75)), false);
      patch.forEach((p, i) => mesh.setColorAt(i, from.clone().lerp(second, sampleNoise(0, p.x * 0.02, p.z * 0.02) > 0.52 ? 0.55 : 0.1).lerp(to, 0.12 + random() * 0.3)));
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
    const field = this.#land.relief !== null;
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
        const bed = sampleNoise(1, p.x * 0.05 + seed, p.z * 0.05 + seed) > (field ? 0.74 : 0.68);
        return bed ? clamp(1.1 - edge / 3.5, 0.08, 0.7) * (field ? 0.5 : 1) : field ? 0.0006 : 0.003;
      });
      for (const patch of inPatches(spots, FLOWER_PATCH)) {
        this.root.add(instances(geometry, material, patch.map((p) => placed(p, this.#random() * 6, 0.8 + this.#random() * 0.5)), false));
      }
    }
  }
}
