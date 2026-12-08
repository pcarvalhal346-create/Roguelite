import Phaser from 'phaser';
import { dim, panel, text } from '../ui/widgets';
import type { GameScene } from './GameScene';

/** Base dos modais: fundo escurecido, painel central e fechamento que retoma o jogo. */
export abstract class Modal extends Phaser.Scene {
  protected W = 0;
  protected H = 0;

  protected frame(w: number, h: number, title: string): { x: number; y: number; top: number } {
    this.W = this.scale.width;
    this.H = this.scale.height;
    dim(this, 0.7);
    const x = this.W / 2, y = this.H / 2;
    const p = panel(this, x, y, w, h);
    p.setScale(0.94);
    this.tweens.add({ targets: p, scale: 1, duration: 160, ease: 'Back.easeOut' });
    const top = y - h / 2;
    if (title) text(this, x, top + 26, title, 'goth', 2).setTint(0xf0d890);
    return { x, y, top };
  }

  protected get gameScene(): GameScene | null {
    const g = this.scene.get('Game') as GameScene;
    return g && (g.sys.isActive() || g.sys.isPaused()) ? g : null;
  }

  close(): void {
    this.scene.stop();
    this.gameScene?.closeModal();
  }
}
