import Phaser from 'phaser';
import { Manifest } from '../core/manifest';
import { t } from '../core/i18n';

/** Carrega todos os assets (sprites, tiles, VFX, UI, fontes, áudio) com barra de progresso. */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload(): void {
    const W = this.scale.width, H = this.scale.height;
    const logo = this.add.image(W / 2, H * 0.4, 'bell_logo');
    this.tweens.add({ targets: logo, angle: { from: -5, to: 5 }, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    const bw = 360;
    this.add.image(W / 2 - bw / 2, H * 0.72, 'bar_back').setOrigin(0, 0.5).setDisplaySize(bw, 14);
    const fill = this.add.image(W / 2 - bw / 2, H * 0.72, 'fill_gold').setOrigin(0, 0.5).setDisplaySize(1, 10);
    this.add.nineslice(W / 2, H * 0.72, 'bar_frame', undefined, bw + 6, 20, 4, 4, 4, 4);
    const label = this.add.bitmapText(W / 2, H * 0.72 + 30, 'ui', t('game.title'), 16).setOrigin(0.5);
    this.add.image(0, 0, 'vignette').setOrigin(0).setDisplaySize(W, H);
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.setDisplaySize(Math.max(1, bw * v), 10);
      label.setText(`${Math.round(v * 100)}%`);
    });
    Manifest.queue(this.load);
  }

  create(): void {
    Manifest.createAnims(this.anims);
    this.scene.start('Menu');
  }
}
