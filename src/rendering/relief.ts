import { BufferAttribute, BufferGeometry, Color, DataTexture, Group, LinearFilter, type Material, Mesh, PlaneGeometry, RGBAFormat, ShaderMaterial, Vector4 } from 'three';
import { NOISE_GLSL, patchShader, toonMaterial, windUniforms } from '../assets/materials.ts';
import { noiseTexture, sampleNoise } from '../assets/noise.ts';
import type { ZoneConfig } from '../config/index.ts';
import { clamp, distance, smoothstep, type Vec2, vec } from '../core/math.ts';
import { BRUSH_GLSL, PAINT_GLSL, ROCK_GLSL } from './ground-paint.ts';
import { lookGlsl, lookUniforms } from './looks.ts';
import { inTheAir } from './mist.ts';

/** Lado de cada quadrado do relevo, em metros, e quanto se desenha para lá do mapa. */
const CELL = 1.3;
const MARGIN = 33;
/** Quanto chão tapa cada metro de altura, com a câmara do jogo. */
const HIDES = 1.04;
/** Altura da água. */
export const WATER = -1.3;
/** Para lá desta distância ao que se pisa, a terra perde-se na névoa. */
const HAZE = [13, 27] as const;
const FAR = 99;

/** Terra que se vê mas não se pisa: até onde sobe, quanta água tem, e de que cor. */
export interface Earth {
  /** Altura das serras mais altas, em metros. */
  rise: number;
  /** De 0 a 1, quanto do que está à volta é baixo. */
  low: number;
  water: { deep: number; shallow: number; foam: number; still?: boolean };
}

/** O que obriga o terreno a ser de uma maneira: um relógio pendurado no vazio, um vão que se salta, uma gruta. */
export interface Bound extends Vec2 {
  radius: number;
  /** 1 sobe, -1 desce. */
  way: 1 | -1;
}

/**
 * A terra à volta dos campos: serras em degraus do lado de lá, vales e água do lado de cá. Nunca tapa o que se
 * pisa: cada ponto só sobe até onde a câmara ainda vê por cima dele.
 */
export class Relief {
  readonly root = new Group();
  readonly #height: Float32Array;
  readonly #off: Float32Array;
  readonly #columns: number;
  readonly #rows: number;
  readonly #x: number;
  readonly #z: number;
  readonly #open: Float32Array;
  readonly #map: DataTexture;

  constructor(zone: ZoneConfig, edge: (x: number, z: number) => number, rect: Vector4, earth: Earth, shared: Record<string, { value: unknown }>) {
    const [x0, z0] = [rect.x - MARGIN, rect.y - MARGIN];
    const columns = (this.#columns = Math.ceil((rect.z + MARGIN * 2) / CELL));
    const rows = (this.#rows = Math.ceil((rect.w + MARGIN * 2) / CELL));
    this.#x = x0;
    this.#z = z0;
    const stride = columns + 1;
    const count = stride * (rows + 1);
    const at = (r: number, c: number): Vec2 => vec(x0 + c * CELL, z0 + r * CELL);
    const off = (this.#off = new Float32Array(count));
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) off[r * stride + c] = edge(x0 + c * CELL, z0 + r * CELL);

    // Metros até ao que se pisa, a andar para longe da câmara e para perto dela.
    const step = CELL * Math.SQRT2;
    const open = (this.#open = new Float32Array(count).fill(FAR));
    const front = new Float32Array(count).fill(FAR);
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const i = r * stride + c;
      if (off[i]! < 0.2) open[i] = 0;
      else if (r && c) open[i] = Math.min(FAR, open[i - stride - 1]! + step);
    }
    for (let r = rows; r >= 0; r--) for (let c = columns; c >= 0; c--) {
      const i = r * stride + c;
      if (off[i]! < 0.2) front[i] = 0;
      else if (r < rows && c < columns) front[i] = Math.min(FAR, front[i + stride + 1]! + step);
    }

    const bounds = boundsOf(zone);
    const shift = (zone.seed % 97) * 0.173;
    let want = new Float32Array(count);
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const i = r * stride + c;
      const { x, z } = at(r, c);
      const wide = sampleNoise(0, x * 0.0085 + shift, z * 0.0085);
      const fine = sampleNoise(1, x * 0.021 + shift, z * 0.021);
      const behind = open[i]!;
      // Do lado da câmara a terra desce; atrás do que se pisa sobe; num buraco pelo meio, é o acaso.
      const lean = behind < 13 && front[i]! > 24 ? -0.42 : front[i]! < 24 && behind > 24 ? 0.24 : 0;
      let lift = smoothstep((wide * 0.72 + fine * 0.28 + lean - earth.low + 0.09) / 0.18);
      for (const bound of bounds) {
        const near = smoothstep((bound.radius + 3 - distance(bound, { x, z })) / 3);
        lift = lift + ((bound.way > 0 ? 1 : 0) - lift) * near;
      }
      const high = earth.rise * (0.42 + 0.75 * fine) * (0.8 + 0.4 * wide);
      want[i] = -1.05 - 2.1 * (1 - wide) + lift * (high + 1.05 + 2.1 * (1 - wide));
    }
    for (let pass = 0; pass < 2; pass++) want = soften(want, stride, rows + 1);

    const height = (this.#height = new Float32Array(count));
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const i = r * stride + c;
      const { x, z } = at(r, c);
      const own = sampleNoise(3, x * 0.06, z * 0.06) - 0.5;
      const big = sampleNoise(0, x * 0.045 + 0.3, z * 0.045) - 0.5;
      const d = off[i]! + 0.25 + big * 2.4 * smoothstep(off[i]! / 2);
      const wanted = want[i]!;
      // As serras sobem em degraus, com prateleiras onde a relva e as árvores se seguram.
      const ramp = wanted > 0
        ? 0.46 * smoothstep(d / 1.5) + 0.24 * smoothstep((d - 3.6) / 1.6) + 0.3 * smoothstep((d - 7.4) / 2.2) + 0.22 * smoothstep((d - 12.5) / 3)
        : smoothstep(d / 1.7);
      const most = Math.max(0.1, (open[i]! - 1.4) / HIDES);
      height[i] = off[i]! < -0.2 ? -0.4 : Math.min(most, wanted * ramp + own * (0.5 + 0.09 * Math.abs(wanted)) * smoothstep(d / 2) - 0.3 * (1 - smoothstep(d / 0.8)));
    }

    const { town } = zone.scenery;
    if (town) for (let i = 0; i < count; i++) {
      // Dentro da muralha o chão é dela.
      const near = smoothstep((town.radius + 2.6 - distance(town, at(Math.floor(i / stride), i % stride))) / 2);
      height[i] = height[i]! + (0.3 - height[i]!) * near;
    }

    this.#map = this.#bake();
    const uniforms = { ...shared, uRelief: { value: this.#map }, uReliefRect: { value: new Vector4(x0, z0, columns * CELL, rows * CELL) } };
    const land = new Mesh(this.#build(), paintRelief(uniforms));
    land.receiveShadow = land.castShadow = true;
    this.root.add(land, water(earth.water, uniforms, x0, z0, columns * CELL, rows * CELL));
  }

  dispose(): void {
    this.#map.dispose();
  }

  /** Altura do terreno neste ponto. */
  heightAt({ x, z }: Vec2): number {
    return this.#read(this.#height, x, z);
  }

  /** Quantos metros pode ter uma coisa pousada aqui sem tapar o que se pisa. */
  roomAt(p: Vec2): number {
    return (this.#read(this.#open, p.x, p.z) - 1) / HIDES - this.heightAt(p);
  }

  /** Quão inclinado é, em metros por metro. */
  slopeAt({ x, z }: Vec2): number {
    const d = 0.8;
    return Math.hypot(this.#read(this.#height, x + d, z) - this.#read(this.#height, x - d, z), this.#read(this.#height, x, z + d) - this.#read(this.#height, x, z - d)) / (2 * d);
  }

  /** O retângulo de terra que se desenha: onde faz sentido semear alguma coisa. */
  get area(): { x: number; z: number; width: number; depth: number } {
    return { x: this.#x, z: this.#z, width: this.#columns * CELL, depth: this.#rows * CELL };
  }

  #read(values: Float32Array, x: number, z: number): number {
    const [u, v] = [clamp((x - this.#x) / CELL, 0, this.#columns - 0.001), clamp((z - this.#z) / CELL, 0, this.#rows - 0.001)];
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [fx, fz] = [u - c, v - r];
    const i = r * (this.#columns + 1) + c;
    const j = i + this.#columns + 1;
    return (values[i]! * (1 - fx) + values[i + 1]! * fx) * (1 - fz) + (values[j]! * (1 - fx) + values[j + 1]! * fx) * fz;
  }

  /** Altura e distância ao que se pisa, para a água saber onde faz espuma. */
  #bake(): DataTexture {
    const [width, depth] = [this.#columns + 1, this.#rows + 1];
    const data = new Uint8Array(width * depth * 4);
    for (let i = 0; i < width * depth; i++) {
      data[i * 4] = clamp((this.#height[i]! + 4) / 8, 0, 1) * 255;
      data[i * 4 + 1] = clamp(this.#off[i]! / 40, 0, 1) * 255;
      data[i * 4 + 3] = 255;
    }
    const map = new DataTexture(data, width, depth, RGBAFormat);
    map.minFilter = map.magFilter = LinearFilter;
    map.needsUpdate = true;
    return map;
  }

  /** Encostas de faces lisas, e prados macios por cima. */
  #build(): BufferGeometry {
    const [columns, rows] = [this.#columns, this.#rows];
    const stride = columns + 1;
    const points: (readonly [number, number, number])[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
      const [x, z] = [this.#x + c * CELL, this.#z + r * CELL];
      const loose = r && c && r < rows && c < columns ? 0.62 : 0;
      points.push([x + (sampleNoise(3, x * 0.31, z * 0.31) - 0.5) * CELL * loose, this.#height[r * stride + c]!, z + (sampleNoise(3, x * 0.31 + 0.5, z * 0.31 + 0.2) - 0.5) * CELL * loose]);
    }
    const slopes = points.map((_, i) => {
      const [r, c] = [Math.floor(i / stride), i % stride];
      const h = (rr: number, cc: number) => this.#height[clamp(rr, 0, rows) * stride + clamp(cc, 0, columns)]!;
      const [nx, nz] = [(h(r, c - 1) - h(r, c + 1)) / (2 * CELL), (h(r - 1, c) - h(r + 1, c)) / (2 * CELL)];
      const len = Math.hypot(nx, 1, nz);
      return [nx / len, 1 / len, nz / len] as const;
    });
    const position: number[] = [];
    const normal: number[] = [];
    const shade: number[] = [];
    const face = (i: number, j: number, k: number) => {
      const [p, q, s] = [points[i]!, points[j]!, points[k]!];
      const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const [vx, vy, vz] = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const len = Math.hypot(...n) || 1;
      const flat = n[1]! / len;
      for (const at of [i, j, k]) {
        position.push(...points[at]!);
        const soft = slopes[at]!;
        const own = flat > 0.86 ? 1 : 0;
        normal.push(own ? soft[0] : n[0]! / len, own ? soft[1] : flat, own ? soft[2] : n[2]! / len);
        const haze = smoothstep((this.#off[at]! - HAZE[0]) / (HAZE[1] - HAZE[0]));
        shade.push(1 - haze, flat, 1);
      }
    };
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const [a, b, d, e] = [r * stride + c, r * stride + c + 1, (r + 1) * stride + c, (r + 1) * stride + c + 1];
      const offs = [a, b, d, e].map((i) => this.#off[i]!);
      if (Math.max(...offs) < -0.2 || Math.min(...offs) > HAZE[1] + 1) continue;
      if ((r + c) % 2) (face(a, d, b), face(b, d, e));
      else (face(a, d, e), face(a, e, b));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3));
    geometry.setAttribute('aFx', new BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    return geometry;
  }
}

function boundsOf({ scenery, exit, way, wide = [], caves = [], obstacles, hollow }: ZoneConfig): Bound[] {
  const torn = !way && !hollow;
  return [
    ...(scenery.lake ? [{ ...scenery.lake, way: -1 as const }] : []),
    ...(torn ? [{ ...scenery.clock, radius: scenery.clock.radius + 5, way: -1 as const }, { x: exit.x, z: exit.z, radius: 5, way: -1 as const }] : []),
    ...wide.flatMap(({ links }, i) => links.filter(({ to, leap }) => leap && to > i).map(({ leap }) => ({ x: (leap![0].x + leap![1].x) / 2, z: (leap![0].z + leap![1].z) / 2, radius: 5, way: -1 as const }))),
    ...(caves.length ? obstacles.filter(({ model }) => model === 'mouth').map(({ a }) => ({ x: a.x - 3, z: a.z - 3, radius: 5, way: 1 as const })) : []),
  ];
}

/** Média com os vizinhos. */
function soften(from: Float32Array, stride: number, rows: number): Float32Array<ArrayBuffer> {
  const to = new Float32Array(from.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < stride; c++) {
    let [sum, count] = [0, 0];
    for (let j = Math.max(0, r - 1); j <= Math.min(rows - 1, r + 1); j++) for (let i = Math.max(0, c - 1); i <= Math.min(stride - 1, c + 1); i++) (sum += from[j * stride + i]!), count++;
    to[r * stride + c] = sum / count;
  }
  return to;
}

/**
 * Numa cena a câmara desce e afasta-se de quem filma, e pode ficar atrás de uma serra: o que está entre ela e
 * esse sítio deixa de se desenhar.
 */
export const filmUniforms = { uClearing: { value: 0 } };

export function cleared<M extends Material>(material: M): M {
  return patchShader(material, 'cleared', (shader) => {
    Object.assign(shader.uniforms, filmUniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDepth;').replace('#include <project_vertex>', '#include <project_vertex>\nvDepth = -mvPosition.z;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDepth; uniform float uClearing;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vDepth < uClearing) discard;');
  });
}

function paintRelief(uniforms: Record<string, { value: unknown }>): Material {
  const material = cleared(inTheAir(toonMaterial({ rimStrength: 0.12 }), { cave: true }));
  return patchShader(material, 'relief', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PAINT_GLSL}\n${BRUSH_GLSL}\nvoid main() {`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 p = vWorld.xz;
        float flatness = vColor.g / max(vColor.b, 1e-3);
        vec3 turf = brushed(turfAt(p), p);
        ${ROCK_GLSL.replace('* 0.5, vWorld.y * 0.16', '* 0.11, vWorld.y * 0.09')}
        // No alto de cada degrau a pedra apanha mais luz; ao fundo, menos.
        rock *= 0.86 + 0.26 * smoothstep(-1.0, 5.0, vWorld.y);
        float steep = smoothstep(0.84, 0.74, flatness + (texture2D(uNoise, p * 0.17).a - 0.5) * 0.1);
        diffuseColor.rgb = mix(turf, rock, steep);
        // Areia à beira da água.
        float shore = smoothstep(${(WATER + 0.62).toFixed(2)}, ${(WATER + 0.3).toFixed(2)}, vWorld.y + (texture2D(uNoise, p * 0.11).r - 0.5) * 0.5) * (1.0 - steep);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uDirtLight, uPebble, 0.45), shore * 0.85);
        diffuseColor.rgb *= mix(1.0, 0.6, smoothstep(${WATER.toFixed(2)}, ${(WATER - 1.4).toFixed(2)}, vWorld.y));`);
  });
}

/** Água parada em cores lisas, com um fio de espuma na margem e riscos de luz que passam devagar. */
function water({ deep, shallow, foam, still }: Earth['water'], uniforms: Record<string, { value: unknown }>, x: number, z: number, width: number, depth: number): Mesh {
  const material = new ShaderMaterial({
    uniforms: {
      ...uniforms, ...windUniforms, ...lookUniforms, ...filmUniforms, uNoise: { value: noiseTexture() },
      uDeep: { value: new Color(deep) }, uShallow: { value: new Color(shallow) }, uFoam: { value: new Color(foam) }, uPace: { value: still ? 0 : 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vPos; varying float vDepth;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPos = world.xz;
        vec4 view = viewMatrix * world;
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uRelief; uniform vec4 uReliefRect; uniform vec3 uDeep, uShallow, uFoam; uniform float uPace, uWindTime, uClearing;
      ${lookGlsl('mistLight', 'mistWarm')}
      ${NOISE_GLSL}
      varying vec2 vPos; varying float vDepth;
      void main() {
        if (vDepth < uClearing) discard;
        vec4 land = texture2D(uRelief, (vPos - uReliefRect.xy) / uReliefRect.zw);
        float under = ${WATER.toFixed(2)} - (land.r * 8.0 - 4.0);
        float time = uWindTime * uPace;
        float wave = texture2D(uNoise, vPos * 0.045 + vec2(time * 0.006, -time * 0.004)).r;
        float ripple = texture2D(uNoise, vPos * vec2(0.09, 0.13) + wave * 0.12 + vec2(-time * 0.009, time * 0.007)).g;
        vec3 color = mix(uShallow, uDeep, smoothstep(0.15, 1.5, under + (wave - 0.5) * 0.7));
        // Riscos de luz, finos e soltos.
        color = mix(color, uFoam, smoothstep(0.03, 0.0, abs(ripple - 0.56)) * smoothstep(0.5, 0.66, wave) * 0.5);
        float lace = under - 0.1 * sin(time * 0.9 + wave * 14.0);
        color = mix(color, uFoam, smoothstep(0.34, 0.2, lace) * 0.82);
        color = mix(color, uFoam, smoothstep(0.07, 0.0, abs(lace - 0.62)) * smoothstep(0.42, 0.58, ripple) * 0.5);
        float haze = smoothstep(${HAZE[0].toFixed(1)}, ${HAZE[1].toFixed(1)}, land.g * 40.0);
        gl_FragColor = vec4(mix(color, mix(uMistLight, uMistWarm, wave * 0.5), haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(x + width / 2, WATER, z + depth / 2), material);
  mesh.renderOrder = -4;
  return mesh;
}
