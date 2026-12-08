import Phaser from 'phaser';
import { AudioBus } from '../core/audio';
import { Manifest } from '../core/manifest';

export type Font = 'ui' | 'ui_small' | 'goth' | 'dmg';
const BASE: Record<Font, number> = { ui: 16, ui_small: 12, goth: 20, dmg: 16 };

/** Texto em fonte bitmap (escala inteira para manter o pixel art nítido). */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, font: Font = 'ui', scale = 1, origin = 0.5): Phaser.GameObjects.BitmapText {
  return scene.add.bitmapText(x, y, font, str, BASE[font] * scale).setOrigin(origin, 0.5);
}

/** Painel: pedra em mosaico (TileSprite, sem esticar) + moldura gótica 9-slice. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
  const fill = scene.add.tileSprite(0, 0, w - 8, h - 8, 'stone_fill');
  const frame = scene.add.nineslice(0, 0, 'panel_frame', undefined, w, h, 10, 10, 10, 10);
  return scene.add.container(x, y, [fill, frame]).setSize(w, h);
}

export function icon(scene: Phaser.Scene, x: number, y: number, key: string, scale = 1): Phaser.GameObjects.Image {
  return scene.add.image(x, y, 'icons', Manifest.icon(key)).setScale(scale);
}

/** Escurecimento de fundo para modais (textura de painel esticada). */
export function dim(scene: Phaser.Scene, alpha = 0.75): Phaser.GameObjects.Image {
  const { width, height } = scene.scale;
  return scene.add.image(width / 2, height / 2, 'bar_back').setDisplaySize(width + 4, height + 4).setTint(0x000000).setAlpha(alpha).setInteractive();
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  icon?: string;
  font?: Font;
  sound?: string;
  key?: string;
}

/** Botão 9-slice com estados normal/pressionado/desabilitado. */
export class Button extends Phaser.GameObjects.Container {
  bg: Phaser.GameObjects.NineSlice;
  label: Phaser.GameObjects.BitmapText;
  ico: Phaser.GameObjects.Image | null = null;
  private enabled = true;
  private cb: () => void;
  private keyUp: string;
  private keyDown: string;

  constructor(scene: Phaser.Scene, x: number, y: number, str: string, cb: () => void, o: ButtonOpts = {}) {
    super(scene, x, y);
    const w = o.w ?? 200, h = o.h ?? 44;
    this.cb = cb;
    this.keyUp = o.key ?? 'button';
    this.keyDown = o.key ? o.key : 'button_down';
    this.bg = scene.add.nineslice(0, 0, this.keyUp, undefined, w, h, 8, 8, 8, 8);
    this.add(this.bg);
    const ix = o.icon ? -w / 2 + 22 : 0;
    if (o.icon) {
      this.ico = scene.add.image(ix, 0, 'icons', Manifest.icon(o.icon)).setScale(Math.min(1, (h - 10) / 32));
      this.add(this.ico);
    }
    this.label = scene.add.bitmapText(o.icon ? ix + 22 : 0, 0, o.font ?? 'ui', str, BASE[o.font ?? 'ui']).setOrigin(o.icon ? 0 : 0.5, 0.5);
    this.label.setTint(0xf0e6d0);
    this.add(this.label);
    this.setSize(w, h);
    this.bg.setInteractive({ useHandCursor: true });
    this.bg.on('pointerdown', () => {
      if (!this.enabled) return;
      this.bg.setTexture(this.keyDown);
      this.label.y = 1;
    });
    this.bg.on('pointerout', () => {
      this.bg.setTexture(this.keyUp);
      this.label.y = 0;
    });
    this.bg.on('pointerup', () => {
      this.bg.setTexture(this.keyUp);
      this.label.y = 0;
      if (!this.enabled) {
        AudioBus.play('ui_error', { volume: 0.5 });
        return;
      }
      AudioBus.play(o.sound ?? 'ui_click', { volume: 0.6, vary: 0.02 });
      this.cb();
    });
    scene.add.existing(this);
  }

  setEnabled(v: boolean): this {
    this.enabled = v;
    this.setAlpha(v ? 1 : 0.5);
    return this;
  }

  setLabel(s: string): this {
    this.label.setText(s);
    return this;
  }
}

/** Barra com fundo, preenchimento e moldura. */
export class Bar extends Phaser.GameObjects.Container {
  private fill: Phaser.GameObjects.Image;
  private ghost: Phaser.GameObjects.Image;
  private bw: number;
  private bh: number;
  private value = 1;
  private shown = 1;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fillKey: string) {
    super(scene, x, y);
    this.bw = w;
    this.bh = h;
    const back = scene.add.image(0, 0, 'bar_back').setOrigin(0, 0.5).setDisplaySize(w, h);
    this.ghost = scene.add.image(0, 0, 'fill_hp').setOrigin(0, 0.5).setDisplaySize(w, h - 4).setTint(0xffffff).setAlpha(0.55);
    this.fill = scene.add.image(0, 0, fillKey).setOrigin(0, 0.5).setDisplaySize(w, h - 4);
    const frame = scene.add.nineslice(w / 2, 0, 'bar_frame', undefined, w + 6, h + 6, 4, 4, 4, 4);
    this.add([back, this.ghost, this.fill, frame]);
    scene.add.existing(this);
  }

  set(frac: number): void {
    this.value = Math.max(0, Math.min(1, frac));
    this.fill.setDisplaySize(Math.max(0.01, this.bw * this.value), this.bh - 4);
  }

  /** Animação da "barra fantasma" que acompanha o dano. */
  tick(dt: number): void {
    if (this.shown > this.value) this.shown = Math.max(this.value, this.shown - dt * 0.6);
    else this.shown = this.value;
    this.ghost.setDisplaySize(Math.max(0.01, this.bw * this.shown), this.bh - 4);
  }
}

/** Alternador simples (esquerda/direita) para opções. */
export class Stepper extends Phaser.GameObjects.Container {
  private label: Phaser.GameObjects.BitmapText;
  constructor(scene: Phaser.Scene, x: number, y: number, w: number, title: string, getText: () => string, onStep: (dir: number) => void) {
    super(scene, x, y);
    const name = scene.add.bitmapText(-w / 2, 0, 'ui', title, 16).setOrigin(0, 0.5).setTint(0xd8c8a8);
    this.label = scene.add.bitmapText(w / 2 - 70, 0, 'ui', getText(), 16).setOrigin(0.5, 0.5);
    const left = scene.add.image(w / 2 - 140, 0, 'arrow').setFlipX(true).setScale(2.5).setInteractive({ useHandCursor: true });
    const right = scene.add.image(w / 2, 0, 'arrow').setScale(2.5).setInteractive({ useHandCursor: true });
    const step = (d: number) => {
      onStep(d);
      this.label.setText(getText());
      AudioBus.play('ui_select', { volume: 0.5 });
    };
    left.on('pointerup', () => step(-1));
    right.on('pointerup', () => step(1));
    this.add([name, this.label, left, right]);
    scene.add.existing(this);
  }
}

/** Carta (escolha de nível, loja): pedra em mosaico + moldura da raridade. */
export function card(scene: Phaser.Scene, x: number, y: number, w: number, h: number, rarity: string): Phaser.GameObjects.Container {
  const fill = scene.add.tileSprite(0, 0, w - 6, h - 6, 'stone_fill').setTint(0x9a90a8);
  const frame = scene.add.nineslice(0, 0, `card_${rarity}`, undefined, w, h, 10, 10, 10, 10);
  return scene.add.container(x, y, [fill, frame]).setSize(w, h);
}
