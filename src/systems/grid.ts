import { TILE } from '../config';

/** Grade de colisão da sala (1 = sólido para andar, 2 = sólido também para projéteis). */
export class Grid {
  readonly w: number;
  readonly h: number;
  private cells: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.cells = new Uint8Array(w * h);
  }

  set(cx: number, cy: number, v: number): void {
    if (cx >= 0 && cy >= 0 && cx < this.w && cy < this.h) this.cells[cy * this.w + cx] = v;
  }
  get(cx: number, cy: number): number {
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return 2;
    return this.cells[cy * this.w + cx];
  }
  /** Sólido para entidades que andam. */
  blocked(x: number, y: number): boolean {
    return this.get(Math.floor(x / TILE), Math.floor(y / TILE)) > 0;
  }
  /** Sólido para projéteis (paredes, pilares; não líquido). */
  wall(x: number, y: number): boolean {
    return this.get(Math.floor(x / TILE), Math.floor(y / TILE)) >= 2;
  }

  /** Empurra um círculo para fora dos tiles sólidos. Retorna true se colidiu. */
  resolve(p: { x: number; y: number }, r: number): boolean {
    let hit = false;
    const x0 = Math.floor((p.x - r) / TILE), x1 = Math.floor((p.x + r) / TILE);
    const y0 = Math.floor((p.y - r) / TILE), y1 = Math.floor((p.y + r) / TILE);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (this.get(cx, cy) === 0) continue;
        const nx = Math.max(cx * TILE, Math.min(p.x, cx * TILE + TILE));
        const ny = Math.max(cy * TILE, Math.min(p.y, cy * TILE + TILE));
        let dx = p.x - nx, dy = p.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 < 1e-6) {
          // centro dentro do tile: empurra pelo eixo de menor penetração
          const l = p.x - cx * TILE, rr = cx * TILE + TILE - p.x, t = p.y - cy * TILE, b = cy * TILE + TILE - p.y;
          const m = Math.min(l, rr, t, b);
          if (m === l) p.x -= l + r; else if (m === rr) p.x += rr + r; else if (m === t) p.y -= t + r; else p.y += b + r;
          continue;
        }
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        p.x += dx * (r - d);
        p.y += dy * (r - d);
      }
    }
    return hit;
  }

  /** Linha de visão simples (amostragem). */
  los(ax: number, ay: number, bx: number, by: number): boolean {
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.ceil(d / (TILE / 2));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.wall(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
    }
    return true;
  }

  /** Ponto livre mais próximo (busca em espiral por tiles). */
  nearestFree(x: number, y: number): { x: number; y: number } {
    const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE);
    for (let r = 0; r < 12; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (this.get(cx + dx, cy + dy) === 0) return { x: (cx + dx + 0.5) * TILE, y: (cy + dy + 0.5) * TILE };
        }
      }
    }
    return { x, y };
  }
}

/** Hash espacial para consultas de vizinhança (inimigos). */
export class SpatialHash<T extends { x: number; y: number }> {
  private cell: number;
  private map = new Map<number, T[]>();
  private pool: T[][] = [];
  constructor(cell = 48) {
    this.cell = cell;
  }
  clear(): void {
    for (const arr of this.map.values()) {
      arr.length = 0;
      this.pool.push(arr);
    }
    this.map.clear();
  }
  private key(cx: number, cy: number): number {
    return (cx + 512) * 4096 + (cy + 512);
  }
  insert(o: T): void {
    const k = this.key(Math.floor(o.x / this.cell), Math.floor(o.y / this.cell));
    let arr = this.map.get(k);
    if (!arr) {
      arr = this.pool.pop() ?? [];
      this.map.set(k, arr);
    }
    arr.push(o);
  }
  /** Chama fn para cada objeto nas células que tocam o círculo (x,y,r). */
  query(x: number, y: number, r: number, fn: (o: T) => void): void {
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const arr = this.map.get(this.key(cx, cy));
        if (arr) for (let i = 0; i < arr.length; i++) fn(arr[i]);
      }
    }
  }
}
