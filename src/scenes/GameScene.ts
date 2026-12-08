import Phaser from 'phaser';
import { installHaptics } from '../core/haptics';
import { COLORS, DEPTH } from '../config';
import { floorDef } from '../data/floors';
import type { ClassId } from '../data/types';
import { Run } from '../systems/run';
import { Grid } from '../systems/grid';
import { FxPool, DamageNumbers, LightMap, Juice } from '../systems/fx';
import { Player } from '../entities/player';
import { EnemyManager } from '../systems/enemies';
import { Bullets } from '../systems/bullets';
import { Pickups } from '../systems/pickups';
import { Skills } from '../systems/skills';
import { Allies } from '../systems/allies';
import { Zones } from '../systems/zones';
import { Boss } from '../systems/boss';
import { RoomRuntime, type Interactable } from '../systems/room';
import type { World } from '../systems/world';
import { Events } from '../core/events';
import { Input } from '../core/input';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { t } from '../core/i18n';

export interface GameData {
  mode: 'hub' | 'run';
}

/** Cena de jogo: hub (Campanário) ou uma sala da run. */
export class GameScene extends Phaser.Scene {
  w!: World;
  mode: 'hub' | 'run' = 'run';
  near: Interactable | null = null;
  private deadT = 0;
  private leaving = false;
  private modalOpen = false;
  private finished = false;
  private onBossDefeated = (): void => this.bossDefeated();

  constructor() {
    super('Game');
  }

  init(data: GameData): void {
    this.mode = data.mode ?? 'run';
    this.deadT = 0;
    this.leaving = false;
    this.modalOpen = false;
    this.finished = false;
    this.near = null;
  }

  create(): void {
    for (const k of ['LevelUp', 'Pause', 'Shop', 'Event', 'Forge', 'Library', 'Options']) if (this.scene.isActive(k) || this.scene.isPaused(k) || this.scene.isSleeping(k)) this.scene.stop(k);
    Events.clear();
    installHaptics();
    Input.reset();
    AudioBus.attach(this);
    const hub = this.mode === 'hub';
    if (hub) {
      const meta = Save.meta;
      Run.start(meta.lastClass, meta.penance);
    }
    const roomId = hub ? 'hub' : Run.roomId;
    const ambient = hub ? COLORS.ambient : roomId.endsWith('_chefe') ? COLORS.ambientBoss : floorDef(Run.data.floor).ambient;

    const w = { scene: this, time: 0, peaceful: hub, boss: null } as unknown as World;
    this.w = w;
    w.grid = new Grid(1, 1);
    w.fx = new FxPool(this);
    w.nums = new DamageNumbers(this);
    w.juice = new Juice(this);
    w.lights = new LightMap(this, ambient);
    w.room = new RoomRuntime(w, roomId);
    w.player = new Player(w, w.room.start.x, w.room.start.y);
    w.enemies = new EnemyManager(w);
    w.bullets = new Bullets(w);
    w.pickups = new Pickups(w);
    w.zones = new Zones(w);
    w.allies = new Allies(w);
    w.skills = new Skills(w);

    const cam = this.cameras.main;
    const bw = Math.max(w.room.pixelWidth, cam.width), bh = Math.max(w.room.pixelHeight, cam.height);
    cam.setBounds((w.room.pixelWidth - bw) / 2, (w.room.pixelHeight - bh) / 2, bw, bh);
    cam.setBackgroundColor(0x07060a);
    cam.startFollow(w.player.sprite, true, 0.14, 0.14, 0, 20);
    cam.setRoundPixels(true);
    this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDisplaySize(cam.width, cam.height).setDepth(DEPTH.vignette).setAlpha(0.7);
    cam.fadeIn(350, 0, 0, 0);

    // eventos vindos dos interagíveis
    this.events.on('openShop', () => this.openModal('Shop'));
    this.events.on('openEvent', () => this.openModal('Event'));
    this.events.on('openForge', () => this.openModal('Forge'));
    this.events.on('openLibrary', () => this.openModal('Library'));
    this.events.on('chooseClass', (c: ClassId) => this.chooseClass(c));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      w.room.destroy();
      this.events.off('openShop');
      this.events.off('openEvent');
      this.events.off('openForge');
      this.events.off('openLibrary');
      this.events.off('chooseClass');
    });
    Events.on('bossDefeated', this.onBossDefeated);
    Events.on('pauseRequest', () => this.pause());

    this.scene.launch('Hud', { mode: this.mode });
    this.scene.bringToTop('Hud');

    if (hub) {
      AudioBus.playMusic('mus_hub');
      return;
    }

    // aliados permanentes (Exército do Sino) acompanham o jogador
    if (Run.evolved('legion')) for (let i = 0; i < 4; i++) w.allies.spawn(w.player.x + (i - 1.5) * 24, w.player.y - 20, 18, 9999, 'exercito');

    Run.save();
    Events.emit('roomEntered', { index: Run.data.roomIndex });
    const kind = w.room.def.kind;
    if (kind === 'boss') {
      AudioBus.playMusic('mus_boss');
      cam.stopFollow();
      cam.pan(w.room.bossPos.x, w.room.bossPos.y, 700, 'Sine.easeInOut');
      this.time.delayedCall(900, () => {
        w.boss = new Boss(w, floorDef(Run.data.floor).boss, w.room.bossPos.x, w.room.bossPos.y);
        w.room.begin();
      });
      this.time.delayedCall(2100, () => cam.startFollow(w.player.sprite, true, 0.14, 0.14, 0, 20));
    } else {
      AudioBus.playMusic(kind === 'event' ? 'amb_chant' : floorDef(Run.data.floor).music);
      this.time.delayedCall(kind === 'combat' ? 900 : 100, () => w.room.begin());
    }
  }

  update(_time: number, deltaMs: number): void {
    const w = this.w;
    let dt = Math.min(deltaMs / 1000, 1 / 20);
    if (w.juice.hitstop > 0) {
      w.juice.hitstop -= dt;
      dt *= 0.08;
    }
    w.time += dt;
    if (this.mode === 'run' && !w.player.dead) Run.data.time += dt;

    w.player.update(dt);
    w.enemies.update(dt);
    w.boss?.update(dt);
    w.allies.update(dt);
    w.skills.update(dt);
    w.bullets.update(dt);
    w.pickups.update(dt);
    w.zones.update(dt);
    w.room.update(dt);
    w.fx.update();
    w.nums.update(dt);
    w.lights.update(dt);

    this.near = w.player.dead ? null : w.room.nearestInteractable();
    if (Input.interact) {
      Input.interact = false;
      if (this.near) this.near.use();
    }

    if (this.leaving) return;

    if (this.mode === 'run') {
      if (w.player.dead) {
        this.deadT += deltaMs / 1000;
        if (this.deadT > 2.2) this.finish(false);
        return;
      }
      if (w.pickups.pendingLevels > 0 && !this.modalOpen && !w.boss?.dead && w.room.exitTo === null) {
        w.pickups.pendingLevels--;
        this.openModal('LevelUp');
        return;
      }
    }
    if (w.room.exitTo) this.leaveRoom();
  }

  /** Abre um modal e pausa o jogo. */
  openModal(key: string, data: object = {}): void {
    if (this.modalOpen) return;
    this.modalOpen = true;
    Input.reset();
    this.scene.pause();
    this.scene.pause('Hud');
    this.scene.setVisible(false, 'Hud');
    AudioBus.duck(true);
    this.scene.launch(key, data);
    this.scene.bringToTop(key);
  }

  /** Chamado pelos modais ao fechar. */
  closeModal(): void {
    this.modalOpen = false;
    AudioBus.duck(false);
    this.scene.resume();
    this.scene.resume('Hud');
    this.scene.setVisible(true, 'Hud');
    Run.recalc();
  }

  pause(): void {
    if (!this.modalOpen && !this.leaving && !this.w.player.dead) this.openModal('Pause');
  }

  private chooseClass(c: ClassId): void {
    const meta = Save.meta;
    if (!meta.unlocked.includes(c)) {
      Events.emit('notice', { text: t(c === 'coveiro' ? 'hub.unlock_floor1' : 'hub.unlock_floor2'), color: 0xb8b8c8 });
      AudioBus.play('ui_error');
      return;
    }
    if (meta.lastClass === c) {
      Events.emit('notice', { text: t(`class.${c}.desc`) });
      return;
    }
    meta.lastClass = c;
    Save.saveMeta();
    AudioBus.play('ui_confirm');
    this.leaving = true;
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ mode: 'hub' }));
  }

  private bossDefeated(): void {
    const meta = Save.meta;
    const f = Run.data.floor;
    if (f === 1 && !meta.unlocked.includes('coveiro')) meta.unlocked.push('coveiro');
    if (f === 2 && !meta.unlocked.includes('penitente')) meta.unlocked.push('penitente');
    Save.saveMeta();
    AudioBus.playMusic(floorDef(f).music, 2500);
  }

  private leaveRoom(): void {
    this.leaving = true;
    const w = this.w;
    const cam = this.cameras.main;
    Input.reset();
    if (this.mode === 'hub') {
      // portal: começa uma nova run
      const meta = Save.meta;
      Run.start(meta.lastClass, meta.penance);
      meta.runs++;
      Save.saveMeta();
      Run.save();
      cam.fadeOut(500, 0, 0, 0);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ mode: 'run' }));
      return;
    }
    const d = Run.data;
    const door = w.room.exitTo!;
    if (w.room.def.kind === 'boss') {
      if (d.floor >= 3) {
        this.finish(true);
        return;
      }
      d.floor++;
      Run.planFloor();
      d.reward = null;
      w.player.heal(Run.stats.maxHp * 0.3, false);
      Events.emit('notice', { text: t('notice.floor_clear'), color: COLORS.gold });
    } else {
      d.reward = door.reward;
      d.roomIndex++;
    }
    d.hp = Math.max(1, d.hp);
    Run.save();
    cam.fadeOut(450, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ mode: 'run' }));
  }

  /** Fim da run (vitória ou derrota). */
  finish(victory: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.leaving = true;
    const cam = this.cameras.main;
    AudioBus.playMusic(victory ? 'mus_victory' : 'mus_defeat', 600);
    cam.fadeOut(900, victory ? 40 : 20, victory ? 30 : 0, victory ? 10 : 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.stop('Hud');
      this.scene.start('Results', { victory });
    });
  }

  /** Abandonar pela pausa. */
  abandon(): void {
    this.closeModal();
    Run.data.hp = 0;
    this.w.player.die();
  }
}
