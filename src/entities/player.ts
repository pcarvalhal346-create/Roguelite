import Phaser from 'phaser';
import { DEPTH, TILE } from '../config';
import { classDef } from '../data/classes';
import { Run } from '../systems/run';
import { Input } from '../core/input';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Platform } from '../core/platform';
import type { World } from '../systems/world';
import type { Light } from '../systems/fx';

/** O Guardião controlado pelo jogador. */
export class Player {
  x: number;
  y: number;
  r = 9;
  vx = 0;
  vy = 0;
  faceX = 1;
  faceY = 0;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  light: Light;
  invuln = 0;
  dashT = 0;
  dashCharges = 2;
  dashRecharge = 0;
  dead = false;
  moving = false;
  hurtCd = 0;
  regenT = 0;
  stepT = 0;
  fireCd = 0;
  private key: string;
  private w: World;
  private castT = 0;
  private swingT = 0;
  private swingDir = 1;

  constructor(w: World, x: number, y: number) {
    this.w = w;
    this.x = x;
    this.y = y;
    const c = classDef(Run.data.classId);
    this.key = c.sprite;
    this.shadow = w.scene.add.image(x, y, 'shadow').setDepth(DEPTH.shadow).setAlpha(0.7);
    this.sprite = w.scene.add.sprite(x, y, this.key).setOrigin(0.5, 0.82);
    this.sprite.play(`${this.key}:idle`);
    this.light = w.lights.add({ x, y, radius: 150, color: c.glow, intensity: 0.55 });
    this.dashCharges = Run.stats.dashCharges;
  }

  get maxHp(): number {
    return Run.stats.maxHp;
  }

  update(dt: number): void {
    const w = this.w;
    if (this.dead) return;
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtCd = Math.max(0, this.hurtCd - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.castT = Math.max(0, this.castT - dt);
    this.swingT = Math.max(0, this.swingT - dt);

    // dash
    const maxCharges = Run.stats.dashCharges;
    if (this.dashCharges < maxCharges) {
      this.dashRecharge += dt;
      if (this.dashRecharge >= 2.4) {
        this.dashRecharge = 0;
        this.dashCharges++;
      }
    }
    if (Input.dash) {
      Input.dash = false;
      if (this.dashCharges > 0 && this.dashT <= 0 && !w.peaceful) this.dash();
    }
    if (Input.potion) {
      Input.potion = false;
      if (!w.peaceful) this.drinkPotion();
    }

    // movimento
    let mx = Input.moveX, my = Input.moveY;
    const m = Math.hypot(mx, my);
    if (m > 1) {
      mx /= m;
      my /= m;
    }
    this.moving = m > 0.12;
    if (this.moving) {
      const n = Math.hypot(mx, my);
      this.faceX = mx / n;
      this.faceY = my / n;
    }
    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.faceX * 430;
      this.vy = this.faceY * 430;
      if (Run.hasRelic('camafeu_azul') && Math.floor(this.dashT * 40) % 3 === 0) w.zones.add('coldflame', this.x, this.y, 22, 1.6, 4, { slow: 0.5 });
    } else {
      const sp = Run.stats.speed;
      this.vx = mx * sp;
      this.vy = my * sp;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    w.grid.resolve(this, this.r);

    // regeneração (Cristal Verde)
    if (Run.hasRelic('cristal_verde')) {
      this.regenT += dt;
      if (this.regenT >= 3) {
        this.regenT = 0;
        this.heal(1, false);
      }
    }

    // animação
    const s = this.sprite;
    const cur = s.anims.currentAnim?.key ?? '';
    if (this.dashT > 0) {
      if (cur !== `${this.key}:dash`) s.play(`${this.key}:dash`);
    } else if (this.hurtCd > 0.3) {
      if (cur !== `${this.key}:hurt`) s.play(`${this.key}:hurt`);
    } else if (this.swingT > 0) {
      if (cur !== `${this.key}:attack`) s.play(`${this.key}:attack`);
    } else if (this.castT > 0) {
      if (cur !== `${this.key}:cast`) s.play(`${this.key}:cast`);
    } else if (this.moving) {
      if (cur !== `${this.key}:run`) s.play(`${this.key}:run`);
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.32;
        AudioBus.play('step', { volume: 0.25, vary: 0.15 });
      }
    } else if (cur !== `${this.key}:idle`) s.play(`${this.key}:idle`);
    if (this.swingT > 0) s.setFlipX(this.swingDir < 0);
    else if (Math.abs(this.faceX) > 0.15) s.setFlipX(this.faceX < 0);
    s.setPosition(Math.round(this.x), Math.round(this.y));
    s.setDepth(DEPTH.entityBase + this.y);
    s.setAlpha(this.invuln > 0 && this.dashT <= 0 && Math.floor(this.invuln * 20) % 2 === 0 ? 0.45 : 1);
    this.shadow.setPosition(this.x, this.y + 1);
    this.light.x = this.x;
    this.light.y = this.y - 8;
  }

  cast(): void {
    this.castT = 0.3;
  }

  /** Golpe corpo a corpo (pá, foice): antecipação, golpe e rasto. */
  swing(dirX: number): void {
    this.swingT = 0.25;
    if (Math.abs(dirX) > 0.15) this.swingDir = dirX;
    this.sprite.play(`${this.key}:attack`, false);
  }

  dash(): void {
    this.dashCharges--;
    this.dashT = 0.17;
    this.invuln = Math.max(this.invuln, 0.3);
    AudioBus.play('dash', { volume: 0.7 });
    this.w.fx.play('fx_dust', this.x, this.y + 4, { cosmetic: true, depth: DEPTH.shadow + 1 });
    Events.emit('dash', { x: this.x, y: this.y });
    Platform.haptic('light');
  }

  drinkPotion(): void {
    const d = Run.data;
    if (d.potion <= 0 || d.hp >= this.maxHp) {
      AudioBus.play('ui_error', { volume: 0.5 });
      return;
    }
    d.potion--;
    d.usedPotion = true;
    this.heal(this.maxHp * 0.4, true);
    AudioBus.play('potion');
    if (Run.hasRelic('penta_verde')) this.invuln = Math.max(this.invuln, 3);
    Events.emit('potion', { charges: d.potion });
  }

  heal(amount: number, show = true): void {
    const d = Run.data;
    const a = Math.min(amount * Run.stats.healMul, this.maxHp - d.hp);
    if (a <= 0) return;
    d.hp += a;
    if (show) {
      this.w.nums.spawn(this.x, this.y - 20, a, 'heal');
      this.w.fx.play('fx_heal', this.x, this.y - 10, { follow: this, add: true });
      AudioBus.play('heal', { volume: 0.6 });
    }
    Events.emit('playerHealed', { amount: a });
  }

  hurt(amount: number, sx: number, sy: number): void {
    if (this.dead || this.invuln > 0 || this.w.peaceful) return;
    const d = Run.data;
    const dmg = Math.max(1, Math.round(amount - Run.stats.armor));
    d.hp -= dmg;
    this.invuln = 0.6;
    this.hurtCd = 0.45;
    this.w.nums.spawn(this.x, this.y - 22, dmg, 'player');
    this.w.fx.play('fx_hit_blood', this.x, this.y - 10, { scale: 1.5 });
    this.w.juice.shake(5, 140);
    this.w.juice.stop(50);
    AudioBus.play('player_hurt');
    Platform.haptic('medium');
    // pequeno empurrão
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.x += Math.cos(a) * 6;
    this.y += Math.sin(a) * 6;
    this.w.grid.resolve(this, this.r);
    if (Run.hasRelic('penta_laranja') && this.w.skills.relicCd('penta_laranja', 3)) {
      this.w.skills.explode(this.x, this.y, 70, 20, 'fx_explosion', 'penta_laranja');
    }
    Events.emit('playerDamaged', { amount: dmg, hp: d.hp });
    if (d.hp <= 0) this.die();
  }

  die(): void {
    if (this.dead) return;
    Run.data.hp = 0;
    this.dead = true;
    this.sprite.play(`${this.key}:death`);
    this.sprite.setAlpha(1);
    this.light.intensity = 0.25;
    AudioBus.play('player_die');
    Platform.haptic('heavy');
  }

  /** Teleporta (entrada de sala). */
  place(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.sprite.setPosition(x, y);
    this.shadow.setPosition(x, y + 1);
  }

  get tileX(): number {
    return Math.floor(this.x / TILE);
  }
}
