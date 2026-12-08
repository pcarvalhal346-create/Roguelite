import Phaser from 'phaser';
import { DEPTH, COLORS } from '../config';
import { bossDef } from '../data/enemies';
import type { BossAttack, BossDef } from '../data/types';
import { Run } from './run';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { fxRng } from '../core/rng';
import { t } from '../core/i18n';
import type { World } from './world';
import type { Enemy } from './enemies';

const TAU = Math.PI * 2;

interface Laser {
  x: number;
  y: number;
  a: number;
  warn: number;
  life: number;
  sprite: Phaser.GameObjects.Sprite;
  tick: number;
}

/** Chefe: corpo (Enemy) + máquina de ataques com duas fases. */
export class Boss {
  def: BossDef;
  body: Enemy;
  name: string;
  phase = 1;
  dead = false;
  private w: World;
  private gap = 2;
  private busy = 0;
  private lasers: Laser[] = [];
  private spiral: { arms: number; speed: number; t: number; spin: number; a: number; acc: number } | null = null;
  private float = 0;
  private hidden = false;

  constructor(w: World, id: string, x: number, y: number) {
    this.w = w;
    this.def = bossDef(id);
    this.name = t(`boss.${id}`);
    const d = this.def;
    const e = w.enemies.spawn('acolito', x, y, { boss: true });
    e.def = { id: d.id as never, sprite: d.sprite, hp: d.hp, speed: d.speed, damage: d.contact, radius: d.radius, xp: 0, mass: 50, behavior: 'tank', material: d.id === 'campanario' ? 'stone' : 'flesh' };
    e.r = d.radius;
    e.speed = d.speed;
    e.damage = d.contact * w.enemies.dmgMul;
    e.maxHp = e.hp = Math.round(d.hp * (1 + Run.pen.hp) * (Run.data.penance >= 5 ? 1.25 : 1));
    e.sprite.setTexture(d.sprite).setOrigin(0.5, 0.85).setScale(1);
    e.sprite.play(`${d.sprite}:idle`);
    e.shadow.setScale(d.radius / 8, 1.4);
    if (e.light) w.lights.remove(e.light);
    e.light = w.lights.add({ x, y, radius: 220, color: id === 'arauto' ? 0xff5a3a : id === 'campanario' ? COLORS.gold : 0xff8a3a, intensity: 0.9, flicker: 0.2 });
    e.onHit = () => this.onHit();
    this.body = e;
    this.gap = 2.2;
    Events.emit('bossSpawned', { name: this.name, maxHp: e.maxHp });
    Events.emit('notice', { text: t('notice.boss', { name: this.name.toUpperCase() }), color: 0xff6a4a });
    AudioBus.play('boss_roar');
    w.juice.shake(8, 400);
  }

  private onHit(): void {
    const e = this.body;
    Events.emit('bossHp', { hp: Math.max(0, e.hp), maxHp: e.maxHp, phase: this.phase });
    if (this.phase === 1 && e.hp < e.maxHp * 0.5) {
      this.phase = 2;
      Events.emit('notice', { text: t('notice.phase2', { name: this.name.toUpperCase() }), color: 0xff4a3a });
      e.sprite.play(`${this.def.sprite}:rage`);
      AudioBus.play('boss_roar', { rate: 0.85 });
      this.w.juice.shake(10, 500);
      this.w.juice.flash(0xff4a2a, 200);
      this.busy = 1.2;
      this.w.lights.ambient = 0x241820;
    }
    if (e.hp <= 0 && !this.dead) this.die();
  }

  private die(): void {
    const w = this.w;
    const e = this.body;
    this.dead = true;
    this.spiral = null;
    for (const l of this.lasers) l.sprite.destroy();
    this.lasers.length = 0;
    w.bullets.clear();
    w.zones.clearHostile();
    e.sprite.clearTint().setAlpha(1);
    e.sprite.play(`${this.def.sprite}:death`);
    AudioBus.play('boss_bell');
    w.juice.shake(12, 900);
    w.juice.stop(250);
    for (let i = 0; i < 6; i++) {
      w.zones.later(i * 0.18, () => w.fx.play('fx_explosion', e.x + fxRng.range(-30, 30), e.y - fxRng.range(0, 50), { add: true, scale: 2 }));
    }
    e.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      e.alive = false;
      e.sprite.setVisible(false);
      e.shadow.setVisible(false);
      if (e.light) w.lights.remove(e.light);
    });
    for (let i = 0; i < 30; i++) w.pickups.xp(e.x, e.y, 4);
    for (let i = 0; i < 10; i++) w.pickups.gold(e.x, e.y, 8 * Run.data.floor);
    Run.data.bosses.push(this.def.id);
    Run.data.kills++;
    Save.unlockAchievement(this.def.id as never);
    Events.emit('bossDefeated', { name: this.name });
    Events.emit('enemyKilled', { x: e.x, y: e.y, elite: true, kind: this.def.id, boss: true });
    w.zones.later(1.6, () => w.room.clear());
  }

  update(dt: number): void {
    if (this.dead) return;
    const w = this.w;
    const e = this.body;
    const p = w.player;
    e.awake = !this.hidden;
    this.updateLasers(dt);
    this.updateSpiral(dt);
    if (this.busy > 0) {
      this.busy -= dt;
    } else {
      // movimento
      if (this.def.speed > 0 && !this.hidden) {
        const dx = p.x - e.x, dy = p.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const want = this.def.floats ? 140 : 90;
        const k = d > want ? 1 : d < want - 50 ? -0.6 : 0;
        e.x += (dx / d) * this.def.speed * k * dt * (this.phase === 2 ? 1.25 : 1);
        e.y += (dy / d) * this.def.speed * k * dt * (this.phase === 2 ? 1.25 : 1);
        e.dirx = dx;
        w.grid.resolve(e, e.r * 0.6);
        const cur = e.sprite.anims.currentAnim?.key ?? '';
        if (!cur.endsWith(':cast') && !cur.endsWith(':rage') && !cur.endsWith(':walk')) e.sprite.play(`${this.def.sprite}:walk`);
      }
      this.gap -= dt;
      if (this.gap <= 0 && !this.spiral) {
        this.attack();
        const [a, b] = this.def.idleGap;
        this.gap = fxRng.range(a, b) * (this.phase === 2 ? 0.75 : 1);
      }
    }
    if (this.def.floats) {
      this.float += dt;
      e.sprite.y = Math.round(e.y + Math.sin(this.float * 2) * 4);
    }
    if (e.sprite.anims.currentAnim?.key.endsWith(':cast') && !e.sprite.anims.isPlaying) e.sprite.play(`${this.def.sprite}:idle`);
  }

  private bullet(x: number, y: number, a: number, speed: number): void {
    const kind = this.def.id === 'arauto' ? 'fireball' : this.def.id === 'campanario' ? 'orb' : 'ember';
    this.w.bullets.fire(kind, x, y, a, speed * (1 + (Run.data.penance >= 7 ? 0.2 : 0)), this.def.bullet * this.w.enemies.dmgMul);
  }

  private cast(): void {
    const s = this.body.sprite;
    s.play(`${this.def.sprite}:cast`);
    s.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (!this.dead) s.play(`${this.def.sprite}:idle`);
    });
  }

  private attack(): void {
    const list = this.def.attacks.filter((a) => a.phase === 0 || a.phase === this.phase);
    const atk = fxRng.weighted(list, (a) => a.weight);
    this.run(atk);
  }

  private run(a: BossAttack): void {
    const w = this.w;
    const e = this.body;
    const p = w.player;
    const ox = e.x, oy = e.y - 30;
    this.cast();
    switch (a.kind) {
      case 'radial': {
        const waves = a.waves ?? 3;
        for (let i = 0; i < waves; i++) {
          w.zones.later(i * 0.38, () => {
            if (this.dead) return;
            const n = a.count ?? 16;
            for (let k = 0; k < n; k++) this.bullet(e.x, e.y - 30, (k / n) * TAU + i * (a.spin ?? 0), a.speed ?? 120);
            AudioBus.play('fireball', { volume: 0.4 });
          });
        }
        this.busy = waves * 0.38 + 0.3;
        break;
      }
      case 'cross': {
        const waves = a.waves ?? 5;
        for (let i = 0; i < waves; i++) {
          w.zones.later(i * 0.3, () => {
            if (this.dead) return;
            const n = a.count ?? 4;
            for (let k = 0; k < n; k++) {
              const base = (k / n) * TAU + i * (a.spin ?? 0.3);
              for (const off of [-0.08, 0, 0.08]) this.bullet(e.x, e.y - 30, base + off, a.speed ?? 150);
            }
          });
        }
        this.busy = waves * 0.3 + 0.3;
        break;
      }
      case 'spiral':
        this.spiral = { arms: a.count ?? 3, speed: a.speed ?? 120, t: (a.duration ?? 3) * (this.phase === 2 ? 1.2 : 1), spin: a.spin ?? 2, a: fxRng.range(0, TAU), acc: 0 };
        break;
      case 'summon': {
        const n = a.count ?? 4;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * TAU;
          w.room.waves.summon(a.enemy ?? 'acolito', e.x + Math.cos(ang) * 70, e.y + Math.sin(ang) * 60);
        }
        AudioBus.play('sk_legion', { rate: 0.7 });
        this.busy = 1;
        break;
      }
      case 'slam':
      case 'jump': {
        const tx = p.x, ty = p.y;
        const r = a.radius ?? 90;
        w.zones.telegraph(tx, ty, r, 1.1, () => {
          if (this.dead) return;
          e.x = tx;
          e.y = ty;
          e.sprite.setAlpha(1);
          w.fx.play('fx_dust', tx, ty, { scale: 3 });
          w.fx.play('fx_ring_fire', tx, ty, { scale: (r * 2) / 32, add: true });
          w.lights.flash(tx, ty, r * 2.5, 0xffa040, 1);
          w.juice.shake(10, 300);
          AudioBus.play(this.def.id === 'campanario' ? 'boss_bell' : 'explosion', { volume: 0.8 });
          if (Math.hypot(p.x - tx, p.y - ty) < r + p.r) p.hurt(this.def.contact * 1.3 * w.enemies.dmgMul, tx, ty);
          const n = a.count ?? 16;
          for (let k = 0; k < n; k++) this.bullet(tx, ty - 20, (k / n) * TAU, a.speed ?? 140);
        });
        if (a.kind === 'jump') {
          w.scene.tweens.add({ targets: e.sprite, alpha: 0.25, duration: 300, yoyo: false });
          AudioBus.play('dash', { rate: 0.6 });
        }
        this.busy = 1.6;
        break;
      }
      case 'counterBell': {
        const r = a.radius ?? 260;
        Events.emit('notice', { text: t('notice.counter_bell'), color: 0xff4a3a });
        w.zones.telegraph(e.x, e.y, r, 1.6, () => {
          if (this.dead) return;
          w.fx.play('fx_badalada_red', e.x, e.y - 10, { scale: (r * 2) / 128, add: true });
          AudioBus.play('boss_bell');
          w.juice.shake(9, 300);
          if (Math.hypot(p.x - e.x, p.y - e.y) < r && p.invuln <= 0) p.hurt(this.def.contact * 1.2 * w.enemies.dmgMul, e.x, e.y);
        }, 0xff8040);
        this.busy = 2;
        break;
      }
      case 'teleport': {
        w.fx.play('fx_spectral_cloud', e.x, e.y - 20, { scale: 2.5, add: true, tint: 0xff6040 });
        this.hidden = true;
        e.sprite.setAlpha(0);
        e.shadow.setVisible(false);
        AudioBus.play('dash', { rate: 0.5 });
        w.zones.later(0.7, () => {
          if (this.dead) return;
          let pt = { x: e.x, y: e.y };
          for (let i = 0; i < 20; i++) {
            const x = fxRng.range(80, w.room.pixelWidth - 80), y = fxRng.range(120, w.room.pixelHeight - 60);
            if (!w.grid.blocked(x, y) && Math.hypot(x - p.x, y - p.y) > 170) {
              pt = { x, y };
              break;
            }
          }
          e.x = pt.x;
          e.y = pt.y;
          this.hidden = false;
          e.sprite.setAlpha(1);
          e.shadow.setVisible(true);
          w.fx.play('fx_spectral_cloud', e.x, e.y - 20, { scale: 2.5, add: true, tint: 0xff6040 });
          const n = 12;
          for (let k = 0; k < n; k++) this.bullet(e.x, e.y - 30, (k / n) * TAU, 110);
        });
        this.busy = 1.1;
        break;
      }
      case 'laser': {
        const n = a.count ?? 3;
        const base = Math.atan2(p.y - oy, p.x - ox);
        for (let i = 0; i < n; i++) {
          const ang = base + (i - (n - 1) / 2) * (TAU / (n * 2.2));
          const s = w.scene.add.sprite(ox, oy, 'fx_laser_warn').setOrigin(0, 0.5).setRotation(ang).setDepth(DEPTH.overhead - 2).setBlendMode(Phaser.BlendModes.ADD);
          s.play('fx_laser_warn:play');
          s.scaleX = 900 / 16;
          this.lasers.push({ x: ox, y: oy, a: ang, warn: 0.9, life: a.duration ?? 1.6, sprite: s, tick: 0 });
        }
        AudioBus.play('telegraph', { volume: 0.6 });
        this.busy = 0.9 + (a.duration ?? 1.6);
        break;
      }
      case 'ringFire': {
        const r = a.radius ?? 150;
        const n = 10;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * TAU;
          w.zones.telegraphFire(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r * 0.8, 34, 1.1, this.def.bullet * 0.8 * w.enemies.dmgMul);
        }
        this.busy = 1.4;
        break;
      }
    }
  }

  private updateSpiral(dt: number): void {
    const s = this.spiral;
    if (!s) return;
    const e = this.body;
    s.t -= dt;
    s.a += s.spin * dt;
    s.acc += dt;
    while (s.acc >= 0.13) {
      s.acc -= 0.13;
      for (let k = 0; k < s.arms; k++) this.bullet(e.x, e.y - 30, s.a + (k / s.arms) * TAU, s.speed);
    }
    if (s.t <= 0) this.spiral = null;
  }

  private updateLasers(dt: number): void {
    const w = this.w;
    const p = w.player;
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      if (l.warn > 0) {
        l.warn -= dt;
        if (l.warn <= 0) {
          l.sprite.setTexture('fx_laser').play('fx_laser:play');
          l.sprite.scaleX = 900 / 16;
          l.sprite.scaleY = 1;
          AudioBus.play('sk_lightning', { rate: 0.6, volume: 0.6 });
          w.juice.shake(4, 200);
        }
        continue;
      }
      l.life -= dt;
      l.tick -= dt;
      const ex = Math.cos(l.a), ey = Math.sin(l.a);
      for (let k = 0; k < 6; k++) w.lights.flash(l.x + ex * k * 120, l.y + ey * k * 120, 70, 0xff4a2a, 0.6);
      const tx = p.x - l.x, ty = p.y - 8 - l.y;
      const along = tx * ex + ty * ey;
      if (along > 0 && Math.abs(tx * ey - ty * ex) < 14 + p.r && l.tick <= 0) {
        l.tick = 0.3;
        p.hurt(this.def.bullet * 1.3 * w.enemies.dmgMul, p.x - ex * 10, p.y - ey * 10);
      }
      if (l.life <= 0) {
        l.sprite.destroy();
        this.lasers.splice(i, 1);
      }
    }
  }
}
