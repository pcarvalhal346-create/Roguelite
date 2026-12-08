import Phaser from 'phaser';
import { DEPTH, TILE, COLORS } from '../config';
import { roomDef } from '../data/rooms';
import { floorDef } from '../data/floors';
import { RELICS } from '../data/relics';
import type { RoomDef, ObjectiveKind } from '../data/types';
import { Run } from './run';
import { Grid } from './grid';
import { Waves } from './waves';
import { Events } from '../core/events';
import { AudioBus } from '../core/audio';
import { Manifest } from '../core/manifest';
import { Save, type RewardKind } from '../core/save';
import { fxRng } from '../core/rng';
import { t } from '../core/i18n';
import type { World } from './world';
import type { Light } from './fx';

const TI = { floor: [0, 1, 2, 3], shadow: [4, 5], top: 6, face: [7, 8], void: 9, liquid: [10, 11], bones: 12, blood: 13, sigil: 14, edge: 15 };
const WALLS = new Set(['#', 'T', 'D', 'E', 'z']);

export interface Interactable {
  x: number;
  y: number;
  r: number;
  kind: string;
  icon: string;
  enabled: boolean;
  use: () => void;
}

interface ObjectiveTarget {
  x: number;
  y: number;
  done: boolean;
  hold: number;
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Sprite;
  light: Light | null;
  spawnT: number;
}

interface Door {
  col: number;
  x: number;
  gate: Phaser.GameObjects.Sprite;
  reward: RewardKind;
  icon: Phaser.GameObjects.Image | null;
  frame: Phaser.GameObjects.Image | null;
  open: boolean;
}

interface Crate {
  x: number;
  y: number;
  cx: number;
  cy: number;
  sprite: Phaser.GameObjects.Sprite;
  broken: boolean;
}

export interface Soul {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  wp: number;
  sprite: Phaser.GameObjects.Sprite;
  light: Light;
  respawn: number;
  hurtT: number;
}

const DEF_REWARD_ICON: Record<RewardKind, string> = { gold: 'ic_gold', relic: 'rl_13', heal: 'ic_heal', upgrade: 'ic_book', ashes: 'ic_ash' };

/** Sala desenhada à mão em execução: tiles, props, objetivo, portas e recompensa. */
export class RoomRuntime {
  def: RoomDef;
  grid: Grid;
  start = { x: 0, y: 0 };
  bossPos = { x: 0, y: 0 };
  spawns: { x: number; y: number }[] = [];
  route: { x: number; y: number }[] = [];
  interactables: Interactable[] = [];
  doors: Door[] = [];
  waves!: Waves;
  soul: Soul | null = null;
  objective: ObjectiveKind | 'boss' | 'none' = 'none';
  goal = 0;
  progress = 0;
  cleared = false;
  exitTo: Door | null = null;
  width: number;
  height: number;
  private targets: ObjectiveTarget[] = [];
  private crates: Crate[] = [];
  private w: World;
  private kills = 0;
  private objText = '';
  private chest: Phaser.GameObjects.Sprite | null = null;
  private onKill = (): void => {
    this.kills++;
  };

  constructor(w: World, id: string) {
    this.w = w;
    this.def = roomDef(id);
    const map = this.def.map;
    this.height = map.length;
    this.width = map[0].length;
    this.grid = new Grid(this.width, this.height);
    w.grid = this.grid;
    this.build();
    Events.on('enemyKilled', this.onKill);
  }

  destroy(): void {
    Events.off('enemyKilled', this.onKill);
  }

  private tilesKey(): string {
    if (this.def.kind === 'hub') return 'tiles_hub';
    return floorDef(Run.data.floor).tiles;
  }

  private ch(x: number, y: number): string {
    if (y < 0 || y >= this.height || x < 0 || x >= this.width) return '#';
    return this.def.map[y][x];
  }

  private hash(x: number, y: number): number {
    let h = (x * 374761393 + y * 668265263 + this.def.id.length * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  private build(): void {
    const w = this.w;
    const scene = w.scene;
    const W = this.width, H = this.height;
    const base: number[][] = [];
    const deco: number[][] = [];
    for (let y = 0; y < H; y++) {
      base.push([]);
      deco.push([]);
      for (let x = 0; x < W; x++) {
        const c = this.ch(x, y);
        const r = this.hash(x, y);
        let tile = TI.floor[r < 0.55 ? 0 : r < 0.8 ? 1 : r < 0.93 ? 2 : 3];
        let d = -1;
        if (WALLS.has(c)) {
          const below = this.ch(x, y + 1);
          if (y < H - 1 && !WALLS.has(below) && below !== ' ') tile = TI.face[r < 0.7 ? 0 : 1];
          else tile = y === 0 ? TI.edge : TI.top;
          this.grid.set(x, y, 2);
        } else if (c === ' ') {
          tile = TI.void;
          this.grid.set(x, y, 1);
        } else if (c === 'w') {
          tile = TI.liquid[(x + y) % 2];
          this.grid.set(x, y, 1);
        } else {
          if (WALLS.has(this.ch(x, y - 1))) tile = TI.shadow[r < 0.5 ? 0 : 1];
          if (c === 'x') d = TI.bones;
          else if (c === 'r') d = TI.blood;
          else if (c === 'o') d = TI.sigil;
        }
        base[y].push(tile);
        deco[y].push(d);
      }
    }
    const key = this.tilesKey();
    const map = scene.make.tilemap({ data: base, tileWidth: TILE, tileHeight: TILE });
    const ts = map.addTilesetImage(key, key, TILE, TILE, 0, 0)!;
    map.createLayer(0, ts, 0, 0)!.setDepth(DEPTH.floor);
    const map2 = scene.make.tilemap({ data: deco, tileWidth: TILE, tileHeight: TILE });
    const ts2 = map2.addTilesetImage(key, key, TILE, TILE, 0, 0)!;
    map2.createLayer(0, ts2, 0, 0)!.setDepth(DEPTH.decal).setAlpha(0.9);

    // líquido: brilho conforme o andar
    const liquid = this.def.kind === 'hub' ? 'water' : floorDef(Run.data.floor).liquid;
    let liquidLights = 0;

    // props
    let statue = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = this.ch(x, y);
        const px = x * TILE + TILE / 2, py = y * TILE + TILE / 2, by = y * TILE + TILE;
        switch (c) {
          case '@':
            this.start = { x: px, y: py };
            break;
          case 'X':
            this.bossPos = { x: px, y: py };
            break;
          case 'e':
            this.spawns.push({ x: px, y: py });
            break;
          case 'T': {
            const s = scene.add.sprite(px, TILE + 14, 'p_torch').setDepth(DEPTH.entityBase + TILE + 2);
            s.play({ key: 'p_torch:burn', startFrame: (x * 3) % 4 });
            w.lights.add({ x: px, y: TILE + 22, radius: 170, color: COLORS.torch, intensity: 0.9, flicker: 0.25 });
            break;
          }
          case 'D':
          case 'E':
          case 'z':
            this.addDoor(x, c === 'z');
            break;
          case 'P':
            this.solidImage(x, y, this.def.kind === 'hub' ? 'p_pillar_hub' : floorDef(Run.data.floor).pillar, px, by);
            break;
          case 'C':
            this.solidImage(x, y, 'p_column_broken', px, by);
            break;
          case 'g':
            this.solidImage(x, y, 'p_gargoyle_a', px, by + 2);
            break;
          case 'a':
            this.solidImage(x, y, fxRng.chance(0.5) ? 'p_statue_angel' : 'p_statue_wraith', px, by);
            break;
          case 'Q':
            this.solidImage(x, y, 'p_cage', px, by);
            break;
          case 'p':
            this.solidImage(x, y, this.hash(x, y) < 0.5 ? 'p_skullpike_a' : 'p_skullpike_b', px, by - 4);
            break;
          case 'h':
            scene.add.image(px, TILE * 2, this.hash(x, y) < 0.5 ? 'p_chain_a' : 'p_chain_b').setOrigin(0.5, 0).setDepth(DEPTH.entityBase + by);
            break;
          case 'm':
            scene.add.image(px, by - 6, 'p_mushroom').setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by - 6);
            w.lights.add({ x: px, y: by - 12, radius: 50, color: 0x7aff8a, intensity: 0.35 });
            break;
          case 'c':
            scene.add.image(px, by - 6, this.hash(x, y) < 0.5 ? 'p_candles' : 'p_candle2').setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by - 6);
            w.lights.add({ x: px, y: by - 18, radius: 80, color: 0xffc070, intensity: 0.6, flicker: 0.35 });
            break;
          case 'L':
            this.solidImage(x, y, 'p_candelabra', px, by - 2);
            w.lights.add({ x: px, y: by - 40, radius: 130, color: 0xffb060, intensity: 0.75, flicker: 0.2 });
            break;
          case 'b': {
            const s = scene.add.sprite(px, by - 2, 'p_brazier').setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
            s.play({ key: 'p_brazier:burn', startFrame: x % 8 });
            this.grid.set(x, y, 2);
            w.lights.add({ x: px, y: by - 20, radius: 150, color: COLORS.fire, intensity: 0.85, flicker: 0.3 });
            break;
          }
          case 's':
            scene.add.sprite(px, by - 2, 'p_sarc', 0).setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
            this.grid.set(x, y, 2);
            break;
          case 'k': {
            const s = scene.add.sprite(px, by - 2, 'p_crate', 0).setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
            this.grid.set(x, y, 2);
            this.crates.push({ x: px, y: py, cx: x, cy: y, sprite: s, broken: false });
            break;
          }
          case 'f': {
            const s = scene.add.sprite(px, by - 2, 'p_fountain').setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
            s.play('p_fountain:flow');
            this.grid.set(x, y, 2);
            w.lights.add({ x: px, y: by - 16, radius: 90, color: COLORS.spectral, intensity: 0.5, flicker: 0.1 });
            break;
          }
          case 'w':
            if (liquid !== 'water' && liquidLights < 40 && (x + y) % 2 === 0) {
              liquidLights++;
              w.lights.add({ x: px, y: py, radius: 46, color: liquid === 'lava' ? 0xff5a1a : 0x8a5aff, intensity: 0.55, flicker: 0.2 });
            }
            break;
          case 'B':
          case 'S':
          case 'F':
            this.addTarget(c, x, y);
            break;
          case 'M':
            this.addNpc(x, y, 'n_mercador', 'shop', 'ic_gold');
            scene.add.image(px + TILE, by - 2, 'p_shop').setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
            this.grid.set(x + 1, y, 2);
            break;
          case 'A':
            this.solidImage(x, y, 'p_altar_blood', px, by);
            w.lights.add({ x: px, y: by - 16, radius: 120, color: 0xff3a2a, intensity: 0.7, flicker: 0.3 });
            this.interactables.push({ x: px, y: py, r: 52, kind: 'event', icon: 'ic_skull', enabled: true, use: () => this.w.scene.events.emit('openEvent') });
            break;
          case 'u':
            this.addNpc(x, y, 'n_fundidora', 'forge', 'ic_ash');
            break;
          case 'v':
            this.addNpc(x, y, 'n_bibliotecario', 'library', 'ic_book');
            break;
          case 'y': {
            const cls = (['sineira', 'coveiro', 'penitente'] as const)[statue++];
            const img = scene.add.image(px, by - 2, `statue_${cls}`).setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by).setScale(1.2);
            const unlocked = Save.meta.unlocked.includes(cls);
            if (!unlocked) img.setTint(0x3a3448);
            this.grid.set(x, y, 2);
            w.lights.add({ x: px, y: by - 20, radius: 70, color: unlocked ? COLORS.spectral : 0x4a4060, intensity: 0.5 });
            this.interactables.push({ x: px, y: py, r: 46, kind: `class:${cls}`, icon: `ult_${cls}`, enabled: true, use: () => this.w.scene.events.emit('chooseClass', cls) });
            break;
          }
          default:
            if (c >= '1' && c <= '9') this.route[Number(c) - 1] = { x: px, y: py };
        }
      }
    }
    this.route = this.route.filter(Boolean);

    // objetivo
    const k = this.def.kind;
    if (k === 'combat') {
      this.objective = this.def.objective ?? 'exterminate';
      this.goal = this.objective === 'bells' || this.objective === 'tombs' || this.objective === 'braziers' ? this.targets.length : this.def.goal ?? 60;
      this.waves = new Waves(w, this.spawns, this.def.intensity ?? 1);
      if (this.objective === 'escort') this.makeSoul();
    } else {
      this.waves = new Waves(w, this.spawns, 1);
      this.objective = k === 'boss' ? 'boss' : 'none';
    }
  }

  private solidImage(cx: number, cy: number, key: string, x: number, by: number): void {
    this.w.scene.add.image(x, by, key).setOrigin(0.5, 1).setDepth(DEPTH.entityBase + by);
    this.grid.set(cx, cy, 2);
  }

  private addNpc(cx: number, cy: number, key: string, kind: string, icon: string): void {
    const px = cx * TILE + TILE / 2, by = cy * TILE + TILE;
    const s = this.w.scene.add.sprite(px, by, key).setOrigin(0.5, 0.95).setDepth(DEPTH.entityBase + by);
    s.play(`${key}:idle`);
    this.grid.set(cx, cy, 2);
    this.w.lights.add({ x: px, y: by - 20, radius: 90, color: kind === 'shop' ? COLORS.gold : COLORS.spectral, intensity: 0.55 });
    this.interactables.push({ x: px, y: by - 16, r: 56, kind, icon, enabled: true, use: () => this.w.scene.events.emit(kind === 'shop' ? 'openShop' : kind === 'forge' ? 'openForge' : 'openLibrary') });
  }

  private addDoor(col: number, portal: boolean): void {
    const scene = this.w.scene;
    const x = col * TILE + TILE / 2;
    const gate = scene.add.sprite(x, TILE + TILE / 2, 'p_gate', 0).setDepth(DEPTH.entityBase + TILE * 2 - 2);
    const d: Door = { col, x, gate, reward: 'gold', icon: null, frame: null, open: false };
    this.doors.push(d);
    if (portal) {
      this.w.lights.add({ x, y: TILE * 2, radius: 120, color: COLORS.spectral, intensity: 0.9, flicker: 0.15 });
      this.openDoor(d, true);
    }
  }

  private addTarget(c: string, cx: number, cy: number): void {
    const scene = this.w.scene;
    const px = cx * TILE + TILE / 2, by = cy * TILE + TILE;
    let sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
    let light: Light | null = null;
    if (c === 'B') {
      sprite = scene.add.image(px, by - 4, 'bell_small').setOrigin(0.5, 1).setScale(1.3);
      light = this.w.lights.add({ x: px, y: by - 18, radius: 80, color: COLORS.gold, intensity: 0.5 });
    } else if (c === 'S') {
      sprite = scene.add.sprite(px, by - 2, 'p_sarc', 0).setOrigin(0.5, 1);
    } else {
      const s = scene.add.sprite(px, by - 2, 'p_brazier').setOrigin(0.5, 1);
      s.play({ key: 'p_brazier:burn', startFrame: cx % 8 });
      sprite = s;
      light = this.w.lights.add({ x: px, y: by - 20, radius: 150, color: COLORS.fire, intensity: 0.9, flicker: 0.3 });
    }
    sprite.setDepth(DEPTH.entityBase + by);
    const ring = scene.add.sprite(px, by - 52, 'badalada_arc', 0).setVisible(false).setScale(0.5).setDepth(DEPTH.overhead);
    this.grid.set(cx, cy, 2);
    this.targets.push({ x: px, y: by - 14, done: false, hold: 0, sprite, ring, light, spawnT: fxRng.range(3, 6) });
  }

  private makeSoul(): void {
    const scene = this.w.scene;
    const p0 = this.route[0] ?? this.start;
    const sprite = scene.add.sprite(p0.x, p0.y, 'a_espirito').setOrigin(0.5, 0.8);
    sprite.play('a_espirito:spawn');
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.play('a_espirito:walk'));
    const light = this.w.lights.add({ x: p0.x, y: p0.y, radius: 110, color: COLORS.spectral, intensity: 0.8, flicker: 0.1 });
    const hp = 120 + Run.data.floor * 40;
    this.soul = { x: p0.x, y: p0.y, r: 10, hp, maxHp: hp, alive: true, wp: 1, sprite, light, respawn: 0, hurtT: 0 };
  }

  // ------------------------------------------------------------------ portas
  private openDoor(d: Door, silent = false): void {
    if (d.open) return;
    d.open = true;
    d.gate.play('p_gate:open');
    this.grid.set(d.col, 0, 0);
    this.grid.set(d.col, 1, 0);
    if (!silent) AudioBus.play('gate', { volume: 0.6 });
  }

  /** Abre as portas e mostra a recompensa da próxima sala sobre cada uma. */
  openDoors(): void {
    const used = new Set<RewardKind>();
    for (const d of this.doors) {
      let r = Run.rollReward();
      for (let i = 0; i < 6 && used.has(r); i++) r = Run.rollReward();
      used.add(r);
      d.reward = r;
      const next = Run.data.plan[Run.data.roomIndex + 1];
      const special = next === 'loja' ? 'ic_gold' : next === 'evento' ? 'ic_skull' : next?.endsWith('_chefe') ? 'ic_death' : '';
      const iconKey = this.def.kind === 'boss' ? 'ic_death' : special && this.doors.length === 1 ? special : DEF_REWARD_ICON[r];
      d.frame = this.w.scene.add.image(d.x, TILE * 2 + 26, 'slot').setScale(0.8).setDepth(DEPTH.overhead);
      d.icon = this.w.scene.add.image(d.x, TILE * 2 + 26, 'icons', Manifest.icon(iconKey)).setDepth(DEPTH.overhead + 1);
      this.w.scene.tweens.add({ targets: [d.frame, d.icon], y: '-=4', yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
      this.openDoor(d);
    }
    Events.emit('objective', { text: t('obj.choose_door'), progress: 1, goal: 1 });
  }

  // ------------------------------------------------------------------ objetivo e progresso
  begin(): void {
    if (this.def.kind === 'combat') this.waves.active = true;
    if (this.def.kind === 'shop' || this.def.kind === 'event') this.cleared = true;
    if (this.def.kind === 'shop' || this.def.kind === 'event') this.openDoors();
    this.emitObjective();
  }

  private emitObjective(): void {
    let text = '';
    const g = this.goal, p = Math.floor(this.progress);
    switch (this.objective) {
      case 'survive':
        text = t('obj.survive', { s: Math.max(0, Math.ceil(g - this.progress)) });
        break;
      case 'exterminate':
        text = t('obj.exterminate', { p, g });
        break;
      case 'bells':
      case 'tombs':
      case 'braziers':
        text = t(`obj.${this.objective}`, { p, g });
        break;
      case 'escort':
        text = t('obj.escort');
        break;
      case 'boss':
        text = this.w.boss ? t('obj.boss', { name: this.w.boss.name }) : '';
        break;
      default:
        text = '';
    }
    if (text !== this.objText) {
      this.objText = text;
      Events.emit('objective', { text, progress: this.progress, goal: this.goal });
    }
  }

  update(dt: number): void {
    const w = this.w;
    const p = w.player;
    this.waves.update(dt);

    // interação (hub, loja, evento, baú)
    if (!this.cleared || this.def.kind !== 'combat' || this.chest) this.updateTargets(dt);
    this.updateSoul(dt);

    if (!this.cleared && this.def.kind === 'combat') {
      switch (this.objective) {
        case 'survive':
          this.progress = this.waves.t;
          break;
        case 'exterminate':
          this.progress = this.kills;
          break;
        case 'bells':
        case 'tombs':
        case 'braziers':
          this.progress = this.targets.filter((q) => q.done).length;
          break;
        case 'escort':
          this.progress = this.soul && this.soul.wp >= this.route.length ? 1 : 0;
          this.goal = 1;
          break;
      }
      this.emitObjective();
      if (this.progress >= this.goal) this.clear();
    } else if (this.objective === 'boss' && !this.cleared) this.emitObjective();

    // saída por uma porta aberta
    if (!p.dead && p.y < TILE * 1.3 && !this.exitTo) {
      for (const d of this.doors) {
        if (d.open && Math.abs(p.x - d.x) < TILE * 0.7) {
          this.exitTo = d;
          AudioBus.play('door', { volume: 0.6 });
        }
      }
    }
  }

  private updateTargets(dt: number): void {
    const w = this.w;
    const p = w.player;
    for (const q of this.targets) {
      if (q.done) continue;
      const near = Math.hypot(p.x - q.x, p.y - q.y) < 54 && !p.dead;
      const need = this.objective === 'bells' ? 2.2 : this.objective === 'tombs' ? 1.2 : 1.8;
      q.hold = near ? q.hold + dt : Math.max(0, q.hold - dt * 2);
      q.ring.setVisible(q.hold > 0).setFrame(Math.min(24, Math.floor((q.hold / need) * 24)));
      if (near && q.hold < dt * 1.5) Events.emit('notice', { text: t(this.objective === 'tombs' ? 'notice.tomb_open' : 'notice.bell_hold') });
      if (this.objective === 'braziers') {
        q.spawnT -= dt;
        if (q.spawnT <= 0) {
          q.spawnT = fxRng.range(5, 7);
          this.waves.summon('acolito', q.x + fxRng.range(-30, 30), q.y + 30);
        }
      }
      if (q.hold >= need) this.completeTarget(q);
    }
  }

  private completeTarget(q: ObjectiveTarget): void {
    const w = this.w;
    q.done = true;
    q.ring.setVisible(false);
    if (this.objective === 'bells') {
      AudioBus.play('bell_ring');
      w.scene.tweens.add({ targets: q.sprite, angle: { from: -18, to: 18 }, yoyo: true, repeat: 3, duration: 120, onComplete: () => q.sprite.setAngle(0) });
      w.skills.badalada(q.x, q.y + 14, 1.5, 1.2);
      if (q.light) q.light.intensity = 1;
    } else if (this.objective === 'tombs') {
      (q.sprite as Phaser.GameObjects.Sprite).play('p_sarc:open');
      AudioBus.play('sarc');
      w.fx.play('fx_dust', q.x, q.y + 10, { scale: 1.5 });
      if (fxRng.chance(0.5)) {
        const pool = Run.data.floor === 1 ? ['carnical', 'fiel'] : ['flagelante', 'fiel', 'gargula'];
        this.waves.spawnElite(fxRng.pick(pool), q.x, q.y + 34);
      } else {
        for (let i = 0; i < 4; i++) w.pickups.gold(q.x, q.y + 20, fxRng.int(3, 6));
        for (let i = 0; i < 6; i++) w.pickups.xp(q.x, q.y + 20, 2);
      }
    } else if (this.objective === 'braziers') {
      (q.sprite as Phaser.GameObjects.Sprite).play('p_brazier:off');
      AudioBus.play('brazier_out');
      w.fx.play('fx_spectral_cloud', q.x, q.y, { scale: 1.4 });
      if (q.light) w.lights.remove(q.light);
      w.lights.ambient = Phaser.Display.Color.GetColor(
        Math.max(14, ((w.lights.ambient >> 16) & 255) - 4), Math.max(12, ((w.lights.ambient >> 8) & 255) - 4), Math.max(18, (w.lights.ambient & 255) - 3));
    }
  }

  private updateSoul(dt: number): void {
    const s = this.soul;
    if (!s || this.cleared) return;
    const w = this.w;
    const p = w.player;
    if (!s.alive) {
      s.respawn -= dt;
      if (s.respawn <= 0) {
        s.alive = true;
        s.hp = s.maxHp;
        s.sprite.setAlpha(1).play('a_espirito:spawn');
        s.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => s.sprite.play('a_espirito:walk'));
      }
      return;
    }
    s.hurtT = Math.max(0, s.hurtT - dt);
    const target = this.route[s.wp];
    const near = Math.hypot(p.x - s.x, p.y - s.y) < 150;
    if (target && near) {
      const dx = target.x - s.x, dy = target.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 6) s.wp++;
      else {
        s.x += (dx / d) * 42 * dt;
        s.y += (dy / d) * 42 * dt;
        s.sprite.setFlipX(dx < 0);
      }
    }
    // inimigos encostando ferem a alma
    let touching = 0;
    w.enemies.query(s.x, s.y, s.r + 4, () => touching++);
    if (touching) {
      s.hp -= touching * 9 * dt * w.enemies.dmgMul;
      if (s.hurtT <= 0) {
        s.hurtT = 1.5;
        Events.emit('notice', { text: t('notice.soul_hurt'), color: 0xff6a5a });
        s.sprite.setTint(0xff8080);
        w.scene.time.delayedCall(120, () => s.sprite.clearTint());
      }
      if (s.hp <= 0) {
        s.alive = false;
        s.respawn = 3;
        s.wp = Math.max(1, s.wp - 1);
        const back = this.route[s.wp - 1] ?? this.start;
        s.sprite.play('a_espirito:death');
        w.scene.time.delayedCall(700, () => {
          s.x = back.x;
          s.y = back.y;
        });
      }
    }
    s.sprite.setPosition(s.x, s.y + Math.sin(w.time * 3) * 2).setDepth(DEPTH.entityBase + s.y).setAlpha(near ? 1 : 0.6);
    s.light.x = s.x;
    s.light.y = s.y - 8;
  }

  /** Objetivo cumprido. */
  clear(): void {
    if (this.cleared) return;
    const w = this.w;
    this.cleared = true;
    this.waves.active = false;
    this.waves.closed = true;
    w.enemies.purge();
    w.bullets.clear();
    w.zones.clearHostile();
    w.pickups.collectAll();
    for (const q of this.targets) q.ring.setVisible(false);
    if (this.soul) {
      this.soul.sprite.play('a_espirito:death');
      w.fx.play('fx_levelup', this.soul.x, this.soul.y - 30, { add: true });
      w.lights.remove(this.soul.light);
    }
    AudioBus.play('bell_done');
    w.juice.flash(0xfff0d0, 200);
    Events.emit('notice', { text: t('obj.clear'), color: COLORS.gold });
    Events.emit('objective', { text: t('obj.clear'), progress: 1, goal: 1 });
    Run.data.roomsCleared++;
    Events.emit('roomCleared', { index: Run.data.roomIndex });
    this.spawnChest();
  }

  private spawnChest(): void {
    const w = this.w;
    const p = w.player;
    const pos = w.grid.nearestFree(this.def.kind === 'boss' ? this.bossPos.x : p.x + (p.x < this.width * 16 ? 60 : -60), this.def.kind === 'boss' ? this.bossPos.y : p.y);
    const s = w.scene.add.sprite(pos.x, pos.y, 'p_chest', 0).setOrigin(0.5, 0.75).setDepth(DEPTH.entityBase + pos.y).setScale(1.4);
    s.y -= 200;
    w.scene.tweens.add({ targets: s, y: pos.y, duration: 450, ease: 'Bounce.easeOut', onComplete: () => w.fx.play('fx_dust', pos.x, pos.y + 6, { scale: 1.2 }) });
    w.lights.add({ x: pos.x, y: pos.y, radius: 90, color: COLORS.gold, intensity: 0.7 });
    this.chest = s;
    const reward: RewardKind = this.def.kind === 'boss' ? 'relic' : Run.data.reward ?? 'gold';
    const it: Interactable = {
      x: pos.x, y: pos.y, r: 50, kind: 'chest', icon: DEF_REWARD_ICON[reward], enabled: true,
      use: () => {
        it.enabled = false;
        s.play('p_chest:open');
        w.fx.play('fx_chestrays', pos.x, pos.y - 18, { add: true, scale: 2 });
        AudioBus.play('chest');
        this.grantReward(reward, pos.x, pos.y);
        if (this.def.kind === 'boss') {
          w.player.heal(Run.stats.maxHp);
          w.scene.time.delayedCall(500, () => this.openDoors());
        } else this.openDoors();
      },
    };
    this.interactables.push(it);
  }

  grantReward(r: RewardKind, x: number, y: number): void {
    const w = this.w;
    const d = Run.data;
    switch (r) {
      case 'gold':
        for (let i = 0; i < 8; i++) w.pickups.gold(x, y, Math.round((6 + d.floor * 4) * fxRng.range(0.8, 1.2)));
        break;
      case 'heal':
        w.player.heal(Run.stats.maxHp * 0.4);
        break;
      case 'ashes':
        d.ashes += 12 * d.floor;
        Events.emit('notice', { text: `+${12 * d.floor} ${t('reward.ashes')}`, color: 0xb8b8c8 });
        break;
      case 'upgrade':
        w.pickups.pendingLevels++;
        break;
      case 'relic':
        this.giveRelic();
        break;
    }
  }

  giveRelic(): string | null {
    const d = Run.data;
    const owned = new Set(d.relics);
    const pool = RELICS.filter((r) => !owned.has(r.id));
    if (!pool.length) return null;
    const luck = Run.stats.luck;
    const r = Run.rng.weighted(pool, (q) => (q.rarity === 'common' ? 10 : q.rarity === 'rare' ? 5 + luck * 10 : q.rarity === 'epic' ? 2 + luck * 6 : 0.8 + luck * 3));
    d.relics.push(r.id);
    Save.seeRelic(r.id);
    Run.recalc();
    AudioBus.play('relic');
    Events.emit('notice', { text: t(`relic.${r.id}.name`).toUpperCase() + ' — ' + t(`relic.${r.id}.desc`), color: 0xc48bff });
    if (d.relics.length >= 10) Save.unlockAchievement('relics_10');
    return r.id;
  }

  /** Caixotes quebráveis por golpes e explosões. */
  damageProps(x: number, y: number, r: number): void {
    for (const c of this.crates) {
      if (c.broken || Math.hypot(c.x - x, c.y - y) > r + 14) continue;
      c.broken = true;
      c.sprite.play('p_crate:break');
      this.grid.set(c.cx, c.cy, 0);
      AudioBus.play('crate_break', { volume: 0.6 });
      if (fxRng.chance(0.6)) this.w.pickups.gold(c.x, c.y, fxRng.int(2, 5));
      else if (fxRng.chance(0.3)) this.w.pickups.heal(c.x, c.y, 10);
    }
  }

  /** Interagível mais próximo ao alcance do jogador. */
  nearestInteractable(): Interactable | null {
    const p = this.w.player;
    let best: Interactable | null = null;
    let bd = Infinity;
    for (const it of this.interactables) {
      if (!it.enabled) continue;
      const d = Math.hypot(p.x - it.x, p.y - it.y);
      if (d < it.r && d < bd) {
        bd = d;
        best = it;
      }
    }
    return best;
  }

  get pixelWidth(): number {
    return this.width * TILE;
  }
  get pixelHeight(): number {
    return this.height * TILE;
  }
}
