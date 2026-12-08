import Phaser from 'phaser';
import { Settings } from './settings';
import { fxRng } from './rng';

/** Música com crossfade e SFX com limite de vozes por tipo e variação de pitch. */
class AudioBusImpl {
  private scene: Phaser.Scene | null = null;
  private music: Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound | null = null;
  private musicKey = '';
  private voices = new Map<string, number>();
  private lastPlay = new Map<string, number>();
  private static LIMIT: Record<string, number> = {
    hit_flesh: 4, hit_bone: 3, hit_metal: 3, enemy_die: 4, enemy_die2: 3, xp: 3, coin: 3, sk_lance: 3,
    sk_note: 3, sk_scythe: 2, step: 1, telegraph: 2, fireball: 3,
  };

  attach(scene: Phaser.Scene): void {
    this.scene = scene;
  }

  play(key: string, opts: { volume?: number; rate?: number; vary?: number; cooldown?: number } = {}): void {
    const s = this.scene;
    if (!s || !s.cache.audio.exists(key)) return;
    const now = performance.now();
    if (opts.cooldown && now - (this.lastPlay.get(key) ?? 0) < opts.cooldown) return;
    const limit = AudioBusImpl.LIMIT[key] ?? 5;
    const n = this.voices.get(key) ?? 0;
    if (n >= limit) return;
    this.voices.set(key, n + 1);
    this.lastPlay.set(key, now);
    const vary = opts.vary ?? 0.08;
    const rate = (opts.rate ?? 1) * (1 + (fxRng.next() * 2 - 1) * vary);
    const snd = s.sound.add(key, { volume: (opts.volume ?? 1) * Settings.data.sfx, rate });
    snd.once('complete', () => {
      this.voices.set(key, Math.max(0, (this.voices.get(key) ?? 1) - 1));
      snd.destroy();
    });
    snd.play();
    // segurança se o som não disparar 'complete'
    s.time.delayedCall(4000, () => {
      if (snd && !snd.isPlaying) this.voices.set(key, Math.max(0, (this.voices.get(key) ?? 1) - 1));
    });
  }

  playMusic(key: string, fade = 1200): void {
    const s = this.scene;
    if (!s || key === this.musicKey || !s.cache.audio.exists(key)) return;
    const old = this.music;
    this.musicKey = key;
    const next = s.sound.add(key, { loop: key !== 'mus_victory' && key !== 'mus_defeat', volume: 0 }) as
      | Phaser.Sound.WebAudioSound
      | Phaser.Sound.HTML5AudioSound;
    next.play();
    this.music = next;
    s.tweens.add({ targets: next, volume: Settings.data.music, duration: fade });
    if (old) {
      s.tweens.add({
        targets: old,
        volume: 0,
        duration: fade,
        onComplete: () => {
          old.stop();
          old.destroy();
        },
      });
    }
  }

  refreshVolume(): void {
    if (this.music) this.music.setVolume(Settings.data.music);
  }

  duck(on: boolean): void {
    if (this.music) this.music.setVolume(Settings.data.music * (on ? 0.4 : 1));
  }
}

export const AudioBus = new AudioBusImpl();
