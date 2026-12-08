import { floorDef } from '../data/floors';
import { AFFIXES } from '../data/enemies';
import type { Affix, FloorDef } from '../data/types';
import { Run } from './run';
import { fxRng } from '../core/rng';
import { Settings } from '../core/settings';
import type { World } from './world';

/** Diretor de ondas: o que surge, onde e quando (único conteúdo procedural do combate). */
export class Waves {
  private w: World;
  private floor: FloorDef;
  private points: { x: number; y: number }[];
  private acc = 0;
  private hordeT = 18;
  t = 0;
  active = false;
  /** sala purificada: cancela surgimentos pendentes */
  closed = false;
  intensity = 1;
  /** limite de inimigos vivos */
  cap: number;

  constructor(w: World, points: { x: number; y: number }[], intensity: number) {
    this.w = w;
    this.floor = floorDef(Run.data.floor);
    this.points = points;
    this.intensity = intensity;
    const q = Settings.data.quality === 'low' ? 0.75 : 1;
    this.cap = Math.round((90 + Run.data.floor * 40) * q * (1 + Run.pen.spawn));
  }

  update(dt: number): void {
    if (!this.active) return;
    this.t += dt;
    const rate = this.floor.spawnRate * this.intensity * (1 + Run.pen.spawn) * (1 + Math.min(1.5, this.t / 50));
    this.acc += rate * dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      if (this.w.enemies.alive < this.cap) this.spawnOne();
    }
    this.hordeT -= dt;
    if (this.hordeT <= 0) {
      this.hordeT = fxRng.range(16, 24);
      const pt = this.pickPoint();
      const n = 8 + Run.data.floor * 3;
      for (let i = 0; i < n; i++) this.queue('acolito', pt.x + fxRng.range(-40, 40), pt.y + fxRng.range(-30, 30), false, i * 0.05);
    }
  }

  private pickPoint(): { x: number; y: number } {
    const p = this.w.player;
    const far = this.points.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) > 200);
    const list = far.length ? far : this.points;
    if (list.length && fxRng.chance(0.75)) return list[Math.floor(fxRng.next() * list.length)];
    // ponto livre aleatório fora da vista imediata do jogador
    const g = this.w.grid;
    for (let i = 0; i < 20; i++) {
      const x = fxRng.range(48, g.w * 32 - 48), y = fxRng.range(96, g.h * 32 - 48);
      if (!g.blocked(x, y) && Math.hypot(x - p.x, y - p.y) > 220) return { x, y };
    }
    return list[0] ?? { x: p.x + 200, y: p.y };
  }

  private spawnOne(): void {
    const table = this.floor.table.filter((e) => e.from <= this.t);
    const entry = fxRng.weighted(table, (e) => e.weight);
    const pt = this.pickPoint();
    const n = entry.group ?? 1;
    const eliteP = this.floor.eliteChance * (Run.data.penance >= 3 ? 1.8 : 1) * (1 + this.t / 120);
    for (let i = 0; i < n; i++) {
      const elite = i === 0 && entry.enemy !== 'rato' && fxRng.chance(eliteP);
      this.queue(entry.enemy, pt.x + fxRng.range(-24, 24), pt.y + fxRng.range(-20, 20), elite, i * 0.06);
    }
  }

  /** Runas no chão e, depois, o inimigo. */
  queue(id: string, x: number, y: number, elite: boolean, delay = 0, force = false): void {
    const w = this.w;
    const p = w.grid.nearestFree(x, y);
    w.zones.later(delay, () => {
      w.fx.play('fx_runes', p.x, p.y, { add: true, tint: elite ? 0xffb347 : 0xff5a3a, cosmetic: !elite });
      w.zones.later(0.55, () => {
        if (this.closed || (!this.active && !force)) return;
        const affixes: Affix[] = [];
        if (elite) {
          const pool = AFFIXES.map((a) => a.id);
          affixes.push(fxRng.pick(pool));
          if (Run.data.penance >= 8) affixes.push(fxRng.pick(pool.filter((a) => a !== affixes[0])));
        }
        const e = w.enemies.spawn(id, p.x, p.y, { elite, affixes });
        e.sprite.setAlpha(0);
        w.scene.tweens.add({ targets: e.sprite, alpha: 1, duration: 250 });
        w.fx.play('fx_dust', p.x, p.y, { cosmetic: true });
      });
    });
  }

  summon(id: string, x: number, y: number): void {
    if (this.w.enemies.alive >= this.cap + 20) return;
    this.queue(id, x, y, false, 0, true);
  }

  spawnElite(id: string, x: number, y: number): void {
    this.queue(id, x, y, true, 0, true);
  }
}
