import { thinkEnemy } from '../ai/enemy-brain.ts';
import { type Hazard, placeHazard, stepHazards } from '../combat/hazards.ts';
import { imminentBlows } from '../combat/imminence.ts';
import { type Field, stepFields } from '../combat/skills.ts';
import { TRIALS } from '../config/index.ts';
import type { AmbushConfig, AttackConfig, BirdConfig, Capsule, ChestConfig, GameConfig, GatherConfig, KeepsakeConfig, MemoryConfig, CutConfig, EnemyConfig, ProjectileAbility, ResidentConfig, Rules, SkillId, SpawnConfig, Trial, Whisper, ZoneConfig } from '../config/index.ts';
import hero from '../data/hero.json' with { type: 'json' };
import { EventBus } from '../core/events.ts';
import { createRandom } from '../core/random.ts';
import { angleDelta, normalize, add, angleOf, copy, distance, fromAngle, length, scale, sub, type Vec2, vec } from '../core/math.ts';
import { type ActiveAttack, Enemy } from '../entities/enemy.ts';
import { Player, type PlayerIntent } from '../entities/player.ts';
import { arrowFrom, Projectile } from '../entities/projectile.ts';
import { threatAt } from '../hero/hero.ts';
import { chestBody, Terrain } from './collision.ts';
import { LastSeconds } from './last-seconds.ts';
import { FlowField, NavGrid } from './navigation.ts';

export interface GameEvents {
  /** `finisher`: é o golpe que fecha a sequência. */
  playerCast: { dir: Vec2; finisher: boolean };
  /** A lâmina passou. `struck`: em quantos acertou. */
  playerCut: { dir: Vec2; struck: number; finisher: boolean };
  playerDodged: { from: Vec2; to: Vec2; dir: Vec2 };
  playerHurt: { amount: number };
  /** Um golpe acertou em Lucius durante a esquiva. */
  playerEvaded: void;
  playerDied: void;
  manaDenied: void;
  /** Esquivou no último instante: o mundo abranda. */
  perfectDodge: { from: Vec2 };
  /** Lucius saiu do tempo e vai a caminho do eco. */
  rewindStarted: { from: Vec2; to: Vec2 };
  /** Chegou. `struck`: quantos inimigos apanhou o rebentamento. */
  playerRewound: { at: Vec2; healed: number; struck: number };
  /** `at`: onde pousou, ou o centro da área. */
  skillUsed: { id: SkillId; from: Vec2; at: Vec2 };
  collapseBurst: { at: Vec2 };
  /** Lucius deu a mão ao que nunca largou. */
  handTaken: { at: Vec2; struck: number };
  /** `chosen`: foi ele que a largou. */
  handLet: { at: Vec2; chosen: boolean };
  /** O que vai à frente bateu primeiro. */
  handStruck: { from: Vec2; at: Vec2; dir: Vec2; struck: number; finisher: boolean };
  /** Ainda não está cheia. */
  handDenied: void;
  /** Já se pode dar a mão. */
  handReady: void;
  /** Pediu o Rewind de mão dada: não há. */
  neverBack: void;
  /** O Pai recebeu de volta o que é dele. */
  handFed: { enemy: Enemy; amount: number };
  stasisBroke: { at: Vec2; radius: number };
  memoryFound: { memory: MemoryConfig };
  /** `hostile`: a flecha era de um inimigo. */
  projectileEnded: { pos: Vec2; dir: Vec2; reason: 'enemy' | 'player' | 'obstacle' | 'range'; hostile: boolean };
  enemyAlerted: { enemy: Enemy };
  enemyWindup: { enemy: Enemy; attack: AttackConfig };
  enemyStrike: { enemy: Enemy; attack: AttackConfig };
  enemyStunned: { enemy: Enemy };
  enemyHurt: { enemy: Enemy; amount: number; dir: Vec2; critical: boolean };
  /** Mais um golpe para a conta de quem vive de tempo emprestado. */
  debtGrew: { enemy: Enemy };
  /** Acabou o tempo dele. `taken`: ficou com tão pouca vida que a dívida lha leva toda. */
  debtDue: { enemy: Enemy; amount: number; hits: number; taken: boolean };
  enemyDied: { enemy: Enemy };
  /** Caiu do ar onde estava o círculo. */
  enemyLanded: { enemy: Enemy };
  hazardPlaced: { hazard: Hazard };
  hazardStruck: { hazard: Hazard };
  /** O guardião chegou a meia vida: o combate para e muda. */
  bossTurned: { enemy: Enemy };
  /** Parou ao pé de um veio e está a tirar material. */
  gatherStarted: { node: GatherNode };
  gathered: { node: GatherNode };
  chestOpened: { chest: ChestConfig };
  /** Lucius pisou uma emboscada, ou tocou um sino. */
  ambushed: { ambush: AmbushConfig };
  /** Mais uma vaga: levantam-se do chão. */
  waveRose: { risen: Enemy[] };
  /** Caíram todos os que o sino chamou. */
  bellRung: { ambush: AmbushConfig };
  birdFound: { bird: BirdConfig };
  /** Encontrou uma coisa que alguém lhe pediu. `left`: quantas faltam. */
  keepsakeFound: { keepsake: KeepsakeConfig; left: number };
  /** A corrida acabou sem ele lá chegar. */
  timeRanOut: void;
  /** Um guardião voltou três segundos atrás. */
  enemyRewound: { enemy: Enemy; from: Vec2 };
  /** Ficou mais um segundo ao lado dele, sem lhe tocar. 0: recomeça a conta. */
  counted: { seconds: number };
  /** Os últimos três segundos recomeçaram. */
  looped: { turns: number };
  /** O guardião e Lucius veem-se pela primeira vez. */
  bossMet: { enemy: Enemy };
  /** Em Evenfall: Lucius chegou-se a alguém, ou afastou-se. */
  greeted: { resident: ResidentConfig | null };
  gateReached: undefined;
  /** Último inimigo derrotado: a saída abre. */
  whispered: Whisper;
  zoneCleared: void;
  zoneCompleted: void;
}

/** Um veio por recolher. `progress` vai de 0 a 1. */
export interface GatherNode {
  config: GatherConfig;
  progress: number;
  /** O que lá está enquanto não se recolhe. */
  body: Capsule;
}

export type WorldPhase = 'playing' | 'lost' | 'won';

export interface RunStats {
  time: number;
  shots: number;
  hits: number;
  damageTaken: number;
  /** Golpes inimigos que chegaram ao fim sem acertar. */
  evaded: number;
}

/** A que distância Lucius toca numa memória, em metros. */
const MEMORY_REACH = 2.1;

/** Recolher: a que distância, quanto demora, e a que velocidade ainda conta como parado. */
const GATHER_REACH = 1.9;
const NODE_RADIUS = 0.55;
const GATHER_TIME = 0.9;
const GATHER_PACE = 1.2;
const CHEST_REACH = 2.1;
const BIRD_REACH = 1.7;
const KEEPSAKE_REACH = 1.9;
/** Quanto silêncio é preciso depois de um combate para Lucius pensar alto. */
const PAUSE = 1.4;
/** A partir de que distância, em metros, quem ronda fica à espera de que Lucius se chegue. */
const ASLEEP = 40;
/** Quanto demora a levantar-se quem chega numa vaga. */
const RISE_TIME = 1.1;
/** Ao fim deste tempo sem combate, o jogo aponta para onde ainda há quem lutar. */
const LOST_AFTER = 9;
/** Parte da vida com que se levanta quem a masmorra devolve, e o dano do holograma quando é inimigo. */
const AGAIN = 0.4;
const SHADOW = { reach: 0.85, damage: 0.12 };
/** O rebentamento à chegada de um guardião que voltou atrás. */
/** A que distância se fala com quem voltou. */
const TALK = 2.5;
/** A que distância de um guardião começa a conversa. */
const MEETING = 11.5;
export const RETURN = { radius: 3.6, fuse: 0.7, share: 1 };
/** Quieto ao lado dele: há quanto tempo não ataca, para contar. */
const STILL = 0.7;

export const plainRules: Rules = { health: 1, damage: 1, shadow: false, again: false, bleak: false, mana: 1, crowd: 0 };
/** O que as regras especiais valem. */
const PERK = { overflow: 1.3, shatterpoint: 1.35, shelter: 0.6, holdTheLine: 0.75, afterglow: 0.06, undertow: 1.4, splinters: 0.4 };

/** O que já ficou para trás numa zona. Cabe numa gravação. */
export interface Trail {
  groups: number[];
  at: Vec2;
  nodes: number[];
  chests: number[];
  keepsakes?: number[];
}

/** Estado completo de uma tentativa. Não sabe o que é um ecrã. */
export class World {
  readonly events = new EventBus<GameEvents>();
  readonly zone: ZoneConfig;
  readonly terrain: Terrain;
  /** Caminhos até Lucius, partilhados por todos os inimigos. */
  readonly paths: FlowField;
  readonly player: Player;
  /** Memórias ainda por encontrar. */
  readonly memories: MemoryConfig[];
  readonly nodes: GatherNode[];
  readonly chests: ChestConfig[];
  readonly birds: BirdConfig[];
  /** O que ainda falta encontrar para cumprir uma promessa. */
  readonly keepsakes: KeepsakeConfig[];
  /** Segundos que faltam para a corrida acabar. */
  rushLeft: number | null;
  readonly rules: Rules;
  readonly boss: Enemy | null;
  enemyTotal: number;
  /** Quem ainda está por aparecer. */
  waiting: SpawnConfig[];
  /** Em Evenfall: quem está ao pé de Lucius. */
  near: ResidentConfig | null = null;
  #atGate = false;
  /** Emboscadas por pisar, e sinos cujo grupo ainda está de pé. */
  ambushes: AmbushConfig[];
  ringing: AmbushConfig[] = [];
  /** Segundos já contados ao lado de quem não se vence. `null` enquanto ele não voltou atrás. */
  vigil: number | null = null;
  /** Só no fim: os três segundos que recomeçam. */
  readonly last: LastSeconds | null;
  readonly stats: RunStats = { time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0 };
  enemies: Enemy[];
  projectiles: Projectile[] = [];
  hazards: Hazard[] = [];
  fields: Field[] = [];
  phase: WorldPhase = 'playing';
  /** Quantos inimigos estão a preparar ou a executar um golpe. */
  attackers = 0;
  /** Tempo real que falta de mundo abrandado. */
  slowLeft = 0;

  /** Sorte do combate: golpes críticos e onde caem as chuvas. */
  readonly random: () => number;
  #nextProjectileId = 1;
  #nextEnemyId = 0;
  #quiet = 0;
  #omenLeft = 0;
  #fallen: number[];
  #met = false;
  /** Quantos pensamentos já teve, e se houve combate desde o último. */
  #thoughts = 0;
  #stirred = false;
  /** Onde se recomeça se correr mal: na última sala que ficou em paz. */
  trail: Trail | null;
  readonly #config: GameConfig;

  /**
   * `recalled`: quantas memórias da zona já foram encontradas. Recomeça-se na última. `trail`: por onde
   * já se tinha passado; quem lá caiu não se volta a levantar.
   */
  constructor(config: GameConfig, recalled = 0, trail: Trail | null = null) {
    this.#config = config;
    this.trail = trail;
    this.zone = config.zone;
    this.nodes = (config.zone.gather ?? []).map((node, i) => ({ config: node, progress: trail?.nodes.includes(i) ? 1 : 0, body: { a: node.at, b: node.at, radius: NODE_RADIUS } }));
    this.last = config.zone.hand ? new LastSeconds(config.zone.hand) : null;
    this.terrain = new Terrain(
      config.zone.ground,
      config.zone.obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius })),
      [...(config.zone.chests ?? []).map(({ at }) => chestBody(at)), ...this.nodes.filter(({ progress }) => progress < 1).map(({ body }) => body)],
    );
    const found = config.zone.memories.slice(0, recalled);
    const last = found.at(-1);
    this.memories = config.zone.memories.slice(recalled);
    const grid = new NavGrid(this.terrain);
    this.paths = new FlowField(grid);
    this.random = createRandom(config.zone.seed + 7);
    this.rules = { ...plainRules, ...config.rules };
    const past = new Set(trail?.groups);
    this.#fallen = [...past];
    this.#thoughts = past.size;
    this.birds = (config.zone.birds ?? []).filter(({ id }) => !config.found?.includes(id));
    this.keepsakes = (config.zone.keepsakes ?? []).filter((_, i) => !trail?.keepsakes?.includes(i));
    this.rushLeft = config.zone.rush ?? null;
    this.chests = (config.zone.chests ?? []).filter((chest, i) => (!last || chest.after > last.after) && !trail?.chests.includes(i));
    this.player = new Player(
      config,
      [...config.zone.skills, ...found.map((m) => m.skill)],
      trail?.at ?? last?.at ?? config.zone.playerStart,
      new FlowField(grid),
      config.hand !== undefined,
    );
    const foes = config.zone.enemies.filter((spawn) => (!last || spawn.group > last.after) && !past.has(spawn.group));
    this.ambushes = (config.zone.ambushes ?? []).filter(({ group }) => (!last || group > last.after) && !past.has(group));
    this.waiting = foes.filter(({ wave }) => wave);
    this.enemies = foes.filter(({ wave }) => !wave).map((spawn) => this.#embody(spawn));
    this.enemyTotal = foes.filter((spawn) => !spawn.optional).length;
    this.#omenLeft = config.zone.omen?.every ?? 0;
    this.boss = this.enemies.find((e) => e.config.boss) ?? null;
  }

  get enemiesLeft(): number {
    return this.enemies.reduce((n, e) => n + (e.alive && !e.optional ? 1 : 0), 0) + this.waiting.reduce((n, { optional }) => n + (optional ? 0 : 1), 0);
  }

  /** A dificuldade. Pode mudar a meio de um combate. */
  trial: Trial = TRIALS.steady;

  get maxAttackers(): number {
    const usual = this.zone.maxAttackers + this.rules.crowd;
    return usual > 0 ? Math.max(1, usual + this.trial.crowd) : 0;
  }

  /** Uma sala ficou em paz: daqui para trás já não se repete nada. */
  #leaveBehind(group: number): void {
    if (this.#fallen.includes(group) || this.guarded((g) => g === group)) return;
    this.#fallen.push(group);
    this.#mark();
  }

  #mark(): void {
    // Uma corrida faz-se de uma vez só.
    if (this.zone.rush) return;
    const { zone, nodes, chests, player, keepsakes } = this;
    this.trail = {
      groups: [...this.#fallen], at: copy(vec(), player.pos),
      nodes: nodes.flatMap(({ progress }, i) => (progress >= 1 ? [i] : [])),
      chests: (zone.chests ?? []).flatMap((chest, i) => (chests.includes(chest) ? [] : [i])),
      ...(zone.keepsakes ? { keepsakes: zone.keepsakes.flatMap((thing, i) => (keepsakes.includes(thing) ? [] : [i])) } : {}),
    };
  }

  /** O guardião e Lucius veem-se um ao outro. */
  #meetBoss(): void {
    const { boss, player } = this;
    if (this.#met || !boss?.alive || !player.alive || distance(boss.pos, player.pos) > MEETING) return;
    this.#met = true;
    this.events.emit('bossMet', { enemy: boss });
  }

  /** Ainda há quem guarde este grupo, de pé ou por levantar? */
  guarded(where: (group: number) => boolean): boolean {
    return this.enemies.some((e) => e.alive && where(e.group)) || this.waiting.some(({ group }) => where(group));
  }

  /** A saída está aberta? */
  get cleared(): boolean {
    return this.enemiesLeft === 0 && this.memories.length === 0 && this.keepsakes.length === 0;
  }

  /** Para onde seguir agora: a próxima memória, se o caminho estiver livre, a saída, ou quem falta. */
  get goal(): Vec2 | null {
    if (this.phase !== 'playing' || this.last) return null;
    const memory = this.memories[0];
    if (memory && !this.guarded((group) => group <= memory.after)) return memory.at;
    if (this.cleared) return this.zone.exit;
    const thing = this.keepsakes.find(({ after }) => !this.guarded((group) => group === after));
    if (thing) return thing.at;
    if (this.#quiet < LOST_AFTER) return null;
    const left = [...this.enemies.filter((e) => e.alive && !e.optional).map(({ pos, group }) => ({ at: pos, group })), ...this.ambushes].filter(({ group }) => !memory || group <= memory.after);
    return left.reduce<Vec2 | null>((best, { at }) => (!best || distance(at, this.player.pos) < distance(best, this.player.pos) ? at : best), null);
  }

  /** Velocidade a que corre tudo o que não é de Lucius. */
  get timeScale(): number {
    if (this.player.rewinding) return this.player.config.rewind.worldPace;
    return this.slowLeft > 0 ? this.player.config.dodge.perfect.slowScale : 1;
  }

  get inCombat(): boolean {
    return this.enemies.some((e) => e.engaged);
  }

  /** Quanto tempo passa para os inimigos enquanto passam `dt` segundos para Lucius. */
  enemyTime(dt: number): number {
    if (this.player.rewinding) return dt * this.player.config.rewind.worldPace;
    const slowed = Math.min(dt, this.slowLeft);
    return dt - slowed * (1 - this.player.config.dodge.perfect.slowScale);
  }

  /** Que parte do tempo passa neste ponto para quem não é Lucius. */
  paceAt(pos: Vec2): number {
    return this.fields.some((f) => f.kind === 'stasis' && distance(f.at, pos) < f.radius) ? 0 : 1;
  }

  /** Aqui Lucius não levanta a arma. */
  get peaceful(): boolean {
    return this.zone.haven !== undefined || this.zone.company !== undefined || this.last !== null;
  }

  step(dt: number, intent: PlayerIntent): void {
    if (this.phase === 'playing') this.stats.time += dt;
    this.player.step(dt, this.peaceful ? { ...intent, attack: false, skill: null, grasp: false } : intent, this);
    stepFields(this, dt);
    const enemyDt = this.enemyTime(dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.#stepEnemies(enemyDt);
    for (const enemy of this.enemies) copy(enemy.velocity, scale(sub(enemy.pos, enemy.prevPos), 1 / dt));
    this.#stepProjectiles(dt, enemyDt);
    stepHazards(this, enemyDt);
    this.#quiet = this.inCombat ? 0 : this.#quiet + dt;
    this.#visit();
    this.#haunt(dt);
    this.#keepVigil(dt);
    this.last?.step(this, dt);
    this.#spring();
    this.#think();
    this.#meetBoss();
    this.#findMemory();
    this.#gather(dt);
    this.#openChest(intent.open);
    this.#findBird();
    this.#findKeepsake();
    this.#checkExit();
    this.#hurry(dt);
  }

  /** Dá corpo a um inimigo da zona. */
  #embody(spawn: SpawnConfig): Enemy {
    return new Enemy(this.#nextEnemyId++, enemyFor(this.#config, this.rules, spawn), spawn);
  }

  /** Em casa não se luta: conversa-se, e sai-se pelo portão. */
  #visit(): void {
    const { zone: { haven, exit }, player } = this;
    if (!haven) return;
    const close = haven.residents.map((resident) => ({ resident, far: distance(resident.at, player.pos) })).sort((a, b) => a.far - b.far)[0];
    const near = close && close.far < (close.resident === this.near ? TALK + 0.6 : TALK) ? close.resident : null;
    if (near !== this.near) {
      this.near = near;
      this.events.emit('greeted', { resident: near });
    }
    const atGate = distance(player.pos, exit) < exit.radius;
    if (atGate && !this.#atGate) this.events.emit('gateReached', undefined);
    this.#atGate = atGate;
  }

  /** O que a zona ou a masmorra fazem a Lucius enquanto ele luta. */
  #haunt(dt: number): void {
    if (!this.inCombat || !this.player.alive) return;
    const { omen } = this.zone;
    if (omen && (this.#omenLeft -= this.enemyTime(dt)) <= 0) {
      this.#omenLeft = omen.every;
      const damage = Math.round(omen.damage * threatAt(this.zone.level ?? 1).damage);
      for (let i = 0; i < omen.count; i++) {
        const at = add(this.player.pos, scale(fromAngle(this.random() * Math.PI * 2), Math.sqrt(this.random()) * omen.spread));
        this.terrain.resolve(at, 0.6);
        placeHazard(this, null, { ...omen, damage }, at, i * 0.18);
      }
    }
    const { echo, pos, config } = this.player;
    if (this.rules.shadow && echo && distance(echo.pos, pos) < SHADOW.reach) this.hurtPlayer(config.maxHealth * SHADOW.damage);
  }

  /** Quem não se vence só pára se alguém ficar ao lado dele, sem lhe tocar. */
  #keepVigil(dt: number): void {
    const { boss, player } = this;
    const rule = boss?.config.boss?.vigil;
    if (!rule || this.vigil === null || !boss.alive || this.phase !== 'playing') return;
    const before = Math.floor(this.vigil);
    if (!this.keeping) {
      if (before > 0) this.events.emit('counted', { seconds: 0 });
      this.vigil = 0;
      return;
    }
    this.vigil += dt;
    const seconds = Math.floor(this.vigil);
    if (seconds > before) this.events.emit('counted', { seconds });
    if (seconds >= rule.seconds && player.alive) this.#fall(boss);
  }

  /** Lucius está ao lado dele, e quieto? */
  get keeping(): boolean {
    const { boss, player } = this;
    const rule = boss?.config.boss?.vigil;
    return rule !== undefined && this.vigil !== null && player.alive && !player.cold.held && player.sinceActed > STILL && distance(player.pos, boss!.pos) < rule.radius + boss!.config.radius;
  }

  /** Emboscadas e sinos: quem estava à espera levanta-se. */
  #spring(): void {
    if (!this.player.alive || this.ambushes.length === 0) return;
    const at = this.ambushes.findIndex(({ at, radius, bell }) => distance(at, this.player.pos) < radius && !(bell && this.inCombat));
    if (at < 0) return;
    const ambush = this.ambushes.splice(at, 1)[0]!;
    if (ambush.bell) this.ringing.push(ambush);
    this.events.emit('ambushed', { ambush });
    this.#raise(ambush.group);
  }

  /** A próxima vaga de um grupo. Devolve se havia mais alguém. */
  #raise(group: number): boolean {
    const next = Math.min(...this.waiting.filter((spawn) => spawn.group === group).map(({ wave }) => wave ?? 0));
    if (!Number.isFinite(next)) return false;
    const due = (spawn: SpawnConfig) => spawn.group === group && (spawn.wave ?? 0) === next;
    const risen = this.waiting.filter(due).map((spawn) => {
      const enemy = this.#embody(spawn);
      if (spawn.weakened) enemy.health = Math.round(enemy.config.maxHealth * AGAIN);
      enemy.enter('turning');
      enemy.turnLeft = RISE_TIME;
      return enemy;
    });
    this.waiting = this.waiting.filter((spawn) => !due(spawn));
    this.enemies.push(...risen);
    this.events.emit('waveRose', { risen });
    return true;
  }

  #fillHand(units: number): void {
    if (this.player.cold.fill(units, this.player.config.cold)) this.events.emit('handReady', undefined);
  }

  /** Acabou um combate, e a rua ficou calada: Lucius pensa alto. */
  #think(): void {
    const { whispers } = this.zone;
    if (!whispers || !this.player.alive) return;
    if (this.inCombat) this.#stirred = true;
    else if (this.#stirred && this.#quiet > PAUSE) {
      this.#stirred = false;
      const thought = whispers[this.#thoughts++];
      if (thought) this.events.emit('whispered', thought);
    }
  }

  #findBird(): void {
    if (this.birds.length === 0 || this.inCombat || !this.player.alive) return;
    const at = this.birds.findIndex((bird) => distance(bird.at, this.player.pos) < BIRD_REACH);
    if (at >= 0) this.events.emit('birdFound', { bird: this.birds.splice(at, 1)[0]! });
  }

  #findKeepsake(): void {
    if (this.keepsakes.length === 0 || (this.inCombat && this.rushLeft === null) || !this.player.alive || this.phase !== 'playing') return;
    const at = this.keepsakes.findIndex((thing) => distance(thing.at, this.player.pos) < KEEPSAKE_REACH && !this.guarded((group) => group === thing.after));
    if (at < 0) return;
    const [keepsake] = this.keepsakes.splice(at, 1);
    this.#mark();
    this.events.emit('keepsakeFound', { keepsake: keepsake!, left: this.keepsakes.length });
    if (this.cleared) this.events.emit('zoneCleared', undefined);
  }

  /** A canção acaba, com ou sem ele. */
  #hurry(dt: number): void {
    if (this.rushLeft === null || this.phase !== 'playing' || !this.player.alive) return;
    this.rushLeft = Math.max(0, this.rushLeft - this.enemyTime(dt));
    if (this.rushLeft > 0) return;
    this.phase = 'lost';
    this.events.emit('timeRanOut', undefined);
  }

  /** Lucius acabou de esquivar. Se fugiu a um golpe mesmo a chegar, o mundo abranda. */
  judgeDodge(): void {
    if (this.slowLeft > 0) return;
    const { window, slowDuration, manaRefund } = this.player.config.dodge.perfect;
    const blows = imminentBlows(this, window).filter((blow) => !blow.outplayed);
    if (blows.length === 0) return;
    for (const blow of blows) blow.outplayed = true;
    this.slowLeft = slowDuration;
    this.player.gainMana(manaRefund);
    if (this.player.has('afterglow')) this.player.heal(this.player.config.maxHealth * PERK.afterglow);
    if (this.player.has('flicker')) this.player.skillCooldowns.debt = 0;
    this.#fillHand(this.player.config.cold.onPerfect);
    this.events.emit('perfectDodge', { from: copy(vec(), this.player.pos) });
  }

  /** O golpe da arma: apanha todos os que estiverem dentro do arco. */
  cut(dir: Vec2, finisher = false): void {
    const { player } = this;
    const { projectile, finish } = player.bolt;
    const cut = swingOf(player.bolt, finisher);
    const facing = angleOf(dir);
    let struck = 0;
    for (const enemy of [...this.enemies]) {
      if (!enemy.solid) continue;
      const to = sub(enemy.pos, player.pos);
      const gap = length(to) - enemy.config.radius;
      if (gap > cut.reach) continue;
      // Encostado, acerta sempre: o corpo tapa o arco todo.
      if (gap > 0.15 && Math.abs(angleDelta(facing, angleOf(to))) > (cut.angle * Math.PI) / 360) continue;
      this.hurtEnemy(enemy, projectile.damage * cut.share, normalize(to, dir), cut.knockback);
      if (finisher && finish.stun > 0 && enemy.solid && !enemy.config.boss && enemy.state !== 'turning') this.stunEnemy(enemy, finish.stun);
      struck++;
    }
    this.events.emit('playerCut', { dir, struck, finisher });
  }

  /** `share`: que parte do dano leva, para os disparos do holograma. */
  spawnBolt(origin: Vec2, dir: Vec2, share = 1, finisher = false): void {
    const { player } = this;
    const { finish } = player.bolt;
    const count = player.bolt.count + (finisher ? finish.shards : 0);
    const spread = finisher && finish.shards > 0 ? finish.spread : player.bolt.spread;
    const gaps = spread >= 360 ? count : count - 1;
    const force = (finisher ? finish.damage : 1) * share * (player.has('overflow') && player.mana >= player.config.maxMana - 0.5 ? PERK.overflow : 1);
    for (let i = 0; i < count; i++) {
      const turn = count > 1 ? (((i / gaps - 0.5) * spread) * Math.PI) / 180 : 0;
      this.#shard(origin, turn ? fromAngle(angleOf(dir) + turn) : dir, force);
    }
    if (share === 1) this.stats.shots++;
  }

  #shard(origin: Vec2, dir: Vec2, force: number): Projectile {
    const { projectile, manaOnHit, pierce } = this.player.bolt;
    const shard = new Projectile(this.#nextProjectileId++, force === 1 ? projectile : { ...projectile, damage: projectile.damage * force }, manaOnHit, origin, dir);
    shard.pierce = pierce;
    this.projectiles.push(shard);
    return shard;
  }

  /** O disparo em curso deste inimigo passa a flecha. */
  spawnArrow(enemy: Enemy, blow: ActiveAttack, dir: Vec2): void {
    this.projectiles.push(arrowFrom(enemy, this.#nextProjectileId++, blow, dir));
  }

  /** Devolve se o golpe fez dano. */
  hurtPlayer(amount: number): boolean {
    const { player } = this;
    if (!player.alive) return false;
    const { armor } = player.traits;
    const softened = (amount * this.trial.damage * 100) / (100 + armor) * (player.shelterLeft > 0 ? PERK.shelter : 1) * (player.has('holdTheLine') && this.fields.some((f) => f.kind === 'stasis') ? PERK.holdTheLine : 1);
    // A armadura nunca chega a zero, e as contas fazem-se em números inteiros, como se veem.
    amount = Math.max(1, Math.round(softened));
    if (!player.hurt(amount, this)) {
      if (player.evading) this.events.emit('playerEvaded', undefined);
      return false;
    }
    this.stats.damageTaken += amount;
    this.#fillHand(player.config.cold.onHurt);
    this.events.emit('playerHurt', { amount });
    if (!player.alive) {
      this.phase = 'lost';
      this.events.emit('playerDied', undefined);
    }
    return true;
  }

  /** Devolve se o golpe foi crítico. */
  hurtEnemy(enemy: Enemy, amount: number, dir: Vec2, knockback: number): boolean {
    if (!enemy.solid || enemy.state === 'turning') return false;
    const { boss, maxHealth } = enemy.config;
    const { traits } = this.player;
    const critical = traits.crit > 0 && this.random() < traits.crit;
    amount = Math.round(amount * (critical ? traits.critPower : 1) * (this.player.has('shatterpoint') && this.paceAt(enemy.pos) === 0 ? PERK.shatterpoint : 1));
    if (boss?.vigil && this.player.cold.held) {
      // A mão é a dele. Bater-lhe com ela é dar-lhe mais uma razão para não parar.
      enemy.health = Math.min(maxHealth, enemy.health + amount);
      this.events.emit('handFed', { enemy, amount });
      return false;
    }
    this.#fillHand(amount / this.player.bolt.projectile.damage);
    if (!boss) copy(enemy.push, add(enemy.push, scale(dir, knockback)));
    this.alertGroup(enemy.group);
    this.#wound(enemy, amount, dir, critical);
    if (enemy.debt && enemy.alive) {
      enemy.debt.owed += amount * this.player.abilities.debt.share;
      enemy.debt.hits++;
      this.events.emit('debtGrew', { enemy });
    }
    return critical;
  }

  /** Empresta-lhe tempo. A quem já deve, dá mais prazo e não perdoa nada. */
  lend(enemy: Enemy): void {
    const { term } = this.player.abilities.debt;
    const { owed, hits } = enemy.debt ?? { owed: 0, hits: 0 };
    enemy.debt = { owed, hits, left: term, term };
    this.alertGroup(enemy.group);
  }

  /** O que a dívida lhe vai tirar se for cobrada agora, e se lhe leva a vida toda. */
  reckon({ config: { boss, maxHealth }, debt, health, phase }: Enemy): { amount: number; taken: boolean } {
    const { execute, executeBoss } = this.player.abilities.debt;
    const amount = Math.round(debt?.owed ?? 0);
    const taken = (!boss || phase > 1) && health - amount <= maxHealth * (boss ? executeBoss : execute);
    return { amount: taken ? Math.max(amount, Math.ceil(health)) : amount, taken };
  }

  #stepDebt(enemy: Enemy, dt: number): void {
    const { debt } = enemy;
    if (!debt) return;
    debt.left -= dt;
    // De quem não está em lado nenhum, ou está a virar o relógio, cobra-se depois.
    if (debt.left > 0 || !enemy.solid || enemy.state === 'turning') return;
    const { amount, taken } = this.reckon(enemy);
    enemy.debt = null;
    if (amount === 0) return;
    const at = copy(vec(), enemy.pos);
    this.events.emit('debtDue', { enemy, amount, hits: debt.hits, taken });
    this.#wound(enemy, amount, normalize(sub(at, this.player.pos)), false);
    const { spill, spillRadius } = this.player.abilities.debt;
    if (spill === 0) return;
    for (const other of this.enemies) {
      const gap = distance(other.pos, at);
      if (other !== enemy && other.solid && gap < spillRadius + other.config.radius) this.hurtEnemy(other, amount * spill, normalize(sub(other.pos, at)), 0.5);
    }
  }

  #wound(enemy: Enemy, amount: number, dir: Vec2, critical: boolean): void {
    const { boss, maxHealth } = enemy.config;
    enemy.health -= amount;
    const turns = boss !== undefined && enemy.phase === 1 && enemy.health <= maxHealth * boss.turnsAt;
    // Por muito forte que seja o golpe, a segunda fase nunca se salta.
    if (turns) enemy.health = Math.max(enemy.health, maxHealth * boss.turnsAt);
    this.events.emit('enemyHurt', { enemy, amount, dir, critical });
    if (turns) this.#turn(enemy);
    else if (boss && this.#comesBack(enemy)) return;
    if (enemy.health <= 0) this.#fall(enemy);
  }

  /** Alguns guardiões também sabem voltar três segundos atrás. */
  #comesBack(enemy: Enemy): boolean {
    const { boss, maxHealth, attacks } = enemy.config;
    const next = boss!.rewindsAt?.[enemy.rewinds];
    const endless = boss!.vigil !== undefined && enemy.health <= 0;
    if (!endless && (next === undefined || enemy.health > maxHealth * next)) return false;
    const past = enemy.past[0] ?? { pos: enemy.pos, health: enemy.health };
    const from = copy(vec(), enemy.pos);
    if (endless) {
      enemy.health = maxHealth;
      enemy.debt = null;
      this.vigil ??= 0;
    } else {
      enemy.rewinds++;
      enemy.health = Math.min(maxHealth * (next! + 0.16), Math.max(past.health, maxHealth * next!));
    }
    copy(enemy.pos, past.pos);
    copy(enemy.prevPos, enemy.pos);
    enemy.past = [];
    enemy.enter('chase');
    this.events.emit('enemyRewound', { enemy, from });
    placeHazard(this, enemy, { ...RETURN, damage: attacks[0]!.damage }, enemy.pos);
    return true;
  }

  /** Quem rebenta por vontade própria desaparece sem dar nada a Lucius. */
  spend(enemy: Enemy): void {
    enemy.health = 0;
    enemy.spent = true;
    this.#fall(enemy);
  }

  #fall(enemy: Enemy): void {
    const { group, config } = enemy;
    this.#kill(enemy);
    // Quem o guardião trouxe de volta só existe enquanto ele existir.
    if (config.boss && !enemy.optional) {
      this.waiting = [];
      for (const hazard of this.hazards) hazard.done = true;
      for (const other of this.enemies) if (other.alive) this.#kill(other);
    } else if (this.rules.again && !enemy.weakened && !enemy.spent) {
      this.waiting.push({ ...enemy.spawn, at: copy(vec(), enemy.pos), patrol: [], wave: (enemy.spawn.wave ?? 0) + 0.5, weakened: true });
      if (!enemy.optional) this.enemyTotal++;
    }
    if (!this.enemies.some((e) => e.alive && e.group === group) && !this.#raise(group)) this.#settle(group);
    if (this.enemiesLeft > 0) return;
    // Com o último guarda vão-se as flechas dele: ninguém morre depois de ganhar.
    this.shatterArrows();
    if (this.cleared && !enemy.optional) this.events.emit('zoneCleared', undefined);
  }

  /** O grupo acabou: se foi um sino que o chamou, já pode tocar até ao fim. */
  #settle(group: number): void {
    const at = this.ringing.findIndex((bell) => bell.group === group);
    if (at >= 0) this.events.emit('bellRung', { ambush: this.ringing.splice(at, 1)[0]! });
    this.#leaveBehind(group);
  }

  #kill(enemy: Enemy): void {
    enemy.health = Math.min(enemy.health, 0);
    enemy.enter('dead');
    if (!enemy.spent) this.player.heal(this.player.config.maxHealth * this.player.traits.leech);
    if (this.player.has('bloodclock')) this.player.hasten(1);
    this.events.emit('enemyDied', { enemy });
  }

  /** Desfaz as flechas em voo. */
  shatterArrows(where: (arrow: Projectile) => boolean = () => true): void {
    for (const p of this.projectiles) {
      if (!p.hostile || !p.alive || !where(p)) continue;
      p.alive = false;
      this.events.emit('projectileEnded', { pos: copy(vec(), p.pos), dir: p.dir, reason: 'range', hostile: true });
    }
  }

  /** O guardião volta o relógio atrás: os caídos regressam, e Lucius recorda-se. */
  #turn(enemy: Enemy): void {
    const { turnTime } = enemy.config.boss!;
    enemy.phase = 2;
    enemy.enter('turning');
    enemy.turnLeft = turnTime;
    enemy.cooldowns.clear();
    for (const hazard of this.hazards) hazard.done = true;
    this.shatterArrows();
    const { turn } = this.zone;
    if (turn) this.player.skills.add(turn.skill);
    for (const { type, at } of turn?.summons ?? []) {
      this.enemyTotal++;
      const guard = this.#embody({ type, at, group: enemy.group, patrol: [] });
      // Levantam-se enquanto os ponteiros correm.
      guard.enter('turning');
      guard.turnLeft = turnTime;
      this.enemies.push(guard);
    }
    this.events.emit('bossTurned', { enemy });
  }

  stunEnemy(enemy: Enemy, duration: number): void {
    if (enemy.attack) enemy.cooldowns.set(enemy.attack.config.id, enemy.attack.config.cooldown);
    enemy.enter('stunned');
    enemy.stunLeft = duration;
    this.events.emit('enemyStunned', { enemy });
  }

  /** Quem vê Lucius avisa o resto do grupo. */
  alertGroup(group: number): void {
    for (const enemy of this.enemies) {
      if (enemy.group !== group || (enemy.state !== 'idle' && enemy.state !== 'patrol')) continue;
      enemy.enter('chase');
      this.events.emit('enemyAlerted', { enemy });
    }
  }

  /** Quem ronda longe de Lucius não se mexe: ninguém o vê, e uma zona tem mais de cem. */
  #awake(enemy: Enemy): boolean {
    return enemy.config.boss !== undefined || (enemy.state !== 'idle' && enemy.state !== 'patrol') || distance(enemy.pos, this.player.pos) < ASLEEP;
  }

  #stepEnemies(dt: number): void {
    this.paths.setGoal(this.player.pos);
    const awake = this.enemies.filter((enemy) => {
      if (this.#awake(enemy)) return true;
      copy(enemy.prevPos, enemy.pos);
      return false;
    });
    for (const enemy of awake) {
      this.attackers = awake.reduce((n, e) => n + (e.attack && e.attack.phase !== 'recover' ? 1 : 0), 0);
      copy(enemy.prevPos, enemy.pos);
      if (enemy.config.boss?.rewindsAt || enemy.config.boss?.vigil) enemy.remember(dt);
      // Um guardião a virar o relógio dele não para por ninguém.
      enemy.pace = enemy.alive && enemy.state !== 'turning' ? this.paceAt(enemy.pos) : 1;
      // Parado no tempo: os empurrões acumulam-se e só se sentem quando ele volta a andar.
      if (enemy.pace === 0) continue;
      this.#stepDebt(enemy, dt);
      thinkEnemy(enemy, this, dt * enemy.pace);
      if (length(enemy.push) > 0) {
        this.terrain.move(enemy.pos, enemy.push, enemy.config.radius);
        copy(enemy.push, vec());
      }
    }
    this.#separateBodies(awake);
    this.enemies = this.enemies.filter((e) => e.alive || e.stateTime < e.config.dyingTime);
  }

  /** Ninguém ocupa o mesmo lugar. Durante a esquiva, Lucius atravessa os inimigos. */
  #separateBodies(awake: readonly Enemy[]): void {
    const { player } = this;
    const living = awake.filter((e) => e.solid);
    living.forEach((enemy, i) => {
      for (const other of living.slice(i + 1)) {
        pushApart(enemy.pos, enemy.config.radius, other.pos, other.config.radius, yields(enemy, other));
      }
      if (player.alive && !player.dodging && !player.rewinding && enemy.attack?.phase !== 'strike') {
        pushApart(player.pos, player.config.radius, enemy.pos, enemy.config.radius, enemy.config.boss ? 1 : 0.5);
      }
    });
    for (const enemy of living) this.terrain.resolve(enemy.pos, enemy.config.radius);
    // A voltar atrás, o caminho pode passar por cima de um vão que ele atravessou com o Time Skip.
    if (!player.rewinding) this.terrain.resolve(player.pos, player.config.radius);
  }

  #stepProjectiles(dt: number, enemyDt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      const pace = p.hostile ? this.paceAt(p.pos) : 1;
      // Suspensa em Stasis, uma flecha não anda nem magoa.
      if (pace === 0) continue;
      p.advance(p.hostile ? enemyDt : dt);
      const target = p.hostile ? undefined : this.#firstEnemyTouching(p);
      if (this.#strikesPlayer(p)) {
        this.#endProjectile(p, 'player');
      } else if (target) {
        this.stats.hits++;
        this.player.gainMana(p.manaOnHit);
        if (p.pierce-- > 0) p.passed.add(target);
        else this.#endProjectile(p, 'enemy');
        const critical = this.hurtEnemy(target, p.config.damage, p.dir, p.config.knockback);
        if (critical && p.splits && this.player.has('splinter')) this.#splinter(p, target);
      } else if (p.blockedBy(this.terrain)) {
        this.#endProjectile(p, 'obstacle');
      } else if (p.remaining <= 0) {
        this.#endProjectile(p, 'range');
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  /** Dois estilhaços seguem para os lados de quem levou o golpe. */
  #splinter(p: Projectile, struck: Enemy): void {
    for (const side of [-0.6, 0.6]) {
      const shard = this.#shard(copy(vec(), p.pos), fromAngle(angleOf(p.dir) + side), PERK.splinters);
      shard.passed.add(struck);
      shard.splits = false;
    }
  }

  /** Uma flecha evitada passa por Lucius e segue caminho; já não lhe pode acertar. */
  #strikesPlayer(p: Projectile): boolean {
    const { blow } = p;
    const { player } = this;
    if (!blow || blow.touched || !player.alive || !p.touches(player.pos, player.config.radius)) return false;
    blow.touched = true;
    blow.landed = this.hurtPlayer(p.config.damage);
    return blow.landed;
  }

  #firstEnemyTouching(p: Projectile): Enemy | undefined {
    let best: Enemy | undefined;
    let bestDistance = Infinity;
    for (const enemy of this.enemies) {
      if (!enemy.solid || p.passed.has(enemy)) continue;
      const d = distance(p.pos, enemy.pos);
      if (p.touches(enemy.pos, enemy.config.radius) && d < bestDistance) [best, bestDistance] = [enemy, d];
    }
    return best;
  }

  #endProjectile(p: Projectile, reason: GameEvents['projectileEnded']['reason']): void {
    p.alive = false;
    if (p.blow && !p.blow.landed) this.stats.evaded++;
    this.events.emit('projectileEnded', { pos: copy(vec(), p.pos), dir: p.dir, reason, hostile: p.hostile });
  }

  /** Uma memória só se apanha com calma, depois do combate. */
  #findMemory(): void {
    const memory = this.memories[0];
    if (!memory || this.phase !== 'playing' || this.player.rewinding || this.inCombat || distance(this.player.pos, memory.at) > MEMORY_REACH) return;
    this.memories.shift();
    this.player.skills.add(memory.skill);
    this.events.emit('memoryFound', { memory });
    if (this.cleared) this.events.emit('zoneCleared', undefined);
  }

  /** Recolhe-se parado e fora de combate. Quem se afasta recomeça. */
  #gather(dt: number): void {
    const { player } = this;
    const node = this.nodes.find(({ config, progress }) => progress < 1 && distance(config.at, player.pos) < GATHER_REACH);
    for (const other of this.nodes) if (other !== node && other.progress < 1) other.progress = 0;
    if (!node || !player.alive || this.inCombat || length(player.velocity) > GATHER_PACE) return;
    if (node.progress === 0) this.events.emit('gatherStarted', { node });
    node.progress = Math.min(1, node.progress + dt / GATHER_TIME);
    if (node.progress < 1) return;
    this.terrain.remove(node.body);
    this.events.emit('gathered', { node });
  }

  /** Já ninguém guarda esta arca. */
  unguarded(chest: ChestConfig): boolean {
    return !this.guarded((group) => group === chest.after);
  }

  /** A arca fechada que está à mão de Lucius. Durante um combate não há mãos para isso. */
  get chestAtHand(): ChestConfig | null {
    if (this.chests.length === 0 || this.inCombat || !this.player.alive || this.phase !== 'playing') return null;
    return this.chests.find((chest) => distance(chest.at, this.player.pos) < CHEST_REACH) ?? null;
  }

  #openChest(asked: boolean): void {
    const chest = asked ? this.chestAtHand : null;
    if (!chest || !this.unguarded(chest)) return;
    this.chests.splice(this.chests.indexOf(chest), 1);
    this.player.halt();
    this.player.facing = angleOf(sub(chest.at, this.player.pos));
    this.events.emit('chestOpened', { chest });
  }

  /** Começou uma cena: fica toda a gente onde está. */
  halt(): void {
    this.player.halt();
    for (const enemy of this.enemies) {
      copy(enemy.prevPos, enemy.pos);
      copy(enemy.velocity, vec());
    }
  }

  #checkExit(): void {
    if (this.phase !== 'playing' || this.zone.haven || this.last || !this.cleared || this.player.rewinding) return;
    if (distance(this.player.pos, this.zone.exit) <= this.zone.exit.radius) this.complete();
  }

  complete(): void {
    this.phase = 'won';
    this.events.emit('zoneCompleted', undefined);
  }
}

/** O inimigo desta zona: o nível multiplica-lhe a vida e o dano, e os de elite são maiores. */
function enemyFor({ enemies, zone }: GameConfig, rules: Rules, { type, elite, champion }: Pick<SpawnConfig, 'type' | 'elite' | 'champion'>): EnemyConfig {
  const base = enemies[type]!;
  const level = threatAt(zone.level ?? 1);
  const threat = { health: level.health * rules.health, damage: level.damage * rules.damage };
  if (!elite && !base.boss && threat.health === 1 && threat.damage === 1) return base;
  // Um guardião aguenta uns minutos; quem se vence ficando ao lado dele, não precisa.
  const by = champion ? hero.champion : elite ? hero.elite : { health: base.boss && !base.boss.vigil ? hero.guardian.health : 1, damage: 1, scale: 1 };
  return {
    ...base,
    ...(champion ? { champion: true } : {}),
    name: champion ? champion : elite ? `Elder ${base.name.split(' ').at(-1)}` : base.name,
    elite: elite ?? false,
    maxHealth: Math.round(base.maxHealth * threat.health * by.health),
    radius: base.radius * by.scale,
    height: base.height * by.scale,
    attacks: base.attacks.map((attack) => ({ ...attack, damage: Math.round(attack.damage * threat.damage * by.damage) })),
  };
}

/** As medidas do golpe da lâmina: o último da sequência chega mais longe. */
export function swingOf({ cut, finish }: ProjectileAbility, finisher: boolean): CutConfig {
  if (!finisher) return cut;
  return { reach: cut.reach * finish.reach, angle: Math.min(360, cut.angle * finish.angle), share: cut.share * finish.damage, knockback: cut.knockback * finish.knockback };
}

/** Um guardião não sai do sítio por ninguém. */
const yields = (a: Enemy, b: Enemy): number => (a.config.boss ? 0 : b.config.boss ? 1 : 0.5);

/** Afasta dois círculos sobrepostos. `share` é a parte que cabe ao primeiro. */
function pushApart(a: Vec2, ra: number, b: Vec2, rb: number, share: number): void {
  if (Math.abs(a.x - b.x) >= ra + rb || Math.abs(a.z - b.z) >= ra + rb) return;
  const d = sub(a, b);
  const len = length(d);
  const overlap = ra + rb - len;
  if (overlap <= 0) return;
  const dir = len > 1e-6 ? scale(d, 1 / len) : vec(1, 0);
  a.x += dir.x * overlap * share;
  a.z += dir.z * overlap * share;
  b.x -= dir.x * overlap * (1 - share);
  b.z -= dir.z * overlap * (1 - share);
}
