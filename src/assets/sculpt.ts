import { BufferAttribute, BufferGeometry, Color } from 'three';
import { lerp, smoothstep } from '../core/math.ts';
import { part, type PartOptions, type Skull, type Triple } from './geometry.ts';

/** Uma altura do corpo: meia largura, e até onde vem à frente e atrás. */
export type Slice = readonly [y: number, wide: number, front: number, back: number];

/** Passa pelos valores sem fazer ondas entre eles. */
function through(at: readonly number[], values: readonly number[], x: number): number {
  const last = at.length - 1;
  if (x <= at[0]!) return values[0]!;
  if (x >= at[last]!) return values[last]!;
  let i = 0;
  while (x > at[i + 1]!) i++;
  const slope = (k: number) => (values[k + 1]! - values[k]!) / (at[k + 1]! - at[k]!);
  const tangent = (k: number) => (k <= 0 || k >= last || slope(k - 1) * slope(k) <= 0 ? 0 : (2 * slope(k - 1) * slope(k)) / (slope(k - 1) + slope(k)));
  const [span, t] = [at[i + 1]! - at[i]!, (x - at[i]!) / (at[i + 1]! - at[i]!)];
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * values[i]! + (t3 - 2 * t2 + t) * span * (i === 0 ? slope(0) : tangent(i))
    + (-2 * t3 + 3 * t2) * values[i + 1]! + (t3 - t2) * span * (i + 1 === last ? slope(last - 1) : tangent(i + 1));
}

const power = (value: number, exponent: number): number => Math.sign(value) * Math.abs(value) ** exponent;

export interface LoftOptions {
  sides?: number;
  rows?: number;
  /** 2 é redondo; daí para cima fica quadrado. */
  square?: number;
  /** Relevo: quanto a frente (ou as costas) sai em cada ponto. */
  relief?: (x: number, y: number, back: boolean) => number;
}

/** Medidas de um corpo em qualquer altura, para lhe pôr coisas em cima. */
export const measure = (slices: readonly Slice[]) => {
  const [ys, ...rest] = [0, 1, 2, 3].map((k) => slices.map((slice) => slice[k]!));
  return (y: number): readonly [wide: number, front: number, back: number] => rest.map((values) => through(ys!, values, y)) as unknown as [number, number, number];
};

/** Um corpo talhado em fatias, de baixo para cima. */
export function loft(slices: readonly Slice[], { sides = 26, rows = 22, square = 2.5, relief }: LoftOptions = {}): BufferGeometry {
  const at = measure(slices);
  const [low, high] = [slices[0]![0], slices.at(-1)![0]];
  const [positions, index]: [number[], number[]] = [[], []];
  for (let j = 0; j <= rows; j++) {
    const y = lerp(low, high, j / rows);
    const [wide, front, back] = at(y);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const x = power(s, 2 / square) * wide;
      const z = power(c, 2 / square) * (c > 0 ? front : back);
      positions.push(x, y, z + (relief ? relief(x, y, c < 0) * Math.min(1, Math.abs(c) * 1.8) * Math.sign(c) : 0));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let k = 0; k < sides; k++) {
      const [a, b] = [j * sides + k, j * sides + ((k + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (const [row, y, up] of [[0, low, false], [rows, high, true]] as const) {
    const middle = positions.length / 3;
    positions.push(0, y, 0);
    for (let k = 0; k < sides; k++) {
      const [a, b] = [row * sides + k, row * sides + ((k + 1) % sides)];
      index.push(...(up ? [middle, a, b] : [middle, b, a]));
    }
  }
  return surface(positions, index);
}

function surface(positions: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Pinta por cima de uma peça já feita, ponto a ponto: `mix(cor, quanto)` puxa a cor que lá está. */
export function paint(piece: BufferGeometry, painter: (x: number, y: number, z: number, mix: (color: number, amount: number) => void, ny: number) => void): BufferGeometry {
  const [position, normal, color] = ['position', 'normal', 'color'].map((name) => piece.getAttribute(name));
  const [here, other] = [new Color(), new Color()];
  const mix = (tone: number, amount: number) => { if (amount > 0) here.lerp(other.set(tone), Math.min(1, amount)); };
  for (let i = 0; i < position!.count; i++) {
    here.fromBufferAttribute(color as BufferAttribute, i);
    painter(position!.getX(i), position!.getY(i), position!.getZ(i), mix, normal!.getY(i));
    color!.setXYZ(i, here.r, here.g, here.b);
  }
  return piece;
}

/** Uma elevação suave: vale `amount` no centro. */
const hill = (x: number, y: number, cx: number, cy: number, sx: number, sy: number): number => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);

/** Onde ficam as coisas numa cara, a partir do centro da cabeça. */
export const FACE = { eye: [0.061, -0.004], brow: 0.041, nose: -0.058, mouth: -0.106, chin: -0.168 } as const;
const CENTRE: Triple = [0, 0.2, 0.005];

const HEIGHTS = [-0.2, -0.188, -0.166, -0.13, -0.095, -0.05, 0, 0.05, 0.1, 0.15, 0.182, 0.2] as const;
const HARD = {
  wide: [0.026, 0.05, 0.073, 0.101, 0.12, 0.134, 0.145, 0.147, 0.148, 0.128, 0.09, 0.01],
  front: [0.114, 0.139, 0.155, 0.156, 0.155, 0.156, 0.16, 0.167, 0.164, 0.13, 0.085, 0.01],
};
const SOFT = {
  wide: [0.02, 0.046, 0.074, 0.108, 0.13, 0.146, 0.153, 0.153, 0.152, 0.13, 0.09, 0.01],
  front: [0.108, 0.134, 0.15, 0.156, 0.159, 0.163, 0.166, 0.169, 0.165, 0.131, 0.085, 0.01],
};
const BACK = [0.02, 0.05, 0.085, 0.115, 0.135, 0.155, 0.176, 0.188, 0.186, 0.152, 0.1, 0.01];

/**
 * Uma cabeça esculpida. `soft` vai de 0 (homem feito, maxilar quadrado e arcadas fortes) a 1 (uma criança).
 * A cara é uma altura por cada ponto (x, y): assim os olhos e a boca sabem onde pousar.
 */
export class Bust implements Skull {
  readonly centre = CENTRE;
  readonly radii: Triple = [0.15, 0.2, 0.168];
  readonly #soft: number;
  readonly #wide: number[];
  readonly #front: number[];

  constructor(soft = 0) {
    this.#soft = soft;
    const blend = (key: 'wide' | 'front') => HEIGHTS.map((_, i) => lerp(HARD[key][i]!, SOFT[key][i]!, soft));
    [this.#wide, this.#front] = [blend('wide'), blend('front')];
  }

  readonly front = (x: number, y: number): number => {
    const wide = Math.max(1e-3, through(HEIGHTS, this.#wide, y));
    return this.#round(Math.min(1, Math.abs(x) / wide), y) * through(HEIGHTS, this.#front, y) + this.#relief(x, y);
  };

  /** O corte da cara a cada altura: mais direito no queixo e na testa, redondo nas maçãs. */
  #round(across: number, y: number): number {
    const flat = 2.25 + 0.7 * smoothstep((-0.1 - y) / 0.06) * (1 - this.#soft) + 0.3 * smoothstep((y - 0.04) / 0.05);
    return Math.max(0, 1 - across ** flat) ** (1 / 2.1);
  }

  #relief(x: number, y: number): number {
    const [soft, hard, side] = [this.#soft, 1 - this.#soft, Math.abs(x)];
    const nose = y > 0.04 || y < -0.082 ? 0 : y > FACE.nose ? lerp(0.012, 0.036 - 0.01 * soft, smoothstep((0.04 - y) / (0.034 - FACE.nose))) : 0.036 - 0.01 * soft;
    const under = smoothstep((y + 0.077) / 0.014);
    return (
      -0.021 * (1 - 0.45 * soft) * hill(side, y, 0.06, 0.004, 0.036, 0.021)
      + (0.0095 * hard + 0.003) * hill(side, y, 0.052, 0.041, 0.046, 0.0125)
      + 0.005 * hard * hill(side, y, 0, 0.05, 0.02, 0.018)
      + nose * under * Math.exp(-((side / lerp(0.0108, 0.0142, smoothstep((0.02 - y) / 0.07))) ** 2.4))
      + 0.011 * (1 - 0.35 * soft) * hill(side, y, 0.0175, -0.0575, 0.009, 0.0095)
      + (0.011 * hard + 0.004) * hill(side, y, 0.096, -0.026, 0.03, 0.017)
      - 0.008 * hard * hill(side, y, 0.084, -0.084, 0.028, 0.03)
      + 0.008 * hill(side, y, 0, -0.106, 0.044, 0.034)
      + 0.0062 * hill(side, y, 0, -0.0965, 0.0255, 0.0062)
      - 0.0065 * hill(side, y, 0, FACE.mouth, 0.034, 0.0042)
      + 0.0088 * hill(side, y, 0, -0.1165, 0.0225, 0.0072)
      - 0.006 * hill(side, y, 0, -0.134, 0.03, 0.0075)
      + (0.009 * hard + 0.004) * hill(side, y, 0, FACE.chin, 0.027, 0.018)
    );
  }

  /** A malha, com a pele já pintada: sombras fundas, sangue nas maçãs, luz no nariz e na testa. */
  build(skin: number, detail: 'fine' | 'plain' = 'fine', options: PartOptions = {}): BufferGeometry {
    const [rows, front, back] = detail === 'fine' ? [50, 32, 12] : [36, 24, 8];
    const [positions, index]: [number[], number[]] = [[], []];
    const sides = front + back;
    for (let j = 0; j <= rows; j++) {
      // Mais linhas onde há feições.
      const t = j / rows;
      const y = -0.2 + 0.4 * (t + 0.075 * Math.sin(t * Math.PI * 2));
      const [wide, deep] = [through(HEIGHTS, this.#wide, y), through(HEIGHTS, BACK, y)];
      for (let k = 0; k < sides; k++) {
        if (k <= front) {
          const across = Math.sin(((k / front) * 2 - 1) * (Math.PI / 2));
          const x = across * wide * 0.9995;
          positions.push(x, y, this.front(x, y));
        } else {
          const a = ((k - front) / back) * Math.PI;
          positions.push(Math.cos(a) * wide, y, -(Math.sin(a) ** 0.85) * deep);
        }
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let k = 0; k < sides; k++) {
        const [a, b] = [j * sides + k, j * sides + ((k + 1) % sides)];
        index.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const [soft, hard] = [this.#soft, 1 - this.#soft];
    const [dark, red, light] = [blendOf(skin, 0x5a2a3a, 0.5), blendOf(skin, 0xc8503c, 0.5), blendOf(skin, 0xfff0d8, 0.55)];
    const face = paint(part(surface(positions, index), skin, { face: 0.42, ...options }), (x, y, z, mix) => {
      const side = Math.abs(x);
      if (z > 0.02) {
        mix(light, 0.5 * hill(side, y, 0.02, 0.1, 0.075, 0.03) + 0.5 * hill(side, y, 0.09, -0.018, 0.03, 0.012) + 0.75 * hill(side, y, 0, -0.022, 0.0052, 0.042) + 0.35 * hill(side, y, 0, FACE.chin, 0.02, 0.012));
        mix(red, 0.26 * hill(side, y, 0.092, -0.048, 0.032, 0.02) + 0.28 * hill(side, y, 0, -0.056, 0.017, 0.013));
        mix(dark, (0.5 - 0.14 * soft) * hill(side, y, 0.056, 0.0175, 0.036, 0.0135) + 0.4 * hill(side, y, 0.03, 0.005, 0.012, 0.022));
        mix(dark, 0.32 * hill(side, y, 0.022, -0.036, 0.008, 0.03) + 0.62 * hill(side, y, 0.009, -0.0735, 0.017, 0.0065));
        mix(dark, 0.34 * hard * hill(side, y, 0.1, -0.082, 0.024, 0.034) + 0.35 * hill(side, y, 0, -0.1345, 0.03, 0.007));
        mix(0xb04a48, 0.56 * (hill(side, y, 0, -0.098, 0.0265, 0.0058) + hill(side, y, 0, -0.1155, 0.0225, 0.0072)));
        mix(light, 0.4 * hill(side, y, 0, -0.1165, 0.011, 0.0026));
        mix(0x5a1f26, 0.75 * hill(side, y, 0, FACE.mouth, 0.03, 0.003));
      }
      mix(dark, 0.55 * smoothstep((side - 0.112) / 0.045) + 0.75 * smoothstep((y - 0.105) / 0.06) + 0.7 * smoothstep((-0.172 - y) / 0.026));
      mix(dark, 0.6 * smoothstep((0.02 - z) / 0.05));
    });
    return face.translate(...CENTRE);
  }
}

/** Mistura duas cores escritas em hexadecimal. */
export const blendOf = (color: number, other: number, t: number): number =>
  [16, 8, 0].reduce((sum, shift) => sum | (Math.round(((color >> shift) & 255) * (1 - t) + ((other >> shift) & 255) * t) << shift), 0);
