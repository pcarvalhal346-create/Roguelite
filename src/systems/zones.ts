import Phaser from 'phaser';
import { DEPTH } from '../config';
import { AudioBus } from '../core/audio';
import type { World } from './world';

type ZoneKind = 'coldflame' | 'firezone' | 'spikes';

interface Zone {
  kind: ZoneKind;
  x: number;
  y: number;
  r: number;
  life: number;
  dmg: number;
  tick: number;
  hostile: boolean;
  slow: number;
  source: string;
  sprites: Phaser.GameObjects.Sprite[];
  light: { x: number; y: number; radius: number; color: number; intensity: number; flicker?: number } | null;
}

interface Pending {
  t: number;
  fn: () => void;
}

/** Áreas no chão (fogo, chama fria, espinhos) e telégrafos de ataque. */
export class Zones {
  private w: World;
  private list: Zone[] = [];
  private pending: Pending[] = [];
  private free: Phaser.GameObjects.Sprite[] = [];

  constructor(w: World) {
    this.w = w;
  }

  private sprite(sheet: string, anim: string, x: number, y: number, scale: number): Phaser.GameObjects.Sprite {
    const s = this.free.pop() ?? this.w.scene.add.sprite(0, 0, sheet);
    s.setTexture(sheet).setPosition(x, y).setScale(scale).setVisible(true).setAlpha(1).setDepth(DEPTH.zone).setBlendMode(Phaser.BlendModes.NORMAL);
    s.play({ key: `${sheet}:${anim}`, repeat: -1, startFrame: Math.floor(Math.random() * 2) });
    return s;
  }

  add(kind: ZoneKind, x: number, y: number, r: number, life: number, dmg: number, o: { hostile?: boolean; slow?: number; source?: string } = {}): void {
    const sheet = kind === 'coldflame' ? 'fx_coldflame' : kind === 'firezone' ? 'fx_firezone' : 'fx_spikes';
    const anim = kind === 'spikes' ? 'play' : 'burn';
    const sprites: Phaser.GameObjects.Sprite[] = [];
    if (kind === 'spikes') {
      const s = this.sprite(sheet, anim, x, y, (r * 2) / 32);
      s.anims.repeat = 0;
      s.anims.stop();
      s.setFrame(8);
      sprites.push(s);
    } else if (r <= 26) {
      sprites.push(this.sprite(sheet, anim, x, y - 6, (r * 2.2) / 32));
    } else {
      sprites.push(this.sprite(sheet, anim, x, y - 6, 1.2));
      const n = Math.min(10, Math.round((r * 6.28) / 30));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        sprites.push(this.sprite(sheet, anim, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62 - 6, 1.1));
      }
    }
    const color = kind === 'coldflame' ? 0x6ef3e6 : kind === 'firezone' ? 0xff6a2a : 0;
    const light = color ? this.w.lights.add({ x, y, radius: r * 2.4, color, intensity: 0.6, flicker: 0.3 }) : null;
    this.list.push({ kind, x, y, r, life, dmg, tick: 0, hostile: !!o.hostile, slow: o.slow ?? 0, source: o.source ?? kind, sprites, light });
  }

  /** Círculo vermelho que se preenche; ao final executa fn. */
  telegraph(x: number, y: number, r: number, seconds: number, fn?: () => void, color?: number): void {
    const s = this.w.fx.play('fx_telegraph', x, y, { anim: 'fill', scale: (r * 2) / 64, depth: DEPTH.telegraph, tint: color });
    if (s) {
      const dur = (this.w.scene.anims.get('fx_telegraph:fill')?.duration ?? 600) / 1000;
      s.anims.timeScale = dur / Math.max(0.1, seconds);
    }
    AudioBus.play('telegraph', { volume: 0.35 });
    if (fn) this.later(seconds, fn);
  }

  telegraphFire(x: number, y: number, r: number, seconds: number, dps: number): void {
    this.telegraph(x, y, r, seconds, () => {
      this.add('firezone', x, y, r, 3, dps, { hostile: true });
      AudioBus.play('firezone', { volume: 0.5 });
    });
  }

  later(seconds: number, fn: () => void): void {
    this.pending.push({ t: seconds, fn });
  }

  update(dt: number): void {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.t -= dt;
      if (p.t <= 0) {
        this.pending.splice(i, 1);
        p.fn();
      }
    }
    const w = this.w;
    const p = w.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const z = this.list[i];
      z.life -= dt;
      z.tick -= dt;
      if (z.tick <= 0) {
        z.tick = z.hostile ? 0.5 : 0.4;
        if (z.hostile) {
          if (!p.dead && Math.hypot(p.x - z.x, p.y - z.y) < z.r + p.r * 0.5) p.hurt(z.dmg, z.x, z.y);
        } else {
          w.enemies.query(z.x, z.y, z.r, (e) => {
            w.enemies.hit(e, z.dmg, { source: z.source, noCrit: true, slow: z.slow, slowT: 0.8, kb: 0 });
          });
        }
      }
      const fade = Math.min(1, z.life / 0.4);
      for (const s of z.sprites) s.setAlpha(fade);
      if (z.light) z.light.intensity = 0.6 * fade;
      if (z.life <= 0) {
        for (const s of z.sprites) {
          s.anims.stop();
          s.setVisible(false);
          this.free.push(s);
        }
        if (z.light) w.lights.remove(z.light);
        this.list.splice(i, 1);
      }
    }
  }

  clearHostile(): void {
    for (const z of this.list) if (z.hostile) z.life = Math.min(z.life, 0.3);
    this.pending.length = 0;
  }
}
