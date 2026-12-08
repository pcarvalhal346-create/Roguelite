import Phaser from 'phaser';
import { Manifest, type ManifestData } from '../core/manifest';

/** Carrega o manifesto de assets e o mínimo para a tela de carregamento. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.json('manifest', 'assets/manifest.json');
  }

  create(): void {
    const m = this.cache.json.get('manifest') as ManifestData;
    Manifest.set(m);
    const need = ['bar_back', 'bar_frame', 'fill_gold', 'bell_logo', 'vignette'];
    for (const k of need) this.load.image(k, m.images[k]);
    this.load.bitmapFont('ui', m.fonts.ui.png, m.fonts.ui.xml);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => this.scene.start('Preload'));
    this.load.start();
  }
}
