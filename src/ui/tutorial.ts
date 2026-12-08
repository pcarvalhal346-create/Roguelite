import Phaser from 'phaser';
import { Events } from '../core/events';
import { Save } from '../core/save';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Platform } from '../core/platform';
import { t } from '../core/i18n';
import { Button, panel, text } from './widgets';

type Target = { x: number; y: number; scale?: number; drag?: boolean } | null;

interface Step {
  id: string;
  /** Alvo apontado pela mão (posição na tela do HUD). */
  target: () => Target;
  /** Conclui o passo. `t` = segundos desde que o passo apareceu. */
  done: (t: number) => boolean;
  /** Para dicas: quando a dica deve aparecer. */
  when?: () => boolean;
}

export interface TutorialHooks {
  joystick: () => { x: number; y: number };
  dash: () => { x: number; y: number };
  ult: () => { x: number; y: number };
  potion: () => { x: number; y: number };
  interact: () => { x: number; y: number } | null;
  bell: () => { x: number; y: number };
  playerMoved: () => number;
}

/**
 * Tutorial da primeira partida: passos guiados (andar, ataques automáticos, sino,
 * esquiva, almas) e dicas que aparecem uma vez quando a situação surge
 * (ultimate pronta, vida baixa, interação, sala purificada). O progresso fica em
 * Save.meta, por isso sobrevive à troca de sala (o HUD é recriado a cada sala).
 */
export class Tutorial {
  private scene: Phaser.Scene;
  private box: Phaser.GameObjects.Container;
  private label: Phaser.GameObjects.BitmapText;
  private hand: Phaser.GameObjects.Sprite;
  private ring: Phaser.GameObjects.Sprite;
  private skip: Button;
  private current: Step | null = null;
  private stepT = 0;
  private gap = 0.6;
  private flags = { bell: false, dash: false, level: false, kills: 0, cleared: false, potion: false };
  private steps: Step[];
  private tips: Step[];
  private handTween: Phaser.Tweens.Tween | null = null;
  private lastTarget = '';

  static get active(): boolean {
    return Save.meta.tutorial < 5 || Save.meta.tips.length < 4;
  }

  constructor(scene: Phaser.Scene, h: TutorialHooks, top: number) {
    this.scene = scene;
    const W = scene.scale.width;
    const touch = scene.sys.game.device.input.touch;
    const k = (id: string) => `tut.${id}${touch ? '' : '_kb'}`;
    this.keyOf = k;
    const ultReady = () => Run.data.ult >= 100;
    this.steps = [
      { id: 'move', target: () => ({ ...h.joystick(), drag: true }), done: () => h.playerMoved() > 160 },
      { id: 'auto', target: () => null, done: (s) => s > 5 || this.flags.kills >= 3 },
      { id: 'bell', target: () => ({ ...h.bell(), scale: 0.9 }), done: (s) => this.flags.bell || s > 8 },
      { id: 'dash', target: () => h.dash(), done: () => this.flags.dash },
      { id: 'souls', target: () => null, done: (s) => this.flags.level || s > 9 },
    ];
    this.tips = [
      { id: 'ult', when: ultReady, target: () => h.ult(), done: (s) => !ultReady() || s > 10 },
      { id: 'potion', when: () => Run.data.hp < Run.stats.maxHp * 0.5 && Run.data.potion > 0, target: () => ({ ...h.potion(), scale: 0.8 }), done: (s) => this.flags.potion || s > 8 },
      { id: 'interact', when: () => !!h.interact(), target: () => h.interact(), done: (s) => !h.interact() || s > 8 },
      { id: 'doors', when: () => this.flags.cleared, target: () => null, done: (s) => s > 6 },
    ];

    const y = top;
    this.box = panel(scene, W / 2, y, 540, 58).setDepth(50).setAlpha(0);
    this.label = text(scene, 0, -2, '', 'ui').setMaxWidth(500).setCenterAlign();
    this.box.add(this.label);
    this.skip = new Button(scene, W / 2 + 270 - 60, y + 44, t('tut.skip'), () => this.finish(), { w: 120, h: 26, font: 'ui_small', sound: 'ui_back' });
    this.skip.setDepth(50).setVisible(false);
    this.ring = scene.add.sprite(0, 0, 'tut_ring').play('tut_ring:pulse').setDepth(49).setVisible(false);
    this.hand = scene.add.sprite(0, 0, 'tut_hand').play('tut_hand:tap').setOrigin(0.3, 0).setScale(1.5).setDepth(51).setVisible(false);

    Events.on('badalada', () => (this.flags.bell = true));
    Events.on('dash', () => (this.flags.dash = true));
    Events.on('levelUp', () => (this.flags.level = true));
    Events.on('enemyKilled', () => this.flags.kills++);
    Events.on('roomCleared', () => (this.flags.cleared = true));
    Events.on('potion', () => (this.flags.potion = true));
  }

  private keyOf: (id: string) => string;

  update(dt: number): void {
    const m = Save.meta;
    if (!this.current) {
      this.gap -= dt;
      if (this.gap > 0) return;
      if (m.tutorial < this.steps.length) this.show(this.steps[m.tutorial]);
      else {
        const tip = this.tips.find((s) => !m.tips.includes(s.id) && s.when?.());
        if (tip) this.show(tip);
      }
      return;
    }
    this.stepT += dt;
    this.point(this.current.target());
    if (this.stepT > 0.8 && this.current.done(this.stepT)) this.complete();
  }

  private show(s: Step): void {
    this.current = s;
    this.stepT = 0;
    this.lastTarget = '';
    this.flags.bell = this.flags.dash = this.flags.level = this.flags.potion = false;
    this.label.setText(t(this.keyOf(s.id)));
    const fit = Math.max(1, Math.min(2, Math.ceil(this.label.height / 22)));
    this.box.setScale(1, 1);
    (this.box.list[0] as Phaser.GameObjects.TileSprite).setSize(532, 50 + (fit - 1) * 18);
    (this.box.list[1] as Phaser.GameObjects.NineSlice).setSize(540, 58 + (fit - 1) * 18);
    this.box.setAlpha(0).setY(this.box.y);
    this.scene.tweens.add({ targets: this.box, alpha: 1, duration: 220 });
    this.skip.setVisible(Save.meta.tutorial < this.steps.length);
    AudioBus.play('ui_open', { volume: 0.4 });
    Platform.haptic('tick');
  }

  private point(tg: Target): void {
    const key = tg ? `${Math.round(tg.x)},${Math.round(tg.y)},${tg.drag ? 1 : 0}` : '';
    if (key === this.lastTarget) return;
    this.lastTarget = key;
    this.handTween?.stop();
    this.handTween = null;
    if (!tg) {
      this.hand.setVisible(false);
      this.ring.setVisible(false);
      return;
    }
    this.ring.setVisible(!tg.drag).setPosition(tg.x, tg.y).setScale(tg.scale ?? 1.1);
    this.hand.setVisible(true).setPosition(tg.x, tg.y + 14);
    if (tg.drag) {
      this.hand.setFrame(1).anims.pause();
      this.handTween = this.scene.tweens.add({
        targets: this.hand, x: { from: tg.x - 46, to: tg.x + 46 }, y: { from: tg.y + 18, to: tg.y + 4 },
        duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    } else {
      this.hand.anims.resume();
      this.handTween = this.scene.tweens.add({ targets: this.hand, y: tg.y + 22, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private complete(): void {
    const s = this.current!;
    const m = Save.meta;
    if (this.steps.includes(s)) m.tutorial = Math.max(m.tutorial, this.steps.indexOf(s) + 1);
    else if (!m.tips.includes(s.id)) m.tips.push(s.id);
    Save.saveMeta();
    this.current = null;
    this.gap = 0.7;
    this.point(null);
    this.skip.setVisible(false);
    this.scene.tweens.add({ targets: this.box, alpha: 0, duration: 200 });
    AudioBus.play('ui_confirm', { volume: 0.35 });
  }

  /** Pular: marca tudo como visto. */
  finish(): void {
    const m = Save.meta;
    m.tutorial = this.steps.length;
    for (const s of this.tips) if (!m.tips.includes(s.id)) m.tips.push(s.id);
    Save.saveMeta();
    this.current = null;
    this.point(null);
    this.skip.setVisible(false);
    this.box.setAlpha(0);
  }
}
