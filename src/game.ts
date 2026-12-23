import { Sound } from './audio/sound.ts';
import { type GameConfig } from './config/index.ts';
import { Controls } from './controls/controls.ts';
import { FixedLoop } from './core/loop.ts';
import view from './data/view.json' with { type: 'json' };
import { recall, remember } from './core/storage.ts';
import type { PlayerIntent } from './entities/player.ts';
import { GameView } from './rendering/game-view.ts';
import { Settings, type SettingsData, SHAKE_AMOUNT, VOLUME_STEPS } from './settings.ts';
import { el } from './ui/dom.ts';
import { materials } from './ui/engraving.ts';
import { Hud } from './ui/hud.ts';
import { Screens } from './ui/screens.ts';
import { TouchPad } from './ui/touch-pad.ts';
import { type Projector, WorldLabels } from './ui/world-labels.ts';
import { World } from './world/world.ts';

type Mode = 'title' | 'playing' | 'paused' | 'ended';

/** Tempo entre morrer e o ecrã aparecer: deixa ver o que aconteceu. */
const DEFEAT_DELAY = 1.1;
const VICTORY_DELAY = 0.35;
/** Onde fica guardado o melhor tempo. */
const RECORD = 'recorde';

/** Junta simulação, desenho, controlos e interface, e decide em que modo o jogo está. */
export class Game {
  world: World;
  readonly view: GameView;
  readonly #config: GameConfig;
  readonly #host: HTMLElement;
  readonly #controls: Controls;
  readonly #hud: Hud;
  readonly #labels: WorldLabels;
  readonly #pad: TouchPad;
  readonly #screens: Screens;
  readonly #settings: Settings;
  readonly #loop: FixedLoop;
  readonly #sound = new Sound();
  #mode: Mode = 'title';
  /** Paragem curta nos impactos fortes. */
  #freeze = 0;
  #endDelay = 0;
  #resized = true;

  constructor(host: HTMLElement, config: GameConfig, overrides: Partial<SettingsData> = {}) {
    this.#host = host;
    this.#config = config;
    this.#settings = new Settings(overrides);
    this.#screens = new Screens(this.#settings);
    this.world = this.#titleWorld();

    const canvas = el('canvas');
    host.append(canvas);
    this.view = new GameView(canvas, this.world);
    const projector: Projector = {
      worldToScreen: (pos, height) => this.view.camera.worldToScreen(pos, height),
      positionOf: (enemy) => this.view.positionOf(enemy),
    };
    this.#hud = new Hud(projector);
    this.#labels = new WorldLabels(projector);
    this.#pad = new TouchPad(projector);
    host.append(materials(), this.#labels.root, this.#hud.root, this.#pad.root, this.#screens.root);

    this.#controls = new Controls(canvas, this.#pad.root);
    this.#controls.onPause = () => this.#screens.back() || this.#togglePause();
    this.#controls.onFocusLost = () => this.#mode === 'playing' && this.#pause();
    this.#controls.onDeviceChange = (touch) => host.classList.toggle('touch', touch);
    this.#controls.useTouch(matchMedia('(pointer: coarse)').matches);
    // Rodar o ecrã tira os dedos de cima dos botões, e nem sempre o sistema o diz.
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.#controls.release());

    // Ao rodar um telemóvel a janela avisa antes de ter o tamanho novo; o elemento só avisa quando já o tem.
    const resized = () => (this.#resized = true);
    window.addEventListener('resize', resized);
    new ResizeObserver(resized).observe(host);

    this.#loop = new FixedLoop({
      update: (dt) => this.#update(dt),
      render: (alpha, dt) => this.#render(alpha, dt),
    });
    this.#screens.onSound = (name) => this.#sound.menu(name);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) this.#toggleSound();
    });
    this.#settings.onChange(({ sound, music, effects, quality, shake, damageNumbers }) => {
      this.#sound.configure(!sound, music / VOLUME_STEPS, effects / VOLUME_STEPS);
      this.view.qualityChoice = quality;
      this.view.camera.shakeScale = SHAKE_AMOUNT[shake];
      this.#labels.showDamage = damageNumbers;
    });
    this.#enterTitle();
  }

  get mode(): Mode {
    return this.#mode;
  }

  start(): void {
    this.#loop.start();
  }

  restart(): void {
    this.world = new World(this.#config);
    this.view.attach(this.world);
    this.#attach();
    this.#freeze = 0;
    this.#veil();
    this.#resume();
    this.#hud.announce(this.world.zone.name, 'Derrota os guardas e chega à Fratura.');
  }

  /** A imagem do título é a própria zona: Lucius à espera diante do relógio partido. */
  #titleWorld(): World {
    const { x, z, facing } = view.title.player;
    const world = new World({ ...this.#config, zone: { ...this.#config.zone, playerStart: { x, z }, enemies: [] } });
    world.player.facing = facing;
    return world;
  }

  #enterTitle(): void {
    this.world = this.#titleWorld();
    this.view.attach(this.world);
    this.view.camera.pose();
    this.#attach();
    this.#veil();
    this.#setMode('title');
    this.#screens.title(() => this.restart(), recall<number>(RECORD));
  }

  /** O corte entre cenas passa por um instante de tinta. */
  #veil(): void {
    const veil = el('div', 'veil');
    veil.addEventListener('animationend', () => veil.remove());
    this.#host.append(veil);
  }

  #toggleSound(): void {
    this.#settings.set('sound', !this.#settings.data.sound);
    if (this.#settings.data.sound) this.#sound.menu('click');
  }

  #attach(): void {
    const { events } = this.world;
    this.#hud.attach(this.world);
    this.#labels.attach(this.world);
    this.#sound.attach(this.world);
    const freeze = (seconds: number) => () => (this.#freeze = Math.max(this.#freeze, seconds));
    events.on('enemyDied', freeze(view.hitStop.kill));
    events.on('playerHurt', freeze(view.hitStop.hurt));
    events.on('enemyStunned', freeze(view.hitStop.stun));
    events.on('playerDied', () => this.#end(DEFEAT_DELAY));
    events.on('zoneCompleted', () => this.#end(VICTORY_DELAY));
  }

  #update(dt: number): void {
    if (this.#mode === 'title' || this.#mode === 'paused') return;
    if (this.#freeze > 0) {
      this.#freeze -= dt;
      return;
    }
    if (this.#mode === 'playing') {
      const destination = this.#controls.clickedGround(this.view.camera);
      if (destination) this.view.markDestination(destination);
      this.world.step(dt, this.#controls.read(this.view.camera, this.world, dt));
      return;
    }
    this.world.step(dt, this.#noIntent());
    if (this.#screens.open) return;
    this.#endDelay -= dt;
    if (this.#endDelay > 0) return;
    const actions = { restart: () => this.restart(), leave: () => this.#enterTitle() };
    if (this.world.phase === 'lost') {
      this.#screens.defeat(actions);
      return;
    }
    const { stats } = this.world;
    const best = recall<number>(RECORD);
    const record = best === null || stats.time < best;
    if (record) remember(RECORD, stats.time);
    this.#screens.victory(stats, record, actions);
  }

  #render(alpha: number, frameDt: number): void {
    if (this.view.quality.measure(frameDt)) this.#resized = true;
    if (this.#resized) {
      this.view.resize(this.#host.clientWidth, this.#host.clientHeight, window.devicePixelRatio);
      this.#resized = false;
    }
    const playing = this.#mode === 'playing';
    const dt = this.#mode === 'paused' ? 0 : frameDt;
    this.view.render(alpha, dt, frameDt, playing ? this.#controls.aim(this.view.camera, this.world) : null, this.#mode === 'paused');
    this.#hud.update(this.world);
    if (playing) this.#pad.update(this.world, this.#controls.touch);
    this.#labels.update(this.world, dt);
    this.#sound.update();
  }

  #noIntent(): PlayerIntent {
    return { moveTo: null, steering: false, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, aim: this.world.player.pos };
  }

  #setMode(mode: Mode): void {
    this.#mode = mode;
    this.#controls.enabled = mode === 'playing';
    this.#controls.release();
    this.#sound.paused = mode === 'paused';
    this.#host.classList.toggle('playing', mode === 'playing');
  }

  #togglePause(): void {
    if (this.#mode === 'playing') this.#pause();
    else if (this.#mode === 'paused') this.#resume();
  }

  #pause(): void {
    this.#setMode('paused');
    const { zone, enemyTotal: total, enemiesLeft, stats } = this.world;
    this.#screens.pause(
      { zone: zone.name, fallen: total - enemiesLeft, total, time: stats.time },
      { resume: () => this.#resume(), restart: () => this.restart(), leave: () => this.#enterTitle() },
    );
  }

  #resume(): void {
    this.#screens.close();
    this.#setMode('playing');
  }

  #end(delay: number): void {
    this.#endDelay = delay;
    this.#setMode('ended');
  }
}
