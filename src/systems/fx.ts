import Phaser from 'phaser';
import { DEPTH } from '../config';
import { Settings } from '../core/settings';
import { fxRng } from '../core/rng';

export interface FxOpts {
  anim?: string;
  scale?: number;
  rotation?: number;
  depth?: number;
  tint?: number;
  add?: boolean;
  alpha?: number;
  flipX?: boolean;
  /** efeito cosmético: pode ser descartado em qualidade baixa */
  cosmetic?: boolean;
  speed?: number;
  follow?: { x: number; y: number; active?: boolean };
  onDone?: () => void;
}

/** Pool de sprites de efeito (flipbooks) que se recolhem ao fim da animação. */
export class FxPool {
  private scene: Phaser.Scene;
  private free: Phaser.GameObjects.Sprite[] = [];
  private live = new Set<Phaser.GameObjects.Sprite>();
  private follows = new Map<Phaser.GameObjects.Sprite, { x: number; y: number; active?: boolean }>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  play(sheet: string, x: number, y: number, o: FxOpts = {}): Phaser.GameObjects.Sprite | null {
    if (o.cosmetic && fxRng.next() > Settings.budget.particles) return null;
    if (this.live.size > 260 && o.cosmetic) return null;
    const key = `${sheet}:${o.anim ?? 'play'}`;
    if (!this.scene.anims.exists(key)) return null;
    const s = this.free.pop() ?? this.scene.add.sprite(0, 0, sheet);
    s.setTexture(sheet).setPosition(x, y).setVisible(true).setActive(true);
    s.setScale(o.scale ?? 1).setRotation(o.rotation ?? 0).setAlpha(o.alpha ?? 1).setFlipX(!!o.flipX);
    s.setDepth(o.depth ?? DEPTH.entityBase + y + 40);
    s.setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    if (o.tint !== undefined) s.setTint(o.tint); else s.clearTint();
    s.anims.timeScale = o.speed ?? 1;
    this.live.add(s);
    if (o.follow) this.follows.set(s, o.follow);
    s.play(key);
    s.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.release(s);
      o.onDone?.();
    });
    return s;
  }

  release(s: Phaser.GameObjects.Sprite): void {
    if (!this.live.delete(s)) return;
    this.follows.delete(s);
    s.removeAllListeners(Phaser.Animations.Events.ANIMATION_COMPLETE);
    s.anims.stop();
    s.setVisible(false).setActive(false);
    this.free.push(s);
  }

  update(): void {
    for (const [s, t] of this.follows) {
      if (t.active === false) {
        this.release(s);
        continue;
      }
      s.setPosition(t.x, t.y);
    }
  }

  get count(): number {
    return this.live.size;
  }
}

interface Num {
  t: Phaser.GameObjects.BitmapText;
  life: number;
  vx: number;
  vy: number;
}

/** Números de dano (fonte bitmap), com pool e limite por qualidade. */
export class DamageNumbers {
  private scene: Phaser.Scene;
  private free: Phaser.GameObjects.BitmapText[] = [];
  private live: Num[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  spawn(x: number, y: number, amount: number, kind: 'normal' | 'crit' | 'player' | 'heal' | 'gold' = 'normal'): void {
    if (!Settings.data.damageNumbers && kind !== 'player' && kind !== 'heal') return;
    if (this.live.length >= Settings.budget.numbers) {
      const old = this.live.shift()!;
      old.t.setVisible(false);
      this.free.push(old.t);
    }
    const t = this.free.pop() ?? this.scene.add.bitmapText(0, 0, 'dmg', '', 16).setOrigin(0.5);
    const text = kind === 'heal' ? `+${Math.round(amount)}` : kind === 'gold' ? `+${Math.round(amount)}` : `${Math.max(1, Math.round(amount))}`;
    t.setText(text).setPosition(x + fxRng.range(-6, 6), y - 14).setVisible(true).setAlpha(1).setDepth(DEPTH.numbers);
    const tint = kind === 'crit' ? 0xffd040 : kind === 'player' ? 0xff4a3a : kind === 'heal' ? 0x7aff8a : kind === 'gold' ? 0xe8c15a : 0xffffff;
    t.setTint(tint);
    t.setScale(kind === 'crit' ? 1.35 : kind === 'normal' ? 0.85 : 1);
    this.live.push({ t, life: kind === 'crit' ? 0.8 : 0.6, vx: fxRng.range(-20, 20), vy: -70 });
  }

  update(dt: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const n = this.live[i];
      n.life -= dt;
      n.vy += 140 * dt;
      n.t.x += n.vx * dt;
      n.t.y += n.vy * dt;
      if (n.life < 0.25) n.t.setAlpha(Math.max(0, n.life / 0.25));
      if (n.life <= 0) {
        n.t.setVisible(false);
        this.free.push(n.t);
        this.live.splice(i, 1);
      }
    }
  }
}

export interface Light {
  x: number;
  y: number;
  radius: number;
  color: number;
  intensity: number;
  flicker?: number;
  active?: boolean;
  phase?: number;
}

/**
 * Mapa de luz: textura de renderização preenchida com a cor ambiente; cada luz carimba o
 * sprite "light_soft" em modo ADD; o resultado é exibido em MULTIPLY sobre a cena.
 */
export class LightMap {
  private scene: Phaser.Scene;
  private rt: Phaser.GameObjects.RenderTexture;
  private lights = new Set<Light>();
  private transient: Light[] = [];
  ambient: number;
  private time = 0;
  enabled = true;

  constructor(scene: Phaser.Scene, ambient: number) {
    this.scene = scene;
    this.ambient = ambient;
    const cam = scene.cameras.main;
    this.rt = scene.add.renderTexture(0, 0, cam.width, cam.height).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.light);
    this.rt.setBlendMode(Phaser.BlendModes.MULTIPLY);
  }

  add(l: Light): Light {
    l.phase = l.phase ?? fxRng.range(0, 10);
    this.lights.add(l);
    return l;
  }
  remove(l: Light): void {
    this.lights.delete(l);
  }
  /** Luz de um único quadro (explosões, projéteis). */
  flash(x: number, y: number, radius: number, color: number, intensity = 1): void {
    this.transient.push({ x, y, radius, color, intensity });
  }

  update(dt: number): void {
    this.time += dt;
    const rt = this.rt;
    const cam = this.scene.cameras.main;
    rt.clear();
    rt.fill(this.ambient, 1);
    if (this.enabled) {
      const budget = Settings.budget.lights;
      const vx = cam.worldView.x, vy = cam.worldView.y, vw = cam.worldView.width, vh = cam.worldView.height;
      let n = 0;
      const draw = (l: Light) => {
        if (l.active === false || n >= budget) return;
        if (l.x + l.radius < vx || l.x - l.radius > vx + vw || l.y + l.radius < vy || l.y - l.radius > vy + vh) return;
        let k = l.intensity;
        if (l.flicker) k *= 1 - l.flicker * (0.5 + 0.5 * Math.sin(this.time * 9 + (l.phase ?? 0)) * Math.sin(this.time * 5.3 + (l.phase ?? 0) * 2));
        rt.stamp('light_soft', undefined, l.x - vx, l.y - vy, {
          scale: (l.radius * 2) / 128,
          tint: l.color,
          alpha: Math.max(0, Math.min(1, k)),
          blendMode: Phaser.BlendModes.ADD,
        });
        n++;
      };
      for (const l of this.transient) draw(l);
      for (const l of this.lights) draw(l);
    }
    this.transient.length = 0;
    rt.render();
  }

  resize(w: number, h: number): void {
    this.rt.resize(w, h);
  }
}

/** "Suco": tremor, congelamento de impacto e flash. */
export class Juice {
  private scene: Phaser.Scene;
  hitstop = 0;
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }
  shake(intensity: number, ms = 120): void {
    const k = Settings.data.shake * Settings.budget.shake;
    if (k <= 0) return;
    this.scene.cameras.main.shake(ms, (intensity * k) / 600);
  }
  stop(ms: number): void {
    this.hitstop = Math.max(this.hitstop, ms / 1000);
  }
  flash(color = 0xffffff, ms = 90): void {
    if (Settings.data.shake <= 0) return;
    this.scene.cameras.main.flash(ms, (color >> 16) & 255, (color >> 8) & 255, color & 255);
  }
}
