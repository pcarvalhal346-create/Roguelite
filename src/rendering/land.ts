import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, LinearFilter, type Material, Mesh, RGBAFormat,
  ShapeUtils, Vector2, Vector4,
} from 'three';
import { patchShader, toonMaterial } from '../assets/materials.ts';
import { sampleNoise } from '../assets/noise.ts';
import { PALETTE } from '../assets/palette.ts';
import type { Capsule, ZoneConfig } from '../config/index.ts';
import { clamp, distance, smoothstep, type Vec2, vec } from '../core/math.ts';
import { glslColor, inTheAir } from './mist.ts';

/** O chão visível passa um pouco da linha pisável, para Lucius não ficar com os pés no ar. */
const RIM = 0.4;
const RAGGED = 0.6;
/** Passo da grelha onde se procura o contorno das ilhas. */
const CELL = 0.5;
const CLIFF_STEP = 0.85;
const MAP_SIZE = 256;
/** Alcance das distâncias guardadas no mapa, em metros. */
const ROAD_RANGE = 5;
const EDGE_RANGE = 4;

/** O que escurece o chão à sua volta: árvores, pilares, muros. */
export interface Contact extends Vec2 {
  radius: number;
}

type Field = (x: number, z: number) => number;

/** Distância à união de cápsulas, com as junções arredondadas. Negativa = dentro. */
function capsuleField(capsules: readonly Capsule[], blend: number): Field {
  const list = capsules.map(({ a, b, radius }) => {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    return { x: a.x, z: a.z, dx, dz, inverse: 1 / Math.max(dx * dx + dz * dz, 1e-9), radius };
  });
  return (x, z) => {
    let best = 1e3;
    for (const c of list) {
      const t = clamp(((x - c.x) * c.dx + (z - c.z) * c.dz) * c.inverse, 0, 1);
      const d = Math.hypot(x - c.x - c.dx * t, z - c.z - c.dz * t) - c.radius;
      const h = Math.max(blend - Math.abs(best - d), 0) / Math.max(blend, 1e-6);
      best = Math.min(best, d) - h * h * blend * 0.25;
    }
    return best;
  };
}

/** Fecha as linhas de nível zero do campo e devolve-as com pontos espaçados por igual. */
function traceLoops(field: Field, x0: number, z0: number, columns: number, rows: number): Vec2[][] {
  const stride = columns + 1;
  const values = new Float32Array(stride * (rows + 1));
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) values[r * stride + c] = field(x0 + c * CELL, z0 + r * CELL);

  const points = new Map<number, Vec2>();
  const links = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
  };
  /** Cruzamento na aresta que sai do nó (r, c) para a direita ou para baixo. */
  const crossing = (r: number, c: number, down: 0 | 1): number | null => {
    const i = r * stride + c;
    const [a, b] = [values[i]!, values[down ? i + stride : i + 1]!];
    if (a < 0 === b < 0) return null;
    const id = i * 2 + down;
    const t = a / (a - b);
    if (!points.has(id)) points.set(id, vec(x0 + (c + (down ? 0 : t)) * CELL, z0 + (r + (down ? t : 0)) * CELL));
    return id;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const [top, left, right, bottom] = [crossing(r, c, 0), crossing(r, c, 1), crossing(r, c + 1, 1), crossing(r + 1, c, 0)];
      const found = [top, left, right, bottom].filter((id) => id !== null);
      if (found.length === 2) link(found[0]!, found[1]!);
      else if (found.length === 4) {
        // Duas pontas no mesmo quadrado: o centro decide de que lado passam.
        const cut = values[r * stride + c]! < 0 === field(x0 + (c + 0.5) * CELL, z0 + (r + 0.5) * CELL) < 0;
        link(top!, cut ? right! : left!);
        link(bottom!, cut ? left! : right!);
      }
    }
  }

  const loops: Vec2[][] = [];
  const seen = new Set<number>();
  for (const start of points.keys()) {
    if (seen.has(start)) continue;
    const loop: Vec2[] = [];
    for (let at: number | undefined = start; at !== undefined; at = links.get(at)?.find((id) => !seen.has(id))) {
      seen.add(at);
      loop.push(points.get(at)!);
    }
    const even = resample(loop, CLIFF_STEP);
    if (even.length >= 6) loops.push(even);
  }
  return loops;
}

function resample(loop: Vec2[], step: number): Vec2[] {
  const lengths = loop.map((p, i) => distance(p, loop[(i + 1) % loop.length]!));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.round(total / step);
  const result: Vec2[] = [];
  let i = 0;
  let passed = 0;
  for (let k = 0; k < count; k++) {
    const wanted = (k / count) * total;
    while (passed + lengths[i]! < wanted) passed += lengths[i++]!;
    const t = (wanted - passed) / (lengths[i]! || 1);
    const [a, b] = [loop[i]!, loop[(i + 1) % loop.length]!];
    result.push(vec(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t));
  }
  return result;
}

function contains(loop: readonly Vec2[], p: Vec2): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i]!, loop[j]!];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Perfil da falésia, de cima para baixo: [saliência, altura, irregularidade]. */
const CLIFF: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.12, -0.09, 0.02],
  [0.14, -0.42, 0.06],
  [-0.1, -0.5, 0.05],
  [0.06, -1.15, 0.3],
  [0.2, -1.75, 0.34],
  [-0.08, -1.95, 0.26],
  [0.12, -3.1, 0.5],
  [0.3, -3.6, 0.55],
  [-0.06, -3.85, 0.42],
  [0.2, -5.6, 0.7],
  [0, -8.6, 0.6],
];

/** Pintura do chão, partilhada com a relva: a base de cada tufo tem a cor do sítio onde nasce. */
const PAINT_GLSL = /* glsl */ `
  uniform sampler2D uLand; uniform vec4 uLandRect; uniform vec3 uFracture;
  float fadedAt(vec2 p, float mid) {
    return 1.0 - smoothstep(3.0, 12.5, distance(p, uFracture.xy) + (mid - 0.5) * 6.0);
  }
  vec3 paintGround(vec2 p, out float faded, out float bare) {
    vec4 land = texture2D(uLand, (p - uLandRect.xy) / uLandRect.zw);
    float big = texture2D(uNoise, p * 0.023).r;
    float mid = texture2D(uNoise, p * 0.071 + 0.37).g;
    float small = texture2D(uNoise, p * 0.27).r;
    faded = fadedAt(p, mid);

    // Manchas largas, de contorno pincelado; quase sem contraste dentro de cada uma.
    float tone = big * 0.62 + mid * 0.38 + (small - 0.5) * 0.16;
    vec3 grass = mix(${glslColor(PALETTE.grassDeep)}, ${glslColor(PALETTE.grassMid)}, smoothstep(0.38, 0.45, tone));
    grass = mix(grass, ${glslColor(PALETTE.grassLight)}, smoothstep(0.55, 0.63, tone) * 0.62);
    vec3 grey = mix(${glslColor(PALETTE.faded)}, ${glslColor(PALETTE.fadedLight)}, smoothstep(0.42, 0.62, tone));
    grass = mix(grass, grey, smoothstep(0.25, 0.75, faded) * 0.92);

    float road = land.r * ${ROAD_RANGE.toFixed(1)} + (mid - 0.5) * 2.6 + (small - 0.5) * 0.9;
    bare = 1.0 - smoothstep(1.62, 1.72, road);
    float pebble = smoothstep(0.24, 0.16, texture2D(uNoise, p * 0.115).b) * smoothstep(0.5, 0.6, small);
    vec3 dirt = mix(${glslColor(PALETTE.dirt)}, ${glslColor(PALETTE.dirtLight)}, smoothstep(0.44, 0.58, small * 0.6 + big * 0.4));
    dirt = mix(dirt, ${glslColor(PALETTE.stone[1])}, pebble * 0.55);
    dirt = mix(dirt, ${glslColor(PALETTE.faded)} * 0.9, smoothstep(0.2, 0.8, faded) * 0.8);
    // A relva faz sombra na terra, junto à orla.
    dirt *= mix(vec3(0.66, 0.6, 0.76), vec3(1.0), smoothstep(1.72, 1.35, road));
    vec3 color = mix(grass, dirt, bare);

    float margin = land.g * ${EDGE_RANGE.toFixed(1)};
    color *= mix(vec3(0.6, 0.66, 0.86), vec3(1.0), smoothstep(0.1, 1.9, margin + (mid - 0.5) * 1.2));
    return color * mix(vec3(0.5, 0.48, 0.72), vec3(1.0), land.b);
  }`;

export class Land {
  readonly mesh: Mesh;
  /** Linhas da borda das ilhas: é onde a relva é mais alta. */
  readonly rims: readonly Vec2[][];
  readonly uniforms;
  readonly #edge: Field;
  readonly #road: Field;
  readonly #rect: Vector4;
  readonly #exit: Vec2;

  constructor(zone: ZoneConfig, extra: readonly Capsule[], contacts: readonly Contact[]) {
    const solid = capsuleField([...zone.ground, ...extra], 1.6);
    this.#edge = (x, z) => solid(x, z) - RIM - RAGGED * sampleNoise(1, x * 0.11, z * 0.11);
    this.#road = capsuleField(zone.road.slice(1).map((b, i) => ({ a: zone.road[i]!, b, radius: 0 })), 0);
    this.#exit = zone.exit;
    const all = [...zone.ground, ...extra];
    const reach = (pick: (p: Vec2) => number, side: 1 | -1) =>
      side * Math.max(...all.flatMap((c) => [side * pick(c.a) + c.radius, side * pick(c.b) + c.radius])) + side * 3;
    const [x0, x1, z0, z1] = [reach((p) => p.x, -1), reach((p) => p.x, 1), reach((p) => p.z, -1), reach((p) => p.z, 1)];
    this.#rect = new Vector4(x0, z0, x1 - x0, z1 - z0);
    this.rims = traceLoops(this.#edge, x0, z0, Math.ceil((x1 - x0) / CELL), Math.ceil((z1 - z0) / CELL));
    this.uniforms = {
      uLand: { value: this.#bake(contacts) },
      uLandRect: { value: this.#rect },
      /** Posição da Fratura e quanto está aberta. */
      uFracture: { value: { x: zone.exit.x, y: zone.exit.z, z: 0 } },
    };
    this.mesh = new Mesh(this.#build(), this.#material());
    this.mesh.receiveShadow = true;
  }

  /** Metros até à borda visível. Negativo = em cima do chão. */
  edgeAt(p: Vec2): number {
    return this.#edge(p.x, p.z);
  }

  /** Metros à orla de terra da rua, com a mesma irregularidade que o shader pinta. Negativo = terra. */
  bareAt(p: Vec2): number {
    const mid = sampleNoise(1, p.x * 0.071 + 0.37, p.z * 0.071 + 0.37);
    const small = sampleNoise(0, p.x * 0.27, p.z * 0.27);
    return this.#road(p.x, p.z) + (mid - 0.5) * 2.6 + (small - 0.5) * 0.9 - 1.67;
  }

  fadedAt(p: Vec2): number {
    const mid = sampleNoise(1, p.x * 0.071 + 0.37, p.z * 0.071 + 0.37);
    return 1 - smoothstep((distance(p, this.#exit) + (mid - 0.5) * 6 - 3) / 9.5);
  }

  /** Liga um material (relva) à pintura do chão. `use` recebe a cor em `ground`. */
  paint<M extends Material>(material: M, stage: 'vertex' | 'fragment', key: string, use: string): M {
    return patchShader(material, key, (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      const body = /* glsl */ `
        float faded, bare;
        ${use}`;
      if (stage === 'fragment') {
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', `${PAINT_GLSL}\nvoid main() {`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`);
        return;
      }
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `uniform sampler2D uNoise;\n${PAINT_GLSL}\nvoid main() {`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${body}`);
    });
  }

  #bake(contacts: readonly Contact[]): DataTexture {
    const { x, y, z: width, w: depth } = this.#rect;
    const data = new Uint8Array(MAP_SIZE * MAP_SIZE * 4).fill(255);
    const [sx, sz] = [width / MAP_SIZE, depth / MAP_SIZE];
    for (let r = 0; r < MAP_SIZE; r++) {
      for (let c = 0; c < MAP_SIZE; c++) {
        const [px, pz] = [x + (c + 0.5) * sx, y + (r + 0.5) * sz];
        const i = (r * MAP_SIZE + c) * 4;
        data[i] = clamp(this.#road(px, pz) / ROAD_RANGE, 0, 1) * 255;
        data[i + 1] = clamp(-this.#edge(px, pz) / EDGE_RANGE, 0, 1) * 255;
      }
    }
    for (const { x: cx, z: cz, radius } of contacts) {
      const wide = radius * 1.9 + 0.25;
      const [c0, c1] = [cx - wide, cx + wide].map((v) => clamp(Math.floor((v - x) / sx), 0, MAP_SIZE - 1)) as [number, number];
      const [r0, r1] = [cz - wide, cz + wide].map((v) => clamp(Math.floor((v - y) / sz), 0, MAP_SIZE - 1)) as [number, number];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const d = Math.hypot(x + (c + 0.5) * sx - cx, y + (r + 0.5) * sz - cz);
          const light = 0.12 + 0.88 * smoothstep((d - radius * 0.55) / (wide - radius * 0.55));
          const i = (r * MAP_SIZE + c) * 4 + 2;
          data[i] = data[i]! * light;
        }
      }
    }
    const map = new DataTexture(data, MAP_SIZE, MAP_SIZE, RGBAFormat);
    map.wrapS = map.wrapT = ClampToEdgeWrapping;
    map.minFilter = map.magFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }

  #build(): BufferGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const push = (p: readonly number[], n: readonly number[]) => {
      positions.push(p[0]!, p[1]!, p[2]!);
      normals.push(n[0]!, n[1]!, n[2]!);
    };

    const holes = this.rims.map((loop, i) => this.rims.filter((other, k) => k !== i && contains(other, loop[0]!)).length % 2 === 1);
    this.rims.forEach((outer, i) => {
      if (holes[i]) return;
      const inside = this.rims.filter((loop, k) => holes[k] && contains(outer, loop[0]!));
      const flat = [outer, ...inside].map((loop) => loop.map((p) => new Vector2(p.x, p.z)));
      const points = flat.flat();
      for (const face of ShapeUtils.triangulateShape(flat[0]!, flat.slice(1))) {
        const [a, b, c] = face.map((k) => points[k]!) as [Vector2, Vector2, Vector2];
        const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
        for (const p of up ? [a, b, c] : [a, c, b]) push([p.x, 0, p.y], [0, 1, 0]);
      }
    });

    for (const loop of this.rims) this.#addCliff(loop, push);
    const geometry = new BufferGeometry();
    const count = positions.length / 3;
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    geometry.setAttribute('aFx', new BufferAttribute(new Float32Array(count * 2), 2));
    return geometry;
  }

  /** Falésia: um lábio de relva arredondado e, por baixo, camadas de rocha facetada. */
  #addCliff(loop: readonly Vec2[], push: (p: readonly number[], n: readonly number[]) => void): void {
    const outward = loop.map(({ x, z }) => {
      const [dx, dz] = [this.#edge(x + 0.2, z) - this.#edge(x - 0.2, z), this.#edge(x, z + 0.2) - this.#edge(x, z - 0.2)];
      const len = Math.hypot(dx, dz) || 1;
      return [dx / len, dz / len] as const;
    });
    const rings = CLIFF.map(([out, y, rough], level) =>
      loop.map((p, i) => {
        const [nx, nz] = outward[i]!;
        // Contrafortes que atravessam as camadas, mais o recorte próprio de cada uma.
        const column = sampleNoise(0, p.x * 0.09 + 0.2, p.z * 0.09) - 0.5;
        const own = sampleNoise(3, p.x * 0.13 + level * 0.31, p.z * 0.13) - 0.5;
        const d = out + rough * (column * 1.9 + own * 1.1);
        return [p.x + nx * d, y + rough * own * 0.7, p.z + nz * d] as const;
      }),
    );
    const lip = (level: number, i: number): readonly number[] => {
      const [nx, nz] = outward[i]!;
      const up = [1, 0.75, 0.15][level]!;
      const side = Math.sqrt(1 - up * up);
      return [nx * side, up, nz * side];
    };
    const forward = this.#runsClockwise(loop, outward);
    for (let level = 0; level + 1 < rings.length; level++) {
      for (let k = 0; k < loop.length; k++) {
        const i = forward ? k : (k + 1) % loop.length;
        const j = forward ? (k + 1) % loop.length : k;
        const [a, b, c, d] = [rings[level]![i]!, rings[level]![j]!, rings[level + 1]![i]!, rings[level + 1]![j]!];
        if (level < 2) {
          const [na, nb, nc, nd] = [lip(level, i), lip(level, j), lip(level + 1, i), lip(level + 1, j)];
          push(a, na); push(c, nc); push(b, nb);
          push(b, nb); push(c, nc); push(d, nd);
          continue;
        }
        for (const [p, q, r] of (k + level) % 2 ? [[a, c, b], [b, c, d]] as const : [[a, c, d], [a, d, b]] as const) {
          const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
          const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
          const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
          const len = Math.hypot(...n) || 1;
          const normal = n.map((v) => v / len);
          push(p, normal); push(q, normal); push(r, normal);
        }
      }
    }
  }

  /** O sentido em que o contorno foi percorrido decide para que lado viram as faces. */
  #runsClockwise(loop: readonly Vec2[], outward: readonly (readonly [number, number])[]): boolean {
    let votes = 0;
    for (let i = 0; i < loop.length; i++) {
      const [a, b] = [loop[i]!, loop[(i + 1) % loop.length]!];
      const [nx, nz] = outward[i]!;
      votes += Math.sign((b.x - a.x) * nz - (b.z - a.z) * nx);
    }
    return votes > 0;
  }

  #material(): Material {
    const material = inTheAir(toonMaterial({ rimStrength: 0.18 }));
    return this.paint(material, 'fragment', 'ground', /* glsl */ `
      vec2 p = vWorld.xz;
      vec3 ground = paintGround(p, faded, bare);
      // Franja de relva pendurada na borda.
      float fringe = 0.2 + 0.34 * texture2D(uNoise, vec2(p.x + p.y, p.x - p.y) * 0.19).a;
      if (vWorld.y > -fringe) {
        diffuseColor.rgb = ground * mix(1.0, 0.72, smoothstep(-0.05, -0.3, vWorld.y));
        diffuseColor.rgb *= 1.0 + 0.3 * smoothstep(-0.02, -0.07, vWorld.y) * smoothstep(-0.2, -0.1, vWorld.y);
      } else {
        float warp = texture2D(uNoise, p * 0.09).r;
        float layer = texture2D(uNoise, vec2(0.21, vWorld.y * 0.105 + warp * 0.12)).r;
        vec3 rock = mix(${glslColor(PALETTE.rockDark)}, ${glslColor(PALETTE.rock)}, smoothstep(0.36, 0.4, layer));
        rock = mix(rock, ${glslColor(PALETTE.rockLight)}, smoothstep(0.55, 0.59, layer) * 0.8);
        rock *= 0.9 + 0.2 * texture2D(uNoise, vec2(p.x - p.y, vWorld.y * 2.0) * 0.12).g;
        // Sombra do lábio, e musgo a escorrer.
        rock *= mix(vec3(0.5, 0.46, 0.66), vec3(1.0), smoothstep(-0.35, -0.95, vWorld.y));
        diffuseColor.rgb = rock;
      }`);
  }
}
