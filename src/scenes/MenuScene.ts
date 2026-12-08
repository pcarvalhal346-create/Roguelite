import Phaser from 'phaser';
import { COLORS, DEPTH, TILE } from '../config';
import { Run } from '../systems/run';
import { LightMap } from '../systems/fx';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { Events } from '../core/events';
import { t } from '../core/i18n';
import { Button, text } from '../ui/widgets';

/** Menu principal com cenário iluminado (tiles, tochas, velas) e o sino-logo. */
export class MenuScene extends Phaser.Scene {
  private lightMap!: LightMap;
  private started = false;
  private ui: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Menu');
  }

  create(): void {
    Events.clear();
    AudioBus.attach(this);
    this.ui = [];
    const W = this.scale.width, H = this.scale.height;
    const cols = Math.ceil(W / TILE) + 1, rows = Math.ceil(H / TILE) + 1;
    const data: number[][] = [];
    for (let y = 0; y < rows; y++) {
      data.push([]);
      for (let x = 0; x < cols; x++) {
        const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        data[y].push(y < 2 ? (y === 1 ? 7 + (x % 2) : 15) : y === 2 ? 4 + (x % 2) : r < 0.6 ? 0 : r < 0.85 ? 1 : r < 0.95 ? 2 : r < 0.98 ? 12 : 13);
      }
    }
    const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
    const ts = map.addTilesetImage('tiles_hub', 'tiles_hub', TILE, TILE, 0, 0)!;
    map.createLayer(0, ts, 0, 0);
    this.lightMap = new LightMap(this, 0x1a1624);
    for (const fx of [0.12, 0.88]) {
      const x = Math.round((W * fx) / TILE) * TILE + 16;
      this.add.sprite(x, TILE + 14, 'p_torch').play('p_torch:burn').setDepth(DEPTH.entityBase);
      this.lightMap.add({ x, y: TILE + 22, radius: 220, color: COLORS.torch, intensity: 0.95, flicker: 0.25 });
      this.add.image(x, H - 40, 'p_candelabra').setOrigin(0.5, 1).setDepth(DEPTH.entityBase);
      this.lightMap.add({ x, y: H - 80, radius: 150, color: 0xffb060, intensity: 0.7, flicker: 0.25 });
    }
    for (const fx of [0.3, 0.7]) {
      this.add.image(W * fx, H - 30, 'p_candles').setOrigin(0.5, 1).setDepth(DEPTH.entityBase);
      this.lightMap.add({ x: W * fx, y: H - 46, radius: 90, color: 0xffc070, intensity: 0.6, flicker: 0.4 });
    }
    const logo = this.add.image(W / 2, H * 0.3, 'bell_logo').setDepth(DEPTH.entityBase + 10);
    this.lightMap.add({ x: W / 2, y: H * 0.3, radius: 260, color: COLORS.gold, intensity: 0.75, flicker: 0.08 });
    this.tweens.add({ targets: logo, angle: { from: -4, to: 4 }, yoyo: true, repeat: -1, duration: 1600, ease: 'Sine.easeInOut' });
    this.add.image(0, 0, 'vignette').setOrigin(0).setDisplaySize(W, H).setDepth(DEPTH.vignette);
    text(this, W / 2, H * 0.55, t('game.title'), 'goth', 3).setDepth(DEPTH.numbers).setTint(0xf0d890);
    text(this, W / 2, H * 0.55 + 40, t('game.subtitle'), 'ui').setDepth(DEPTH.numbers).setTint(0xb8a8c8);

    if (!this.started) {
      const tap = text(this, W / 2, H * 0.82, t('menu.tap'), 'ui', 1).setDepth(DEPTH.numbers);
      this.tweens.add({ targets: tap, alpha: 0.3, yoyo: true, repeat: -1, duration: 700 });
      this.input.once('pointerup', () => {
        this.started = true;
        tap.destroy();
        AudioBus.play('bell_ring');
        AudioBus.playMusic('mus_menu');
        this.buttons();
      });
    } else {
      AudioBus.playMusic('mus_menu');
      this.buttons();
    }
    this.events.on(Phaser.Scenes.Events.WAKE, () => AudioBus.attach(this));
  }

  private buttons(): void {
    const W = this.scale.width, H = this.scale.height;
    const y0 = H * 0.7;
    const has = Save.hasRun();
    const list: [string, () => void][] = [];
    if (has) list.push([t('menu.continue'), () => this.continueRun()]);
    list.push([t('menu.play'), () => this.play(has)]);
    list.push([t('menu.options'), () => this.overlay('Options')]);
    list.push([t('menu.credits'), () => this.overlay('Credits')]);
    list.forEach(([label, fn], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const b = new Button(this, W / 2 + (col === 0 ? -115 : 115), y0 + row * 54, label, fn, { w: 210 }).setDepth(DEPTH.numbers).setAlpha(0);
      this.tweens.add({ targets: b, alpha: 1, delay: i * 80, duration: 300 });
      this.ui.push(b);
    });
  }

  private overlay(key: string): void {
    this.scene.launch(key, { from: 'Menu' });
    this.scene.sleep();
  }

  private continueRun(): void {
    const r = Save.loadRun();
    if (!r) return;
    Run.resume(r);
    this.go('run');
  }

  private play(has: boolean): void {
    if (!has) {
      this.go('hub');
      return;
    }
    const W = this.scale.width, H = this.scale.height;
    const box = this.add.nineslice(W / 2, H / 2, 'panel_dark', undefined, 480, 170, 10, 10, 10, 10).setDepth(DEPTH.fade).setInteractive();
    const q = text(this, W / 2, H / 2 - 36, t('menu.newrun_warn'), 'ui').setMaxWidth(440).setCenterAlign().setDepth(DEPTH.fade);
    const yes = new Button(this, W / 2 - 100, H / 2 + 40, t('common.yes'), () => {
      Save.clearRun();
      this.go('hub');
    }, { w: 150 }).setDepth(DEPTH.fade);
    const no = new Button(this, W / 2 + 100, H / 2 + 40, t('common.no'), () => [box, q, yes, no].forEach((o) => o.destroy()), { w: 150, sound: 'ui_back' }).setDepth(DEPTH.fade);
  }

  private go(mode: 'hub' | 'run'): void {
    AudioBus.play('ui_confirm');
    this.cameras.main.fadeOut(450, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Game', { mode }));
  }

  update(_t: number, dt: number): void {
    this.lightMap.update(dt / 1000);
  }
}
