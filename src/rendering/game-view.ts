import {
  Color, DirectionalLight, Group, HemisphereLight, PCFShadowMap, Scene, WebGLRenderer,
} from 'three';
import { createCharacter } from '../assets/index.ts';
import { add, scale, type Vec2 } from '../core/math.ts';
import view from '../data/view.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
import { CameraRig } from './camera-rig.ts';
import { CharacterView, enemyPose, playerPose } from './character-view.ts';
import { Effects } from './effects.ts';
import { PALETTE } from '../assets/palette.ts';
import { BOLT_HEIGHT, ProjectileLayer } from './projectile-view.ts';
import { TelegraphLayer } from './telegraphs.ts';
import { ZoneView } from './zone-view.ts';

/** Luz baixa, da frente-esquerda do ecrã: ilumina o lado das personagens que a câmara vê. */
const SUN_OFFSET = { x: -5, y: 24, z: 19 };
const GHOST_INTERVAL = 0.05;

/** Desenha um `World`. Lê o estado e ouve os eventos; nunca altera nada na simulação. */
export class GameView {
  readonly camera = new CameraRig();
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #actors = new Group();
  readonly #zone: ZoneView;
  readonly #effects: Effects;
  readonly #telegraphs: TelegraphLayer;
  readonly #projectiles: ProjectileLayer;
  readonly #sun = new DirectionalLight(0xffe0b0, 2.9);
  readonly #enemies = new Map<Enemy, CharacterView>();
  #player!: CharacterView;
  #world!: World;
  #time = 0;
  #ghostTimer = 0;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#scene.background = new Color(PALETTE.mistDeep);
    this.#zone = new ZoneView(world.zone);
    this.#scene.add(this.#zone.root, this.#actors);
    this.#scene.add(new HemisphereLight(0xa9b4ff, 0x54406e, 1.75));
    this.#sun.castShadow = true;
    this.#sun.shadow.mapSize.setScalar(view.shadowMapSize);
    this.#sun.shadow.bias = -0.0006;
    this.#sun.shadow.normalBias = 0.03;
    this.#scene.add(this.#sun, this.#sun.target);
    this.#effects = new Effects(this.#actors);
    this.#telegraphs = new TelegraphLayer(this.#actors);
    this.#projectiles = new ProjectileLayer(this.#actors);
    this.attach(world);
  }

  /** Começa a desenhar outra tentativa na mesma zona. */
  attach(world: World): void {
    this.#world = world;
    this.#effects.clear();
    this.#telegraphs.clear();
    for (const { rig } of this.#enemies.values()) rig.dispose();
    this.#enemies.clear();
    this.#player?.rig.dispose();
    this.#player = this.#spawn('lucius', world.player.facing);
    for (const enemy of world.enemies) this.#enemies.set(enemy, this.#spawn(enemy.config.model, enemy.facing));
    this.#zone.reset();
    this.camera.snapTo(world.player.pos);
    this.#listen(world);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.#renderer.setPixelRatio(Math.min(pixelRatio, view.maxPixelRatio));
    this.#renderer.setSize(width, height, false);
    this.camera.resize(width, height);
    const radius = this.camera.visibleRadius;
    const shadow = this.#sun.shadow.camera;
    shadow.left = shadow.bottom = -radius;
    shadow.right = shadow.top = radius;
    shadow.near = 1;
    shadow.far = 90;
    shadow.updateProjectionMatrix();
  }

  /** `dt` é 0 em pausa: a cena continua visível mas nada se mexe. */
  render(alpha: number, dt: number, aim: Vec2 | null): void {
    this.#time += dt;
    const { player } = this.#world;
    this.#player.place(player.prevPos, player.pos, alpha, player.facing, player.dodging ? 60 : 22, dt);
    this.#player.rig.update(playerPose(player), dt);
    if (player.dodging && (this.#ghostTimer -= dt) <= 0) {
      this.#ghostTimer = GHOST_INTERVAL;
      this.#effects.ghost(this.#player.rig.body, PALETTE.time);
    }

    const present = new Set(this.#world.enemies);
    for (const [enemy, character] of this.#enemies) {
      if (!present.has(enemy)) {
        character.rig.dispose();
        this.#enemies.delete(enemy);
        continue;
      }
      character.place(enemy.prevPos, enemy.pos, alpha, enemy.facing, 20, dt);
      character.rig.update(enemyPose(enemy), dt);
    }
    this.#projectiles.update(this.#world.projectiles, alpha);
    this.#telegraphs.update(this.#world.enemies, (e) => this.#enemies.get(e)!.position);
    this.#effects.update(dt);

    this.camera.update(this.#player.position, aim, dt);
    this.#zone.update(this.#time, dt, this.#player.position, this.#world.cleared);
    this.#followWithSun(this.#player.position);
    this.#renderer.render(this.#scene, this.camera.camera);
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
    events.on('projectileEnded', ({ pos, dir, reason }) => {
      if (reason === 'range') {
        fx.burst({ at: pos, height: BOLT_HEIGHT, color: PALETTE.time, count: 4, speed: 2, size: 0.6, gravity: 0 });
        return;
      }
      const back = scale(dir, -1);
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
