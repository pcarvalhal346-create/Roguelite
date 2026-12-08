import Phaser from 'phaser';
import { DEPTH } from '../config';
import type { EnemyDef, Affix } from '../data/types';
import { enemyDef, AFFIXES } from '../data/enemies';
import { floorDef } from '../data/floors';
import { Run } from './run';
import { SpatialHash } from './grid';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { fxRng } from '../core/rng';
import { t } from '../core/i18n';
import type { World } from './world';
import type { Light } from './fx';

export interface HitOpts {
  source: string;
  kbx?: number;
  kby?: number;
  kb?: number;
  noCrit?: boolean;
  burn?: number;
  slow?: number;
  slowT?: number;
  root?: number;
  confuse?: number;
  fx?: string;
  /** dano já final (sem multiplicadores do jogador) */
  raw?: boolean;
}

export class Enemy {
  id = 0;
  def!: EnemyDef;
  x = 0;
  y = 0;
  r = 10;
  hp = 1;
  maxHp = 1;
  speed = 50;
  damage = 5;
  alive = false;
  dying = false;
  elite = false;
  isBoss = false;
  affixes: Affix[] = [];
  kbx = 0;
  kby = 0;
  burn = 0;
  burnDps = 0;
  slow = 0;
  slowT = 0;
  root = 0;
  confuse = 0;
  curse = 0;
  flashT = 0;
  stateT = 0;
  state = 0;
  aux = 0;
  dirx = 0;
  diry = 0;
  awake = true;
  targetSoul = false;
  contactCd = 0;
  affixT = 0;
  sprite!: Phaser.GameObjects.Sprite;
  shadow!: Phaser.GameObjects.Image;
  outline: Phaser.GameObjects.Sprite | null = null;
  burnFx: Phaser.GameObjects.Sprite | null = null;
  light: Light | null = null;
  /** chamada ao receber dano (chefes) */
  onHit: ((dealt: number) => void) | null = null;
  lastHitBy = new Map<string, number>();
  get active(): boolean {
    return this.alive;
  }
}

/** Gerencia todos os inimigos: surgimento, IA, colisões, dano, morte e drops. */
export class EnemyManager {
  list: Enemy[] = [];
  private pool: Enemy[] = [];
  hash = new SpatialHash<Enemy>(48);
  private w: World;
  private nextId = 1;
  private seen = new Set<string>();
  hpMul = 1;
  dmgMul = 1;

  constructor(w: World) {
    this.w = w;
    const f = floorDef(Run.data.floor);
    this.hpMul = f.hpMul * (1 + Run.pen.hp);
    this.dmgMul = f.dmgMul * (1 + Run.pen.dmg);
  }

  get alive(): number {
    let n = 0;
    for (const e of this.list) if (e.alive && !e.isBoss) n++;
    return n;
  }

  spawn(id: string, x: number, y: number, o: { elite?: boolean; affixes?: Affix[]; hpMul?: number; boss?: boolean } = {}): Enemy {
    const def = enemyDef(id);
    const e = this.pool.pop() ?? new Enemy();
    const scene = this.w.scene;
    e.id = this.nextId++;
    e.def = def;
    e.x = x;
    e.y = y;
    e.elite = !!o.elite;
    e.isBoss = !!o.boss;
    e.affixes = o.affixes ?? [];
    e.r = def.radius * (e.elite ? 1.2 : 1);
    const ramp = 1 + Math.min(0.6, this.w.time / 150);
    e.maxHp = e.hp = Math.round(def.hp * this.hpMul * ramp * (o.hpMul ?? 1) * (e.elite ? 4.5 : 1));
    e.speed = def.speed * (e.affixes.includes('veloz') ? 1.5 : 1) * (1 + Run.pen.spawn * 0.3) * fxRng.range(0.92, 1.08);
    e.damage = def.damage * this.dmgMul * (e.elite ? 1.4 : 1);
    e.alive = true;
    e.dying = false;
    e.kbx = e.kby = e.burn = e.slow = e.slowT = e.root = e.confuse = e.curse = e.flashT = e.stateT = e.aux = e.affixT = 0;
    e.state = 0;
    e.awake = def.behavior !== 'ambush';
    e.targetSoul = fxRng.chance(0.35);
    e.contactCd = 0;
    e.onHit = null;
    e.lastHitBy.clear();
    e.stateT = fxRng.range(0.5, 2.5);
    if (!e.sprite) {
      e.sprite = scene.add.sprite(x, y, def.sprite);
      e.shadow = scene.add.image(x, y, 'shadow');
    }
    e.sprite.setTexture(def.sprite).setVisible(true).setActive(true).setAlpha(1).setScale(e.elite ? 1.25 : 1).clearTint();
    e.sprite.setOrigin(0.5, def.behavior === 'sine' ? 0.6 : 0.82);
    e.sprite.play(`${def.sprite}:${e.awake ? 'walk' : 'idle'}`);
    if (!e.awake) {
      e.sprite.anims.pause();
      e.sprite.setTint(0x9a9aa8);
    }
    e.shadow.setVisible(true).setAlpha(0.6).setScale(def.radius / 10 * (e.elite ? 1.25 : 1), 1);
    if (e.elite) {
      const color = AFFIXES.find((a) => a.id === e.affixes[0])?.color ?? 0xffffff;
      if (!e.outline) e.outline = scene.add.sprite(x, y, `${def.sprite}_ol`);
      e.outline.setTexture(`${def.sprite}_ol`).setVisible(true).setScale(1.25).setOrigin(e.sprite.originX, e.sprite.originY).setTint(color);
      e.light = this.w.lights.add({ x, y, radius: 90, color, intensity: 0.7, flicker: 0.15 });
    } else if (def.light && fxRng.chance(0.5)) {
      e.light = this.w.lights.add({ x, y, radius: 56, color: def.light, intensity: 0.5, flicker: 0.3 });
    }
    this.list.push(e);
    if (!this.seen.has(id)) {
      this.seen.add(id);
      Save.seeEnemy(id);
      const tip: Record<string, string> = { incensadora: 'notice.incense', gargula: 'notice.gargula', sacerdote: 'notice.sacerdote' };
      if (tip[id]) Events.emit('notice', { text: t(tip[id]) });
    }
    if (e.elite) {
      Events.emit('notice', { text: t('notice.elite', { name: t(`enemy.${id}`).toUpperCase(), affix: t(`affix.${e.affixes[0]}`).toUpperCase() }), color: 0xffb347 });
    }
    return e;
  }

  private release(e: Enemy): void {
    e.alive = false;
    e.sprite.setVisible(false).setActive(false);
    e.sprite.anims.stop();
    e.sprite.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
    e.shadow.setVisible(false);
    e.outline?.setVisible(false);
    if (e.burnFx) {
      this.w.fx.release(e.burnFx);
      e.burnFx = null;
    }
    if (e.light) {
      this.w.lights.remove(e.light);
      e.light = null;
    }
    this.pool.push(e);
  }

  /** Consulta inimigos vivos dentro do círculo. */
  query(x: number, y: number, r: number, fn: (e: Enemy) => void): void {
    this.hash.query(x, y, r + 30, (e) => {
      if (!e.alive || e.dying) return;
      const rr = r + e.r;
      if ((e.x - x) * (e.x - x) + (e.y - y) * (e.y - y) <= rr * rr) fn(e);
    });
  }

  nearest(x: number, y: number, maxR: number, skip?: Set<number>): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxR * maxR;
    for (const e of this.list) {
      if (!e.alive || e.dying || !e.awake || (skip && skip.has(e.id))) continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  randomNear(x: number, y: number, maxR: number): Enemy | null {
    const c: Enemy[] = [];
    this.query(x, y, maxR, (e) => {
      if (e.awake) c.push(e);
    });
    return c.length ? c[Math.floor(fxRng.next() * c.length)] : null;
  }

  /** Aplica dano do jogador. Retorna o dano causado. */
  hit(e: Enemy, base: number, o: HitOpts): number {
    if (!e.alive || e.dying) return 0;
    let amount = base;
    let crit = false;
    if (!o.raw) {
      amount *= Run.stats.dmg * (1 + Run.tempDmg) * this.w.skills.penitentBonus;
      if (!o.noCrit && fxRng.chance(Run.stats.crit)) {
        crit = true;
        amount *= Run.stats.critMul;
      }
    }
    if (e.affixes.includes('blindado')) amount *= 0.6;
    if (e.curse > 0) amount *= 1.25;
    if (!e.awake) {
      e.awake = true;
      e.sprite.clearTint();
      e.sprite.anims.resume();
    }
    amount = Math.max(1, amount);
    e.hp -= amount;
    Run.data.damage[o.source] = (Run.data.damage[o.source] ?? 0) + amount;
    e.flashT = 0.07;
    e.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    const kb = (o.kb ?? 60) / (e.def.mass * (e.isBoss ? 20 : 1) * (e.affixes.includes('blindado') ? 3 : 1));
    if (o.kbx !== undefined && o.kby !== undefined) {
      const n = Math.hypot(o.kbx, o.kby) || 1;
      e.kbx += (o.kbx / n) * kb * 3;
      e.kby += (o.kby / n) * kb * 3;
    }
    if (o.burn || (Run.hasRelic('camafeu_laranja') && fxRng.chance(0.12))) this.ignite(e, o.burn ?? 3);
    if (o.slow) {
      e.slow = Math.max(e.slow, o.slow);
      e.slowT = Math.max(e.slowT, o.slowT ?? 1.5);
    }
    if (o.root) e.root = Math.max(e.root, o.root);
    if (o.confuse) e.confuse = Math.max(e.confuse, o.confuse);
    this.w.nums.spawn(e.x, e.y - e.r - 10, amount, crit ? 'crit' : 'normal');
    if (o.fx) this.w.fx.play(o.fx, e.x + fxRng.range(-4, 4), e.y - e.r, { cosmetic: true, rotation: fxRng.range(0, 6.28) });
    const mat = e.def.material;
    AudioBus.play(crit ? 'crit' : mat === 'stone' ? 'hit_metal' : mat === 'bone' ? 'hit_bone' : 'hit_flesh', { volume: crit ? 0.6 : 0.35, cooldown: 30 });
    if (crit) this.w.juice.stop(25);
    Events.emit('hitDealt', { x: e.x, y: e.y, amount, crit });
    e.onHit?.(amount);
    if (e.hp <= 0) this.kill(e);
    return amount;
  }

  ignite(e: Enemy, seconds: number): void {
    e.burn = Math.max(e.burn, seconds);
    e.burnDps = Math.max(e.burnDps, 4 * Run.stats.dmg);
    if (!e.burnFx) {
      e.burnFx = this.w.fx.play('fx_burn', e.x, e.y - e.r, { anim: 'play', follow: e, add: true, cosmetic: false });
      if (e.burnFx) e.burnFx.anims.repeat = -1;
    }
  }

  kill(e: Enemy, silent = false): void {
    if (e.dying) return;
    e.dying = true;
    e.hp = 0;
    const d = Run.data;
    if (!silent && !e.isBoss) {
      d.kills++;
      Run.data.ult = Math.min(100, d.ult + (e.elite ? 8 : 0.7));
      const xp = e.def.xp * (e.elite ? 6 : 1);
      this.w.pickups.xp(e.x, e.y, xp);
      if (fxRng.chance(0.05 * (1 + Run.stats.luck * 3)) || e.elite) this.w.pickups.gold(e.x, e.y, e.elite ? 12 : fxRng.int(1, 3));
      if (e.elite && fxRng.chance(0.35)) this.w.pickups.heal(e.x + 10, e.y, 15);
      if (e.elite && Run.hasRelic('face_dourada')) {
        Run.data.potion = Math.min(Run.stats.potionMax, Run.data.potion + 1);
        Events.emit('potion', { charges: Run.data.potion });
      }
      if (Run.hasRelic('anel_verde') && fxRng.chance(0.08)) this.w.player.heal(2, false);
      if (e.affixes.includes('explosivo')) this.w.skills.enemyExplosion(e.x, e.y, 64, e.damage * 1.2);
      AudioBus.play(e.elite ? 'elite_die' : fxRng.chance(0.5) ? 'enemy_die' : 'enemy_die2', { volume: e.elite ? 0.8 : 0.3, cooldown: 40 });
      if (e.elite) this.w.juice.shake(4, 120);
      Events.emit('enemyKilled', { x: e.x, y: e.y, elite: e.elite, kind: e.def.id, boss: false });
    }
    if (e.burnFx) {
      this.w.fx.release(e.burnFx);
      e.burnFx = null;
    }
    e.sprite.clearTint();
    e.outline?.setVisible(false);
    e.shadow.setVisible(false);
    if (e.isBoss) return;
    e.sprite.play(`${e.def.sprite}:death`);
    e.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.release(e));
  }

  /** Mata todos (sala purificada) com a animação de cinza. */
  purge(): void {
    for (const e of this.list) if (e.alive && !e.dying && !e.isBoss) this.kill(e, true);
  }

  update(dt: number): void {
    const w = this.w;
    const p = w.player;
    this.hash.clear();
    for (const e of this.list) if (e.alive && !e.dying) this.hash.insert(e);
    const soul = w.room.soul;

    for (const e of this.list) {
      if (!e.alive) continue;
      if (e.dying) {
        e.sprite.setDepth(DEPTH.entityBase + e.y);
        continue;
      }
      // status
      if (e.flashT > 0) {
        e.flashT -= dt;
        if (e.flashT <= 0) {
          e.sprite.clearTint();
          if (!e.awake) e.sprite.setTint(0x9a9aa8);
          else if (e.slowT > 0) e.sprite.setTint(0x9fe8ff);
        }
      }
      if (e.burn > 0) {
        e.burn -= dt;
        e.aux += dt;
        if (e.aux >= 0.5) {
          e.aux = 0;
          this.hit(e, e.burnDps * 0.5, { source: 'burn', raw: true, noCrit: true });
          if (!e.alive || e.dying) continue;
        }
        if (e.burn <= 0 && e.burnFx) {
          w.fx.release(e.burnFx);
          e.burnFx = null;
        }
      }
      if (e.slowT > 0) {
        e.slowT -= dt;
        if (e.slowT <= 0) {
          e.slow = 0;
          if (e.flashT <= 0) e.sprite.clearTint();
        }
      }
      e.root = Math.max(0, e.root - dt);
      e.confuse = Math.max(0, e.confuse - dt);
      e.curse = Math.max(0, e.curse - dt);
      e.contactCd = Math.max(0, e.contactCd - dt);

      if (!e.isBoss) this.think(e, dt, soul && e.targetSoul && soul.alive ? soul : p);

      // empurrão
      e.x += e.kbx * dt;
      e.y += e.kby * dt;
      const damp = Math.pow(0.0015, dt);
      e.kbx *= damp;
      e.kby *= damp;

      // separação
      if (!e.isBoss) {
        let n = 0;
        this.hash.query(e.x, e.y, e.r * 2, (o) => {
          if (o === e || n > 5 || o.isBoss) return;
          const dx = e.x - o.x, dy = e.y - o.y;
          const rr = e.r + o.r;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.01 && d2 < rr * rr) {
            const d = Math.sqrt(d2);
            const push = ((rr - d) / d) * 0.5 * Math.min(1, o.def.mass / e.def.mass);
            e.x += dx * push;
            e.y += dy * push;
            n++;
          }
        });
        if (e.def.behavior !== 'sine') w.grid.resolve(e, e.r * 0.8);
        else {
          e.x = Math.max(40, Math.min(w.grid.w * 32 - 40, e.x));
          e.y = Math.max(72, Math.min(w.grid.h * 32 - 40, e.y));
        }
      }

      // contato com o jogador
      if (!p.dead && e.awake && e.contactCd <= 0) {
        const rr = e.r + p.r;
        if ((e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y) < rr * rr) {
          e.contactCd = 0.5;
          if (p.invuln <= 0) {
            p.hurt(e.damage, e.x, e.y);
            if (e.affixes.includes('vampirico')) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.15);
          }
        }
      }

      // visual
      const s = e.sprite;
      s.setPosition(Math.round(e.x), Math.round(e.y));
      s.setDepth(DEPTH.entityBase + e.y);
      if (e.dirx !== 0) s.setFlipX(e.dirx < 0);
      e.shadow.setPosition(e.x, e.y + 1);
      if (e.outline) {
        e.outline.setPosition(s.x, s.y).setDepth(s.depth - 0.5).setFlipX(s.flipX).setFrame(s.frame.name);
      }
      if (e.light) {
        e.light.x = e.x;
        e.light.y = e.y - 8;
      }
    }
    // remove mortos da lista
    if (this.list.length > 64) this.list = this.list.filter((e) => e.alive);
  }

  private moveToward(e: Enemy, tx: number, ty: number, speed: number, dt: number): void {
    let dx = tx - e.x, dy = ty - e.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    if (e.confuse > 0) {
      const a = Math.sin(this.w.time * 3 + e.id) * 3;
      dx = Math.cos(a);
      dy = Math.sin(a);
    }
    e.dirx = dx;
    e.diry = dy;
    const k = e.root > 0 ? 0 : speed * (1 - e.slow);
    e.x += dx * k * dt;
    e.y += dy * k * dt;
  }

  private anim(e: Enemy, name: string): void {
    const key = `${e.def.sprite}:${name}`;
    if (e.sprite.anims.currentAnim?.key !== key) e.sprite.play(key);
  }

  private think(e: Enemy, dt: number, target: { x: number; y: number }): void {
    const w = this.w;
    const d = Math.hypot(target.x - e.x, target.y - e.y);
    e.stateT -= dt;
    e.affixT += dt;
    if (e.affixes.includes('flamejante') && e.affixT > 0.7) {
      e.affixT = 0;
      w.zones.add('firezone', e.x, e.y, 18, 2.2, e.damage * 0.35, { hostile: true });
    }
    if (e.affixes.includes('invocador') && e.affixT > 5) {
      e.affixT = 0;
      for (let i = 0; i < 2; i++) w.room.waves.summon('acolito', e.x + fxRng.range(-30, 30), e.y + fxRng.range(-30, 30));
    }
    switch (e.def.behavior) {
      case 'chase':
      case 'tank':
        this.moveToward(e, target.x, target.y, e.speed, dt);
        break;
      case 'swarm': {
        const j = Math.sin(w.time * 7 + e.id) * 0.6;
        this.moveToward(e, target.x + Math.cos(j + e.id) * 30, target.y + Math.sin(j + e.id) * 30, e.speed, dt);
        break;
      }
      case 'sine': {
        this.moveToward(e, target.x, target.y, e.speed, dt);
        const s = Math.sin(w.time * 5 + e.id) * 70 * dt;
        e.x += -e.diry * s;
        e.y += e.dirx * s;
        break;
      }
      case 'ranged':
      case 'zone': {
        const want = e.def.behavior === 'ranged' ? 190 : 170;
        if (e.state === 0) {
          if (d > want + 30) this.moveToward(e, target.x, target.y, e.speed, dt);
          else if (d < want - 40) this.moveToward(e, e.x * 2 - target.x, e.y * 2 - target.y, e.speed * 0.8, dt);
          if (e.stateT <= 0 && d < 330 && w.grid.los(e.x, e.y, target.x, target.y)) {
            e.state = 1;
            e.stateT = 0.45;
            this.anim(e, 'attack');
          } else this.anim(e, 'walk');
        } else if (e.stateT <= 0) {
          e.state = 0;
          if (e.def.behavior === 'ranged') {
            e.stateT = fxRng.range(2.2, 3.0);
            const a = Math.atan2(w.player.y - e.y, w.player.x - e.x);
            w.bullets.fire('fireball', e.x, e.y - 10, a, 130 * (1 + Run.pen.spawn * 0.4), e.damage);
            AudioBus.play('fireball', { volume: 0.35 });
          } else {
            e.stateT = fxRng.range(4, 5);
            w.zones.telegraphFire(w.player.x, w.player.y, 40, 0.9, e.damage * 0.6);
          }
        }
        break;
      }
      case 'lunge':
        if (e.state === 0) {
          this.moveToward(e, target.x, target.y, e.speed, dt);
          this.anim(e, 'walk');
          if (d < 95 && e.stateT <= 0) {
            e.state = 1;
            e.stateT = 0.45;
            this.anim(e, 'attack');
            e.dirx = (target.x - e.x) / (d || 1);
            e.diry = (target.y - e.y) / (d || 1);
          }
        } else if (e.state === 1) {
          if (e.stateT <= 0) {
            e.state = 2;
            e.stateT = 0.3;
          }
        } else {
          const k = e.root > 0 ? 0 : 320;
          e.x += e.dirx * k * dt;
          e.y += e.diry * k * dt;
          if (e.stateT <= 0) {
            e.state = 0;
            e.stateT = 1.8;
          }
        }
        break;
      case 'spin':
        if (e.state === 0) {
          this.moveToward(e, target.x, target.y, e.speed, dt);
          this.anim(e, 'walk');
          if (e.stateT <= 0 && d < 160) {
            e.state = 1;
            e.stateT = 1.3;
            this.anim(e, 'attack');
            w.fx.play('fx_slash', e.x, e.y - 8, { scale: 1, add: true, tint: 0xff8a6a, follow: e });
          }
        } else {
          this.moveToward(e, target.x, target.y, e.speed * 1.7, dt);
          e.aux += dt;
          if (e.aux > 0.3) {
            e.aux = 0;
            w.fx.play('fx_slash', e.x, e.y - 8, { add: true, tint: 0xff8a6a, rotation: fxRng.range(0, 6.28), cosmetic: true });
            const p = w.player;
            if (Math.hypot(p.x - e.x, p.y - e.y) < 40 + p.r) p.hurt(e.damage, e.x, e.y);
          }
          if (e.stateT <= 0) {
            e.state = 0;
            e.stateT = 3.5;
          }
        }
        break;
      case 'ambush':
        if (!e.awake) {
          if (d < 110) {
            e.awake = true;
            e.sprite.clearTint();
            e.sprite.anims.resume();
            this.anim(e, 'attack');
            w.fx.play('fx_dust', e.x, e.y, { scale: 1.4 });
            AudioBus.play('crate_break', { volume: 0.5, rate: 0.7 });
            e.stateT = 0.4;
          }
        } else if (e.stateT <= 0) {
          this.moveToward(e, target.x, target.y, e.speed * 1.3, dt);
          this.anim(e, 'walk');
        }
        break;
      case 'brute':
        if (e.state === 0) {
          this.moveToward(e, target.x, target.y, e.speed, dt);
          this.anim(e, 'walk');
          if (d < 130 && e.stateT <= 0) {
            e.state = 1;
            e.stateT = 0.9;
            this.anim(e, 'attack');
            w.zones.telegraph(e.x, e.y, 80, 0.9);
          }
        } else if (e.stateT <= 0) {
          e.state = 0;
          e.stateT = 3.2;
          w.fx.play('fx_dust', e.x, e.y, { scale: 2.5 });
          w.fx.play('fx_ring_fire', e.x, e.y, { scale: 5, add: true });
          w.juice.shake(8, 200);
          AudioBus.play('explosion', { volume: 0.6, rate: 0.8 });
          const p = w.player;
          if (Math.hypot(p.x - e.x, p.y - e.y) < 80 + p.r) p.hurt(e.damage * 1.3, e.x, e.y);
        }
        break;
    }
    if (e.def.behavior === 'chase' || e.def.behavior === 'tank' || e.def.behavior === 'swarm' || e.def.behavior === 'sine') {
      if (e.awake) this.anim(e, 'walk');
    }
  }
}
