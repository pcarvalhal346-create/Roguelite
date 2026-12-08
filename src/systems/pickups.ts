import Phaser from 'phaser';
import { DEPTH } from '../config';
import { Run } from './run';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Manifest } from '../core/manifest';
import { fxRng } from '../core/rng';
import type { World } from './world';

type Kind = 'xp' | 'gold' | 'heal';

interface Pickup {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  pulled: boolean;
  alive: boolean;
  age: number;
  sprite: Phaser.GameObjects.Sprite;
}

/** Almas (XP), ouro e cura no chão, com ímã. */
export class Pickups {
  private w: World;
  private list: Pickup[] = [];
  private pool: Pickup[] = [];
  pendingLevels = 0;
  vacuum = false;

  constructor(w: World) {
    this.w = w;
  }

  private spawn(kind: Kind, x: number, y: number, value: number): void {
    if (kind === 'xp' && this.list.length > 220) {
      // funde com uma alma próxima para limitar objetos
      for (const p of this.list) {
        if (p.kind === 'xp' && p.alive && Math.abs(p.x - x) < 60 && Math.abs(p.y - y) < 60) {
          p.value += value;
          p.sprite.setScale(Math.min(0.8, 0.4 + p.value * 0.03));
          return;
        }
      }
    }
    const pk = this.pool.pop() ?? ({ sprite: this.w.scene.add.sprite(0, 0, 'pr_orb_violet') } as Pickup);
    pk.kind = kind;
    pk.x = x;
    pk.y = y;
    const a = fxRng.range(0, Math.PI * 2);
    const sp = fxRng.range(30, 80);
    pk.vx = Math.cos(a) * sp;
    pk.vy = Math.sin(a) * sp;
    pk.value = value;
    pk.pulled = this.vacuum;
    pk.alive = true;
    pk.age = 0;
    const s = pk.sprite.setVisible(true).setAlpha(1).setRotation(0);
    if (kind === 'xp') {
      s.setTexture('pr_orb_violet').setScale(Math.min(0.8, 0.4 + value * 0.03)).setBlendMode(Phaser.BlendModes.ADD);
      s.play({ key: 'pr_orb_violet:fly', repeat: -1, startFrame: fxRng.int(0, 5) });
    } else {
      s.anims.stop();
      s.setTexture('icons', Manifest.icon(kind === 'gold' ? 'ic_gold' : 'ic_heal')).setScale(kind === 'gold' ? 0.5 : 0.6).setBlendMode(Phaser.BlendModes.NORMAL);
    }
    this.list.push(pk);
  }

  xp(x: number, y: number, v: number): void {
    this.spawn('xp', x, y, v);
  }
  gold(x: number, y: number, v: number): void {
    this.spawn('gold', x, y, Math.round(v * Run.stats.goldMul));
  }
  heal(x: number, y: number, v: number): void {
    this.spawn('heal', x, y, v);
  }

  /** Puxa tudo para o jogador (sala purificada). */
  collectAll(): void {
    this.vacuum = true;
    for (const p of this.list) p.pulled = true;
  }

  private collect(p: Pickup): void {
    const d = Run.data;
    if (p.kind === 'xp') {
      d.xp += p.value;
      AudioBus.play('xp', { volume: 0.25, cooldown: 35, vary: 0.2 });
      let need = Run.xpToNext();
      while (d.xp >= need) {
        d.xp -= need;
        d.level++;
        this.pendingLevels++;
        Events.emit('levelUp', { level: d.level });
        need = Run.xpToNext();
      }
    } else if (p.kind === 'gold') {
      d.gold += p.value;
      AudioBus.play('coin', { volume: 0.5, cooldown: 40 });
      this.w.nums.spawn(this.w.player.x, this.w.player.y - 28, p.value, 'gold');
      Events.emit('goldChanged', { gold: d.gold });
    } else {
      this.w.player.heal(p.value);
    }
  }

  update(dt: number): void {
    const pl = this.w.player;
    const mag = Run.stats.magnet;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      const dx = pl.x - p.x, dy = pl.y - 8 - p.y;
      const d = Math.hypot(dx, dy);
      if (!p.pulled && (d < mag || (p.kind === 'heal' && d < 24))) p.pulled = p.kind !== 'heal' || Run.data.hp < Run.stats.maxHp;
      if (p.pulled && !pl.dead) {
        const sp = 220 + p.age * 200;
        p.vx += ((dx / (d || 1)) * sp - p.vx) * Math.min(1, dt * 8);
        p.vy += ((dy / (d || 1)) * sp - p.vy) * Math.min(1, dt * 8);
        if (d < 12) {
          this.collect(p);
          p.alive = false;
          p.sprite.anims.stop();
          p.sprite.setVisible(false);
          this.pool.push(p);
          this.list.splice(i, 1);
          continue;
        }
      } else {
        const damp = Math.pow(0.02, dt);
        p.vx *= damp;
        p.vy *= damp;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const bob = p.pulled ? 0 : Math.sin(p.age * 5 + i) * 2;
      p.sprite.setPosition(p.x, p.y + bob).setDepth(DEPTH.entityBase + p.y - 4);
    }
  }

  get count(): number {
    return this.list.length;
  }
}
