import { sampleNoise } from '../../assets/noise.ts';
import { chapters, detours } from '../../campaign/atlas.ts';
import { COMMON, crossings, HEART, HOURS_SEEN, onDial, roadOf, spotOf } from '../../campaign/world.ts';
import type { Vec2 } from '../../core/math.ts';
import { clamp, smoothstep } from '../../core/math.ts';
import { createRandom } from '../../core/random.ts';
import { type Look, lookOf } from '../../rendering/looks.ts';
import { el } from '../dom.ts';

/** Quanto mundo cabe na folha, do centro à borda. */
export const HALF_WIDE = 1.24;
export const HALF_TALL = 1.06;
/** Píxeis por unidade: os do terreno, que é pintado ponto a ponto, e os da folha. */
const GRAIN = 210;
const FINE = 3;

type Rgb = readonly [number, number, number];
const rgb = (hex: number): Rgb => [hex >> 16, (hex >> 8) & 255, hex & 255];
const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

const SEA = { deep: rgb(0x2a5a9a), shallow: rgb(0x6cc0cc), foam: rgb(0xf4fbf4) };
const VOID = { deep: rgb(0x1a1448), light: rgb(0x6a50c8) };
const MIST = { low: rgb(0x8a86b4), high: rgb(0xd4cee6) };
const SAND = rgb(0xecd9a4);
const WHITE = rgb(0xffffff);

/** Quão alta é cada região, de 0 a 1, e quanto falta para o topo ser de neve. */
const HEIGHTS: readonly number[] = [0.5, 0.42, 0.72, 0.3, 0.66, 0.8, 0.4, 0.5, 0.4];
/** Até onde chega a costa, a cada hora a partir do meio-dia. Das nove às onze só há mar. */
const COAST: readonly number[] = [0.82, 0.96, 1, 0.9, 0.98, 1, 0.95, 0.98, 0.9, 0.42, 0.36, 0.5];
const PARADOX = 7;

const regionOf = (hour: number): number => {
  const near = Math.round(hour) % 12;
  return near < HOURS_SEEN ? near : 0;
};
const coastAt = (hour: number): number => {
  const from = Math.floor(hour) % 12;
  const t = smoothstep(hour - Math.floor(hour));
  return COAST[from]! * (1 - t) + COAST[(from + 1) % 12]! * t;
};

interface Tones { deep: Rgb; mid: Rgb; light: Rgb; rock: Rgb; rockLight: Rgb }
const tonesOf = ({ grassDeep, grassMid, grassLight, rock, rockLight }: Look): Tones => ({ deep: rgb(grassDeep), mid: rgb(grassMid), light: rgb(grassLight), rock: rgb(rock), rockLight: rgb(rockLight) });

/** O que há neste ponto do mundo. */
interface Point { region: number; land: number; depth: number; height: number; common: boolean }

/** Onde ninguém foi ainda, só se vê névoa: 0 é tudo à vista, 1 é nada. */
function mistAt(x: number, y: number, known: number): number {
  const by = Math.hypot(x, y);
  const hour = ((Math.atan2(x, -y) * 6) / Math.PI + 12) % 12;
  const past = Math.min(hour - (known + 0.5), 11.5 - hour) * by;
  return smoothstep((past + (sampleNoise(1, x * 0.4, y * 0.4) - 0.5) * 0.22 + 0.03) / 0.16) * smoothstep((by - COMMON) / 0.08) * (known >= HOURS_SEEN - 1 ? 0 : 0.96);
}

function pointAt(x: number, y: number): Point {
  const by = Math.hypot(x, y);
  const [a, b, c] = [sampleNoise(0, x * 0.16 + 0.31, y * 0.16 + 0.12), sampleNoise(1, x * 0.3 + 0.7, y * 0.3 + 0.4), sampleNoise(3, x * 0.42, y * 0.42)];
  const turn = ((Math.atan2(x, -y) * 6) / Math.PI + 12) % 12;
  const hour = (turn + ((b - 0.5) * 0.62 + (c - 0.5) * 0.22 + (a - 0.5) * 0.3) * smoothstep(by / 0.4) + 12) % 12;
  const region = regionOf(hour);
  const common = by + (c - 0.5) * 0.05 < COMMON;
  let land = coastAt(turn) - by + (a - 0.5) * 0.34 + (c - 0.5) * 0.1;
  // O lago ao pé da cidade.
  const lake = onDial(9.2, COMMON * 0.92);
  land = Math.min(land, Math.hypot(x - lake.x, y - lake.z) - 0.075 + (c - 0.5) * 0.03);
  // O porto é uma baía; o Paradoxo, bocados de chão a pairar.
  if (region === 3) land = Math.min(land, Math.hypot(x - 0.92, y + 0.02) - 0.2 + (c - 0.5) * 0.08);
  if (region === PARADOX && by > 0.36) land = Math.min(land, (b - 0.4) * 0.55 + (c - 0.5) * 0.3 + 0.03);
  const border = Math.abs(hour - Math.round(hour));
  // Entre duas regiões há sempre uma serra, com um passo por onde se atravessa.
  const ridge = by > COMMON + 0.08 && turn < 8.6 && region !== 0 ? smoothstep((border - 0.36) / 0.12) * smoothstep((by - 0.42) / 0.14) : 0;
  const lift = common ? 0.12 + (c - 0.5) * 0.2 : HEIGHTS[region]! * (0.3 + 0.9 * (b - 0.3)) + (c - 0.5) * 0.3;
  // O mar escurece devagar até ser vazio.
  const depth = smoothstep((0.95 - Math.abs(turn - PARADOX) + (c - 0.5) * 0.5) / 0.5) * smoothstep((by - 0.36) / 0.1);
  return { region, land, depth, height: clamp(lift + ridge * (0.34 + 0.4 * c), 0, 1.3) * smoothstep(land / 0.05), common };
}

const TREES: readonly (readonly [kind: 'round' | 'pine' | 'palm' | 'flat' | 'tent' | 'shard' | 'lamp', color: number, light: number, share: number])[][] = [
  [['round', 0x4a7a3c, 0x86b04c, 0.7], ['pine', 0x2f5e44, 0x5c8c54, 0.3]],
  [['round', 0xb8642c, 0xf0a83c, 0.5], ['pine', 0x3a6a44, 0x74a050, 0.3], ['round', 0x5c8a3c, 0x9cbc50, 0.2]],
  [['pine', 0x2c6a68, 0x64a890, 0.7], ['round', 0x7a5aa8, 0xb090d8, 0.3]],
  [['palm', 0x2f8a5a, 0x7cc86c, 0.75], ['round', 0x3f8a6a, 0x84c080, 0.25]],
  [['flat', 0x7a7a3a, 0xc0b050, 0.7], ['round', 0x9a5a3c, 0xd08a50, 0.3]],
  [['pine', 0x5a7eb0, 0xffffff, 0.9], ['round', 0x8aa8d0, 0xf0f6ff, 0.1]],
  [['round', 0xc05a90, 0xf8a8cc, 0.55], ['tent', 0x8a3a9a, 0xf0d8a0, 0.45]],
  [['shard', 0x5a4cc0, 0xc8b8ff, 1]],
  [['round', 0x5c8a4c, 0xa8bc58, 0.5], ['lamp', 0x4a3a6c, 0xffd070, 0.5]],
];

type Pen = CanvasRenderingContext2D;
const poly = (pen: Pen, color: string, ...points: readonly (readonly [number, number])[]): void => {
  pen.fillStyle = color;
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.fill();
};
const disc = (pen: Pen, color: string, x: number, y: number, wide: number, tall = wide): void => {
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(x, y, wide, tall, 0, 0, Math.PI * 2);
  pen.fill();
};

/** Uma árvore, uma tenda ou um candeeiro, com os pés em (0, 0) e um metro de alto. */
function stamp(pen: Pen, kind: (typeof TREES)[number][number][0], dark: string, light: string): void {
  disc(pen, 'rgb(24 18 60 / 0.3)', 0.16, 0.02, 0.46, 0.17);
  if (kind === 'pine') for (const [y, wide] of [[0, 0.42], [-0.3, 0.34], [-0.58, 0.25]] as const) (poly(pen, dark, [-wide, y], [wide, y], [0, y - 0.5]), poly(pen, light, [-wide, y], [-wide * 0.1, y], [0, y - 0.5]));
  else if (kind === 'round') (disc(pen, dark, 0, -0.45, 0.46, 0.44), disc(pen, light, -0.12, -0.56, 0.29, 0.26));
  else if (kind === 'flat') (poly(pen, '#5c3c34', [-0.05, 0], [0.05, 0], [0.04, -0.6], [-0.04, -0.6]), disc(pen, dark, 0, -0.62, 0.56, 0.2), disc(pen, light, -0.1, -0.68, 0.38, 0.12));
  else if (kind === 'palm') {
    poly(pen, '#8a6448', [-0.05, 0], [0.05, 0], [0.12, -0.7], [0.05, -0.72]);
    for (const [x, y] of [[-0.42, -0.62], [-0.3, -0.95], [0.12, -1.08], [0.5, -0.92], [0.56, -0.58]] as const) poly(pen, x < 0.1 ? light : dark, [0.08, -0.68], [x, y], [(x + 0.08) / 2 + 0.06, (y - 0.68) / 2 + 0.12]);
  } else if (kind === 'tent') {
    poly(pen, dark, [-0.5, 0], [0.5, 0], [0, -0.85]);
    poly(pen, light, [-0.26, 0], [-0.02, 0], [0, -0.85]);
    poly(pen, light, [0.2, 0], [0.4, 0], [0, -0.85]);
  } else if (kind === 'shard') (poly(pen, dark, [0, 0], [0.24, -0.5], [0.06, -1.05], [-0.2, -0.4]), poly(pen, light, [0, 0], [-0.2, -0.4], [0.06, -1.05], [0.02, -0.4]));
  else (poly(pen, dark, [-0.05, 0], [0.05, 0], [0.05, -0.7], [-0.05, -0.7]), disc(pen, light, 0, -0.78, 0.16), disc(pen, 'rgb(255 216 120 / 0.28)', 0, -0.78, 0.4));
}

const house = (pen: Pen, x: number, y: number, size: number, wall: string, roof: string, lit = '#ffd27a'): void => {
  poly(pen, wall, [x - size, y], [x + size, y], [x + size, y - size * 1.3], [x - size, y - size * 1.3]);
  poly(pen, roof, [x - size * 1.3, y - size * 1.2], [x + size * 1.3, y - size * 1.2], [x + size * 0.2, y - size * 2.7], [x - size * 0.2, y - size * 2.7]);
  poly(pen, lit, [x - size * 0.35, y - size * 0.2], [x + size * 0.35, y - size * 0.2], [x + size * 0.35, y - size * 0.95], [x - size * 0.35, y - size * 0.95]);
};

/** O que se reconhece ao longe no meio de cada região. Uma unidade é meia altura. */
const LANDMARKS: readonly ((pen: Pen) => void)[] = [
  // A rua do princípio: três fachadas sem cidade atrás.
  (pen) => (house(pen, -0.62, 0.1, 0.24, '#b4a8c8', '#4a4490', '#2f2c57'), house(pen, 0.6, 0.12, 0.22, '#b4a8c8', '#4a4490', '#2f2c57'), house(pen, 0, 0.2, 0.3, '#cdbfae', '#5550a4', '#2f2c57')),
  // O adro: uma igreja com o sino.
  (pen) => (house(pen, 0.34, 0.2, 0.36, '#d8ccb4', '#4a5a9c'), poly(pen, '#e8dcc4', [-0.5, 0.2], [-0.08, 0.2], [-0.08, -0.9], [-0.5, -0.9]), poly(pen, '#4a5a9c', [-0.6, -0.86], [0.02, -0.86], [-0.29, -1.55]), disc(pen, '#e2ae58', -0.29, -0.6, 0.12)),
  // O santuário: uma biblioteca de arcos.
  (pen) => {
    poly(pen, '#efe4d0', [-0.95, 0.25], [0.95, 0.25], [0.95, -0.5], [-0.95, -0.5]);
    poly(pen, '#8a64b8', [-1.08, -0.46], [1.08, -0.46], [0, -1.2]);
    for (const x of [-0.66, -0.22, 0.22, 0.66]) (poly(pen, '#5a4a8c', [x - 0.13, 0.25], [x + 0.13, 0.25], [x + 0.13, -0.16], [x - 0.13, -0.16]), disc(pen, '#5a4a8c', x, -0.16, 0.13));
  },
  // O porto: um farol, e a onda que não caiu.
  (pen) => {
    poly(pen, '#f4eee0', [-0.62, 0.25], [-0.14, 0.25], [-0.24, -0.95], [-0.52, -0.95]);
    poly(pen, '#2f7a92', [-0.58, -0.12], [-0.18, -0.12], [-0.21, -0.42], [-0.55, -0.42]);
    disc(pen, '#ffe08a', -0.38, -1.06, 0.17);
    poly(pen, '#2f7a92', [-0.62, -1.16], [-0.14, -1.16], [-0.38, -1.5]);
    pen.strokeStyle = '#e8fbf8';
    pen.lineWidth = 0.2;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(0.05, 0.2);
    pen.bezierCurveTo(0.7, 0.2, 0.5, -0.9, 1, -0.86);
    pen.bezierCurveTo(1.3, -0.8, 1.2, -0.4, 1, -0.46);
    pen.stroke();
  },
  // A fundição: três chaminés acesas.
  (pen) => {
    poly(pen, '#6a4250', [-0.95, 0.25], [0.95, 0.25], [0.8, -0.36], [-0.8, -0.36]);
    for (const [x, tall] of [[-0.55, 1.2], [0, 1.5], [0.52, 1.05]] as const) {
      poly(pen, '#8a5a5c', [x - 0.17, -0.2], [x + 0.17, -0.2], [x + 0.12, -tall], [x - 0.12, -tall]);
      disc(pen, '#ffc070', x, -tall, 0.13, 0.07);
      for (const k of [1, 2, 3]) disc(pen, `rgb(226 206 226 / ${0.5 - k * 0.1})`, x + k * 0.14, -tall - k * 0.2, 0.1 + k * 0.05);
    }
    for (const x of [-0.5, 0, 0.5]) disc(pen, '#ffb04a', x, 0.02, 0.11);
  },
  // O inverno: uma estufa debaixo de neve.
  (pen) => {
    poly(pen, '#8ab4dc', [-0.9, 0.25], [0.9, 0.25], [0.9, -0.3], [-0.9, -0.3]);
    disc(pen, '#b4d8f4', 0, -0.3, 0.7, 0.72);
    disc(pen, '#ffffff', 0, -0.72, 0.52, 0.3);
    pen.strokeStyle = '#5a7eb0';
    pen.lineWidth = 0.05;
    for (const x of [-0.6, -0.2, 0.2, 0.6]) (pen.beginPath(), pen.moveTo(x, 0.25), pen.lineTo(x * 0.7, -0.6), pen.stroke());
    disc(pen, '#f0a0b8', 0, -0.06, 0.16);
  },
  // A feira: a tenda grande.
  (pen) => {
    for (let k = 0; k < 8; k++) poly(pen, k % 2 ? '#f8ead0' : '#9a4aa8', [-1 + k * 0.25, 0.25], [-0.75 + k * 0.25, 0.25], [0, -1.15]);
    poly(pen, '#f0c25a', [-0.02, -1.1], [0.03, -1.1], [0.03, -1.55], [-0.02, -1.55]);
    poly(pen, '#5aa6d8', [0.03, -1.55], [0.42, -1.44], [0.03, -1.32]);
  },
  // O Paradoxo: uma casa de pernas para o ar, por cima de outra.
  (pen) => (house(pen, -0.1, 0.3, 0.34, '#c8c0e4', '#5a4cc0', '#9fd0ff'), pen.save(), pen.scale(1, -1), house(pen, 0.16, 1.62, 0.32, '#a49cd8', '#4a3cb0', '#9fd0ff'), pen.restore()),
  // A última noite: o relógio da praça.
  (pen) => {
    poly(pen, '#cdbfae', [-0.36, 0.25], [0.36, 0.25], [0.3, -1], [-0.3, -1]);
    poly(pen, '#5550a4', [-0.46, -0.96], [0.46, -0.96], [0, -1.7]);
    disc(pen, '#e2ae58', 0, -0.62, 0.27);
    disc(pen, '#fff6dc', 0, -0.62, 0.21);
    pen.strokeStyle = '#2a2140';
    pen.lineWidth = 0.05;
    pen.beginPath();
    pen.moveTo(-0.12, -0.55);
    pen.lineTo(0, -0.62);
    pen.lineTo(0, -0.79);
    pen.stroke();
  },
];

/** A cidade, no meio de tudo. */
const city = (pen: Pen, homes: number): void => {
  disc(pen, 'rgb(24 18 60 / 0.35)', 0.1, 0.16, 1.25, 0.86);
  disc(pen, '#8c8494', 0, 0.1, 1.16, 0.82);
  disc(pen, '#d6cab4', 0, 0, 1.12, 0.76);
  disc(pen, '#a89c94', 0, 0.02, 0.98, 0.64);
  const plots = [[-0.55, -0.12], [0.55, -0.12], [-0.7, 0.16], [0.7, 0.16], [-0.38, 0.36], [0.38, 0.36], [-0.22, -0.3], [0.22, -0.3]] as const;
  plots.forEach(([x, y], i) => house(pen, x, y + 0.1, 0.13, '#efe2cc', '#5a54c0', i < homes ? '#ffc860' : '#2f2c57'));
  poly(pen, '#d8ccb4', [-0.17, 0.2], [0.17, 0.2], [0.15, -0.72], [-0.15, -0.72]);
  poly(pen, '#5a54c0', [-0.25, -0.7], [0.25, -0.7], [0, -1.25]);
  disc(pen, '#fff0c0', 0, -0.48, 0.1);
};

/** Pinta o mundo com o que se conhece dele até ao capítulo `known`. O resto fica debaixo de névoa. */
export function paintWorld(known: number, reached: number, homes: number): HTMLCanvasElement {
  const [wide, tall] = [Math.round(HALF_WIDE * 2 * GRAIN), Math.round(HALF_TALL * 2 * GRAIN)];
  const ground = el('canvas');
  [ground.width, ground.height] = [wide, tall];
  const pen = ground.getContext('2d')!;
  const image = pen.createImageData(wide, tall);
  const tones = chapters.map(({ look }, i) => tonesOf(lookOf(i ? look : 'court').colors));
  const home = tonesOf(lookOf('green').colors);
  const unit = (i: number, half: number): number => i / GRAIN - half;
  const points: Point[] = Array.from({ length: wide * tall }, (_, i) => pointAt(unit(i % wide, HALF_WIDE), unit(Math.floor(i / wide), HALF_TALL)));
  for (let i = 0; i < points.length; i++) {
    const [px, py] = [i % wide, Math.floor(i / wide)];
    const [x, y] = [unit(px, HALF_WIDE), unit(py, HALF_TALL)];
    const { region, land, depth, height, common } = points[i]!;
    const [left, up] = [points[px ? i - 1 : i]!.height, points[py ? i - wide : i]!.height];
    const light = clamp(1 + (height - left) * 9 + (height - up) * 11, 0.62, 1.32);
    const grain = sampleNoise(3, x * 1.3, y * 1.3);
    const wave = sampleNoise(2, x * 1.1 + 0.2, y * 1.6);
    let color: Rgb;
    if (land > 0) {
      const tone = common ? home : tones[region]!;
      const lush = clamp(sampleNoise(1, x * 0.8, y * 0.8) * 1.1 + (grain - 0.5) * 0.5, 0, 1);
      color = lush < 0.5 ? blend(tone.deep, tone.mid, lush * 2) : blend(tone.mid, tone.light, lush * 2 - 1);
      const stone = smoothstep((height - 0.58 - (grain - 0.5) * 0.2) / 0.12);
      color = blend(color, blend(tone.rock, tone.rockLight, clamp((light - 0.7) * 1.7, 0, 1)), stone);
      if (region === 5 || region === 2) color = blend(color, WHITE, smoothstep((height - (region === 5 ? 0.74 : 0.95)) / 0.08) * 0.9);
      if (region !== PARADOX) color = blend(SAND, color, smoothstep((land - 0.008) / 0.02));
      color = [color[0] * light, color[1] * light, color[2] * light];
    } else {
      color = blend(SEA.shallow, SEA.deep, smoothstep(-land / 0.16));
      const crest = Math.abs(land + 0.022 + (grain - 0.5) * 0.012) < 0.004 ? 0.75 : land > -0.007 ? 0.9 : wave > 0.8 ? 0.14 : 0;
      color = blend(color, SEA.foam, crest);
      if (depth > 0) {
        const cloud = sampleNoise(0, x * 0.4 + 0.1, y * 0.5);
        const star = sampleNoise(3, x * 2.3, y * 2.3) > 0.93 ? 0.8 : 0;
        color = blend(color, blend(blend(VOID.deep, VOID.light, clamp((cloud - 0.3) * 1.1 + smoothstep(1 + land / 0.05) * 0.6, 0, 1)), WHITE, star), depth);
      }
    }
    const hidden = mistAt(x, y, known);
    if (hidden > 0) color = blend(color, blend(MIST.low, MIST.high, clamp(sampleNoise(1, x * 0.5, y * 0.9) * 1.2 - 0.1, 0, 1)), hidden);
    const edge = smoothstep((Math.min(HALF_WIDE - Math.abs(x), HALF_TALL - Math.abs(y)) - 0.01) / 0.12);
    image.data.set([color[0] * (0.72 + 0.28 * edge), color[1] * (0.72 + 0.28 * edge), color[2] * (0.76 + 0.24 * edge), 255], i * 4);
  }
  pen.putImageData(image, 0, 0);

  const sheet = el('canvas', 'land');
  [sheet.width, sheet.height] = [wide * FINE, tall * FINE];
  const ink = sheet.getContext('2d')!;
  ink.imageSmoothingQuality = 'high';
  ink.drawImage(ground, 0, 0, sheet.width, sheet.height);
  ink.setTransform(GRAIN * FINE, 0, 0, GRAIN * FINE, HALF_WIDE * GRAIN * FINE, HALF_TALL * GRAIN * FINE);
  const seen = (hour: number): boolean => hour <= known;

  // O mundo inteiro é um mostrador: as horas gravadas no mar.
  ink.strokeStyle = 'rgb(255 236 190 / 0.34)';
  ink.lineCap = 'butt';
  for (let k = 0; k < 60; k++) {
    const [from, to] = [onDial(k / 5, 1.02), onDial(k / 5, k % 5 ? 1.035 : 1.05)];
    ink.lineWidth = k % 5 ? 0.003 : 0.008;
    ink.beginPath();
    ink.moveTo(from.x, from.z);
    ink.lineTo(to.x, to.z);
    ink.stroke();
  }

  // Os caminhos já andados a cheio, e o que falta por adivinhar.
  const line = (path: readonly Vec2[], done: boolean): void => {
    for (const [color, width] of [['rgb(66 40 44 / 0.6)', 0.017], [done ? '#ffe9b8' : '#d8b98a', 0.0085]] as const) {
      ink.strokeStyle = color;
      ink.lineWidth = width;
      ink.lineCap = ink.lineJoin = 'round';
      ink.setLineDash(done ? [] : [0.014, 0.02]);
      ink.beginPath();
      path.forEach(({ x, z }, i) => (i ? ink.lineTo(x, z) : ink.moveTo(x, z)));
      ink.stroke();
    }
    ink.setLineDash([]);
  };
  const trails: Vec2[][] = [];
  for (const [a, b] of crossings) if (seen(Math.max(a.chapter, b.chapter))) trails.push([a.kind === 'field' ? onDial(b.chapter, COMMON * 0.55) : spotOf(a)!, spotOf(b)!]);
  for (let chapter = 1; chapter < HOURS_SEEN; chapter++) if (seen(chapter)) trails.push(roadOf(chapter).map((place) => spotOf(place)!));
  const random = createRandom(812);
  const stamps: { x: number; y: number; size: number; draw: () => void }[] = [];
  for (let i = 0; i < 2600 && stamps.length < 360; i++) {
    const [x, y] = [(random() * 2 - 1) * 1.1, (random() * 2 - 1) * 1.02];
    const { region, land, height, common } = pointAt(x, y);
    const by = Math.hypot(x, y);
    const place = common ? 0 : region;
    if (land < 0.035 || height > 0.62 || by < 0.17 || mistAt(x, y, known) > 0.3 || (by > COMMON && !seen(place)) || sampleNoise(1, x * 0.7 + 0.2, y * 0.7) < 0.42) continue;
    if (trails.some((path) => path.some((p, k) => k > 0 && near({ x, z: y }, path[k - 1]!, p) < 0.03)) || stamps.some((other) => Math.hypot(other.x - x, (other.y - y) * 1.3) < 0.03)) continue;
    if (!common && (Math.hypot(x - onDial(region, HEART).x, y - onDial(region, HEART).z + 0.03) < 0.12)) continue;
    let roll = random();
    const [kind, dark, bright] = TREES[place]!.find(([, , , share]) => (roll -= share) < 0) ?? TREES[place]![0]!;
    stamps.push({ x, y, size: 0.034 + random() * 0.016, draw: () => stamp(ink, kind, css(dark), css(bright)) });
  }
  for (const path of trails) line(path, false);
  for (let chapter = 1; chapter < HOURS_SEEN; chapter++) {
    const walked = roadOf(chapter).filter(({ opens }) => opens <= reached).map((place) => spotOf(place)!);
    if (seen(chapter) && walked.length > 1) line(walked, true);
  }
  LANDMARKS.forEach((draw, i) => {
    if (!seen(i)) return;
    const { x, z } = i ? onDial(i, HEART) : onDial(0, 0.5);
    stamps.push({ x, y: z + 0.03, size: 0.088, draw: () => (disc(ink, 'rgb(24 18 60 / 0.3)', 0.12, 0.22, 1.05, 0.26), draw(ink)) });
  });
  stamps.push({ x: 0, y: 0.01, size: 0.15, draw: () => city(ink, homes) });
  for (const { x, y, size, draw } of stamps.sort((a, b) => a.y - b.y)) {
    ink.save();
    ink.translate(x, y);
    ink.scale(size, size);
    draw();
    ink.restore();
  }
  // Cada paragem conhecida é um ponto; um desvio, uma estrela pequena.
  for (let chapter = 1; chapter < HOURS_SEEN; chapter++) for (const place of [...roadOf(chapter), ...detours.filter((one) => one.chapter === chapter)]) {
    if (place.opens > reached) continue;
    const { x, z } = spotOf(place)!;
    disc(ink, '#3a2440', x, z, 0.0125);
    disc(ink, place.opens === reached ? '#8fd2ff' : place.kind === 'story' || place.kind === 'dungeon' ? '#ffe9b0' : '#e0a0ff', x, z, 0.0085);
  }
  return sheet;
}

/** Um botão pousado no mapa: uma hora, a cidade ou um sítio. */
export interface Mark { key: string; at: Vec2; label: string; text: string; className: string; able: boolean; press: () => void }

/** Quanto se aproxima uma região, quando se toca nela. */
const CLOSER = 2.6;

/** O mundo visto de cima, com o que se conhece dele, e o que se pode tocar. */
export class WorldMap {
  readonly root = el('div', 'world');
  readonly #sheet = el('div', 'sheet');
  readonly #marks = el('div', 'pins');
  readonly #back = el('button', 'whole', 'Whole world');
  #painted = '';

  constructor() {
    this.#back.type = 'button';
    this.#back.dataset.key = 'whole';
    this.#sheet.append(this.#marks);
    this.root.append(this.#sheet, this.#back);
  }

  /** `near`: o sítio de que se aproxima. `null` mostra o mundo inteiro. */
  render(progress: { story: number; homes: number; known: number }, marks: readonly Mark[], near: Vec2 | null, back: () => void): void {
    const key = `${progress.known} ${progress.story} ${progress.homes}`;
    if (key !== this.#painted) {
      this.#painted = key;
      this.#sheet.replaceChildren(paintWorld(progress.known, progress.story, progress.homes), this.#marks);
    }
    const zoom = near ? CLOSER : 1;
    // Nunca se vê para lá da borda da folha.
    const pull = (at: number, half: number): number => clamp(-(at / half) * 50 * zoom, 50 - 50 * zoom, 50 * zoom - 50);
    this.root.classList.toggle('near', near !== null);
    this.#sheet.style.setProperty('--zoom', String(zoom));
    this.#sheet.style.transform = near ? `translate(${pull(near.x, HALF_WIDE)}%, ${pull(near.z, HALF_TALL)}%) scale(${zoom})` : 'none';
    this.#marks.replaceChildren(...marks.map(({ key: id, at, label, text, className, able, press }) => {
      const button = el('button', className, text);
      button.type = 'button';
      button.dataset.key = id;
      button.disabled = !able;
      button.setAttribute('aria-label', label);
      button.style.left = `${50 + (at.x / HALF_WIDE) * 50}%`;
      button.style.top = `${50 + (at.z / HALF_TALL) * 50}%`;
      button.addEventListener('click', press);
      return button;
    }));
    this.#back.onclick = back;
  }
}

/** A que distância está um ponto deste bocado de caminho. */
function near(p: Vec2, a: Vec2, b: Vec2): number {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
