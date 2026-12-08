import Phaser from 'phaser';
import { DEPTH } from '../config';
import type { World } from './world';

export type BulletKind = 'fireball' | 'ember' | 'orb' | 'orb_blue';

const KINDS: Record<BulletKind, { sheet: string; r: number; light: number; hit: string; scale: number; rotate: boolean }> = {
  fireball: { sheet: 'pr_fireball', r: 6, light: 0xff7a2a, hit: 'fx_hit_fire', scale: 0.8, rotate: true },
  ember: { sheet: 'pr_ember', r: 4, light: 0xff9a3a, hit: 'fx_hit_fire', scale: 1.6, rotate: false },
  orb: { sheet: 'pr_orb_violet', r: 7, light: 0xc48bff, hit: 'fx_hit_spectral', scale: 0.7, rotate: false },
  orb_blue: { sheet: 'pr_orb', r: 7, light: 0x6ef3e6, hit: 'fx_hit_spectral', scale: 0.7, rotate: false },
};

interface Bullet {
  kind: BulletKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  life: number;
  alive: boolean;
  sprite: Phaser.GameObjects.Sprite;
}

/** Projéteis inimigos (bolas de fogo, brasas, orbes dos chefes). */
export class Bullets {
  private w: World;
  private list: Bullet[] = [];
  private pool: Bullet[] = [];

  constructor(w: World) {
    this.w = w;
  }

  fire(kind: BulletKind, x: number, y: number, angle: number, speed: number, dmg: number, life = 6): void {
    const k = KINDS[kind];
    const b = this.pool.pop() ?? ({ sprite: this.w.scene.add.sprite(0, 0, k.sheet) } as Bullet);
    b.kind = kind;
    b.x = x;
    b.y = y;
    b.vx = Math.cos(angle) * speed;
    b.vy = Math.sin(angle) * speed;
    b.r = k.r;
    b.dmg = dmg;
    b.life = life;
    b.alive = true;
    b.sprite.setTexture(k.sheet).setVisible(true).setScale(k.scale).setRotation(k.rotate ? angle : 0).setBlendMode(Phaser.BlendModes.ADD);
    b.sprite.play({ key: `${k.sheet}:fly`, repeat: -1 });
    this.list.push(b);
  }

  private kill(b: Bullet, fx: boolean): void {
    b.alive = false;
    b.sprite.anims.stop();
    b.sprite.setVisible(false);
    if (fx) this.w.fx.play(KINDS[b.kind].hit, b.x, b.y, { add: true, cosmetic: true });
    this.pool.push(b);
  }

  update(dt: number): void {
    const p = this.w.player;
    const g = this.w.grid;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if (!b.alive) {
        this.list.splice(i, 1);
        continue;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || g.wall(b.x, b.y)) {
        this.kill(b, b.life > 0);
        this.list.splice(i, 1);
        continue;
      }
      if (!p.dead && (b.x - p.x) * (b.x - p.x) + (b.y - (p.y - 8)) * (b.y - (p.y - 8)) < (b.r + p.r) * (b.r + p.r)) {
        if (p.invuln <= 0) {
          p.hurt(b.dmg, b.x - b.vx, b.y - b.vy);
          this.kill(b, true);
          this.list.splice(i, 1);
          continue;
        }
      }
      b.sprite.setPosition(b.x, b.y).setDepth(DEPTH.entityBase + b.y + 20);
      if (n++ < 14) this.w.lights.flash(b.x, b.y, 40, KINDS[b.kind].light, 0.6);
    }
  }

  /** A Badalada dissolve projéteis próximos. */
  clearNear(x: number, y: number, r: number): void {
    for (const b of this.list) if (b.alive && (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < r * r) this.kill(b, true);
  }

  clear(): void {
    for (const b of this.list) if (b.alive) this.kill(b, true);
    this.list.length = 0;
  }

  get count(): number {
    return this.list.length;
  }
}
