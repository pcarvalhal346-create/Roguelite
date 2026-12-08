import Phaser from 'phaser';
import { Settings, type Quality } from '../core/settings';
import { AudioBus } from '../core/audio';
import { Platform } from '../core/platform';
import { Save } from '../core/save';
import { t } from '../core/i18n';
import { Button, Stepper, dim, panel, text } from '../ui/widgets';

/** Opções: áudio, vibração, tremor, idioma, controles e qualidade. Abre do menu ou da pausa. */
export class OptionsScene extends Phaser.Scene {
  private from = 'Menu';

  constructor() {
    super('Options');
  }

  init(data: { from?: string }): void {
    this.from = data.from ?? 'Menu';
  }

  create(): void {
    this.children.removeAll(true);
    const W = this.scale.width, H = this.scale.height;
    dim(this, 0.8);
    const pw = Math.min(W - 40, 900);
    panel(this, W / 2, H / 2, pw, 510);
    const top = H / 2 - 255;
    text(this, W / 2, top + 26, t('opt.title'), 'goth', 2).setTint(0xf0d890);
    const s = Settings.data;
    const onOff = (v: boolean) => (v ? t('opt.on') : t('opt.off'));
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(v * 100) / 100));
    const rows: [string, () => string, (d: number) => void][] = [
      ['opt.music', () => pct(s.music), (d) => { s.music = clamp(s.music + d * 0.1, 0, 1); AudioBus.refreshVolume(); }],
      ['opt.sfx', () => pct(s.sfx), (d) => { s.sfx = clamp(s.sfx + d * 0.1, 0, 1); }],
      ['opt.vibration', () => onOff(s.vibration), () => { s.vibration = !s.vibration; Platform.haptic('medium'); }],
      ['opt.shake', () => pct(s.shake), (d) => { s.shake = clamp(s.shake + d * 0.25, 0, 1); }],
      ['opt.lang', () => (s.lang === 'pt-BR' ? 'Português' : 'English'), () => { s.lang = s.lang === 'pt-BR' ? 'en' : 'pt-BR'; this.time.delayedCall(10, () => this.create()); }],
      ['opt.lefthanded', () => onOff(s.leftHanded), () => { s.leftHanded = !s.leftHanded; }],
      ['opt.joystick', () => (s.joystickFixed ? t('opt.joy_fixed') : t('opt.joy_float')), () => { s.joystickFixed = !s.joystickFixed; }],
      ['opt.buttons', () => pct(s.buttonScale), (d) => { s.buttonScale = clamp(s.buttonScale + d * 0.1, 0.7, 1.4); }],
      ['opt.alpha', () => pct(s.buttonAlpha), (d) => { s.buttonAlpha = clamp(s.buttonAlpha + d * 0.1, 0.3, 1); }],
      ['opt.sensitivity', () => pct(s.sensitivity), (d) => { s.sensitivity = clamp(s.sensitivity + d * 0.1, 0.6, 1.6); }],
      ['opt.quality', () => t(`opt.q_${s.quality}`), (d) => {
        const q: Quality[] = ['low', 'medium', 'high'];
        s.quality = q[(q.indexOf(s.quality) + d + 3) % 3];
      }],
      ['opt.fps', () => String(s.fps), () => { s.fps = s.fps === 60 ? 30 : 60; this.game.loop.targetFps = s.fps; }],
      ['opt.numbers', () => onOff(s.damageNumbers), () => { s.damageNumbers = !s.damageNumbers; }],
    ];
    const colW = (pw - 60) / 2;
    rows.forEach(([k, get, step], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      new Stepper(this, W / 2 - pw / 2 + 30 + colW / 2 + col * colW, top + 84 + row * 52, colW - 30, t(k), get, (d) => {
        step(d);
        Settings.save();
      });
    });
    new Button(this, W / 2 - 230, top + 470, t('opt.fullscreen'), () => void Platform.requestFullscreen(), { w: 210, h: 40 });
    const tut = new Button(this, W / 2, top + 470, t('opt.tutorial'), () => {
      Save.meta.tutorial = 0;
      Save.meta.tips = [];
      Save.saveMeta();
      tut.label.setText(t('opt.tutorial_done'));
    }, { w: 210, h: 40 });
    new Button(this, W / 2 + 230, top + 470, t('common.back'), () => this.back(), { w: 210, h: 40, sound: 'ui_back' });
  }

  private back(): void {
    Settings.save();
    this.scene.stop();
    if (this.scene.isSleeping(this.from)) this.scene.wake(this.from);
    else this.scene.resume(this.from);
  }
}
