import { copy, distance, dot, normalize, sub, type Vec2, vec } from '../core/math.ts';
import type { Capsule } from '../config/index.ts';
import { distanceToCapsule, type Terrain } from './collision.ts';

const CELL = 0.75;
/** Folga usada na grelha: cabe quase toda a gente. */
const CLEARANCE = 0.55;
/** A folga de quem é mais largo do que isso. Entre dois obstáculos há sempre pelo menos o dobro. */
export const BROAD = 0.76;
/** Entre duas células passa quem tiver menos isto do que a folga: a meio de uma curva o chão aperta. */
export const BEND = 0.05;
/** As duas larguras com que se anda por aí, conforme a grelha. Um corpo maior do que o caminho ficava a bater na beira. */
export const GIRTH = { slim: CLEARANCE - BEND, broad: BROAD - BEND } as const;
/** Um recanto com menos células do que isto, atrás de uma arca ou de uma planta, não é sítio de onde se parta nem aonde se vá. */
const POCKET = 20;
/** Entre duas células com esta folga a mais cabe-se de certeza; só as outras, à beira de alguma coisa, é que se verificam. */
const ROOMY = 0.5;
const STRAIGHT = 5;
const DIAGONAL = 7;
/** Quantas células à frente se tenta cortar caminho a direito. */
const LOOK_AHEAD = 14;

const NEIGHBOURS = [
  [1, 0, STRAIGHT], [-1, 0, STRAIGHT], [0, 1, STRAIGHT], [0, -1, STRAIGHT],
  [1, 1, DIAGONAL], [1, -1, DIAGONAL], [-1, 1, DIAGONAL], [-1, -1, DIAGONAL],
] as const;

/** Quem escolheu um lado para dar a volta não muda de ideias durante estes segundos. */
const RESOLVE = 0.7;

/**
 * Entre dois caminhos do mesmo tamanho, cada passo para um lado fazia o outro parecer melhor, e não se saía do sítio.
 * Quem anda guarda aqui para que lado ia: só dá meia volta se passar algum tempo, ou se já não puder seguir.
 */
export class Course {
  #dir: Vec2 | null = null;
  #until = 0;

  keep(dir: Vec2, now: number, open: (dir: Vec2) => boolean): Vec2 {
    if (this.#dir && now < this.#until && dot(dir, this.#dir) < -0.25 && open(this.#dir)) return this.#dir;
    this.#dir = dir;
    this.#until = now + RESOLVE;
    return dir;
  }

  forget(): void {
    this.#dir = null;
  }
}

/** Células do chão onde se pode andar. É fixa para a zona toda. */
export class NavGrid {
  readonly terrain: Terrain;
  readonly columns: number;
  readonly rows: number;
  readonly #open: boolean[];
  /** Para que lados se sai de cada célula: um bit por vizinha. */
  readonly #ways: Uint8Array;
  readonly #min: Vec2;
  /** Metros livres à volta do centro de cada célula. */
  readonly #room: Float32Array;
  /** Até que folga se mediu. */
  readonly #reach: number;
  readonly #clearance: number;

  /** `like`: outra grelha do mesmo terreno, para não medir tudo outra vez. */
  constructor(terrain: Terrain, clearance = CLEARANCE, like?: NavGrid) {
    this.terrain = terrain;
    this.#clearance = clearance;
    // Um obstáculo só interessa até à maior folga de que alguém precisa.
    this.#reach = Math.max(BROAD, clearance) + ROOMY;
    const xs = terrain.ground.flatMap((g) => [g.a.x - g.radius, g.b.x - g.radius, g.a.x + g.radius, g.b.x + g.radius]);
    const zs = terrain.ground.flatMap((g) => [g.a.z - g.radius, g.b.z - g.radius, g.a.z + g.radius, g.b.z + g.radius]);
    this.#min = vec(Math.min(...xs), Math.min(...zs));
    this.columns = Math.ceil((Math.max(...xs) - this.#min.x) / CELL) + 1;
    this.rows = Math.ceil((Math.max(...zs) - this.#min.z) / CELL) + 1;
    this.#room = like && like.#reach >= this.#reach ? like.#room : this.#measure();
    this.#open = Array.from(this.#room, (room) => room >= clearance);
    this.#ways = this.#link();
    this.#closePockets();
  }

  /** Capsula a capsula, e só nas células a que ela chega: célula a célula eram milhões de contas. */
  #measure(): Float32Array {
    const room = new Float32Array(this.columns * this.rows).fill(-Infinity);
    const each = ({ a, b, radius }: Capsule, visit: (index: number, gap: number) => void) => {
      const [x0, x1] = [Math.min(a.x, b.x) - radius, Math.max(a.x, b.x) + radius].map((x) => (x - this.#min.x) / CELL) as [number, number];
      const [z0, z1] = [Math.min(a.z, b.z) - radius, Math.max(a.z, b.z) + radius].map((z) => (z - this.#min.z) / CELL) as [number, number];
      for (let z = Math.max(0, Math.floor(z0)); z <= Math.min(this.rows - 1, Math.ceil(z1)); z++) {
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.columns - 1, Math.ceil(x1)); x++) {
          const index = z * this.columns + x;
          visit(index, distanceToCapsule(this.centre(index), { a, b, radius }));
        }
      }
    };
    for (const piece of this.terrain.ground) each(piece, (i, gap) => (room[i] = Math.max(room[i]!, -gap)));
    const reach = this.#reach;
    for (const body of this.terrain.bodies) each({ ...body, radius: body.radius + reach }, (i, gap) => (room[i] = Math.min(room[i]!, gap + reach)));
    return room;
  }

  /** As diagonais não cortam cantos, e ninguém salta de um pedaço de chão para outro onde não cabe. */
  #link(): Uint8Array {
    const { columns, terrain } = this;
    const ways = new Uint8Array(this.#open.length);
    const roomy = (cell: number) => this.#room[cell]! >= this.#clearance + ROOMY;
    this.#open.forEach((open, index) => {
      if (!open) return;
      const [cx, cz] = [index % columns, Math.floor(index / columns)];
      NEIGHBOURS.forEach(([dx, dz, cost], way) => {
        if (!this.#isOpen(cx + dx, cz + dz)) return;
        if (cost === DIAGONAL && !(this.#isOpen(cx + dx, cz) && this.#isOpen(cx, cz + dz))) return;
        const next = (cz + dz) * columns + cx + dx;
        // Ida e volta são a mesma passagem: a vizinha que já se viu sabe a resposta.
        const back = NEIGHBOURS.findIndex(([x, z]) => x === -dx && z === -dz);
        const free = next < index ? (ways[next]! & (1 << back)) !== 0 : (roomy(index) && roomy(next)) || terrain.isPathFree(this.centre(index), this.centre(next), this.#clearance - BEND);
        if (free) ways[index]! |= 1 << way;
      });
    });
    return ways;
  }

  #closePockets(): void {
    const seen = new Uint8Array(this.#open.length);
    for (let start = 0; start < seen.length; start++) {
      if (seen[start] || !this.#open[start]) continue;
      seen[start] = 1;
      const found = [start];
      for (const cell of found) {
        this.forEachNeighbour(cell, (next) => {
          if (seen[next]) return;
          seen[next] = 1;
          found.push(next);
        });
      }
      if (found.length < POCKET) for (const cell of found) this.#open[cell] = false;
    }
  }

  centre(index: number): Vec2 {
    return vec(
      this.#min.x + (index % this.columns) * CELL,
      this.#min.z + Math.floor(index / this.columns) * CELL,
    );
  }

  /** As células para onde se passa a partir desta. */
  forEachNeighbour(index: number, visit: (neighbour: number, cost: number) => void): void {
    const ways = this.#ways[index]!;
    for (let way = 0; way < NEIGHBOURS.length; way++) {
      if (!(ways & (1 << way))) continue;
      const [dx, dz, cost] = NEIGHBOURS[way]!;
      const next = index + dz * this.columns + dx;
      // Um recanto fechado depois de se ligarem as células.
      if (this.#open[next]) visit(next, cost);
    }
  }

  /** Células livres a dois passos deste ponto. */
  forEachAround(pos: Vec2, visit: (cell: number) => void): void {
    const cx = Math.round((pos.x - this.#min.x) / CELL);
    const cz = Math.round((pos.z - this.#min.z) / CELL);
    for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 2; x <= cx + 2; x++) if (this.#isOpen(x, z)) visit(z * this.columns + x);
  }

  /** Célula livre mais próxima, procurando à volta. -1 se não houver nenhuma perto. */
  nearestOpen(pos: Vec2): number {
    let best = -1;
    let bestDistance = Infinity;
    this.forEachAround(pos, (index) => {
      const d = distance(pos, this.centre(index));
      if (d < bestDistance) [best, bestDistance] = [index, d];
    });
    return best;
  }

  #isOpen(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.columns && z < this.rows && this.#open[z * this.columns + x]!;
  }
}

/**
 * Distância de cada célula até um destino. Um só campo serve todos os inimigos
 * que perseguem Lucius; outro serve Lucius quando clica para lá de um obstáculo.
 */
export class FlowField {
  readonly #grid: NavGrid;
  readonly #cost: Float64Array;
  readonly #goal = vec();
  #goalCell = -1;
  /** Células à espera, por custo, e até que custo já está tudo certo. */
  #buckets: number[][] = [];
  #settled = 0;

  constructor(grid: NavGrid) {
    this.#grid = grid;
    this.#cost = new Float64Array(grid.columns * grid.rows).fill(Infinity);
  }

  setGoal(goal: Vec2): void {
    copy(this.#goal, goal);
  }

  /** Faz as contas só quando alguém precisa mesmo de contornar alguma coisa, e só até onde esse alguém está: os mapas são grandes. */
  #spread(until: number): void {
    const cost = this.#cost;
    const goal = this.#grid.nearestOpen(this.#goal);
    if (goal !== this.#goalCell) {
      this.#goalCell = goal;
      cost.fill(Infinity);
      this.#settled = 0;
      this.#buckets = goal < 0 ? [] : [[goal]];
      if (goal >= 0) cost[goal] = 0;
    }
    // Dijkstra com baldes: os custos são inteiros pequenos.
    const buckets = this.#buckets;
    for (; this.#settled < buckets.length && !(cost[until]! <= this.#settled); this.#settled++) {
      const spent = this.#settled;
      for (const index of buckets[spent] ?? []) {
        if (cost[index] !== spent) continue;
        this.#grid.forEachNeighbour(index, (next, step) => {
          const total = spent + step;
          if (total >= cost[next]!) return;
          cost[next] = total;
          (buckets[total] ??= []).push(next);
        });
      }
    }
  }

  /** Há caminho a pé daqui até ao destino? */
  reaches(pos: Vec2): boolean {
    const cell = this.#grid.nearestOpen(pos);
    if (cell < 0) return false;
    this.#spread(cell);
    return this.#cost[cell] !== Infinity;
  }

  /** Metros a andar até ao destino, à volta do que houver pelo meio. */
  lengthFrom(pos: Vec2): number {
    const cell = this.#grid.nearestOpen(pos);
    if (cell < 0) return Infinity;
    this.#spread(cell);
    return (this.#cost[cell]! / STRAIGHT) * CELL;
  }

  /** Direção a seguir: a direito se der, senão pelo ponto mais distante do caminho que esteja à vista. */
  directionFrom(pos: Vec2, radius: number): Vec2 {
    const { terrain } = this.#grid;
    const straight = normalize(sub(this.#goal, pos));
    if (terrain.isPathFree(pos, this.#goal, radius)) return straight;

    let cell = this.#grid.nearestOpen(pos);
    if (cell < 0) return straight;
    this.#spread(cell);
    if (this.#cost[cell] === Infinity) return straight;
    let waypoint = this.#grid.centre(cell);
    // Numa reentrância, a célula mais perto pode estar para lá da borda: vale a melhor das que se alcançam a direito.
    if (!terrain.isPathFree(pos, waypoint, radius)) {
      let least = Infinity;
      this.#grid.forEachAround(pos, (near) => {
        const far = this.#cost[near]! + (distance(pos, this.#grid.centre(near)) / CELL) * STRAIGHT;
        if (far < least && terrain.isPathFree(pos, this.#grid.centre(near), radius)) [cell, least] = [near, far];
      });
      waypoint = this.#grid.centre(cell);
    }
    for (let i = 0; i < LOOK_AHEAD; i++) {
      let next = cell;
      this.#grid.forEachNeighbour(cell, (n) => {
        if (this.#cost[n]! < this.#cost[next]!) next = n;
      });
      if (next === cell) break;
      cell = next;
      const centre = this.#grid.centre(cell);
      if ((i > 0 || distance(pos, waypoint) > 0.04) && !terrain.isPathFree(pos, centre, radius)) break;
      waypoint = centre;
    }
    return normalize(sub(waypoint, pos), straight);
  }
}
