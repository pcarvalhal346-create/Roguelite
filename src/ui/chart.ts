import type { ZoneConfig } from '../config/index.ts';
import type { Vec2 } from '../core/math.ts';
import { SIGHT } from '../world/chart.ts';
import { tasksOf } from '../world/tasks.ts';
import type { World } from '../world/world.ts';
import { el } from './dom.ts';

/** Resolução com que se guarda o desenho do chão, em píxeis por metro. */
const FINE = 4;
/** Metros de folga à volta do mapa. */
const MARGIN = 6;
/** Metros que cabem do centro à borda do mapa pequeno. */
const SPAN = 34;
/** O mapa pequeno não precisa de mais do que isto, em segundos. */
const EVERY = 1 / 24;
/** À volta de onde se procura o que alguém pediu: o sítio certo fica por descobrir. */
const ABOUT = 13;
const HALF = Math.SQRT1_2;

const INK = '#0b0919';
const BRASS = '#e2ae58';
const GOLD = '#ffe9b0';
const TIME = '#8fd2ff';
const IVORY = '#f6eedd';

/** O mapa vê-se como a câmara vê o chão: para cima é para longe. */
const turned = ({ x, z }: Vec2): readonly [number, number] => [(x - z) * HALF, (x + z) * HALF];

type Mark = (pen: CanvasRenderingContext2D, time: number) => void;

const shape = (pen: CanvasRenderingContext2D, path: string, fill: string, edge = INK): void => {
  const outline = new Path2D(path);
  pen.lineJoin = 'round';
  pen.lineWidth = 3.4;
  pen.strokeStyle = edge;
  pen.stroke(outline);
  pen.fillStyle = fill;
  pen.fill(outline);
};

/** Um desenho por cada coisa, à volta de (0, 0), com uns 14 píxeis. */
const MARKS = {
  /** A mesma fenda que se vê ao fundo do caminho. */
  exit: (pen, time) => {
    pen.shadowColor = TIME;
    pen.shadowBlur = 9 + 4 * Math.sin(time * 3);
    shape(pen, 'M0-11 5-2 2 1 5 3-1 12-5 2-1-1-4-4Z', '#dff4ff');
    pen.shadowBlur = 0;
  },
  door: (pen) => shape(pen, 'M-6 8V-2A6 6 0 0 1 6-2V8Z', GOLD),
  cave: (pen) => {
    shape(pen, 'M-9 7C-9-9 9-9 9 7Z', '#8d7fc4');
    shape(pen, 'M-4 7C-4-3 4-3 4 7Z', INK);
  },
  hollow: (pen) => {
    pen.globalAlpha = 0.5;
    shape(pen, 'M-9 7C-9-9 9-9 9 7Z', '#6b6390');
    pen.globalAlpha = 1;
  },
  chest: (pen) => shape(pen, 'M-7-1A7 5 0 0 1 7-1V6H-7ZM-1.5 0H1.5V3H-1.5Z', BRASS),
  bell: (pen) => shape(pen, 'M0-9C6-7 4 2 8 5H-8C-4 2-6-7 0-9ZM-2 7H2V9H-2Z', '#cdb8ff'),
  dial: (pen) => {
    shape(pen, 'M-8 3A8 5 0 1 0 8 3A8 5 0 1 0-8 3Z', '#d9cda8');
    shape(pen, 'M-1 4 1-10 6 3Z', GOLD);
  },
  boon: (pen) => shape(pen, 'M-6-8H6V-6L1 0 6 6V8H-6V6L-1 0-6-6Z', TIME),
  errand: (pen, time) => {
    pen.translate(0, Math.sin(time * 4) * 1.5);
    shape(pen, 'M-3-10H3L1.6 2H-1.6ZM-2 5H2V9H-2Z', GOLD);
  },
  thing: (pen) => shape(pen, 'M0-8 8 0 0 8-8 0Z', GOLD),
  /** Uma chave de dar corda: parada, ou a trabalhar. */
  spring: (pen) => shape(pen, 'M-9-5A4 4 0 1 0-1-5A4 4 0 1 0-9-5ZM1-5A4 4 0 1 0 9-5A4 4 0 1 0 1-5ZM-1.4-4H1.4V9H-1.4Z', '#cbb98a'),
  running: (pen, time) => {
    pen.scale(Math.cos(time * 3), 1);
    shape(pen, 'M-9-5A4 4 0 1 0-1-5A4 4 0 1 0-9-5ZM1-5A4 4 0 1 0 9-5A4 4 0 1 0 1-5ZM-1.4-4H1.4V9H-1.4Z', TIME);
  },
  clue: (pen, time) => {
    pen.globalAlpha = 0.75 + 0.25 * Math.sin(time * 4);
    shape(pen, 'M-6-1C-6-8-1-8-1-1ZM-6 1H-1L-2 4H-5ZM1 3C1-4 6-4 6 3ZM1 5H6L5 8H2Z', TIME);
    pen.globalAlpha = 1;
  },
  altar: (pen) => {
    shape(pen, 'M-7 0A7 7 0 1 0 7 0A7 7 0 1 0-7 0Z', '#ffc9a0');
    shape(pen, 'M-1-5H1V0L4 2 3 4-1 1Z', INK);
  },
  camp: (pen) => shape(pen, 'M0-8 9 7H3L0 1-3 7H-9Z', '#ffb98a'),
  caravan: (pen) => {
    shape(pen, 'M-9-6H7V3H-9Z', GOLD);
    shape(pen, 'M-8 5A3 3 0 1 0-2 5A3 3 0 1 0-8 5ZM0 5A3 3 0 1 0 6 5A3 3 0 1 0 0 5Z', '#d9cda8');
  },
  leak: (pen, time) => {
    pen.scale(1 + 0.08 * Math.sin(time * 5), 1);
    shape(pen, 'M0-10C5-3 5 3 0 10-5 3-5-3 0-10Z', '#cdb8ff');
  },
  drop: (pen) => shape(pen, 'M0-4 4 0 0 4-4 0Z', IVORY),
} satisfies Record<string, Mark>;

interface Pin {
  mark: keyof typeof MARKS;
  at: Vec2;
  /** Vê-se na borda do mapa pequeno quando está para lá dela. */
  far?: boolean;
}

/** O que se sabe que lá está. */
export function pinsOf(world: World): Pin[] {
  const { zone, chart, chests, ambushes, keepsakes, drops } = world;
  const { state } = chart;
  const seen = (at: Vec2) => chart.sees(at);
  const pins: Pin[] = [];
  for (const { at } of drops) pins.push({ mark: 'drop', at });
  for (const { at } of chests) if (seen(at)) pins.push({ mark: 'chest', at });
  for (const { at, bell } of ambushes) if (bell && seen(at)) pins.push({ mark: 'bell', at });
  zone.dials?.forEach((at, i) => !state.dials.includes(i) && seen(at) && pins.push({ mark: 'dial', at }));
  zone.boons?.forEach(({ at }, i) => !state.boons.includes(i) && seen(at) && pins.push({ mark: 'boon', at }));
  for (const { at } of zone.caves ?? []) if (seen(at)) pins.push({ mark: state.hollow ? 'hollow' : 'cave', at });
  if (zone.hollow) pins.push({ mark: 'door', at: zone.playerStart });
  for (const { at } of keepsakes) if (seen(at)) pins.push({ mark: 'thing', at, far: true });
  const { errands } = world;
  if (errands.config && state.errand !== 'kept' && (state.errand === 'new' ? seen(errands.where) : state.deed)) pins.push({ mark: 'errand', at: errands.where, far: state.deed });
  if (errands.guide) pins.push({ mark: 'clue', at: errands.guide.pos, far: true });
  // Do que ninguém mencionou, o mapa também não fala.
  if (state.errand !== 'new') for (const { at, left, secret } of errands.springs) if (secret ? left > 0 : !state.deed && seen(at)) pins.push({ mark: left > 0 ? 'running' : 'spring', at });
  world.happenings.all.forEach(({ kind, at }, i) => {
    // Quem vende continua lá; o resto acaba quando acaba. Um ladrão não tem sítio.
    if (kind !== 'thief' && seen(at) && (kind === 'caravan' || !state.ended.includes(i))) pins.push({ mark: kind, at });
  });
  if (state.exit) pins.push({ mark: zone.way || zone.keepsakes ? 'door' : 'exit', at: zone.way?.at ?? zone.exit, far: true });
  // Por onde se volta atrás, só enquanto há para onde voltar.
  if (zone.back && world.open) pins.push({ mark: 'door', at: zone.back.at });
  return pins;
}

/** O chão de uma zona, desenhado uma vez, e a parte dele por onde Lucius já andou. */
class Land {
  readonly corner: readonly [number, number];
  readonly width: number;
  readonly height: number;
  /** O que se vê: o chão, só até onde já se conhece. */
  readonly known = el('canvas');
  /** Os limites do que se conhece, para o mapa grande se ajustar. */
  readonly #ground = el('canvas');
  readonly #mist = el('canvas');
  #drawn = 0;

  constructor(zone: ZoneConfig) {
    const ends = zone.ground.flatMap(({ a, b, radius }) => [a, b].map((end) => [...turned(end), radius] as const));
    const low = (axis: 0 | 1) => Math.min(...ends.map((end) => end[axis] - end[2])) - MARGIN;
    const high = (axis: 0 | 1) => Math.max(...ends.map((end) => end[axis] + end[2])) + MARGIN;
    this.corner = [low(0), low(1)];
    this.width = high(0) - this.corner[0];
    this.height = high(1) - this.corner[1];
    for (const canvas of [this.known, this.#ground, this.#mist]) [canvas.width, canvas.height] = [Math.ceil(this.width * FINE), Math.ceil(this.height * FINE)];

    const pen = this.#pen(this.#ground);
    pen.lineCap = 'round';
    const lay = (color: string, more: number) => {
      pen.strokeStyle = color;
      for (const { a, b, radius } of zone.ground) {
        const [[x0, y0], [x1, y1]] = [turned(a), turned(b)];
        pen.lineWidth = (radius + more) * 2;
        pen.beginPath();
        pen.moveTo(x0, y0);
        pen.lineTo(x1 + 0.001, y1);
        pen.stroke();
      }
    };
    lay(BRASS, 0.55);
    lay('#3a3168', 0);
    lay('#4c4186', -1.4);
    pen.strokeStyle = '#6f61b4';
    pen.lineWidth = 1.1;
    pen.lineJoin = 'round';
    for (const path of [zone.road, ...(zone.paths ?? [])]) {
      pen.beginPath();
      path.forEach((point, i) => (i ? pen.lineTo(...turned(point)) : pen.moveTo(...turned(point))));
      pen.stroke();
    }
    pen.fillStyle = '#251e4a';
    for (const { a, b = a, radius, model } of zone.obstacles) {
      if (['sundial', 'hourglass', 'mouth', 'cursed', 'fire', 'spring'].includes(model)) continue;
      const [[x0, y0], [x1, y1]] = [turned(a), turned(b)];
      pen.beginPath();
      pen.arc(x0, y0, radius, 0, Math.PI * 2);
      pen.arc(x1, y1, radius, 0, Math.PI * 2);
      pen.fill();
    }
  }

  #pen(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const pen = canvas.getContext('2d')!;
    pen.setTransform(FINE, 0, 0, FINE, -this.corner[0] * FINE, -this.corner[1] * FINE);
    return pen;
  }

  /** Levanta a névoa de onde se passou desde a última vez. */
  lift(seen: readonly Vec2[]): void {
    if (seen.length === this.#drawn) return;
    const pen = this.#pen(this.#mist);
    for (const point of seen.slice(this.#drawn)) {
      const [x, y] = turned(point);
      const glow = pen.createRadialGradient(x, y, SIGHT * 0.72, x, y, SIGHT);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(1, 'transparent');
      pen.fillStyle = glow;
      pen.fillRect(x - SIGHT, y - SIGHT, SIGHT * 2, SIGHT * 2);
    }
    this.#drawn = seen.length;
    const face = this.known.getContext('2d')!;
    face.globalCompositeOperation = 'copy';
    face.drawImage(this.#ground, 0, 0);
    face.globalCompositeOperation = 'destination-in';
    face.drawImage(this.#mist, 0, 0);
  }
}

/** O mapa: pequeno ao canto, grande por cima do jogo, e por baixo o que há para fazer. */
export class ChartView {
  readonly root = el('div', 'chart');
  /** O mapa grande não tapa o jogo: continua-se a andar com ele aberto. */
  readonly sheet = el('div', 'chart-sheet');
  readonly #small = el('canvas');
  readonly #large = el('canvas');
  readonly #tasks = el('ul', 'tasks');
  readonly #title = el('h2');
  /** A placa com o nome do sítio, presa por baixo do mapa. */
  readonly #plate = el('span', 'plate');
  #land: Land | null = null;
  #world: World | null = null;
  #wait = 0;
  #written = '';
  #time = 0;

  constructor() {
    const open = el('button', 'chart-face', this.#small);
    open.type = 'button';
    open.tabIndex = -1;
    open.setAttribute('aria-label', 'Open the map');
    open.addEventListener('click', () => this.toggle());
    this.sheet.addEventListener('click', () => this.toggle(false));
    this.sheet.append(this.#title, this.#large);
    this.root.append(open, el('div', 'where', this.#plate, el('kbd', '', 'Tab')), this.#tasks);
  }

  get open(): boolean {
    return this.sheet.classList.contains('on');
  }

  toggle(on = !this.open): void {
    this.sheet.classList.toggle('on', on && this.#land !== null);
    this.#wait = 0;
  }

  attach(world: World): void {
    const { zone } = world;
    this.#world = world;
    this.#land = zone.haven || world.last ? null : new Land(zone);
    this.root.classList.toggle('on', this.#land !== null);
    this.root.classList.toggle('open', zone.wide !== undefined);
    this.#title.textContent = this.#plate.textContent = zone.name;
    this.#written = '';
    this.#tasks.replaceChildren();
    this.toggle(false);
  }

  update(dt: number): void {
    const [world, land] = [this.#world, this.#land];
    this.#time += dt;
    if (!world || !land || (this.#wait -= dt) > 0) return;
    this.#wait = EVERY;
    land.lift(world.chart.state.seen);
    this.#draw(this.#small, world, land, null);
    if (this.open) this.#draw(this.#large, world, land, this.#fitted(world, land));
    this.#write(world);
  }

  /** O que se conhece, à medida da folha: ao princípio é pouco, e vê-se de perto. */
  #fitted(world: World, land: Land): { at: readonly [number, number]; scale: number } {
    const points = world.chart.state.seen.map(turned);
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const side = (values: number[], corner: number, size: number) => [Math.max(corner, Math.min(...values) - SIGHT), Math.min(corner + size, Math.max(...values) + SIGHT)] as const;
    const [x0, x1] = side(xs, land.corner[0], land.width);
    const [y0, y1] = side(ys, land.corner[1], land.height);
    const { clientWidth: width, clientHeight: height } = this.#large;
    return { at: [(x0 + x1) / 2, (y0 + y1) / 2], scale: Math.min(width / (x1 - x0), height / (y1 - y0), 11) };
  }

  #draw(canvas: HTMLCanvasElement, world: World, land: Land, view: { at: readonly [number, number]; scale: number } | null): void {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width) return;
    const ratio = Math.min(2, window.devicePixelRatio);
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
    const { player } = world;
    const here = turned(player.pos);
    const { at, scale } = view ?? { at: here, scale: width / 2 / SPAN };
    const pen = canvas.getContext('2d')!;
    pen.setTransform(ratio, 0, 0, ratio, (width / 2) * ratio, (height / 2) * ratio);
    pen.clearRect(-width / 2, -height / 2, width, height);
    pen.drawImage(land.known, (land.corner[0] - at[0]) * scale, (land.corner[1] - at[1]) * scale, land.width * scale, land.height * scale);

    const place = (point: Vec2): [number, number] => {
      const [x, y] = turned(point);
      return [(x - at[0]) * scale, (y - at[1]) * scale];
    };
    this.#about(pen, world, place, scale);
    const size = view ? 1.15 : width < 130 ? 0.78 : 0.95;
    const rim = view ? Infinity : width / 2 - 11;
    for (const { mark, at: spot, far } of pinsOf(world)) {
      let [x, y] = place(spot);
      const away = Math.hypot(x, y);
      if (away > rim) {
        if (!far) continue;
        [x, y] = [(x / away) * rim, (y / away) * rim];
      }
      pen.save();
      pen.translate(x, y);
      pen.scale(size, size);
      (MARKS[mark] as Mark)(pen, this.#time);
      pen.restore();
    }

    const [x, y] = place(player.pos);
    pen.save();
    pen.translate(x, y);
    // Para onde ele olha, no mapa.
    pen.rotate(Math.atan2(Math.sin(player.facing) - Math.cos(player.facing), -(Math.sin(player.facing) + Math.cos(player.facing))));
    pen.scale(size, size);
    shape(pen, 'M0-10 7 8 0 4-7 8Z', '#fff', '#2f6fd8');
    pen.restore();
  }

  /** Por onde anda o que alguém pediu. */
  #about(pen: CanvasRenderingContext2D, { errands: { sought } }: World, place: (point: Vec2) => [number, number], scale: number): void {
    for (const target of sought) {
      // Sempre o mesmo desvio, para não se saber que é um desvio.
      const lean = target.x * 7.3 + target.z * 3.1;
      const [x, y] = place({ x: target.x + Math.sin(lean) * ABOUT * 0.5, z: target.z + Math.cos(lean) * ABOUT * 0.5 });
      pen.beginPath();
      pen.arc(x, y, ABOUT * scale, 0, Math.PI * 2);
      pen.fillStyle = 'rgb(255 226 150 / 0.2)';
      pen.fill();
      pen.setLineDash([5, 4]);
      pen.lineWidth = 1.6;
      pen.strokeStyle = GOLD;
      pen.stroke();
      pen.setLineDash([]);
    }
  }

  #write(world: World): void {
    const tasks = tasksOf(world);
    const written = JSON.stringify(tasks);
    if (written === this.#written) return;
    const before = new Set([...this.#tasks.children].map((line) => (line as HTMLElement).dataset.text));
    const first = this.#written === '';
    this.#written = written;
    this.#tasks.replaceChildren(...tasks.map(({ text, side, done, count, left }) => {
      const line = el('li', `${side ? 'side' : ''}${done ? ' done' : ''}${first || before.has(text) ? '' : ' new'}`, text, ...(count && !done ? [el('b', '', ` ${count[0]}/${count[1]}`)] : []), ...(left ? [el('i', left <= 8 ? 'short' : '', ` ${left}s`)] : []));
      line.dataset.text = text;
      return line;
    }));
  }
}
