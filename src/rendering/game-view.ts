import {
  Color, DirectionalLight, Group, HemisphereLight, PCFShadowMap, Scene, Vector3, WebGLRenderer,
} from 'three';
import { glowOf } from '../assets/arms.ts';
import { createCharacter } from '../assets/index.ts';
import { keyOf, tailor, type Wardrobe } from '../assets/lucius-body.ts';
import { add, angleOf, copy, damp, distance, fromAngle, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import hero from '../data/hero.json' with { type: 'json' };
import view from '../data/view.json' with { type: 'json' };
import type { AmbushConfig, BirdConfig, BoonConfig, ChestConfig, KeepsakeConfig, MemoryConfig, ResidentConfig, SkillId, ZoneConfig } from '../config/index.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { Script } from '../story/script.ts';
import { BOON, type Drop, RETURN, swingOf, type World } from '../world/world.ts';
import { CameraRig } from './camera-rig.ts';
import { Cutscene } from './cutscene.ts';
import type { CharacterPose } from '../assets/rig.ts';
import { type GatherNode, SOURCES, strokeAt } from '../world/harvest.ts';
import { HerdView } from './herd-view.ts';
import { MountView } from './mount-view.ts';
import { CharacterView, enemyPose, playerPose } from './character-view.ts';
import { EchoTrail } from './echo.ts';
import { Vanguard } from './vanguard.ts';
import { Effects } from './effects.ts';
import { capturePose } from '../assets/character-model.ts';
import { PALETTE } from '../assets/palette.ts';
import type { Guise } from '../assets/unbound.ts';
import { CHEST, LuciusFx } from './lucius-fx.ts';
import { Memory } from './memory.ts';
import { SkillView } from './skill-view.ts';
import { BOLT_HEIGHT, ProjectileLayer } from './projectile-view.ts';
import { TelegraphLayer, tintDanger } from './telegraphs.ts';
import { PostProcess, RIPPLES } from './post.ts';
import { AdaptiveQuality, type QualityChoice } from './quality.ts';
import { FoeFx } from './foe-fx.ts';
import { GiftView } from './gift-view.ts';
import { Coffer, Deposit } from './finds.ts';
import { Campfire, CaveMouth, CursedClock, FoldView, Hourglass, LeakView, Plate, Plea, Rope, Sundial } from './landmarks.ts';
import happenings from '../data/happenings.json' with { type: 'json' };
import { Loot } from './loot.ts';
import { Shrine } from './shrine.ts';
import { PleaView } from './plea-view.ts';
import { Belfry, Keepsake, PaperBird } from './tokens.ts';
import { applyLook } from './looks.ts';
import { filmUniforms } from './relief.ts';
import { ZoneView } from './zone-view.ts';

/** Luz baixa, da frente-esquerda do ecrã: ilumina o lado das personagens que a câmara vê. */
const SUN_OFFSET = { x: -11, y: 18, z: 17 };
/** Folga para lá do ecrã, em metros: dá tempo à capa de assentar antes de se ver. */
const OFFSCREEN = 3;
/** O tremor de cada golpe de ferramenta. */
const CHOP = 0.05;
/** Velocidade com que a cor do mundo muda quando ele abranda ou acaba. */
const MOOD_SPEED = { slow: 14, back: 5, grey: 1.6, stop: 9 };

/** Parte do Time Skip em que Lucius ainda não apareceu do outro lado. */
const UNSEEN = 0.45;

/** Quase de frente para a câmara, para se ver também a arma. */
const PORTRAIT_FACING = ((view.camera.yaw + 14) * Math.PI) / 180;

/** Quanto maior é um inimigo de elite. Igual a `elite.scale` em `hero.json`. */
const ELDER = hero.elite.scale;

/** Desenha um `World`. Lê o estado e ouve os eventos; nunca altera nada na simulação. */
export class GameView {
  readonly camera = new CameraRig();
  readonly quality: AdaptiveQuality;
  readonly #renderer: WebGLRenderer;
  readonly #post: PostProcess;
  readonly #scene = new Scene();
  readonly #actors = new Group();
  #zone!: ZoneView;
  /** O que Lucius traz vestido, e de que lado veio o último golpe. */
  #worn: Wardrobe = {};
  #swing: 1 | -1 = 1;
  #shownZone = '';
  readonly #effects: Effects;
  readonly #magic: LuciusFx;
  readonly #foes: FoeFx;
  readonly #gifts: GiftView;
  readonly #skills: SkillView;
  readonly #shrines = new Map<MemoryConfig, Shrine>();
  #deposits: Deposit[] = [];
  /** O que está pousado no chão de hoje, à espera de Lucius. */
  readonly #laid = new Group();
  readonly #coffers = new Map<ChestConfig, Coffer>();
  readonly #bells = new Map<AmbushConfig, Belfry>();
  readonly #birds = new Map<BirdConfig, PaperBird>();
  readonly #keepsakes = new Map<KeepsakeConfig, Keepsake>();
  /** O que há num mapa aberto: bocas de gruta, relógios de sol, ampulhetas, e quem precisa de alguém. */
  #mouths: CaveMouth[] = [];
  #dials: Sundial[] = [];
  readonly #glasses = new Map<BoonConfig, Hourglass>();
  #rope: Rope | null = null;
  #plates: Plate[] = [];
  #plea: PleaView | null = null;
  /** O que está a acontecer no mapa, pela ordem da zona, e as fogueiras. */
  #tales: (CursedClock | LeakView | Plea | null)[] = [];
  /** As duas pontas de uma passagem aberta. */
  readonly #folds: { at: Vec2; view: FoldView }[] = [];
  #fires: Campfire[] = [];
  #traders: { view: CharacterView; at: Vec2; index: number }[] = [];
  readonly #loot = new Map<Drop, Loot>();
  readonly #telegraphs: TelegraphLayer;
  readonly #projectiles: ProjectileLayer;
  readonly #sun = new DirectionalLight();
  readonly #sky = new HemisphereLight();
  onSound: (name: string) => void = () => {};
  onHush: (on: boolean) => void = () => {};
  onScore: (name: string) => void = () => {};
  /** Já se encontraram todos os pássaros de papel: o fim mostra mais. */
  whole = false;
  #cutscene: Cutscene | null = null;
  #memory: Memory | null = null;
  readonly #enemies = new Map<Enemy, CharacterView>();
  /** Quem voltou a Evenfall. */
  readonly #folk = new Map<ResidentConfig, CharacterView>();
  /** Quem veio a pé com Lucius, um passo atrás dele. */
  #company: { view: CharacterView; at: Vec2; facing: number } | null = null;
  #player!: CharacterView;
  readonly #mount: MountView;
  readonly #herd: HerdView;
  #echo!: EchoTrail;
  /** Quem vai à frente, enquanto Lucius está de mão dada. */
  #vanguard: Vanguard | null = null;
  /** Que corpo tem Lucius agora, e que corpo teria de mão dada. */
  #guise: Guise | undefined;
  /** Quanta luz tem este palco, em relação ao que a zona pede. */
  readonly #light: number;
  /** A mão já aqueceu. */
  warm = false;
  #world!: World;
  #time = 0;
  #frames = 0;
  #size = { width: 1, height: 1, pixelRatio: 1 };
  readonly #kept = new WeakSet<object>();

  /** Num ecrã, ou por cima de outro jogo que já lá está: nesse caso partilham a placa gráfica, e desenha-se um de cada vez. */
  constructor(on: HTMLCanvasElement | GameView, world: World, light = 1) {
    this.#light = light;
    if (on instanceof GameView) {
      this.quality = on.quality;
      this.#renderer = on.#renderer;
      this.#post = on.#post;
      this.#size = on.#size;
    } else {
      this.quality = new AdaptiveQuality(matchMedia('(pointer: coarse)').matches ? 'medium' : 'high');
      this.#renderer = new WebGLRenderer({ canvas: on, antialias: false, depth: false, powerPreference: 'high-performance' });
      this.#post = new PostProcess(this.#renderer);
      this.#renderer.shadowMap.enabled = true;
      // Ler os erros de cada programa obriga a esperar pela placa: só a testar.
      this.#renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
      this.#renderer.shadowMap.type = PCFShadowMap;
    }
    this.#scene.background = new Color(PALETTE.mistDeep);
    this.#scene.add(this.#actors, this.#laid);
    this.#scene.add(this.#sky);
    this.#sun.castShadow = true;
    this.#sun.shadow.bias = -0.0006;
    this.#sun.shadow.normalBias = 0.03;
    this.#scene.add(this.#sun, this.#sun.target);
    this.#effects = new Effects(this.#actors);
    this.#mount = new MountView(this.#actors, this.#effects);
    this.#herd = new HerdView(this.#actors);
    this.#magic = new LuciusFx(this.#effects, () => this.#player.rig.body, () => this.#player.position);
    this.#foes = new FoeFx(this.#effects);
    this.#gifts = new GiftView(this.#effects, this.#actors);
    this.#telegraphs = new TelegraphLayer(this.#actors);
    this.#projectiles = new ProjectileLayer(this.#actors, (at, dir, hand) => (hand ? this.#magic.handTrail(at, dir) : this.#magic.boltTrail(at, dir)));
    this.#skills = new SkillView(this.#effects, this.#magic, this.#actors);
    this.attach(world);
  }

  get cutscene(): Cutscene | null {
    return this.#cutscene;
  }

  /** Volta a ser este a desenhar: as cores do ar são de quem as pôs em último. */
  wake(): void {
    applyLook(this.#zone.look);
    const { width, height, pixelRatio } = this.#size;
    this.resize(width, height, pixelRatio);
  }

  /** Passa a filmar um guião em vez de seguir o jogador. */
  play(script: Script): void {
    this.cut();
    const drawn = () => this.#player;
    this.#cutscene = new Cutscene(script, {
      world: this.#world, scene: this.#scene, zone: this.#zone, camera: this.camera, effects: this.#effects, post: this.#post,
      sun: this.#sun, sky: this.#sky, whole: this.whole,
      get lucius() {
        return drawn();
      },
      onSound: (name) => this.onSound(name),
      onHush: (on) => this.onHush(on),
      onScore: (name) => this.onScore(name),
      onUnbound: (on) => this.become(on),
    });
  }

  /** A cor da névoa deste mapa, para a página: é dela que se faz a passagem para o mapa ao lado. */
  get haze(): string {
    const { mistLight, mistWarm } = this.#zone.look.colors;
    return `#${new Color(mistLight).lerp(new Color(mistWarm), 0.25).getHexString()}`;
  }

  /** Acaba a cutscene, se houver uma, e devolve a câmara ao jogo. */
  cut(): void {
    this.#cutscene?.finish();
    this.#cutscene = null;
  }

  /** Constrói o cenário, se a zona não for a que já lá está. */
  #stage(zone: ZoneConfig): void {
    // A mesma cidade com mais uma obra já não é a mesma.
    const key = [zone.id, zone.seed, ...(zone.haven?.homes ?? []).map(({ stage }) => stage)].join(' ');
    if (key === this.#shownZone) return;
    this.#shownZone = key;
    this.#frames = 0;
    this.#zone?.dispose();
    this.#zone = new ZoneView(zone);
    this.#zone.density = view.quality[this.quality.level].grass;
    this.#scene.add(this.#zone.root);
    const { sun, sky, colors, danger } = this.#zone.look;
    tintDanger(danger);
    this.#sun.color.set(sun.color);
    this.#sun.intensity = sun.strength * this.#light;
    this.#sky.color.set(sky.above);
    this.#sky.groundColor.set(sky.below);
    this.#sky.intensity = sky.strength * this.#light;
    (this.#scene.background as Color).set(colors.mistDeep);
  }

  /**
   * Os programas da placa gráfica ficam para o mapa seguinte. Sem isto apagavam-se com o último material que os usava,
   * e cada mapa voltava a compilar os mesmos quarenta. Os que têm um shader próprio ficam de fora: o Three.js dá-lhes
   * um número novo de cada vez, nunca se reencontravam, e só ocupavam memória.
   */
  #keepPrograms(): void {
    for (const program of this.#renderer.info.programs ?? []) {
      if (this.#kept.has(program) || /^\d+,/.test(program.cacheKey)) continue;
      this.#kept.add(program);
      program.usedTimes++;
    }
  }

  /** Começa a desenhar outra tentativa, nesta zona ou noutra. */
  attach(world: World): void {
    this.cut();
    this.#keepPrograms();
    this.#world = world;
    this.#guise = undefined;
    // O outro corpo fica já cosido: a meio de um combate não há tempo para isso.
    if (world.player.cold.known) void tailor(this.#worn, this.#other).geometry;
    this.#stage(world.zone);
    this.#effects.clear();
    this.#telegraphs.clear();
    this.#gifts.clear();
    this.#skills.clear();
    for (const { rig } of this.#enemies.values()) rig.dispose();
    this.#enemies.clear();
    for (const { rig } of this.#folk.values()) rig.dispose();
    this.#folk.clear();
    for (const resident of world.zone.haven?.residents ?? []) this.#folk.set(resident, this.#spawn(resident.model, (resident.facing * Math.PI) / 180));
    this.#company?.view.rig.dispose();
    this.#company = null;
    if (world.zone.company) {
      const behind = add(world.player.pos, scale(fromAngle(world.player.facing + 2.6), 1.6));
      this.#company = { view: this.#spawn(world.zone.company, world.player.facing), at: behind, facing: world.player.facing };
    }
    this.#memory?.dispose();
    this.#memory = world.last && new Memory(this.#scene, world, () => this.onSound('tock'));
    this.#embody();
    for (const shrine of this.#shrines.values()) shrine.dispose();
    this.#shrines.clear();
    for (const memory of world.memories) {
      const shrine = new Shrine(memory);
      this.#shrines.set(memory, shrine);
      this.#laid.add(shrine.root);
    }
    for (const thing of this.#tokens) thing.dispose();
    this.#bells.clear();
    this.#birds.clear();
    this.#keepsakes.clear();
    for (const thing of world.keepsakes) this.#keepsakes.set(thing, new Keepsake(thing));
    for (const ambush of world.ambushes) if (ambush.bell) this.#bells.set(ambush, new Belfry(ambush));
    for (const bird of world.birds) this.#birds.set(bird, new PaperBird(bird));
    this.#deposits = world.nodes.map((node, i) => new Deposit(node, i));
    this.#herd.attach(world.nodes);
    this.#landmarks();
    this.#coffers.clear();
    for (const chest of world.chests) this.#coffers.set(chest, new Coffer(chest));
    for (const thing of this.#tokens) this.#laid.add(thing.root);
    this.#meet();
    this.#zone.reset();
    this.#post.slow = this.#post.grey = this.#post.cold = 0;
    this.camera.snapTo(world.player.pos);
    this.#listen(world);
  }

  /** O que está a fazer com as mãos, se estiver a recolher alguma coisa. */
  #toil(): Partial<CharacterPose> {
    const { work } = this.#world;
    return work ? { action: 'work', attackId: SOURCES[work.source].trade, progress: strokeAt(work) } : {};
  }

  /** Tudo o que está pousado na zona à espera de Lucius. */
  get #tokens(): (Plate | Deposit | Coffer | Belfry | PaperBird | Keepsake | CaveMouth | Sundial | Hourglass | Rope | Plea | CursedClock | LeakView | Campfire)[] {
    return [...this.#plates, ...this.#fires, ...this.#tales.filter((tale) => tale !== null), ...this.#mouths, ...this.#dials, ...this.#glasses.values(), ...(this.#rope ? [this.#rope] : []), ...this.#deposits, ...this.#coffers.values(), ...this.#bells.values(), ...this.#birds.values(), ...this.#keepsakes.values()];
  }

  #landmarks(): void {
    const { zone } = this.#world;
    const { colors, cave } = this.#zone.look;
    const tones = { rock: cave?.tones.rock ?? colors.rock, rockTop: cave?.tones.rockTop ?? colors.rockLight };
    const of = (model: string) => zone.obstacles.filter((o) => o.model === model);
    this.#mouths = of('mouth').map((o) => new CaveMouth(o, tones));
    this.#dials = of('sundial').map((o) => new Sundial(o, zone.exit));
    this.#glasses.clear();
    of('hourglass').forEach((o, i) => this.#glasses.set(zone.boons![i]!, new Hourglass(zone.boons![i]!, o)));
    this.#rope = zone.hollow ? new Rope(zone.playerStart) : null;
    this.#plates = this.#world.roadside.traps.map(({ at }) => new Plate(at));
    this.#fires = of('fire').map((o) => new Campfire(o));
    const clocks = of('cursed');
    this.#traders = [];
    this.#tales = (zone.happenings ?? []).map(({ kind, at }, index) => {
      if (kind === 'altar') return new CursedClock(clocks.shift()!);
      if (kind === 'leak' || kind === 'door') return new LeakView(at, happenings.leak.leash);
      if (kind !== 'caravan') return null;
      const view = this.#spawn(happenings.caravan.model, Math.PI / 4);
      this.#traders.push({ view, at, index });
      return new Plea(at, this.#heightOf(view));
    });
    for (const { view } of this.#folds.splice(0)) view.dispose();
    this.#plea?.dispose();
    this.#plea = null;
    if (zone.errand) {
      const view = this.#spawn(zone.errand.model, 0);
      this.#plea = new PleaView(this.#scene, this.#world, view, this.#heightOf(view));
    }
    for (const thing of this.#loot.values()) thing.dispose();
    this.#loot.clear();
  }

  /** Abre e fecha as pontas da passagem, conforme o mundo as tem. */
  #fold(dt: number): void {
    const ends = this.#world.folds.all.flatMap(({ far, near }) => [far, near]);
    for (const at of ends) {
      if (this.#folds.some((fold) => fold.at === at)) continue;
      const view = new FoldView(at);
      this.#folds.push({ at, view });
      this.#scene.add(view.root);
    }
    for (const fold of [...this.#folds]) {
      if (!fold.view.update(this.#time, dt, ends.includes(fold.at))) continue;
      fold.view.dispose();
      this.#folds.splice(this.#folds.indexOf(fold), 1);
    }
  }

  #heightOf({ rig }: CharacterView): number {
    rig.root.updateWorldMatrix(true, true);
    const head = rig.body.skeleton.bones.find(({ name }) => name === 'head');
    return (head?.getWorldPosition(new Vector3()).y ?? 1.5) + 0.25;
  }

  /** O que só há nos mapas abertos, e o saque que está no chão. */
  #explore(dt: number, alpha: number, scene: boolean): void {
    const { chart: { state }, boon, drops } = this.#world;
    for (const mouth of this.#mouths) mouth.update(this.#time, dt, state.hollow);
    this.#plates.forEach((plate, i) => plate.update(this.#time, dt, this.#world.roadside.traps[i]!.wait === 0));
    this.#dials.forEach((dial, i) => dial.update(this.#time, dt, state.dials.includes(i)));
    [...this.#glasses.values()].forEach((glass, i) => glass.update(this.#time, dt, state.boons.includes(i), boon && state.boons.at(-1) === i ? boon.left / BOON.seconds : 0));
    this.#plea?.update(this.#time, dt, alpha, this.#player.position, this.camera.visibleRadius + OFFSCREEN);
    this.#fold(dt);
    const { happenings: tales } = this.#world;
    for (const fire of this.#fires) fire.update(this.#time);
    this.#tales.forEach((tale, i) => {
      const [begun, ended] = [tales.begun(i), tales.ended(i)];
      if (tale instanceof CursedClock) tale.update(this.#time, dt, ended ? 'quiet' : begun ? 'awake' : 'idle');
      else if (tale instanceof LeakView) tale.update(this.#time, dt, ended ? 'shut' : begun ? 'open' : 'idle');
      else tale?.update(this.#time, dt, ended ? 'ready' : 'asked');
    });
    for (const { view, at, index } of this.#traders) {
      const near = distance(at, this.#player.position);
      view.visible = near < this.camera.visibleRadius + OFFSCREEN;
      if (!view.visible) continue;
      // Enquanto houver perigo, espreita por cima do ombro.
      const facing = near < 5 && tales.ended(index) ? angleOf(sub(this.#player.position, at)) : Math.PI / 4 + (tales.ended(index) ? 0 : 0.7 * Math.sin(this.#time * 1.6));
      view.place(at, at, 1, facing, 5, dt);
      view.rig.update({ action: 'move', progress: 0, speed: 0, forward: 1 }, dt);
    }
    for (const drop of drops) {
      if (this.#loot.has(drop)) continue;
      const loot = new Loot(drop);
      this.#loot.set(drop, loot);
      this.#scene.add(loot.root);
    }
    for (const [drop, loot] of this.#loot) {
      if (drops.includes(drop)) {
        loot.update(this.#time);
        loot.root.visible = !scene;
        continue;
      }
      loot.dispose();
      this.#loot.delete(drop);
    }
  }

  #embody(): void {
    const { player } = this.#world;
    this.#player?.rig.dispose();
    this.#echo?.dispose();
    this.#player = this.#spawn('lucius', player.facing);
    this.#echo = new EchoTrail(this.#actors, this.#player.rig.body, player.config.rewind);
    this.#vanguard?.dispose();
    this.#vanguard = this.#guise ? new Vanguard(this.#actors, this.#player.rig.body, this.#guise) : null;
    this.#magic.guise = this.#guise;
    this.#magic.glow = this.#worn.weapon ? glowOf(this.#worn.weapon) : PALETTE.time;
  }

  get #other(): Guise {
    return this.warm ? 'warm' : 'cold';
  }

  /** Troca o corpo de Lucius pelo do outro, ou devolve-lhe o seu. */
  become(other: boolean): void {
    const guise = other ? this.#other : undefined;
    if (guise === this.#guise) return;
    this.#guise = guise;
    const { visible } = this.#player;
    this.#embody();
    const { player } = this.#world;
    this.#player.place(player.pos, player.pos, 1, player.facing, 1000, 1);
    this.#player.visible = visible;
  }

  /** Lucius mudou de roupa ou de arma. Devolve se se nota. */
  dress(worn: Wardrobe): boolean {
    if (keyOf(worn) === keyOf(this.#worn)) return false;
    this.#worn = { ...worn };
    this.#embody();
    const { player } = this.#world;
    this.#player.place(player.pos, player.pos, 1, player.facing, 1000, 1);
    return true;
  }

  /** Dá corpo a quem ainda não o tem: um guardião pode chamar outros a meio do combate. */
  #meet(): void {
    for (const enemy of this.#world.enemies) {
      if (this.#enemies.has(enemy)) continue;
      const { model, elite, scale: size = 1, tint } = enemy.config;
      const view = this.#spawn(model, enemy.facing, size * (elite ? ELDER : 1));
      if (tint) view.rig.tint?.(tint);
      this.#enemies.set(enemy, view);
    }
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
    this.#effects.richness = level.effects;
    const { shadow } = this.#sun;
    this.#frames = 0;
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
    // Na qualidade baixa as sombras refazem-se imagem sim, imagem não: um sessenta avos de segundo não se vê.
    const { shadowMap } = this.#renderer;
    shadowMap.autoUpdate = this.quality.level !== 'low';
    shadowMap.needsUpdate = this.#frames++ % 2 === 0;
    const { player } = this.#world;
    const scene = this.#cutscene;
    scene?.update(dt);
    if (this.#memory) {
      // A cena que traz a sua própria cidade não precisa desta.
      const shown = !scene?.script.tracks?.city;
      this.#memory.visible = shown;
      this.#zone.present.visible = false;
      if (shown) {
        if (!scene) this.#memory.light(this.#sun, this.#sky);
        this.#memory.update(dt);
      }
    }
    if (!scene) this.#post.white = Math.max(0, this.#post.white - dt * 2.4);
    // Num guião com Lucius em cena, o combate ainda não começou: os guardas não existem.
    const staged = scene?.script.lucius !== undefined && !scene.script.foes;
    if (this.camera.portrait) {
      // Num retrato o jogo está parado, mas ele respira e olha para quem o vê.
      this.#player.place(player.pos, player.pos, 1, PORTRAIT_FACING, 14, frameDt);
      this.#player.rig.update({ action: 'move', progress: 0, speed: 0, forward: 1 }, frameDt);
    } else this.#player.place(player.prevPos, player.pos, alpha, player.facing, player.dodging ? 60 : 22, dt);
    const seat = this.#mount.update(player, this.#player, dt, scene !== null || this.camera.portrait !== null || !player.alive);
    const pose = scene?.pose(playerPose(player)) ?? { ...playerPose(player), hand: this.#world.last?.holding ? 1 : 0, ...(seat ? { action: 'ride' as const, seat } : {}), ...this.#toil() };
    if (!this.camera.portrait) this.#player.rig.update(pose, dt);
    if (!this.#player.visible && !scene && !player.rewinding && player.dodgeLeft < player.config.dodge.duration * (1 - UNSEEN)) this.#player.visible = true;
    if (player.alive && this.#player.visible) this.#magic.idle(dt, player.mana / player.config.maxMana);
    if (!scene) this.#magic.stride(dt, pose.haste ?? 0);
    const { rewind } = player.config;
    if (player.rewinding) this.#magic.rewinding();
    this.#echo.hidden = this.camera.portrait !== null;
    const ready = !scene && player.alive && player.rewindCooldown <= 0 ? (player.echo?.pos ?? null) : null;
    this.#echo.update(ready, this.#player.position, player.rewinding ? 0 : dt, {
      able: player.mana >= rewind.manaCost,
      armed: ready !== null && this.#world.enemies.some((e) => e.solid && distance(e.pos, ready) < rewind.radius + e.config.radius),
    });

    if (this.#vanguard && player.cold.held) {
      this.#vanguard.update(player.cold, alpha, this.#player.position, this.#player.rig.root.rotation.y, dt);
      this.#magic.unbound(dt, pose.action === 'move' && pose.speed > 0.6);
    }

    const worldDt = dt * this.#world.timeScale;
    const present = new Set(this.#world.enemies);
    for (const [enemy, character] of this.#enemies) {
      if (!present.has(enemy)) {
        character.rig.dispose();
        this.#enemies.delete(enemy);
        continue;
      }
      character.place(enemy.prevPos, enemy.pos, alpha, enemy.facing, 20, worldDt);
      character.visible = !staged && !enemy.vanished && distance(enemy.pos, scene ? scene.focus : this.#player.position) < this.camera.visibleRadius + OFFSCREEN;
      character.rig.chill?.(enemy.pace === 0 ? 1 : (1 - enemy.pace) * 0.5);
      if (!character.visible) continue;
      const pose = scene?.foePose(enemyPose(enemy)) ?? enemyPose(enemy);
      character.rig.update(pose, worldDt * enemy.pace, dt);
      if (enemy.rust && enemy.solid) this.#magic.rusting(enemy.rust, this.positionOf(enemy), enemy.config.height, enemy.pace === 0 ? 0 : worldDt);
      if (enemy.debt && enemy.solid) this.#magic.owing(enemy, this.positionOf(enemy), enemy.config.height, enemy.pace === 0 ? 0 : worldDt);
    }
    this.#gifts.update(this.#time, worldDt, this.#enemies);
    this.#skills.update(this.#world, this.#player.position, this.#time, dt, (e) => this.positionOf(e), pose.action === 'move' && pose.speed > 0.3);
    for (const [resident, character] of this.#folk) {
      // Quem tem Lucius ao pé vira-se para ele.
      const facing = this.#world.near === resident || (scene && distance(resident.at, this.#player.position) < 3) ? angleOf(sub(this.#player.position, resident.at)) : (resident.facing * Math.PI) / 180;
      character.place(resident.at, resident.at, 1, facing, 5, dt);
      character.visible = distance(resident.at, scene ? scene.focus : this.#player.position) < this.camera.visibleRadius + OFFSCREEN;
      if (character.visible) character.rig.update({ action: 'move', progress: 0, speed: 0, forward: 1 }, dt);
    }
    this.#follow(dt, scene !== null);
    this.#projectiles.update(this.#world.projectiles, alpha, this.#time);
    this.#telegraphs.update(this.#world.enemies, this.#world.hazards, (e) => this.positionOf(e));
    const { goal } = this.#world;
    for (const [memory, shrine] of this.#shrines) shrine.update(this.#time, dt, goal === memory.at);
    this.#herd.update(worldDt, alpha, this.#player.position, this.camera.visibleRadius + OFFSCREEN, scene !== null);
    this.#deposits.forEach((deposit, i) => deposit.update(this.#time, dt, this.#world.nodes[i]!.progress));
    for (const [chest, coffer] of this.#coffers) coffer.update(this.#time, dt, this.#world.unguarded(chest), !this.#world.chests.includes(chest));
    const { ambushes, ringing, birds } = this.#world;
    for (const [ambush, bell] of this.#bells) bell.update(this.#time, dt, ambushes.includes(ambush) ? 'silent' : ringing.includes(ambush) ? 'woken' : 'rung');
    for (const [bird, paper] of this.#birds) paper.update(this.#time, dt, !birds.includes(bird));
    for (const [thing, parcel] of this.#keepsakes) parcel.update(this.#time, dt, !this.#world.guarded((group) => group === thing.after), !this.#world.keepsakes.includes(thing));
    this.#explore(dt, alpha, scene !== null);
    this.#effects.update(dt);

    // De passada larga vê-se mais do que vem à frente.
    this.camera.update(this.#player.position, aim, dt, scene ? 0 : player.mount.riding ? 1 : player.stride);
    const focus = scene?.focus ?? this.#player.position;
    this.#zone.sky = this.camera.low;
    // Uma serra entre quem filma e quem é filmado deixa de se desenhar.
    const { x, y, z } = this.camera.active.position;
    filmUniforms.uClearing.value = this.camera.low ? Math.hypot(x - focus.x, y - 1, z - focus.z) * 0.92 : 0;
    this.#zone.update(this.#time, dt, focus, scene?.opened ?? this.#world.passable, this.#world.open, this.#world.roads);
    this.#followWithSun(focus);
    this.#setMood(frameDt, stopped);
    this.#bend();
    // A cidade de antes não tinha baús nem relógios de sol: o que está pousado é de hoje.
    this.#laid.visible = this.#zone.present.visible;
    this.#post.render(this.#scene, this.camera.active);
  }

  /** Quem vem com ele não corre: fica um passo atrás, para o lado de cá da câmara. */
  #follow(dt: number, held: boolean): void {
    const mate = this.#company;
    if (!mate || dt === 0) return;
    const { player } = this.#world;
    const from = mate.at;
    if (!held) {
      const spot = add(this.#player.position, scale(fromAngle(player.facing + 2.3), 1.35));
      const gap = distance(spot, from);
      const pace = Math.min(player.config.moveSpeed * 1.08 * this.#world.swiftness, Math.max(0, gap - 0.25) * 3.2);
      if (gap > 0.3) mate.at = add(from, scale(normalize(sub(spot, from)), Math.min(gap, pace * dt)));
      mate.facing = distance(mate.at, from) > 0.01 ? angleOf(sub(mate.at, from)) : angleOf(sub(this.#player.position, from));
    }
    const speed = distance(mate.at, from) / dt / player.config.moveSpeed;
    mate.view.place(mate.at, mate.at, 1, mate.facing, 9, dt);
    mate.view.rig.update({ action: 'move', progress: 0, speed: Math.min(1, speed), forward: 1 }, dt);
  }

  /** Põe quem veio com Lucius à frente dele, para falarem. */
  seat(at: Vec2, facing: number): void {
    if (this.#company) Object.assign(this.#company, { at: { ...at }, facing });
  }

  /** A que altura tem os olhos esta pessoa: é para aí que se aponta a câmara. */
  /** O que se pagou fica feito, mesmo a quem saltou a cena. */
  settleWorks(works: Readonly<Record<string, number>>): void {
    for (const { who, stage } of this.#world.zone.haven?.homes ?? []) if (stage < (works[who] ?? 0)) this.#zone.raise(who);
  }

  /** Altura dos olhos de alguém que está em cena. */
  eyesOf(model: string): number {
    const view = [...this.#folk].find(([resident]) => resident.model === model)?.[1] ?? this.#company?.view;
    const { root, body } = view?.rig ?? this.#player.rig;
    root.updateWorldMatrix(true, true);
    const head = body.skeleton.bones.find(({ name }) => name === 'head');
    return (head?.getWorldPosition(new Vector3()).y ?? 1.5) + 0.12;
  }

  #setMood(dt: number, stopped: boolean): void {
    const post = this.#post;
    const slowed = this.#world.timeScale < 1;
    post.slow += ((slowed ? 1 : 0) - post.slow) * damp(slowed ? MOOD_SPEED.slow : MOOD_SPEED.back, dt);
    const cold = this.#guise === 'cold' && !this.camera.portrait ? 1 : 0;
    post.cold += (cold - post.cold) * damp(cold ? 9 : 3, dt);
    // O tempo parado não tem cor.
    const grey = this.camera.portrait ? 0 : stopped ? 0.8 : this.#world.player.alive ? 0 : 0.85;
    post.grey += (grey - post.grey) * damp(stopped || this.#world.player.alive ? MOOD_SPEED.stop : MOOD_SPEED.grey, dt);
  }

  /** O que se achou voa para Lucius. A luz diz se é coisa rara: `rarity` é -1 quando são só materiais. */
  gain(at: Vec2, rarity: number): void {
    this.#magic.loot(at, rarity);
  }

  grow(): void {
    this.#magic.grow();
  }

  /** Passa as ondas do mundo para o ecrã, com a câmara que está a filmar. */
  #bend(): void {
    const camera = this.camera.active;
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const aspect = this.#size.width / this.#size.height;
    const waves = [...this.#effects.ripples].slice(-RIPPLES);
    for (let i = 0; i < RIPPLES; i++) {
      const wave = waves[i];
      if (!wave) {
        this.#post.setRipple(i, 0, 0, 0, 0);
        continue;
      }
      const centre = new Vector3(wave.at.x, wave.height, wave.at.z);
      const edge = centre.clone().addScaledVector(right, wave.radius).project(camera);
      centre.project(camera);
      this.#post.setRipple(i, centre.x * 0.5 + 0.5, centre.y * 0.5 + 0.5, Math.abs(edge.x - centre.x) * 0.5 * aspect, wave.strength);
    }
  }

  positionOf(enemy: Enemy): Vec2 {
    return this.#enemies.get(enemy)?.position ?? enemy.pos;
  }

  markDestination(at: Vec2): void {
    this.#effects.dial(at, 0.13, PALETTE.gold, 0.5, 0.4);
  }

  #spawn(model: string, facing: number, size = 1): CharacterView {
    const character = new CharacterView(createCharacter(model, this.#worn, model === 'lucius' ? this.#guise : undefined), facing);
    character.rig.root.scale.multiplyScalar(size);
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
    const [fx, magic] = [this.#effects, this.#magic];
    const { shake } = view;

    events.on('playerCut', ({ dir, struck, finisher }) => {
      const { weapon } = this.#worn;
      const { bolt } = this.#world.player;
      magic.cut(dir, swingOf(bolt, finisher), this.#swing, struck, weapon?.kind === 'hands', finisher);
      if (struck > 0) this.camera.shake(shake.kill * (finisher ? 1.3 : 0.6));
    });
    events.on('playerCast', () => {
      this.#swing = this.#player.rig.strike?.(this.#world.player.bolt.windup) ?? 1;
      magic.cast();
    });
    events.on('playerDodged', ({ from, to, dir }) => {
      magic.skip(from, to, dir);
      // Entre um sítio e o outro não está em lado nenhum.
      this.#player.visible = false;
    });
    events.on('playerEvaded', () => magic.evade());
    events.on('playerHurt', () => {
      this.#player.rig.flash(PALETTE.danger);
      this.camera.shake(shake.hurt);
      const at = { x: player.pos.x, y: CHEST, z: player.pos.z };
      fx.particles.emit({ at, shape: 'spark', count: 16, color: PALETTE.dangerBright, fade: PALETTE.danger, force: 1.4, size: [0.09, 0.16], life: [0.2, 0.45], speed: [5, 11], drag: 4 });
      fx.particles.emit({ at, shape: 'star', count: 1, color: PALETTE.danger, force: 2, size: [2, 2], life: [0.18, 0.18] });
    });
    events.on('perfectDodge', ({ from }) => {
      magic.perfectDodge(from);
      this.camera.shake(shake.stun);
    });
    events.on('rewindStarted', ({ from, to }) => {
      const { travel, radius } = player.config.rewind;
      magic.rewindAway(from, to, this.#echo.unwind(10), travel, radius);
      this.#player.visible = false;
    });
    events.on('playerRewound', ({ at, struck }) => {
      this.#player.visible = true;
      this.#player.rig.cast?.(true);
      magic.rewindBurst(at, player.config.rewind.radius);
      this.camera.shake(struck ? shake.collapse : shake.stun);
    });
    const casts: Record<SkillId, (from: Vec2, at: Vec2, radius: number) => void> = {
      debt: (from, at, radius) => {
        magic.lend(from, at, radius, angleOf(sub(at, from)));
        this.camera.shake(shake.skill);
      },
      stasis: (_, at, radius) => magic.stasis(at, radius, player.abilities.stasis.duration),
      collapse: (_, at, radius) => magic.collapse(at, radius, player.abilities.collapse.windup),
      hands: (from) => {
        magic.hands(from, player.abilities.hands.orbit !== undefined);
        this.camera.shake(shake.skill);
      },
      lance: (from) => magic.aim(from, player.abilities.lance.windup),
      quicken: (from) => magic.quicken(from, player.abilities.quicken.toll > 0),
      room: (_, at, radius) => magic.room(at, radius),
      parry: (from, _, radius) => magic.ready(from, player.abilities.parry.pull > 0 ? radius : 0),
      mend: () => {},
      double: () => {},
      tangle: (from, at, radius) => magic.tangle(from, at, radius),
      autumn: (from, at, radius) => magic.autumn(from, at, radius),
    };
    events.on('skillUsed', ({ id, from, at }) => {
      this.#player.rig.cast?.(true);
      casts[id](from, at, player.abilities[id].radius);
    });
    events.on('lanceFired', ({ from, dir, reach, width, again }) => {
      magic.lance(from, dir, reach, width, again);
      this.camera.shake(shake.stun);
    });
    events.on('parried', ({ at, radius }) => {
      magic.parry(at, radius);
      this.camera.shake(shake.collapse);
    });
    events.on('mended', ({ at, radius }) => {
      magic.mend(at, radius);
      if (radius > 0) this.camera.shake(shake.stun);
    });
    events.on('arrowTurned', ({ at, dir }) => magic.turnArrow(at, dir));
    events.on('doubleBurst', ({ at, radius }) => {
      magic.doubleBurst(at, radius);
      this.camera.shake(shake.stun);
    });
    events.on('handTaken', ({ at }) => {
      this.become(true);
      this.#player.rig.cast?.(true);
      magic.take(at, player.config.cold.burst.radius);
      this.camera.shake(shake.collapse);
    });
    events.on('handLet', ({ at, chosen }) => {
      magic.release(at, chosen);
      this.become(false);
      this.camera.shake(shake.stun);
    });
    events.on('handStruck', ({ from, at, dir, struck, finisher }) => {
      magic.vanguard(from, at, dir, struck, finisher, this.#vanguard?.pose);
      if (struck > 0) this.camera.shake(shake.kill * (finisher ? 1 : 0.4));
    });
    events.on('handFed', ({ enemy }) => magic.reap(enemy.pos, 0xdff3ff));
    events.on('stasisBroke', ({ at, radius }) => {
      magic.shatter(at, radius);
      this.camera.shake(shake.stun);
    });
    events.on('collapseBurst', ({ at }) => {
      magic.collapseBurst(at, player.abilities.collapse.radius);
      this.camera.shake(shake.collapse);
    });
    events.on('collapseAgain', ({ at, radius, windup }) => magic.collapseAgain(at, radius, windup));
    events.on('enemySeeped', ({ enemy }) => magic.bite(this.positionOf(enemy), enemy.config.height));
    events.on('stoodIn', ({ at, seconds, bait }) => {
      // A pose é a de agora, mas pode ser posta noutro sítio.
      magic.standIn(at, seconds, capturePose(this.#player.rig.body), sub(at, this.#player.position));
      if (bait) magic.bait(at, bait);
    });
    events.on('tolled', ({ at, radius }) => magic.ring(at, radius));
    events.on('answered', ({ at, radius }) => magic.answer(at, radius));
    events.on('blowStopped', () => {
      magic.stop();
      this.camera.shake(shake.stun);
    });
    events.on('guardReady', () => magic.guard());
    events.on('enemyCutShort', ({ enemy }) => magic.cutShort(enemy.pos, enemy.config.height));
    events.on('debtMoved', ({ from, to }) => magic.handOver(from, () => to.pos));
    events.on('projectileEnded', ({ pos, dir, reason, hostile }) => {
      if (!hostile) {
        if (reason === 'range') magic.boltFade(pos, dir);
        else magic.boltHit(pos, dir, reason === 'enemy');
        return;
      }
      fx.burst({ at: pos, height: BOLT_HEIGHT, color: reason === 'player' ? PALETTE.danger : PALETTE.stone[1], count: 7, speed: 6, dir: scale(dir, -1), life: 0.35 });
    });
    events.on('debtDue', ({ enemy, hits, taken }) => {
      magic.due(enemy.pos, enemy.config.height, hits, taken, enemy.config.boss !== undefined);
      this.camera.shake(taken || hits > 5 ? shake.collapse : shake.stun);
    });
    events.on('enemyHurt', ({ enemy, dir, critical }) => {
      const struck = this.#enemies.get(enemy);
      struck?.rig.flash(0xffffff);
      struck?.jolt(dir, (critical ? 1.5 : 1) * (enemy.config.boss ? 0.3 : 1));
      if (critical) {
        magic.critical(enemy.pos, enemy.config.height, dir);
        this.camera.shake(shake.kill);
      }
      if (enemy.pace === 0 && enemy.alive) magic.hang(enemy.pos, enemy.config.height, dir);
    });
    events.on('wardStruck', ({ enemy, broke }) => {
      this.#gifts.strike(enemy);
      if (!broke) return;
      this.#gifts.break(enemy.pos, enemy.config.height);
      this.camera.shake(shake.stun);
    });
    events.on('enemySkipped', ({ enemy, from, to }) => {
      this.#gifts.skip(from, to, enemy.config.height);
    });
    events.on('manaDrunk', ({ enemy }) => this.#effects.streak(player.pos, () => enemy.pos, 1.1, { core: PALETTE.timeBright, edge: PALETTE.time, thread: PALETTE.time, width: 0.5, force: 0.9 }, 0.45));
    events.on('enemyStrike', ({ enemy, attack }) => {
      const { dir } = enemy.attack!;
      this.camera.shake(shake.strike);
      if (attack.kind === 'cone') {
        fx.slash(enemy.pos, dir, attack.reach, attack.angle);
        if (enemy.config.boss) this.#foes.hammer(enemy.pos, dir, attack.reach);
      } else if (attack.kind === 'blink') this.#foes.vanish(enemy.pos);
      else if (attack.kind === 'chimes') fx.wave(enemy.pos, 5, PALETTE.dangerBright, PALETTE.danger, 0.5);
      else fx.burst({ at: enemy.pos, height: 0.3, color: PALETTE.stone[1], count: 12, speed: 6, dir: scale(dir, -1) });
    });
    events.on('enemyStunned', ({ enemy }) => {
      const front = add(enemy.pos, scale(enemy.attack?.dir ?? { x: 0, z: 0 }, enemy.config.radius));
      this.camera.shake(shake.stun);
      fx.burst({ at: front, height: 0.8, color: PALETTE.stone[0], count: 22, speed: 8, size: 1.3, life: 0.7 });
      fx.dial(enemy.pos, 2.5, PALETTE.gold, 0.9, enemy.stunLeft);
    });
    events.on('trapSprung', ({ trap: { at } }) => fx.burst({ at, height: 0.15, color: PALETTE.brass, count: 12, speed: 3, size: 0.8, life: 0.4 }));
    events.on('hazardStruck', ({ hazard }) => {
      if (hazard.leap) this.#foes.land(hazard.at, hazard.radius);
      else this.#foes.toll(hazard);
      this.camera.shake(shake.strike);
    });
    events.on('waveRose', ({ risen }) => {
      this.#meet();
      for (const enemy of risen) this.#foes.rise(enemy.pos, Math.max(0.3, enemy.turnLeft));
    });
    events.on('ambushed', () => this.camera.shake(shake.strike));
    events.on('bellRung', ({ ambush }) => {
      magic.toll(ambush.at);
      this.camera.shake(shake.stun);
    });
    events.on('birdFound', ({ bird }) => magic.reap(bird.at, 0xffe9b0));
    events.on('enemyRewound', ({ enemy, from }) => {
      this.#foes.rewound(from, enemy.pos, RETURN.radius);
      this.camera.shake(shake.collapse);
    });
    events.on('counted', ({ seconds }) => {
      const { boss } = this.#world;
      if (boss && seconds > 0) this.#foes.second(boss.pos, seconds, boss.config.boss?.vigil?.seconds ?? 4);
      const { last } = this.#world;
      if (last && seconds > 0) this.#foes.second(last.config.at, seconds, last.config.seconds);
    });
    events.on('looped', () => {
      this.#post.white = 1;
      this.onSound('rewind');
      this.#echo.unwind(0);
    });
    events.on('bossTurned', ({ enemy }) => {
      this.#meet();
      this.#foes.turnBack(enemy.pos, this.#world.enemies.filter((e) => e !== enemy && e.state === 'turning'), enemy.turnLeft);
      this.camera.shake(shake.collapse);
    });
    events.on('memoryFound', ({ memory }) => {
      this.#shrines.get(memory)?.find();
      magic.memory(memory.at);
      this.camera.shake(shake.stun);
    });
    const depositOf = (node: GatherNode): Deposit => this.#deposits[this.#world.nodes.indexOf(node)]!;
    events.on('worked', ({ node }) => {
      const deposit = depositOf(node);
      deposit.knock(player.pos);
      magic.chip(node.config.at, deposit.hue, node.source);
      this.#herd.nudge(node, normalize(sub(node.config.at, player.pos)));
      if (SOURCES[node.source].trade !== 'shear') this.camera.shake(CHOP);
    });
    events.on('gathered', ({ node }) => {
      magic.reap(node.config.at, depositOf(node).hue);
      if (node.source === 'tree') magic.timber(copy(vec(), node.config.at), copy(vec(), player.pos));
    });
    events.on('chestOpened', ({ chest }) => {
      this.#player.rig.cast?.(true);
      this.camera.shake(shake.kill);
      magic.coffer(chest.at, chest.worth);
    });
    events.on('enemyDied', ({ enemy }) => {
      if (enemy.config.boss) {
        this.camera.shake(shake.collapse);
        this.camera.lean(0.14, 1.5);
        this.#foes.fall(enemy.pos);
        return;
      }
      if (enemy.gone) return magic.slipAway(enemy.pos);
      this.camera.shake(shake.kill);
      magic.kill(enemy.pos);
    });
    events.on('enemyHurt', ({ enemy }) => enemy.config.flees && magic.spill(this.positionOf(enemy)));
    events.on('taleBegun', ({ tale: { kind, at } }) => {
      if (kind === 'altar') this.#foes.rise(at, 1.2);
      if (kind === 'altar' || kind === 'leak') this.camera.shake(shake.kill * 1.5);
    });
    events.on('guideRose', ({ at }) => magic.ring(at, 1.6));
    events.on('shortcutTaken', ({ to }) => {
      this.camera.snapTo(to);
      this.#echo.unwind(0);
      magic.ring(to, 2);
    });
    events.on('clueRead', () => magic.reap(player.pos, 0xbfe6ff));
    events.on('springWound', ({ spring }) => {
      this.#plea?.wound(this.#world.errands.springs.indexOf(spring));
      magic.ring(spring.at, 1.8);
    });
    events.on('errandDone', ({ errand: { kind } }) => {
      if (kind === 'wind') for (const { at, left } of this.#world.errands.springs) if (left > 0) fx.sigil(at, { radius: 3, life: 1.6, rim: PALETTE.gold, core: PALETTE.time, draw: 0.35, spin: 1.6 });
    });
    events.on('taleEnded', ({ tale: { kind, at }, worth }) => kind === 'leak' && magic.shut(at, worth));
    events.on('zoneCleared', () => !this.#world.zone.hollow && fx.sigil(this.#world.zone.exit, { radius: this.#world.zone.way ? 2.6 : 4, life: 1.8, rim: PALETTE.gold, core: this.#world.zone.way ? PALETTE.time : PALETTE.violet, draw: 0.4, spin: 2 }));
  }
}
