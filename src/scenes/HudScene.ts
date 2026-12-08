import Phaser from 'phaser';
import { COLORS } from '../config';
import { classDef } from '../data/classes';
import { skillDef } from '../data/skills';
import { Run } from '../systems/run';
import { Events } from '../core/events';
import { Input } from '../core/input';
import { AudioBus } from '../core/audio';
import { Settings } from '../core/settings';
import { Platform } from '../core/platform';
import { Manifest } from '../core/manifest';
import { Save } from '../core/save';
import { t } from '../core/i18n';
import { Bar, text } from '../ui/widgets';
import { Tutorial } from '../ui/tutorial';
import type { GameScene } from './GameScene';

interface RoundButton {
  c: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  pie: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.BitmapText;
}

/** HUD e controles de toque (sobreposto à cena de jogo). */
export class HudScene extends Phaser.Scene {
  private mode: 'hub' | 'run' = 'run';
  private hp!: Bar;
  private xp!: Bar;
  private ult!: Bar;
  private boss!: Bar;
  private bossName!: Phaser.GameObjects.BitmapText;
  private hpText!: Phaser.GameObjects.BitmapText;
  private levelText!: Phaser.GameObjects.BitmapText;
  private goldText!: Phaser.GameObjects.BitmapText;
  private roomText!: Phaser.GameObjects.BitmapText;
  private objText!: Phaser.GameObjects.BitmapText;
  private notice!: Phaser.GameObjects.BitmapText;
  private noticeQueue: { text: string; color: number }[] = [];
  private noticeT = 0;
  private bellArc!: Phaser.GameObjects.Sprite;
  private bellIcon!: Phaser.GameObjects.Image;
  private dash!: RoundButton;
  private ultBtn!: RoundButton;
  private potion!: RoundButton;
  private interact!: RoundButton;
  private slots: { id: string; icon: Phaser.GameObjects.Image; pie: Phaser.GameObjects.Sprite; frame: Phaser.GameObjects.Image }[] = [];
  private joyBase!: Phaser.GameObjects.Image;
  private joyKnob!: Phaser.GameObjects.Image;
  private joyId = -1;
  private joyOrigin = { x: 0, y: 0 };
  private joyHome = { x: 0, y: 0 };
  private joyVec = { x: 0, y: 0 };
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private redVignette!: Phaser.GameObjects.Image;
  private heartT = 0;
  private bellWas = 0;
  private skillCount = -1;
  private driving = false;
  private tutorial: Tutorial | null = null;
  private moved = 0;
  private lastPos: { x: number; y: number } | null = null;

  constructor() {
    super('Hud');
  }

  init(data: { mode: 'hub' | 'run' }): void {
    this.mode = data.mode;
    this.noticeQueue = [];
    this.noticeT = 0;
    this.slots = [];
    this.skillCount = -1;
    this.joyId = -1;
    this.tutorial = null;
    this.moved = 0;
    this.lastPos = null;
  }

  private get game_(): GameScene {
    return this.scene.get('Game') as GameScene;
  }

  create(): void {
    const W = this.scale.width, H = this.scale.height;
    const sa = Platform.safeArea();
    const k = W / Math.max(1, window.innerWidth);
    const L = 14 + sa.left * k, R = W - 14 - sa.right * k, T = 12 + sa.top * k, B = H - 12 - sa.bottom * k;
    const left = Settings.data.leftHanded;
    const bs = Settings.data.buttonScale;
    const ba = Settings.data.buttonAlpha;
    this.input.addPointer(3);

    this.redVignette = this.add.image(W / 2, H / 2, 'vignette_red').setDisplaySize(W, H).setAlpha(0);

    // retrato, vida, experiência, ultimate
    const c = classDef(Run.data.classId);
    this.add.image(L + 34, T + 34, 'portrait_frame').setScale(0.9);
    this.add.image(L + 34, T + 34, c.portrait).setScale(1.4);
    this.hp = new Bar(this, L + 80, T + 16, 220, 16, 'fill_hp');
    this.hpText = text(this, L + 190, T + 16, '', 'ui_small');
    this.xp = new Bar(this, L + 80, T + 38, 220, 10, 'fill_xp');
    this.ult = new Bar(this, L + 80, T + 54, 150, 8, 'fill_ult');
    this.levelText = text(this, L + 34, T + 76, '', 'ui_small');
    this.goldText = text(this, R - 70, T + 16, '', 'ui', 1, 0);
    this.add.image(R - 84, T + 16, 'icons', Manifest.icon(this.mode === 'hub' ? 'ic_ash' : 'ic_gold')).setScale(0.75);

    // objetivo e sala
    this.objText = text(this, W / 2, T + 14, '', 'goth').setTint(0xf0e0c0);
    this.roomText = text(this, W / 2, T + 36, '', 'ui_small').setTint(0xa898b8);
    this.notice = text(this, W / 2, H * 0.3, '', 'goth').setAlpha(0).setMaxWidth(W * 0.7).setCenterAlign();

    // chefe
    this.boss = new Bar(this, W / 2 - 200, T + 66, 400, 14, 'fill_boss').setVisible(false);
    this.bossName = text(this, W / 2, T + 52, '', 'goth').setVisible(false).setTint(0xff9a7a);

    // pausa
    const pause = this.add.image(R - 18, T + 46, 'btn_round').setScale(0.42).setInteractive({ useHandCursor: true });
    this.add.image(R - 18, T + 46, 'ic_pause').setScale(1);
    pause.on('pointerdown', () => {
      AudioBus.play('ui_open', { volume: 0.6 });
      this.game_.pause();
    });

    // controles: joystick no lado esquerdo (ou direito no modo canhoto)
    const jx = left ? R - 110 : L + 110, jy = B - 100;
    this.joyHome = { x: jx, y: jy };
    this.joyBase = this.add.image(jx, jy, 'joy_base').setScale(1.25 * bs).setAlpha(Settings.data.joystickFixed ? ba * 0.8 : 0.35);
    this.joyKnob = this.add.image(jx, jy, 'joy_knob').setScale(1.25 * bs).setAlpha(ba);

    // botões de ação do outro lado
    const side = left ? -1 : 1;
    const ax = left ? L + 76 : R - 76, ay = B - 76;
    this.dash = this.roundButton(ax, ay, 'act_dash', 1.15 * bs, ba, () => (Input.dash = true));
    this.ultBtn = this.roundButton(ax - side * 112, ay + 6, c.ultIcon, 0.95 * bs, ba, () => (Input.ult = true));
    this.potion = this.roundButton(ax - side * 30, ay - 104, 'act_potion', 0.72 * bs, ba, () => (Input.potion = true));
    this.interact = this.roundButton(ax - side * 120, ay - 100, 'ic_book', 0.9 * bs, ba, () => (Input.interact = true));
    this.interact.c.setVisible(false);
    if (this.mode === 'hub') {
      this.dash.c.setVisible(false);
      this.ultBtn.c.setVisible(false);
      this.potion.c.setVisible(false);
      this.ult.setVisible(false);
      this.xp.setVisible(false);
      this.hp.setVisible(false);
      this.hpText.setVisible(false);
      this.objText.setText(t('hub.title'));
      this.roomText.setText(t('hub.penance', { n: Save.meta.penance }));
    }

    // indicador da Badalada
    this.bellArc = this.add.sprite(W / 2, B - 34, 'badalada_arc', 0).setScale(0.8);
    this.bellIcon = this.add.image(W / 2, B - 34, 'bell_small').setScale(1);
    this.bellArc.setVisible(this.mode === 'run');
    this.bellIcon.setVisible(this.mode === 'run');

    // toque: joystick flutuante
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.joyId !== -1 || over.length > 0) return;
      const inZone = left ? p.x > W * 0.55 : p.x < W * 0.45;
      if (!inZone || p.y < T + 90) return;
      this.joyId = p.id;
      const fixed = Settings.data.joystickFixed;
      this.joyOrigin = fixed ? { ...this.joyHome } : { x: p.x, y: p.y };
      this.joyBase.setPosition(this.joyOrigin.x, this.joyOrigin.y).setAlpha(ba * 0.8);
      this.moveJoy(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.joyId) this.moveJoy(p);
    });
    const up = (p: Phaser.Input.Pointer) => {
      if (p.id !== this.joyId) return;
      this.joyId = -1;
      this.joyVec = { x: 0, y: 0 };
      this.joyBase.setPosition(this.joyHome.x, this.joyHome.y).setAlpha(Settings.data.joystickFixed ? ba * 0.8 : 0.35);
      this.joyKnob.setPosition(this.joyHome.x, this.joyHome.y);
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);

    // teclado (desktop / testes)
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,Q,E,F,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown-SPACE', () => (Input.dash = true));
    kb.on('keydown-Q', () => (Input.ult = true));
    kb.on('keydown-E', () => (Input.potion = true));
    kb.on('keydown-F', () => (Input.interact = true));
    kb.on('keydown-ESC', () => this.game_.pause());

    // eventos
    Events.on('notice', (n) => this.pushNotice(n.text, n.color ?? 0xf0e0c0));
    Events.on('objective', (o) => this.objText.setText(o.text));
    Events.on('bossSpawned', (b) => {
      this.boss.setVisible(true);
      this.boss.set(1);
      this.bossName.setVisible(true).setText(b.name);
    });
    Events.on('bossHp', (b) => this.boss.set(b.hp / b.maxHp));
    Events.on('bossDefeated', () => {
      this.boss.setVisible(false);
      this.bossName.setVisible(false);
    });
    Events.on('playerDamaged', () => {
      this.redVignette.setAlpha(0.8);
      this.tweens.add({ targets: this.redVignette, alpha: 0, duration: 400 });
    });
    Events.on('levelUp', () => AudioBus.play('levelup'));
    Events.on('enemyKilled', () => {
      if (Run.data.kills === 1) {
        if (Save.unlockAchievement('first_blood')) this.pushNotice(t('ach.first_blood'), COLORS.gold);
      }
    });
    if (this.mode === 'run' && Tutorial.active) {
      const at = (b: RoundButton) => ({ x: b.c.x, y: b.c.y });
      this.tutorial = new Tutorial(this, {
        joystick: () => this.joyHome,
        dash: () => at(this.dash),
        ult: () => at(this.ultBtn),
        potion: () => at(this.potion),
        interact: () => (this.interact.c.visible ? at(this.interact) : null),
        bell: () => ({ x: this.bellArc.x, y: this.bellArc.y }),
        playerMoved: () => this.moved,
      }, T + 112);
      // avisos descem para não ficarem por baixo do painel do tutorial
      this.notice.setY(H * 0.42);
    }
    if (this.mode === 'run') this.roomText.setText(t('hud.room', { r: Run.data.roomIndex + 1, f: Run.data.floor }) + ' · ' + t(`floor.${Run.data.floor}`));
  }

  private roundButton(x: number, y: number, iconKey: string, scale: number, alpha: number, fn: () => void): RoundButton {
    const bg = this.add.image(0, 0, 'btn_round');
    const icon = this.add.image(0, 0, 'icons', Manifest.icon(iconKey)).setScale(1.3);
    const pie = this.add.sprite(0, 0, 'cooldown', 23).setScale(0.95);
    const label = text(this, 26, 26, '', 'ui');
    const c = this.add.container(x, y, [bg, icon, pie, label]).setScale(scale).setAlpha(alpha);
    bg.setInteractive();
    bg.on('pointerdown', () => {
      fn();
      c.setScale(scale * 0.92);
      Platform.haptic('light');
    });
    const release = () => c.setScale(scale);
    bg.on('pointerup', release);
    bg.on('pointerout', release);
    return { c, bg, icon, pie, label };
  }

  private moveJoy(p: Phaser.Input.Pointer): void {
    const max = 46 * Settings.data.buttonScale;
    let dx = p.x - this.joyOrigin.x, dy = p.y - this.joyOrigin.y;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx = (dx / d) * max;
      dy = (dy / d) * max;
    }
    this.joyKnob.setPosition(this.joyOrigin.x + dx, this.joyOrigin.y + dy);
    const s = Settings.data.sensitivity;
    const dead = 0.12;
    const m = Math.min(1, (d / max) * s);
    this.joyVec = m < dead ? { x: 0, y: 0 } : { x: (dx / (d || 1)) * m, y: (dy / (d || 1)) * m };
  }

  private pushNotice(text_: string, color: number): void {
    if (this.noticeQueue.length > 3) this.noticeQueue.shift();
    if (this.noticeQueue.some((n) => n.text === text_) || this.notice.text === text_) return;
    this.noticeQueue.push({ text: text_, color });
  }

  update(_t: number, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const k = this.keys;
    let kx = 0, ky = 0;
    if (k.A.isDown || k.LEFT.isDown) kx -= 1;
    if (k.D.isDown || k.RIGHT.isDown) kx += 1;
    if (k.W.isDown || k.UP.isDown) ky -= 1;
    if (k.S.isDown || k.DOWN.isDown) ky += 1;
    if (kx || ky) {
      const n = Math.hypot(kx, ky);
      Input.moveX = kx / n;
      Input.moveY = ky / n;
      this.driving = true;
    } else if (this.joyId !== -1) {
      Input.moveX = this.joyVec.x;
      Input.moveY = this.joyVec.y;
      this.driving = true;
    } else if (this.driving) {
      // soltou o controle: para (sem sobrescrever outras fontes de entrada a cada quadro)
      Input.moveX = 0;
      Input.moveY = 0;
      this.driving = false;
    }

    // avisos
    if (this.noticeT > 0) {
      this.noticeT -= dt;
      this.notice.setAlpha(Math.min(1, this.noticeT * 2.5));
    } else if (this.noticeQueue.length) {
      const n = this.noticeQueue.shift()!;
      this.notice.setText(n.text).setTint(n.color).setAlpha(1).setScale(1.25);
      this.tweens.add({ targets: this.notice, scale: 1, duration: 200, ease: 'Back.easeOut' });
      this.noticeT = 2.2;
    }

    const g = this.game_;
    if (!g?.w) return;
    const d = Run.data;
    const st = Run.stats;

    // interação disponível
    const near = g.near;
    this.interact.c.setVisible(!!near);
    if (near) this.interact.icon.setFrame(Manifest.icon(near.icon));

    if (this.mode === 'hub') {
      this.goldText.setText(String(Save.meta.ashes));
      return;
    }

    if (this.tutorial) {
      const p = g.w.player;
      if (this.lastPos) this.moved += Math.hypot(p.x - this.lastPos.x, p.y - this.lastPos.y);
      this.lastPos = { x: p.x, y: p.y };
      this.tutorial.update(dt);
    }

    this.hp.set(d.hp / st.maxHp);
    this.hp.tick(dt);
    this.hpText.setText(`${Math.ceil(d.hp)}/${st.maxHp}`);
    this.xp.set(d.xp / Run.xpToNext());
    this.ult.set(d.ult / 100);
    this.levelText.setText(t('hud.level', { n: d.level }));
    this.goldText.setText(String(d.gold));
    this.boss.tick(dt);

    // perigo: vinheta vermelha e batimento
    const low = d.hp / st.maxHp < 0.3 && d.hp > 0;
    if (low) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.9;
        AudioBus.play('heartbeat', { volume: 0.5 });
        this.redVignette.setAlpha(0.55);
        this.tweens.add({ targets: this.redVignette, alpha: 0.2, duration: 600 });
      }
    }

    // Badalada
    const bp = g.w.skills.bellProgress;
    this.bellArc.setFrame(Math.min(24, Math.floor(bp * 24)));
    if (bp < this.bellWas) {
      this.bellIcon.setScale(1.5);
      this.tweens.add({ targets: this.bellIcon, scale: 1, duration: 250, ease: 'Back.easeOut' });
    }
    this.bellWas = bp;

    // botões
    const dashFrac = g.w.player.dashCharges >= st.dashCharges ? 1 : g.w.player.dashRecharge / 2.4;
    this.dash.pie.setFrame(g.w.player.dashCharges > 0 ? 23 : Math.floor(dashFrac * 23));
    this.dash.label.setText(String(g.w.player.dashCharges));
    const ready = d.ult >= 100;
    this.ultBtn.bg.setTexture(ready ? 'btn_round_ready' : 'btn_round');
    this.ultBtn.pie.setFrame(Math.floor((d.ult / 100) * 23));
    this.ultBtn.icon.setAlpha(ready ? 1 : 0.6);
    this.potion.label.setText(String(d.potion));
    this.potion.icon.setAlpha(d.potion > 0 ? 1 : 0.4);

    // espaços de habilidade
    if (this.skillCount !== d.skills.length) this.buildSlots();
    for (const s of this.slots) s.pie.setFrame(Math.floor(g.w.skills.cooldownFrac(s.id) * 23));
  }

  private buildSlots(): void {
    for (const s of this.slots) {
      s.icon.destroy();
      s.pie.destroy();
      s.frame.destroy();
    }
    this.slots = [];
    const d = Run.data;
    this.skillCount = d.skills.length;
    const W = this.scale.width, H = this.scale.height;
    const n = d.skills.length;
    const x0 = W / 2 - ((n - 1) * 36) / 2 - 0;
    d.skills.forEach((s, i) => {
      const x = x0 + i * 36, y = H - 84;
      const frame = this.add.image(x, y, 'slot').setScale(0.8);
      const icon = this.add.image(x, y, 'icons', Manifest.icon(skillDef(s.id).icon)).setScale(0.85);
      const pie = this.add.sprite(x, y, 'cooldown', 23).setScale(0.45);
      this.slots.push({ id: s.id, icon, pie, frame });
    });
  }
}
