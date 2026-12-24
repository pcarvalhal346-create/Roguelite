import { copy, distance, normalize, sub, type Vec2, vec } from '../core/math.ts';
import type { Terrain } from './collision.ts';

const CELL = 0.75;
/** Folga usada na grelha: cabe o corpo de qualquer inimigo desta fase. */
const CLEARANCE = 0.55;
/** Um recanto com menos células do que isto, atrás de uma arca ou de uma planta, não é sítio de onde se parta nem aonde se vá. */
const POCKET = 20;
const STRAIGHT = 5;
const DIAGONAL = 7;
/** Quantas células à frente se tenta cortar caminho a direito. */
const LOOK_AHEAD = 14;

const NEIGHBOURS = [
  [1, 0, STRAIGHT], [-1, 0, STRAIGHT], [0, 1, STRAIGHT], [0, -1, STRAIGHT],
  [1, 1, DIAGONAL], [1, -1, DIAGONAL], [-1, 1, DIAGONAL], [-1, -1, DIAGONAL],
] as const;

/** Células do chão onde se pode andar. É fixa para a zona toda. */
export class NavGrid {
  readonly terrain: Terrain;
  readonly columns: number;
  readonly rows: number;
  readonly #open: boolean[];
  readonly #min: Vec2;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
    const xs = terrain.ground.flatMap((g) => [g.a.x - g.radius, g.b.x - g.radius, g.a.x + g.radius, g.b.x + g.radius]);
    const zs = terrain.ground.flatMap((g) => [g.a.z - g.radius, g.b.z - g.radius, g.a.z + g.radius, g.b.z + g.radius]);
    this.#min = vec(Math.min(...xs), Math.min(...zs));
    this.columns = Math.ceil((Math.max(...xs) - this.#min.x) / CELL) + 1;
    this.rows = Math.ceil((Math.max(...zs) - this.#min.z) / CELL) + 1;
    this.#open = Array.from({ length: this.columns * this.rows }, (_, i) => terrain.isFree(this.centre(i), CLEARANCE));
    this.#closePockets();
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

  /** Vizinhas livres de uma célula. As diagonais não cortam cantos. */
  forEachNeighbour(index: number, visit: (neighbour: number, cost: number) => void): void {
    const cx = index % this.columns;
    const cz = Math.floor(index / this.columns);
    for (const [dx, dz, cost] of NEIGHBOURS) {
      if (!this.#isOpen(cx + dx, cz + dz)) continue;
      if (cost === DIAGONAL && !(this.#isOpen(cx + dx, cz) && this.#isOpen(cx, cz + dz))) continue;
      visit((cz + dz) * this.columns + cx + dx, cost);
    }
  }

  /** Célula livre mais próxima, procurando à volta. -1 se não houver nenhuma perto. */
  nearestOpen(pos: Vec2): number {
    const cx = Math.round((pos.x - this.#min.x) / CELL);
    const cz = Math.round((pos.z - this.#min.z) / CELL);
    let best = -1;
    let bestDistance = Infinity;
    for (let z = cz - 2; z <= cz + 2; z++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        if (!this.#isOpen(x, z)) continue;
        const index = z * this.columns + x;
        const d = distance(pos, this.centre(index));
        if (d < bestDistance) [best, bestDistance] = [index, d];
      }
    }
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

  constructor(grid: NavGrid) {
    this.#grid = grid;
    this.#cost = new Float64Array(grid.columns * grid.rows).fill(Infinity);
  }

  setGoal(goal: Vec2): void {
    copy(this.#goal, goal);
  }

  /** Faz as contas só quando alguém precisa mesmo de contornar alguma coisa, e o destino mudou de célula. */
  #spread(): void {
    const cost = this.#cost;
    const cell = this.#grid.nearestOpen(this.#goal);
    if (cell === this.#goalCell) return;
    this.#goalCell = cell;
    cost.fill(Infinity);
    if (cell < 0) return;

    // Dijkstra com baldes: os custos são inteiros pequenos.
    const buckets: number[][] = [[cell]];
    cost[cell] = 0;
    for (let spent = 0; spent < buckets.length; spent++) {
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
    this.#spread();
    const cell = this.#grid.nearestOpen(pos);
    return cell >= 0 && this.#cost[cell] !== Infinity;
  }

  /** Metros a andar até ao destino, à volta do que houver pelo meio. */
  lengthFrom(pos: Vec2): number {
    this.#spread();
    const cell = this.#grid.nearestOpen(pos);
    return cell < 0 ? Infinity : (this.#cost[cell]! / STRAIGHT) * CELL;
  }

  /** Direção a seguir: a direito se der, senão pelo ponto mais distante do caminho que esteja à vista. */
  directionFrom(pos: Vec2, radius: number): Vec2 {
    const { terrain } = this.#grid;
    const straight = normalize(sub(this.#goal, pos));
    if (terrain.isPathFree(pos, this.#goal, radius)) return straight;

    this.#spread();
    let cell = this.#grid.nearestOpen(pos);
    if (cell < 0 || this.#cost[cell] === Infinity) return straight;
    let waypoint = this.#grid.centre(cell);
    for (let i = 0; i < LOOK_AHEAD; i++) {
      let next = cell;
      this.#grid.forEachNeighbour(cell, (n) => {
        if (this.#cost[n]! < this.#cost[next]!) next = n;
      });
      if (next === cell) break;
      cell = next;
      const centre = this.#grid.centre(cell);
      if (i > 0 && !terrain.isPathFree(pos, centre, radius)) break;
      waypoint = centre;
    }
    return normalize(sub(waypoint, pos), straight);
  }
}
