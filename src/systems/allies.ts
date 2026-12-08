import Phaser from 'phaser';
import { DEPTH } from '../config';
import { Run } from './run';
import { fxRng } from '../core/rng';
import type { World } from './world';
import type { Enemy } from './enemies';

interface Ally {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  key: string;
  x: number;
  y: number;
  life: number;
  dmg: number;
  range: number;
  atk: number;
  spawnT: number;
  target: Enemy | null;
  tag: string;
  alive: boolean;
}

/** Esqueletos aliados (Legião, Coveiro, ultimate). */
export class Allies {
  private w: World;
  list: Ally[] = [];
  private pool: Ally[] = [];

  constructor(w: World) {
    this.w = w;
  }

  count(tag: string): number {
    let n = 0;
    for (const a of this.list) if (a.alive && a.tag === tag) n++;
    return n;
  }

  spawn(x: number, y: number, dmg: number, life: number, tag: string): void {
    const key = fxRng.chance(0.5) ? 'a_espadachim' : 'a_lanceiro';
    const a = this.pool.pop() ?? ({ sprite: this.w.scene.add.sprite(0, 0, key), shadow: this.w.scene.add.image(0, 0, 'shadow') } as Ally);
    const p = this.w.grid.nearestFree(x, y);
    a.key = key;
    a.x = p.x;
    a.y = p.y;
    a.life = life;
    a.dmg = dmg;
    a.range = key === 'a_lanceiro' ? 38 : 26;
    a.atk = fxRng.range(0, 0.4);
    a.spawnT = 0.5;
    a.target = null;
    a.tag = tag;
    a.alive = true;
    a.sprite.setTexture(key).setVisible(true).setAlpha(1).setOrigin(0.5, 0.82);
    a.sprite.play(`${key}:spawn`);
    a.shadow.setVisible(true).setAlpha(0.6);
    this.w.fx.play('fx_spectral_cloud', a.x, a.y - 6, { add: true, cosmetic: true });
    this.list.push(a);
  }

  private kill(a: Ally): void {
    a.alive = false;
    a.sprite.play(`${a.key}:death`);
    a.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      a.sprite.setVisible(false);
      a.shadow.setVisible(false);
      this.pool.push(a);
    });
  }

  update(dt: number): void {
    const w = this.w;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      if (!a.alive) {
        this.list.splice(i, 1);
        continue;
      }
      a.life -= dt;
      if (a.life <= 0) {
        this.kill(a);
        this.list.splice(i, 1);
        continue;
      }
      if (a.spawnT > 0) {
        a.spawnT -= dt;
      } else {
        if (!a.target || !a.target.alive || a.target.dying) a.target = w.enemies.nearest(a.x, a.y, 260);
        const t = a.target;
        let tx = w.player.x + Math.cos(i * 1.7) * 40, ty = w.player.y + Math.sin(i * 1.7) * 30;
        if (t) {
          tx = t.x;
          ty = t.y;
        }
        const dx = tx - a.x, dy = ty - a.y;
        const d = Math.hypot(dx, dy);
        a.atk -= dt;
        const reach = t ? a.range + t.r : 20;
        if (d > reach) {
          const sp = 95;
          a.x += (dx / d) * sp * dt;
          a.y += (dy / d) * sp * dt;
          w.grid.resolve(a, 8);
          if (a.sprite.anims.currentAnim?.key !== `${a.key}:walk` && a.atk < 0.4) a.sprite.play(`${a.key}:walk`);
        } else if (t && a.atk <= 0) {
          a.atk = 0.75;
          a.sprite.play(`${a.key}:attack`);
          w.enemies.hit(t, a.dmg * Run.stats.allyMul, { source: 'legion', kbx: dx, kby: dy, kb: 40, fx: 'fx_hit_white' });
        } else if (!t && a.sprite.anims.currentAnim?.key !== `${a.key}:idle` && a.atk < 0.4) a.sprite.play(`${a.key}:idle`);
        if (Math.abs(dx) > 2) a.sprite.setFlipX(dx < 0);
      }
      a.sprite.setPosition(Math.round(a.x), Math.round(a.y)).setDepth(DEPTH.entityBase + a.y);
      a.shadow.setPosition(a.x, a.y + 1);
      if (a.life < 1.5) a.sprite.setAlpha(0.5 + 0.5 * Math.abs(Math.sin(a.life * 10)));
    }
  }

  /** Remove aliados temporários ao sair da sala (os permanentes são recriados). */
  clearAll(): void {
    for (const a of this.list) if (a.alive) a.life = 0.01;
  }
}
