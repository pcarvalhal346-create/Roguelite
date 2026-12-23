import {
  Color, DirectionalLight, Group, HemisphereLight, PCFShadowMap, Scene, WebGLRenderer,
} from 'three';
import { createCharacter } from '../assets/index.ts';
import { add, damp, distance, scale, type Vec2 } from '../core/math.ts';
import view from '../data/view.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { Script } from '../story/script.ts';
import type { World } from '../world/world.ts';
import { CameraRig } from './camera-rig.ts';
import { Cutscene } from './cutscene.ts';
import { CharacterView, enemyPose, playerPose } from './character-view.ts';
import { EchoTrail } from './echo.ts';
import { Effects } from './effects.ts';
import { PALETTE } from '../assets/palette.ts';
import { BOLT_HEIGHT, ProjectileLayer } from './projectile-view.ts';
import { TelegraphLayer } from './telegraphs.ts';
import { PostProcess } from './post.ts';
import { AdaptiveQuality, type QualityChoice } from './quality.ts';
import { ZoneView } from './zone-view.ts';

/** Luz baixa, da frente-esquerda do ecrã: ilumina o lado das personagens que a câmara vê. */
const SUN_OFFSET = { x: -5, y: 24, z: 19 };
/** Folga para lá do ecrã, em metros: dá tempo à capa de assentar antes de se ver. */
const OFFSCREEN = 3;
const GHOST_INTERVAL = 0.05;
/** Velocidade com que a cor do mundo muda quando ele abranda ou acaba. */
const MOOD_SPEED = { slow: 14, back: 5, grey: 1.6, stop: 9 };

/** Desenha um `World`. Lê o estado e ouve os eventos; nunca altera nada na simulação. */
export class GameView {
  readonly camera = new CameraRig();
  readonly quality = new AdaptiveQuality(matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
  readonly #renderer: WebGLRenderer;
  readonly #post: PostProcess;
  readonly #scene = new Scene();
  readonly #actors = new Group();
  readonly #zone: ZoneView;
  readonly #effects: Effects;
  readonly #telegraphs: TelegraphLayer;
  readonly #projectiles: ProjectileLayer;
  readonly #sun = new DirectionalLight(0xffe0b0, 2.9);
  readonly #sky = new HemisphereLight(0x9fb0ff, 0x5a4478, 1.5);
  onSound: (name: string) => void = () => {};
  onHush: (on: boolean) => void = () => {};
  #cutscene: Cutscene | null = null;
  readonly #enemies = new Map<Enemy, CharacterView>();
  #player!: CharacterView;
  #echo!: EchoTrail;
  #world!: World;
  #time = 0;
  #ghostTimer = 0;
  #size = { width: 1, height: 1, pixelRatio: 1 };

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
    this.#post = new PostProcess(this.#renderer);
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#scene.background = new Color(PALETTE.mistDeep);
    this.#zone = new ZoneView(world.zone);
    this.#scene.add(this.#zone.root, this.#actors);
    this.#scene.add(this.#sky);
    this.#sun.castShadow = true;
    this.#sun.shadow.bias = -0.0006;
    this.#sun.shadow.normalBias = 0.03;
    this.#scene.add(this.#sun, this.#sun.target);
    this.#effects = new Effects(this.#actors);
    this.#telegraphs = new TelegraphLayer(this.#actors);
    this.#projectiles = new ProjectileLayer(this.#actors);
    this.attach(world);
  }

  get cutscene(): Cutscene | null {
    return this.#cutscene;
  }

  /** Passa a filmar um guião em vez de seguir o jogador. */
  play(script: Script): void {
    this.cut();
    this.#cutscene = new Cutscene(script, {
      world: this.#world, scene: this.#scene, zone: this.#zone, camera: this.camera, effects: this.#effects, post: this.#post,
      sun: this.#sun, sky: this.#sky, lucius: this.#player,
      onSound: (name) => this.onSound(name),
      onHush: (on) => this.onHush(on),
    });
  }

  /** Acaba a cutscene, se houver uma, e devolve a câmara ao jogo. */
  cut(): void {
    this.#cutscene?.finish();
    this.#cutscene = null;
  }

  /** Começa a desenhar outra tentativa na mesma zona. */
  attach(world: World): void {
    this.cut();
    this.#world = world;
    this.#effects.clear();
    this.#telegraphs.clear();
    for (const { rig } of this.#enemies.values()) rig.dispose();
    this.#enemies.clear();
    this.#player?.rig.dispose();
    this.#echo?.dispose();
    this.#player = this.#spawn('lucius', world.player.facing);
    this.#echo = new EchoTrail(this.#actors, this.#player.rig.body, world.player.config.rewind.seconds, this.#effects.dialShape);
    for (const enemy of world.enemies) this.#enemies.set(enemy, this.#spawn(enemy.config.model, enemy.facing));
    this.#zone.reset();
    this.#post.slow = this.#post.grey = 0;
    this.camera.snapTo(world.player.pos);
    this.#listen(world);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.#size = { width, height, pixelRatio };
    this.#applyQuality();
    this.camera.resize(width, height);
    const radius = this.camera.visibleRadius;
    const shadow = this.#sun.shadow.camera;
    shadow.left = shadow.bottom = -radius;
    shadow.right = shadow.top = radius;
    shadow.near = 1;
    shadow.far = 90;
    shadow.updateProjectionMatrix();
  }

  set qualityChoice(choice: QualityChoice) {
    if (choice === this.quality.choice) return;
    this.quality.choice = choice;
    this.#applyQuality();
  }

  #applyQuality(): void {
    const { width, height, pixelRatio } = this.#size;
    const level = view.quality[this.quality.level];
    this.#renderer.setPixelRatio(Math.min(pixelRatio, level.pixelRatio));
    this.#renderer.setSize(width, height, false);
    this.#post.resize(this.#renderer.domElement.width, this.#renderer.domElement.height);
    this.#post.bloom = level.bloom;
    this.#zone.density = level.grass;
    const { shadow } = this.#sun;
    if (shadow.mapSize.x === level.shadowMap) return;
    shadow.mapSize.setScalar(level.shadowMap);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /**
   * `dt` é 0 em pausa: a cena continua visível mas nada se mexe. `frameDt` é o tempo real,
   * para a cor poder mudar mesmo com o mundo parado.
   */
  render(alpha: number, dt: number, frameDt: number, aim: Vec2 | null, stopped = false): void {
    this.#time += dt;
    const { player } = this.#world;
    const scene = this.#cutscene;
    scene?.update(dt);
    // Num guião com Lucius em cena, o combate ainda não começou: os guardas não existem.
    const staged = scene?.script.lucius !== undefined;
    this.#player.place(player.prevPos, player.pos, alpha, player.facing, player.dodging ? 60 : 22, dt);
    this.#player.rig.update(scene?.pose(playerPose(player)) ?? playerPose(player), dt);
    if (player.dodging && (this.#ghostTimer -= dt) <= 0) {
      this.#ghostTimer = GHOST_INTERVAL;
      this.#effects.ghost(this.#player.rig.body, PALETTE.time);
    }
    const { rewind } = player.config;
    const canRewind = player.alive && player.rewindCooldown <= 0 && player.mana >= rewind.manaCost;
    this.#echo.update(!scene && canRewind && player.echo ? player.echo.pos : null, this.#player.position, dt);

    const worldDt = dt * this.#world.timeScale;
    const present = new Set(this.#world.enemies);
    for (const [enemy, character] of this.#enemies) {
      if (!present.has(enemy)) {
        character.rig.dispose();
        this.#enemies.delete(enemy);
        continue;
      }
      character.place(enemy.prevPos, enemy.pos, alpha, enemy.facing, 20, worldDt);
      character.visible = !staged && distance(enemy.pos, this.#player.position) < this.camera.visibleRadius + OFFSCREEN;
      if (character.visible) character.rig.update(enemyPose(enemy), worldDt);
    }
    this.#projectiles.update(this.#world.projectiles, alpha, this.#time);
    this.#telegraphs.update(this.#world.enemies, (e) => this.#enemies.get(e)!.position);
    this.#effects.update(dt);

    this.camera.update(this.#player.position, aim, dt);
    const focus = scene?.focus ?? this.#player.position;
    this.#zone.sky = this.camera.low;
    this.#zone.update(this.#time, dt, focus, scene?.opened ?? this.#world.cleared);
    this.#followWithSun(focus);
    this.#setMood(frameDt, stopped);
    this.#post.render(this.#scene, this.camera.active);
  }

  #setMood(dt: number, stopped: boolean): void {
    const post = this.#post;
    const slowed = this.#world.slowLeft > 0;
    post.slow += ((slowed ? 1 : 0) - post.slow) * damp(slowed ? MOOD_SPEED.slow : MOOD_SPEED.back, dt);
    // O tempo parado não tem cor.
    const grey = stopped ? 0.8 : this.#world.player.alive ? 0 : 0.85;
    post.grey += (grey - post.grey) * damp(stopped || this.#world.player.alive ? MOOD_SPEED.stop : MOOD_SPEED.grey, dt);
  }

  positionOf(enemy: Enemy): Vec2 {
    return this.#enemies.get(enemy)?.position ?? enemy.pos;
  }

  markDestination(at: Vec2): void {
    this.#effects.dial(at, 0.13, PALETTE.gold, 0.5, 0.4);
  }

  #spawn(model: string, facing: number): CharacterView {
    const character = new CharacterView(createCharacter(model), facing);
    this.#actors.add(character.rig.root);
    if (character.rig.loose) this.#actors.add(character.rig.loose);
    return character;
  }

  /** A posição da luz salta em passos fixos, para as sombras não tremerem com a câmara. */
  #followWithSun(at: Vec2): void {
    const snap = (v: number) => Math.round(v / 0.5) * 0.5;
    this.#sun.target.position.set(snap(at.x), 0, snap(at.z));
    this.#sun.position.set(snap(at.x) + SUN_OFFSET.x, SUN_OFFSET.y, snap(at.z) + SUN_OFFSET.z);
  }

  #listen({ events, player }: World): void {
    const fx = this.#effects;
    const { shake } = view;

    events.on('playerCast', () => this.#player.rig.cast?.());
    events.on('playerDodged', ({ from }) => {
      this.#ghostTimer = 0;
      fx.dial(from, 0.14, PALETTE.violet, 1.3, 0.45);
    });
    events.on('playerEvaded', () => {
      fx.dial(player.pos, 1, PALETTE.gold, 2, 0.5);
      fx.burst({ at: player.pos, height: 1, color: PALETTE.gold, count: 14, speed: 6, gravity: 0 });
    });
    events.on('playerHurt', () => {
      this.#player.rig.flash(PALETTE.danger);
      this.camera.shake(shake.hurt);
      fx.burst({ at: player.pos, height: 1.1, color: PALETTE.danger, count: 14, speed: 7 });
    });
    events.on('perfectDodge', ({ from }) => {
      // O instante parte-se: vários mostradores abrem-se do sítio onde o golpe ia acertar.
      [1.4, 2.9, 5].forEach((radius, i) => fx.dial(from, 0.16 + i * 0.02, i === 1 ? PALETTE.gold : PALETTE.time, radius, 0.45 + i * 0.2));
      fx.flash(from, 1.1, PALETTE.timeBright, 5, 0.25);
      fx.burst({ at: from, height: 1.1, color: PALETTE.gold, count: 26, speed: 9, gravity: 0, life: 0.9 });
      fx.ghost(this.#player.rig.body, PALETTE.gold, { life: 0.8, opacity: 1 });
      this.camera.shake(shake.stun);
    });
    events.on('playerRewound', ({ from, to }) => {
      const { body } = this.#player.rig;
      this.#echo.unwind(9).forEach((pose, i) => fx.ghost(body, i % 2 ? PALETTE.violet : PALETTE.time, { pose, delay: i * 0.028, life: 0.45, opacity: 0.8 }));
      fx.dial(from, 0.14, PALETTE.violet, 1.6, 0.4);
      fx.dial(to, 0.15, PALETTE.gold, 2.6, 0.75);
      fx.flash(to, 1.1, PALETTE.gold, 4.5, 0.3);
      fx.burst({ at: to, height: 0.9, color: PALETTE.gold, count: 22, speed: 5, gravity: -4, life: 0.9 });
    });
    events.on('projectileEnded', ({ pos, dir, reason, hostile }) => {
      if (hostile) {
        fx.burst({ at: pos, height: BOLT_HEIGHT, color: reason === 'player' ? PALETTE.danger : PALETTE.stone[1], count: 7, speed: 6, dir: scale(dir, -1), life: 0.35 });
        return;
      }
      if (reason === 'range') {
        fx.burst({ at: pos, height: BOLT_HEIGHT, color: PALETTE.time, count: 4, speed: 2, size: 0.6, gravity: 0 });
        return;
      }
      const back = scale(dir, -1);
      fx.flash(pos, BOLT_HEIGHT, PALETTE.time, reason === 'enemy' ? 2.4 : 1.4);
      fx.burst({ at: pos, height: BOLT_HEIGHT, color: PALETTE.time, count: 9, speed: 7, dir: back, life: 0.35 });
      fx.dial(pos, BOLT_HEIGHT, PALETTE.time, reason === 'enemy' ? 0.85 : 0.5, 0.26);
    });
    events.on('enemyHurt', ({ enemy }) => this.#enemies.get(enemy)?.rig.flash(0xffffff));
    events.on('enemyStrike', ({ enemy, attack }) => {
      const { dir } = enemy.attack!;
      this.camera.shake(shake.strike);
      if (attack.kind === 'cone') fx.slash(enemy.pos, dir, attack.reach, attack.angle);
      else fx.burst({ at: enemy.pos, height: 0.3, color: PALETTE.stone[1], count: 12, speed: 6, dir: scale(dir, -1) });
    });
    events.on('enemyStunned', ({ enemy }) => {
      const front = add(enemy.pos, scale(enemy.attack?.dir ?? { x: 0, z: 0 }, enemy.config.radius));
      this.camera.shake(shake.stun);
      fx.burst({ at: front, height: 0.8, color: PALETTE.stone[0], count: 22, speed: 8, size: 1.3, life: 0.7 });
      fx.dial(enemy.pos, 2.5, PALETTE.gold, 0.9, enemy.stunLeft);
    });
    events.on('enemyDied', ({ enemy }) => {
      this.camera.shake(shake.kill);
      fx.dial(enemy.pos, 0.15, PALETTE.violet, 2.2, 0.8);
      fx.burst({ at: enemy.pos, height: 1.1, color: PALETTE.violet, count: 26, speed: 5, gravity: -5, life: 1.1 });
    });
    events.on('zoneCleared', () => fx.dial(this.#world.zone.exit, 0.15, PALETTE.gold, 4, 1.4));
  }
}
