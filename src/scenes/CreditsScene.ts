import Phaser from 'phaser';
import { t } from '../core/i18n';
import { Button, dim, panel, text } from '../ui/widgets';

/** Créditos (licenças completas em CREDITS.md). */
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('Credits');
  }

  create(): void {
    const W = this.scale.width, H = this.scale.height;
    dim(this, 0.85);
    const pw = Math.min(W - 40, 820);
    panel(this, W / 2, H / 2, pw, 480);
    text(this, W / 2, H / 2 - 210, t('credits.title'), 'goth', 2).setTint(0xf0d890);
    this.add.bitmapText(W / 2, H / 2 - 170, 'ui', t('credits.body'), 16).setOrigin(0.5, 0).setCenterAlign().setMaxWidth(pw - 60).setTint(0xd8ccb8);
    new Button(this, W / 2, H / 2 + 200, t('common.back'), () => {
      this.scene.stop();
      this.scene.wake('Menu');
    }, { w: 200, sound: 'ui_back' });
  }
}
