import Phaser from 'phaser';
import { DEPTH } from '../config';
import { skillDef } from '../data/skills';
import type { SkillLevel } from '../data/types';
import { Run } from './run';
import { Input } from '../core/input';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Platform } from '../core/platform';
import { fxRng } from '../core/rng';
import type { World } from './world';
import type { Enemy } from './enemies';

interface Proj {
  sheet: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  pierce: number;
  life: number;
  maxLife: number;
  homing: number;
  grow: number;
  source: string;
  hits: Set<number>;
  alive: boolean;
  rotate: boolean;
  scale: number;
  sprite: Phaser.GameObjects.Sprite;
  light: number;
}

const TAU = Math.PI * 2;

/** Armas do jogador, Badalada, ultimates e ganchos de relíquias. */
export class Skills {
  private w: World;
  private timers: Record<string, number> = {};
  private projs: Proj[] = [];
  private projPool: Proj[] = [];
  private scythes: Phaser.GameObjects.Image[] = [];
  private scytheAngle = 0;
  private incense: Phaser.GameObjects.Sprite[] = [];
  private incenseT = 0;
  private relicCds = new Map<string, number>();
  private ultRing: Phaser.GameObjects.Sprite[] = [];
  private ultRingT = 0;
  private tempDmgT = 0;
  bellT = 0;
  penitentBonus = 1;

  constructor(w: World) {
    this.w = w;
    this.bellT = Run.stats.bellPeriod * 0.5;
  }

  /** Progresso da Badalada (0..1) para o HUD. */
  get bellProgress(): number {
    return 1 - Math.max(0, this.bellT) / Run.stats.bellPeriod;
  }

  cooldownFrac(id: string): number {
    const lv = this.level(id);
    if (!lv || lv.cooldown <= 0) return 1;
    return 1 - Math.max(0, this.timers[id] ?? 0) / (lv.cooldown * Run.stats.cd);
  }

  relicCd(id: string, seconds: number): boolean {
    const now = this.w.time;
    if ((this.relicCds.get(id) ?? -99) > now) return false;
    this.relicCds.set(id, now + seconds);
    return true;
  }

  private level(id: string): SkillLevel | null {
    const lv = Run.skill(id);
    if (!lv) return null;
    return skillDef(id).levels[Math.min(4, lv - 1)];
  }

  update(dt: number): void {
    const w = this.w;
    const p = w.player;
    this.updateProjs(dt);
    this.updateUltRing(dt);
    if (w.peaceful || p.dead) {
      this.hideScythes();
      return;
    }

    // Penitente: bônus por inimigos próximos
    if (Run.data.classId === 'penitente') {
      let n = 0;
      w.enemies.query(p.x, p.y, 120, () => n++);
      this.penitentBonus = 1 + Math.min(0.3, n * 0.02);
    } else this.penitentBonus = 1;

    if (this.tempDmgT > 0) {
      this.tempDmgT -= dt;
      if (this.tempDmgT <= 0) Run.tempDmg = 0;
    }

    // Badalada
    this.bellT -= dt;
    if (this.bellT <= 0) {
      this.bellT = Run.stats.bellPeriod;
      this.badalada(p.x, p.y, 1, 1);
    }

    // Ultimate
    if (Input.ult) {
      Input.ult = false;
      if (Run.data.ult >= 100) this.ultimate();
      else AudioBus.play('ui_error', { volume: 0.4 });
    }

    for (const s of Run.data.skills) {
      const L = this.level(s.id);
      if (!L) continue;
      if (s.id === 'scythe') {
        this.updateScythes(dt, L);
        continue;
      }
      if (s.id === 'incense') {
        this.updateIncense(dt, L);
        continue;
      }
      this.timers[s.id] = (this.timers[s.id] ?? fxRng.range(0.2, 0.8)) - dt;
      if (this.timers[s.id] <= 0) {
        const fired = this.fire(s.id, L);
        this.timers[s.id] = fired ? L.cooldown * Run.stats.cd : 0.25;
      }
    }
    if (!Run.skill('scythe')) this.hideScythes();
  }

  private amount(L: SkillLevel): number {
    return L.count + Run.stats.amount;
  }

  private aim(range: number): { a: number; t: Enemy | null } {
    const p = this.w.player;
    const t = this.w.enemies.nearest(p.x, p.y, range);
    if (t) return { a: Math.atan2(t.y - p.y, t.x - p.x), t };
    return { a: Math.atan2(p.faceY, p.faceX), t: null };
  }

  private fire(id: string, L: SkillLevel): boolean {
    const w = this.w;
    const p = w.player;
    const area = Run.stats.area;
    const dur = Run.stats.duration;
    switch (id) {
      case 'lance': {
        const { a, t } = this.aim(380);
        if (!t) return false;
        const n = this.amount(L);
        for (let i = 0; i < n; i++) {
          const ang = a + (i - (n - 1) / 2) * 0.16;
          this.shoot('pr_lance', p.x, p.y - 10, ang, L.speed, L.damage, L.pierce, 1.6, 'lance', { r: 8 * L.area * area, rotate: true, scale: L.area * area, light: 0x6ef3e6 });
        }
        if (Run.evolved('lance')) {
          for (let i = 0; i < 8; i++) this.shoot('pr_lance', p.x, p.y - 10, (i / 8) * TAU + 0.2, L.speed, L.damage * 0.7, L.pierce, 1.2, 'lance', { r: 8, rotate: true, light: 0x6ef3e6 });
        }
        AudioBus.play('sk_lance', { volume: 0.45 });
        return true;
      }
      case 'note': {
        const { a } = this.aim(320);
        const n = this.amount(L);
        for (let i = 0; i < n; i++) {
          const ang = a + (i - (n - 1) / 2) * 0.5;
          this.shoot('fx_note', p.x, p.y - 10, ang, L.speed, L.damage, 99, L.duration * dur, 'note', { r: 12 * L.area * area, grow: 0.6, scale: 1.2 * L.area * area, light: 0xe8c15a, anim: 'pulse' });
        }
        AudioBus.play('sk_note', { volume: 0.4 });
        p.cast();
        return true;
      }
      case 'skulls': {
        const n = this.amount(L);
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * TAU + fxRng.range(-0.3, 0.3);
          this.shoot('pr_skull', p.x, p.y - 10, ang, L.speed, L.damage, L.pierce, L.duration * dur, 'skulls', { r: 9 * L.area, homing: 5, scale: 1.4 * L.area, light: 0xc48bff });
        }
        AudioBus.play('sk_skulls', { volume: 0.4 });
        return true;
      }
      case 'shovel': {
        const { a } = this.aim(140);
        this.slash(a, L);
        if (this.amount(L) > 1) w.zones.later(0.14, () => this.slash(a + Math.PI, L));
        return true;
      }
      case 'chain': {
        const { a } = this.aim(260);
        const n = this.amount(L);
        for (let i = 0; i < n; i++) this.chain(a + (i - (n - 1) / 2) * 0.4, L);
        AudioBus.play('sk_chain', { volume: 0.5 });
        return true;
      }
      case 'spikes': {
        const n = this.amount(L);
        let any = false;
        for (let i = 0; i < n; i++) {
          const t = w.enemies.randomNear(p.x, p.y, 240);
          if (!t) break;
          any = true;
          const x = t.x, y = t.y;
          const r = 26 * L.area * area;
          w.fx.play('fx_spikes', x, y, { scale: (r * 2) / 32, depth: DEPTH.entityBase + y - 2 });
          w.zones.later(0.12, () => {
            w.enemies.query(x, y, r, (e) => w.enemies.hit(e, L.damage, { source: 'spikes', kb: 30, kbx: e.x - x, kby: e.y - y - 1 }));
            w.room.damageProps(x, y, r);
          });
          if (Run.evolved('spikes')) w.zones.add('spikes', x, y, r, L.duration * dur * 2, L.damage * 0.5, { source: 'spikes' });
        }
        if (any) AudioBus.play('sk_spikes', { volume: 0.45 });
        return any;
      }
      case 'coldflame': {
        const n = this.amount(L);
        for (let i = 0; i < n; i++) {
          const t = i === 0 ? w.enemies.nearest(p.x, p.y, 200) : w.enemies.randomNear(p.x, p.y, 220);
          const x = t ? t.x : p.x + fxRng.range(-50, 50), y = t ? t.y : p.y + fxRng.range(-40, 40);
          w.zones.add('coldflame', x, y, 36 * L.area * area, L.duration * dur, L.damage, { slow: 0.45, source: 'coldflame' });
        }
        AudioBus.play('sk_coldflame', { volume: 0.45 });
        return true;
      }
      case 'legion': {
        const n = this.amount(L);
        const permanent = Run.evolved('legion');
        const tag = permanent ? 'exercito' : 'legion';
        const cap = permanent ? 6 : n * 2;
        let made = 0;
        for (let i = 0; i < n && w.allies.count(tag) < cap; i++) {
          const a = (i / n) * TAU;
          w.allies.spawn(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 24, L.damage, permanent ? 9999 : L.duration * dur, tag);
          made++;
        }
        if (made) {
          AudioBus.play('sk_legion', { volume: 0.5 });
          p.cast();
        }
        return true;
      }
      case 'wax': {
        const n = this.amount(L);
        for (let i = 0; i < n; i++) {
          const t = w.enemies.randomNear(p.x, p.y, 300);
          const x = t ? t.x + fxRng.range(-10, 10) : p.x + fxRng.range(-120, 120);
          const y = t ? t.y + fxRng.range(-10, 10) : p.y + fxRng.range(-90, 90);
          this.waxDrop(x, y, L, i * 0.12);
        }
        AudioBus.play('sk_wax', { volume: 0.4 });
        return true;
      }
      case 'lightning': {
        const n = this.amount(L) + (Run.evolved('lightning') ? 4 : 0);
        return this.lightning(p.x, p.y - 10, n, L.damage, 260 * L.area);
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ projéteis do jogador
  private shoot(
    sheet: string, x: number, y: number, a: number, speed: number, dmg: number, pierce: number, life: number, source: string,
    o: { r?: number; homing?: number; rotate?: boolean; scale?: number; grow?: number; light?: number; anim?: string } = {},
  ): void {
    const pr = this.projPool.pop() ?? ({ sprite: this.w.scene.add.sprite(0, 0, sheet), hits: new Set<number>() } as Proj);
    pr.sheet = sheet;
    pr.x = x;
    pr.y = y;
    pr.vx = Math.cos(a) * speed;
    pr.vy = Math.sin(a) * speed;
    pr.r = o.r ?? 8;
    pr.dmg = dmg;
    pr.pierce = pierce;
    pr.life = pr.maxLife = life;
    pr.homing = o.homing ?? 0;
    pr.grow = o.grow ?? 0;
    pr.rotate = !!o.rotate;
    pr.scale = o.scale ?? 1;
    pr.source = source;
    pr.light = o.light ?? 0;
    pr.hits.clear();
    pr.alive = true;
    pr.sprite.setTexture(sheet).setVisible(true).setAlpha(1).setScale(pr.scale).setRotation(pr.rotate ? a : 0).setBlendMode(Phaser.BlendModes.ADD);
    pr.sprite.play({ key: `${sheet}:${o.anim ?? 'fly'}`, repeat: -1 });
    this.projs.push(pr);
  }

  private updateProjs(dt: number): void {
    const w = this.w;
    let lights = 0;
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      pr.life -= dt;
      if (pr.homing > 0) {
        const t = w.enemies.nearest(pr.x, pr.y, 260, pr.hits);
        if (t) {
          const want = Math.atan2(t.y - pr.y, t.x - pr.x);
          const cur = Math.atan2(pr.vy, pr.vx);
          let d = want - cur;
          while (d > Math.PI) d -= TAU;
          while (d < -Math.PI) d += TAU;
          const na = cur + Math.max(-pr.homing * dt, Math.min(pr.homing * dt, d));
          const sp = Math.hypot(pr.vx, pr.vy);
          pr.vx = Math.cos(na) * sp;
          pr.vy = Math.sin(na) * sp;
        }
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      const k = 1 - pr.life / pr.maxLife;
      const r = pr.r * (1 + pr.grow * k);
      let dead = pr.life <= 0 || (pr.sheet !== 'fx_note' && w.grid.wall(pr.x, pr.y));
      if (!dead) {
        w.enemies.query(pr.x, pr.y, r, (e) => {
          if (pr.pierce < 0 || pr.hits.has(e.id)) return;
          pr.hits.add(e.id);
          w.enemies.hit(e, pr.dmg, { source: pr.source, kbx: pr.vx, kby: pr.vy, kb: 50, fx: 'fx_hit_spectral' });
          pr.pierce--;
        });
        if (pr.pierce < 0) dead = true;
        if (pr.source === 'lance') w.room.damageProps(pr.x, pr.y, 8);
      }
      if (dead) {
        pr.alive = false;
        pr.sprite.anims.stop();
        pr.sprite.setVisible(false);
        this.projPool.push(pr);
        this.projs.splice(i, 1);
        continue;
      }
      pr.sprite.setPosition(pr.x, pr.y).setDepth(DEPTH.entityBase + pr.y + 30);
      if (pr.grow) pr.sprite.setScale(pr.scale * (1 + pr.grow * k)).setAlpha(Math.min(1, pr.life * 3));
      if (pr.rotate || pr.homing) pr.sprite.setRotation(pr.rotate ? Math.atan2(pr.vy, pr.vx) : 0);
      if (pr.light && lights++ < 10) w.lights.flash(pr.x, pr.y, 48, pr.light, 0.55);
    }
  }

  // ------------------------------------------------------------------ armas específicas
  private slash(a: number, L: SkillLevel): void {
    const w = this.w;
    const p = w.player;
    const R = 64 * L.area * Run.stats.area;
    w.fx.play(Run.data.classId === 'coveiro' ? 'fx_slash_violet' : 'fx_slash', p.x + Math.cos(a) * 10, p.y - 10 + Math.sin(a) * 10, {
      rotation: a, scale: (R * 2) / 64, add: true, depth: DEPTH.entityBase + p.y + 30,
    });
    AudioBus.play('sk_shovel', { volume: 0.55 });
    p.swing(Math.cos(a));
    w.enemies.query(p.x, p.y, R, (e) => {
      let d = Math.atan2(e.y - p.y, e.x - p.x) - a;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      if (Math.abs(d) < 1.45) w.enemies.hit(e, L.damage, { source: 'shovel', kbx: e.x - p.x, kby: e.y - p.y, kb: 150, fx: 'fx_hit_white' });
    });
    w.room.damageProps(p.x + Math.cos(a) * R * 0.6, p.y + Math.sin(a) * R * 0.6, R * 0.6);
  }

  private chain(a: number, L: SkillLevel): void {
    const w = this.w;
    const p = w.player;
    const len = 230 * L.area * Run.stats.area;
    const sx = p.x, sy = p.y - 8;
    const tex = w.scene.textures.getFrame('pr_chain');
    const ts = w.scene.add.tileSprite(sx, sy, len, tex.height, 'pr_chain').setOrigin(0, 0.5).setRotation(a).setDepth(DEPTH.entityBase + p.y + 25);
    ts.scaleX = 0.05;
    w.scene.tweens.add({ targets: ts, scaleX: 1, duration: 90, ease: 'Quad.easeOut' });
    w.scene.tweens.add({ targets: ts, alpha: 0, delay: 260, duration: 220, onComplete: () => ts.destroy() });
    const ex = Math.cos(a), ey = Math.sin(a);
    w.enemies.query(sx + ex * len * 0.5, sy + ey * len * 0.5, len * 0.5 + 10, (e) => {
      const tx = e.x - sx, ty = e.y - sy;
      const along = tx * ex + ty * ey;
      if (along < 0 || along > len) return;
      const perp = Math.abs(tx * ey - ty * ex);
      if (perp < 12 + e.r) w.enemies.hit(e, L.damage, { source: 'chain', root: L.duration * Run.stats.duration, kbx: ex, kby: ey, kb: 10, fx: 'fx_hit_white' });
    });
    w.fx.play('fx_hit_white', sx + ex * len, sy + ey * len, { scale: 1.5 });
    p.cast();
  }

  private waxDrop(x: number, y: number, L: SkillLevel, delay: number): void {
    const w = this.w;
    const r = 38 * L.area * Run.stats.area;
    const t = L.duration;
    w.zones.later(delay, () => {
      w.zones.telegraph(x, y, r, t, undefined, 0xffb070);
      const drop = w.scene.add.image(x, y - 160, 'pr_wax').setDepth(DEPTH.overhead).setScale(1.5);
      w.scene.tweens.add({
        targets: drop, y, duration: t * 1000, ease: 'Quad.easeIn',
        onComplete: () => {
          drop.destroy();
          this.explode(x, y, r, L.damage, 'fx_explosion', 'wax');
        },
      });
    });
  }

  lightning(x: number, y: number, n: number, dmg: number, range: number): boolean {
    const w = this.w;
    const hit = new Set<number>();
    let cx = x, cy = y;
    let first = true;
    for (let i = 0; i < n; i++) {
      const t = w.enemies.nearest(cx, cy, first ? range : 150, hit);
      if (!t) break;
      hit.add(t.id);
      this.bolt(cx, cy, t.x, t.y - 10);
      w.enemies.hit(t, dmg, { source: 'lightning', fx: 'fx_hit_white', kb: 20, kbx: t.x - cx, kby: t.y - cy });
      cx = t.x;
      cy = t.y - 10;
      first = false;
    }
    if (hit.size) AudioBus.play('sk_lightning', { volume: 0.45 });
    return hit.size > 0;
  }

  private bolt(ax: number, ay: number, bx: number, by: number): void {
    const w = this.w;
    const len = Math.hypot(bx - ax, by - ay);
    const a = Math.atan2(by - ay, bx - ax);
    w.fx.play('fx_lightning', (ax + bx) / 2, (ay + by) / 2, {
      rotation: a - Math.PI / 2, add: true, depth: DEPTH.overhead - 1, tint: 0xd8f4ff,
    })?.setScale(1, len / 32);
    w.lights.flash(bx, by, 80, 0xbfe8ff, 0.9);
  }

  explode(x: number, y: number, r: number, dmg: number, fx: string, source: string): void {
    const w = this.w;
    w.fx.play(fx, x, y - 6, { scale: Math.min(2.2, (r * 2) / 34), add: true });
    w.lights.flash(x, y, r * 3, 0xff8a3a, 1);
    w.juice.shake(3, 90);
    AudioBus.play('explosion', { volume: 0.45 });
    w.enemies.query(x, y, r, (e) => w.enemies.hit(e, dmg, { source, kbx: e.x - x, kby: e.y - y + 0.1, kb: 120, burn: source === 'penta_laranja' ? 3 : 0 }));
    w.room.damageProps(x, y, r);
  }

  /** Explosão de elite "explosivo": aviso e dano ao jogador. */
  enemyExplosion(x: number, y: number, r: number, dmg: number): void {
    const w = this.w;
    w.zones.telegraph(x, y, r, 0.6, () => {
      w.fx.play('fx_explosion_red', x, y - 6, { scale: (r * 2) / 34, add: true });
      w.lights.flash(x, y, r * 3, 0xff4a2a, 1);
      AudioBus.play('explosion', { volume: 0.6 });
      w.juice.shake(5, 140);
      const p = w.player;
      if (Math.hypot(p.x - x, p.y - y) < r + p.r) p.hurt(dmg, x, y);
    });
  }

  // ------------------------------------------------------------------ armas persistentes
  private updateScythes(dt: number, L: SkillLevel): void {
    const w = this.w;
    const p = w.player;
    const evo = Run.evolved('scythe');
    const n = evo ? 6 : this.amount(L);
    const R = (evo ? 92 : 58) * L.area * Run.stats.area;
    const sc = (evo ? 1.6 : 1) * L.area;
    while (this.scythes.length < n) this.scythes.push(w.scene.add.image(p.x, p.y, 'pr_scythe').setBlendMode(Phaser.BlendModes.ADD));
    this.scytheAngle += L.speed * dt * (1 / Math.max(0.6, Run.stats.cd));
    for (let i = 0; i < this.scythes.length; i++) {
      const s = this.scythes[i];
      if (i >= n) {
        s.setVisible(false);
        continue;
      }
      const a = this.scytheAngle + (i / n) * TAU;
      const x = p.x + Math.cos(a) * R, y = p.y - 8 + Math.sin(a) * R * 0.8;
      s.setVisible(true).setPosition(x, y).setScale(sc).setRotation(this.scytheAngle * 3).setDepth(DEPTH.entityBase + y + 10);
      w.enemies.query(x, y, 14 * sc, (e) => {
        const last = e.lastHitBy.get('scythe') ?? -9;
        if (w.time - last < 0.45) return;
        e.lastHitBy.set('scythe', w.time);
        w.enemies.hit(e, L.damage, { source: 'scythe', kbx: e.x - p.x, kby: e.y - p.y, kb: 70, fx: 'fx_hit_spectral' });
      });
    }
    if (Math.floor(this.scytheAngle / Math.PI) !== Math.floor((this.scytheAngle - L.speed * dt) / Math.PI)) AudioBus.play('sk_scythe', { volume: 0.15 });
  }

  private hideScythes(): void {
    for (const s of this.scythes) s.setVisible(false);
    for (const s of this.incense) s.setVisible(false);
  }

  private updateIncense(dt: number, L: SkillLevel): void {
    const w = this.w;
    const p = w.player;
    const R = 58 * L.area * Run.stats.area;
    while (this.incense.length < 7) {
      const s = w.scene.add.sprite(p.x, p.y, 'fx_incense').setAlpha(0.7);
      s.play({ key: 'fx_incense:puff', repeat: -1, startFrame: this.incense.length % 3 });
      this.incense.push(s);
    }
    for (let i = 0; i < this.incense.length; i++) {
      const a = w.time * 0.7 + (i / this.incense.length) * TAU;
      const x = p.x + Math.cos(a) * R * 0.7, y = p.y - 4 + Math.sin(a) * R * 0.55;
      this.incense[i].setVisible(true).setPosition(x, y).setScale(R / 34).setDepth(DEPTH.entityBase + y + 5);
    }
    this.incenseT -= dt;
    if (this.incenseT <= 0) {
      this.incenseT = L.cooldown * Run.stats.cd;
      w.enemies.query(p.x, p.y, R, (e) => w.enemies.hit(e, L.damage, { source: 'incense', noCrit: true, kb: 0, confuse: fxRng.chance(0.25) ? 1.2 : 0 }));
      AudioBus.play('sk_incense', { volume: 0.1, cooldown: 1200 });
    }
  }

  // ------------------------------------------------------------------ Badalada
  badalada(x: number, y: number, dmgMul: number, radiusMul: number, echo = false): void {
    const w = this.w;
    const st = Run.stats;
    const R = st.bellRadius * radiusMul;
    const dmg = st.bellDamage * (1 + (Run.data.level - 1) * 0.08) * dmgMul;
    w.fx.play(echo ? 'fx_badalada' : Run.hasRelic('cruz_rubra') ? 'fx_badalada_red' : 'fx_badalada', x, y - 8, {
      scale: (R * 2) / 128, add: true, depth: DEPTH.zone + 1, alpha: echo ? 0.6 : 1,
    });
    w.lights.flash(x, y, R * 1.6, 0xffe0a0, echo ? 0.5 : 1);
    AudioBus.play(echo ? 'badalada_hi' : 'badalada', { volume: echo ? 0.4 : 0.8 });
    w.juice.shake(echo ? 1.5 : 3, 110);
    Platform.haptic('light');
    const cursed = Run.hasRelic('olho_magenta');
    w.enemies.query(x, y, R, (e) => {
      if (Run.hasRelic('cruz_rubra') && e.burn > 0 && !echo) this.explode(e.x, e.y, 40, 18, 'fx_explosion', 'cruz_rubra');
      w.enemies.hit(e, dmg, { source: 'badalada', kbx: e.x - x, kby: e.y - y + 0.01, kb: 170, slow: Run.hasRelic('cruz_azul') ? 0.5 : 0, slowT: 2 });
      if (cursed) {
        e.curse = 4;
        w.fx.play('fx_curse', e.x, e.y - e.r - 10, { cosmetic: true, add: true });
      }
    });
    w.room.damageProps(x, y, R * 0.6);
    if (!echo) w.bullets.clearNear(x, y, R * 0.5);
    if (echo) return;
    Events.emit('badalada', { x, y, radius: R, power: dmg });
    // ecos
    const echoes = Run.passive('eco');
    for (let i = 1; i <= echoes; i++) w.zones.later(0.35 * i, () => this.badalada(w.player.x, w.player.y, st.echo / echoes, 0.85, true));
    // relíquias e classes
    if (Run.hasRelic('anel_ciano')) w.player.dashCharges = Run.stats.dashCharges;
    if (Run.hasRelic('anel_rubro')) {
      Run.tempDmg = 0.6;
      this.tempDmgT = 2;
    }
    if (Run.data.classId === 'coveiro' && w.allies.count('coveiro') < 6) w.allies.spawn(x + fxRng.range(-30, 30), y + fxRng.range(-20, 20), 10 + Run.data.level, 18, 'coveiro');
    if (Run.evolved('legion') && w.allies.count('exercito') < 10) w.allies.spawn(x, y + 20, (this.level('legion')?.damage ?? 15), 9999, 'exercito');
    if (Run.evolved('note')) {
      const L = this.level('note')!;
      for (let i = 0; i < 8; i++) this.shoot('fx_note', x, y - 10, (i / 8) * TAU, L.speed, L.damage, 99, L.duration, 'note', { r: 12, grow: 0.6, scale: 1.2, light: 0xe8c15a, anim: 'pulse' });
    }
    if (Run.evolved('lightning')) {
      for (let i = 0; i < 8; i++) {
        const t = w.enemies.randomNear(x, y, 300);
        if (!t) break;
        this.bolt(t.x, t.y - 160, t.x, t.y - 8);
        w.enemies.hit(t, (this.level('lightning')?.damage ?? 20) * 1.2, { source: 'lightning', fx: 'fx_hit_white' });
      }
    }
  }

  // ------------------------------------------------------------------ Ultimates
  private ultimate(): void {
    const w = this.w;
    const p = w.player;
    Run.data.ult = 0;
    AudioBus.play('ult');
    w.juice.flash(0xfff0c0, 160);
    w.juice.shake(6, 250);
    Platform.haptic('heavy');
    p.cast();
    p.invuln = Math.max(p.invuln, 0.8);
    switch (Run.data.classId) {
      case 'sineira':
        for (let i = 0; i < 3; i++) w.zones.later(i * 0.45, () => this.badalada(w.player.x, w.player.y, 2.5, 2, false));
        break;
      case 'coveiro':
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          w.allies.spawn(p.x + Math.cos(a) * 50, p.y + Math.sin(a) * 40, 20 + Run.data.level * 1.5, 20, 'ult');
        }
        break;
      case 'penitente':
        this.ultRingT = 6;
        while (this.ultRing.length < 8) this.ultRing.push(w.scene.add.sprite(p.x, p.y, 'pr_fireball').setBlendMode(Phaser.BlendModes.ADD));
        for (const s of this.ultRing) s.setVisible(true).play({ key: 'pr_fireball:fly', repeat: -1 });
        break;
    }
  }

  private updateUltRing(dt: number): void {
    if (this.ultRingT <= 0) return;
    const w = this.w;
    const p = w.player;
    this.ultRingT -= dt;
    const R = 84 * Run.stats.area;
    for (let i = 0; i < this.ultRing.length; i++) {
      const a = w.time * 4 + (i / this.ultRing.length) * TAU;
      const x = p.x + Math.cos(a) * R, y = p.y - 8 + Math.sin(a) * R * 0.85;
      const s = this.ultRing[i];
      s.setPosition(x, y).setRotation(a + Math.PI / 2).setScale(1.4).setDepth(DEPTH.entityBase + y + 10);
      w.lights.flash(x, y, 50, 0xff7a2a, 0.7);
      w.enemies.query(x, y, 18, (e) => {
        const last = e.lastHitBy.get('ult') ?? -9;
        if (w.time - last < 0.3) return;
        e.lastHitBy.set('ult', w.time);
        w.enemies.hit(e, 22 + Run.data.level * 1.5, { source: 'ult', burn: 3, kbx: e.x - p.x, kby: e.y - p.y, kb: 90, fx: 'fx_hit_fire' });
      });
    }
    if (this.ultRingT <= 0) for (const s of this.ultRing) s.setVisible(false).anims.stop();
  }
}
