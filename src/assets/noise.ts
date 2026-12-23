import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three';
import { createRandom } from '../core/random.ts';

const SIZE = 256;

let data: Uint8Array | undefined;
let texture: DataTexture | undefined;

const fade = (t: number): number => t * t * (3 - 2 * t);

/** Ruído de valor que se repete ao fim de `period` células. */
function layer(out: Float32Array, period: number, amount: number, random: () => number): void {
  const lattice = Float32Array.from({ length: period * period }, random);
  const step = period / SIZE;
  for (let y = 0; y < SIZE; y++) {
    const row = Math.floor(y * step);
    const fy = fade(y * step - row);
    const [r0, r1] = [row * period, ((row + 1) % period) * period];
    for (let x = 0; x < SIZE; x++) {
      const c0 = Math.floor(x * step);
      const c1 = (c0 + 1) % period;
      const fx = fade(x * step - c0);
      const low = lattice[r0 + c0]! + (lattice[r0 + c1]! - lattice[r0 + c0]!) * fx;
      const high = lattice[r1 + c0]! + (lattice[r1 + c1]! - lattice[r1 + c0]!) * fx;
      out[y * SIZE + x]! += (low + (high - low) * fy) * amount;
    }
  }
}

/** Distância ao ponto mais próximo de uma malha irregular: seixos, folhas, estilhaços. */
function cells(out: Float32Array, period: number, random: () => number): void {
  const points = Float32Array.from({ length: period * period * 2 }, random);
  const step = period / SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [px, py] = [x * step, y * step];
      const [cx, cy] = [Math.floor(px), Math.floor(py)];
      let best = 9;
      for (let j = cy - 1; j <= cy + 1; j++) {
        for (let i = cx - 1; i <= cx + 1; i++) {
          const k = (((j + period) % period) * period + ((i + period) % period)) * 2;
          best = Math.min(best, (i + points[k]! - px) ** 2 + (j + points[k + 1]! - py) ** 2);
        }
      }
      out[y * SIZE + x] = Math.sqrt(best);
    }
  }
}

/**
 * Um só mosaico de ruído para todo o cenário: R e G são manchas largas, B são células, A é grão fino.
 * Ler uma textura é muito mais barato nos telemóveis do que calcular o ruído em cada píxel.
 */
function noiseData(): Uint8Array {
  if (data) return data;
  const random = createRandom(4021);
  const channels = Array.from({ length: 4 }, () => new Float32Array(SIZE * SIZE));
  for (const channel of [channels[0]!, channels[1]!]) {
    for (const [period, amount] of [[8, 0.5], [16, 0.25], [32, 0.13], [64, 0.06]] as const) layer(channel, period, amount, random);
  }
  cells(channels[2]!, 16, random);
  layer(channels[3]!, 32, 0.5, random);
  layer(channels[3]!, 64, 0.5, random);
  data = new Uint8Array(SIZE * SIZE * 4);
  for (const [c, channel] of channels.entries()) {
    const min = channel.reduce((a, b) => Math.min(a, b), Infinity);
    const max = channel.reduce((a, b) => Math.max(a, b), -Infinity);
    for (let i = 0; i < channel.length; i++) data[i * 4 + c] = Math.round(((channel[i]! - min) / (max - min)) * 255);
  }
  return data;
}

export function noiseTexture(): DataTexture {
  if (texture) return texture;
  texture = new DataTexture(noiseData(), SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** O mesmo valor que o shader lê, para espalhar a vegetação de acordo com o que está pintado. */
export function sampleNoise(channel: 0 | 1 | 2 | 3, u: number, v: number): number {
  const source = noiseData();
  const [x, y] = [u * SIZE - 0.5, v * SIZE - 0.5];
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const at = (i: number, j: number) => source[((((j % SIZE) + SIZE) % SIZE) * SIZE + (((i % SIZE) + SIZE) % SIZE)) * 4 + channel]!;
  const [fx, fy] = [x - x0, y - y0];
  const low = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
  const high = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
  return (low + (high - low) * fy) / 255;
}
