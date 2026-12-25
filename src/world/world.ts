import { Relics } from '../combat/relics.ts';
import { thinkEnemy } from '../ai/enemy-brain.ts';
import { drink, GIFTS, giftsFor, lastWord, shelterOf, stepGifts, throughWard } from '../combat/gifts.ts';
import { type Hazard, placeHazard, stepHazards } from '../combat/hazards.ts';
import { imminentBlows } from '../combat/imminence.ts';
import { type Field, harvest, stepFields } from '../combat/skills.ts';
import { TRIALS } from '../config/index.ts';
import type { AmbushConfig, AttackConfig, BirdConfig, BoonConfig, BoonKind, CaveConfig, ChestConfig, ErrandConfig, GameConfig, Gate, HappeningConfig, KeepsakeConfig, MemoryConfig, CutConfig, EnemyConfig, PassageConfig, ProjectileAbility, ProjectileConfig, ResidentConfig, Rules, SkillId, SpawnConfig, Trial, Whisper, ZoneConfig } from '../config/index.ts';
import hero from '../data/hero.json' with { type: 'json' };
import notes from '../data/notes.json' with { type: 'json' };
import type { Item } from '../hero/items.ts';
import { EventBus } from '../core/events.ts';
import { createRandom } from '../core/random.ts';
import { angleDelta, normalize, add, angleOf, copy, distance, fromAngle, length, scale, sub, type Vec2, vec } from '../core/math.ts';
import { type ActiveAttack, Enemy } from '../entities/enemy.ts';
import { Grazer } from '../entities/grazer.ts';
import type { NoRide } from '../entities/mount.ts';
import { Player, type PlayerIntent } from '../entities/player.ts';
import { arrowFrom, Projectile } from '../entities/projectile.ts';
import { threatAt } from '../hero/hero.ts';
import { Chart, type ChartState } from './chart.ts';
import { chestBody, closestOnSegment, Terrain } from './collision.ts';
import { Errands, type Parting, type Spring } from './errands.ts';
import { type Fold, Folds } from './folds.ts';
import { Happenings } from './happenings.ts';
import { type GatherNode, settled, sourceAt, SOURCES, SWING, type Trade } from './harvest.ts';
import { Roadside, type Sight, type Trap } from './roadside.ts';
import { LastSeconds } from './last-seconds.ts';
import { Strains } from './strains.ts';
import { gateOf } from '../worldgen/passage.ts';
import { BEND, BROAD, FlowField, GIRTH, NavGrid } from './navigation.ts';

export interface GameEvents {
  /** `step`: que golpe da sequência é, a contar do zero. `finisher`: é o que a fecha. */
  playerCast: { dir: Vec2; step: number; finisher: boolean };
  /** A lâmina passou. `struck`: em quantos acertou. */
  playerCut: { dir: Vec2; struck: number; finisher: boolean };
  playerDodged: { from: Vec2; to: Vec2; dir: Vec2 };
  /** Chamou por Tock, montou, desceu, ou não pode ser aqui. */
  mountCalled: { at: Vec2 };
  mounted: { at: Vec2 };
  dismounted: { at: Vec2; facing: number; speed: number };
  mountDenied: { why: NoRide };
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
  skillUsed: { id: SkillId; from: Vec2; at: Vec2; dir: Vec2 };
  /** Uma linha acendeu-se. `again`: é a segunda vez. */
  lanceFired: { from: Vec2; dir: Vec2; reach: number; width: number; again: boolean };
  /** Um golpe não chegou a Lucius, e quem estava perto levou a resposta. */
  parried: { at: Vec2; radius: number; left: number };
  /** As feridas fecharam-se. `radius`: até onde se sentiu, se alguém o sentiu; `over`: em quantos segundos. */
  mended: { at: Vec2; radius: number; over: number };
  autumnTick: { at: Vec2; radius: number };
  /** Uma flecha deu meia volta. */
  arrowTurned: { at: Vec2; dir: Vec2 };
  /** O outro Lucius acabou, e levou quem estava à volta. */
  doubleBurst: { at: Vec2; radius: number };
  /** Todos os que estavam marcados pagaram de uma vez. */
  debtsCalled: void;
  collapseBurst: { at: Vec2 };
  /** O buraco volta a fechar-se no mesmo sítio, dentro de `windup` segundos. */
  collapseAgain: { at: Vec2; radius: number; windup: number };
  /** Ficou alguém no sítio de onde Lucius saltou, durante `seconds`. */
  stoodIn: { at: Vec2; seconds: number; bait?: number };
  /** Dor de quem o verdete rói. Não é um golpe. */
  enemySeeped: { enemy: Enemy; amount: number };
  /** A arma bateu como um sino; ou o casaco respondeu a quem lhe tocou. */
  tolled: { at: Vec2; radius: number };
  answered: { at: Vec2; radius: number };
  /** Um golpe que não chegou a acontecer; e já pode voltar a não acontecer outro. */
  blowStopped: void;
  guardReady: void;
  /** Um golpe crítico que levou o resto. */
  enemyCutShort: { enemy: Enemy };
  /** A dívida de um passou para outro. */
  debtMoved: { from: Vec2; to: Enemy };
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
  /** O instante parado acabou sem estalar: tudo volta a andar. */
  stasisEnded: { at: Vec2 };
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
  /** O vidro de quem o tem: ergueu-se, ou levou por ele. `broke`: estalou. */
  wardRaised: { enemy: Enemy };
  wardStruck: { enemy: Enemy; amount: number; broke: boolean };
  /** Saltou para o lado de Lucius. */
  enemySkipped: { enemy: Enemy; from: Vec2; to: Vec2 };
  /** Um golpe que também bebe mana. */
  manaDrunk: { enemy: Enemy; amount: number };
  /** Caiu do ar onde estava o círculo. */
  enemyLanded: { enemy: Enemy };
  hazardPlaced: { hazard: Hazard };
  hazardStruck: { hazard: Hazard };
  trapSprung: { trap: Trap };
  sighted: { sight: Sight };
  /** O guardião chegou a meia vida: o combate para e muda. */
  bossTurned: { enemy: Enemy };
  /** Parou ao pé de um veio e está a tirar material. */
  gatherStarted: { node: GatherNode };
  /** Mais um golpe num sítio de recolha. */
  worked: { node: GatherNode; swing: number };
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
  /** Alguém começou a andar atrás de Lucius. */
  followed: { enemy: Enemy };
  /** O sino tocou antes de ele chegar: o prémio fica mais pequeno, e mais nada. */
  parMissed: void;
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
  /** Descobriu mais uma clareira de um mapa aberto. */
  clearingFound: { index: number };
  /** Já se sabe onde está a saída. `dial`: foi a sombra de um relógio de sol que o disse. */
  exitFound: { dial: Vec2 | null };
  boonTaken: { boon: BoonConfig };
  boonEnded: { kind: BoonKind };
  /** Vai descer, ou voltou à luz antes de chegar ao fundo. */
  caveEntered: { cave: CaveConfig };
  climbedOut: void;
  /** Está a sair a pé, para um mapa ao lado ou para casa; e já passou. */
  leaving: { by: Gate };
  crossed: { by: Gate };
  /** Alguém preso no tempo pediu-lhe uma coisa; já está feita; e agradeceu. */
  errandAsked: { errand: ErrandConfig };
  errandDone: { errand: ErrandConfig };
  /** `parting`: o que Lucius decidiu por essa pessoa, se havia o que decidir. `extra`: encontrou o que ninguém lhe pediu. */
  errandKept: { errand: ErrandConfig; at: Vec2; parting: Parting | null; extra: boolean };
  /** Alguém espera que se decida o que vai ser dele; ver `Errands.settle`. */
  partingReached: { errand: ErrandConfig };
  /** Abriu-se uma passagem para onde só faltava ir a pé; e Lucius passou por ela. */
  folded: { to: Fold['to'] };
  shortcutTaken: { from: Vec2; to: Vec2; back: boolean };
  guideRose: { at: Vec2 };
  clueRead: { clue: readonly [name: string, text: string]; index: number; last: boolean };
  springWound: { spring: Spring; count: number };
  springStopped: { spring: Spring };
  /** Começou uma coisa que não estava no caminho, e acabou. `worth`: que arca merece, ou -1 se não deu em nada. */
  taleBegun: { tale: HappeningConfig };
  taleEnded: { tale: HappeningConfig; at: Vec2; worth: number };
  /** A vendedora mostra o que tem. */
  traded: { tale: HappeningConfig };
  /** Uma peça saltou para o chão, e Lucius apanhou-a. */
  dropFell: { drop: Drop };
  dropTaken: { drop: Drop };
  /** Lucius pensa alto. */
  whispered: Whisper;
  zoneCleared: void;
  zoneCompleted: void;
}

/** Um veio por recolher. `progress` vai de 0 a 1. */
/** Uma peça caída no chão, à espera de quem a apanhe. */
export interface Drop {
  item: Item;
  /** De onde saltou e onde pousou. */
  from: Vec2;
  at: Vec2;
  age: number;
}

/** O que está ao alcance da mão de Lucius. */
export type Reach =
  | { kind: 'chest'; at: Vec2; chest: ChestConfig }
  | { kind: 'cave'; at: Vec2; cave: CaveConfig }
  | { kind: 'climb'; at: Vec2 }
  | { kind: 'leave'; at: Vec2 }
  | { kind: 'dial'; at: Vec2; index: number }
  | { kind: 'boon'; at: Vec2; index: number; boon: BoonConfig }
  | { kind: 'errand'; at: Vec2; errand: ErrandConfig }
  /** `back`: a ponta que fica ao pé do destino. */
  | { kind: 'shortcut'; at: Vec2; back: boolean; fold: Fold }
  | { kind: 'clue'; at: Vec2; clue: readonly [name: string, text: string] }
  | { kind: 'spring'; at: Vec2; index: number; spring: Spring }
  | { kind: 'tale'; at: Vec2; index: number; tale: HappeningConfig };

export type WorldPhase = 'playing' | 'lost' | 'won';

export interface RunStats {
  time: number;
  shots: number;
  hits: number;
  damageTaken: number;
  /** Golpes inimigos que chegaram ao fim sem acertar. */
  evaded: number;
  /** Quantas vezes voltou atrás. Cada uma deixa uma noite por acabar. */
  rewinds: number;
}

/** A que distância Lucius toca numa memória, em metros. */
const MEMORY_REACH = 2.1;

/** Recolher: a que distância, a que velocidade ainda conta como parado, e quanto espera depois de um golpe de arma. */
const GATHER_REACH = 1.9;
const NODE_RADIUS = 0.55;
const GATHER_PACE = 1.2;
const HANDS_FULL = 0.55;
const CHEST_REACH = 2.1;
/** A que distância se chega à boca de uma gruta, a um relógio de sol e a quem pede alguma coisa. */
const STEP_REACH = 1.9;
/** Quanto demora a aparecer a saída depois de se ter mexido noutra coisa. */
const HAND_REST = 1.2;
/** O saque no chão: quanto demora a pousar, a que distância se apanha, e a que distância cai. */
const DROP = { land: 0.55, reach: 1.5, spread: [0.9, 2.2] } as const;
/** Quanto dura uma ampulheta virada, e o que cada uma vale. */
export const BOON = { seconds: 45, swift: { move: 1.18, haste: 1 }, keen: 0.25, shell: 0.6, well: 3 };
/** Quanto tempo se anda às voltas num mapa aberto até o jogo apontar para onde ainda não se foi. */
const HINT_AFTER = 40;
/** Quem está a esta distância da saída está a guardá-la. */
const GUARDS = 12;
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
/** Atravessar um portão: segundos a andar para fora e para dentro, e a quantos metros dele se aparece. */
const STRIDE = { out: 0.5, in: 0.55, sill: 0.6 };
/** A que distância se passa um portão de volta, e quanto é preciso afastar-se antes de o poder passar outra vez. */
const THRESHOLD = 1.8;
const AWAY = 0.8;
/** Com alguém à briga a menos disto, não se sai para trás: quem recua a disparar não quer mudar de mapa. */
const PRESSED = 12;
/** A que distância de um guardião começa a conversa. */
const MEETING = 11.5;
export const RETURN = { radius: 3.6, fuse: 0.7, share: 1 };
/** Quieto ao lado dele: há quanto tempo não ataca, para contar. */
const STILL = 0.7;

export const plainRules: Rules = { health: 1, damage: 1, shadow: false, again: false, bleak: false, mana: 1, crowd: 0, gifts: 0, returns: 0, dark: false, broken: false, follow: false, single: 0 };
/** O que as regras especiais valem. */
const PERK = { overflow: 1.3, shatterpoint: 1.35, shelter: 0.6, holdTheLine: 0.75, afterglow: 0.06, undertow: 1.4, splinters: 0.4 };

/** O que já ficou para trás numa zona. Cabe numa gravação. */
export interface Trail {
  groups: number[];
  at: Vec2;
  nodes: number[];
  chests: number[];
  keepsakes?: number[];
  /** O que já se sabe do mapa, e o que ficou no chão. */
  chart?: ChartState;
  drops?: Drop[];
  /** Por onde se ia na gruta, para quem subiu a meio. */
  below?: Trail;
  /** Um mapa a que se voltou a pé: que visita foi, e se já se tinha chegado ao fim. */
  times?: number;
  passed?: boolean;
}

/** Estado completo de uma tentativa. Não sabe o que é um ecrã. */
export class World {
  readonly events = new EventBus<GameEvents>();
  readonly zone: ZoneConfig;
  readonly terrain: Terrain;
  /** Caminhos até Lucius, partilhados por todos os inimigos. */
  readonly paths: FlowField;
  readonly #grid: NavGrid;
  /** O mesmo, para quem não cabe em todo o lado. Só se faz se houver alguém assim. */
  #broad: FlowField | null = null;
  /** O do guardião, se for ainda maior. Faz-se logo ao carregar: a meio da luta notava-se. */
  readonly #vast: FlowField | null;
  #detour: FlowField | null = null;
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
  /** Segundos que faltam para o prémio ficar mais pequeno. `null`: não há relógio, ou já tocou. */
  parLeft: number | null;
  readonly rules: Rules;
  readonly boss: Enemy | null;
  enemyTotal: number;
  /** Quem ainda está por aparecer. */
  waiting: SpawnConfig[];
  /** Em Evenfall: quem está ao pé de Lucius. */
  near: ResidentConfig | null = null;
  #atGate = false;
  /** A andar sozinho, para dentro ou para fora do mapa. */
  #stride: { heading: Vec2; left: number; by: Gate | null } | null = null;
  /** Os portões por onde se pode passar: quem acabou de chegar por um tem de se afastar primeiro. */
  readonly #ready: Record<Gate, boolean> = { way: true, back: false };
  /** Pode-se voltar ao mapa de onde se veio. */
  open = false;
  /** Para que sítios já dão os portões do lado. */
  roads: ReadonlySet<string> = new Set();
  /** No campo à volta da cidade: para que região vai a história. */
  bound: string | null = null;
  /** Quem já aqui passou uma vez atravessa o mapa sem ter de o limpar. */
  roam = false;
  /** Aqui sai-se a pedir, quando já não há nada a fazer: é o fundo de uma masmorra. */
  leavable = false;
  /** Quem carregou duas vezes para abrir uma arca não se foi embora sem querer. */
  #handBusy = 0;
  /** Emboscadas por pisar, e sinos cujo grupo ainda está de pé. */
  ambushes: AmbushConfig[];
  ringing: AmbushConfig[] = [];
  /** Segundos já contados ao lado de quem não se vence. `null` enquanto ele não voltou atrás. */
  vigil: number | null = null;
  /** Só no fim: os três segundos que recomeçam. */
  readonly last: LastSeconds | null;
  readonly stats: RunStats = { time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0, rewinds: 0 };
  enemies: Enemy[];
  projectiles: Projectile[] = [];
  hazards: Hazard[] = [];
  fields: Field[] = [];
  /** Os inimigos atados uns aos outros, e durante quanto tempo mais. */
  knot: { held: Set<Enemy>; left: number } | null = null;
  /** Peças por apanhar. */
  drops: Drop[];
  readonly chart: Chart;
  readonly happenings: Happenings;
  readonly roadside: Roadside;
  readonly errands: Errands;
  readonly folds: Folds;
  /** O que as peças lendárias e os conjuntos fazem. */
  readonly relics = new Relics(this);
  /** O que uma hora por escrever faz a quem lá entra. */
  readonly strains = new Strains(this);
  /** A ampulheta que está a correr. */
  boon: { kind: BoonKind; left: number } | null = null;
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
  /** O que Lucius está a recolher neste instante, e quanto mais depressa trabalha quem já tem prática. */
  work: GatherNode | null = null;
  knack: (trade: Trade) => number = () => 1;
  /** Segundos até poder voltar a pegar numa ferramenta. */
  #handsFull = 0;
  /** O que já lá estava ao pé quando montou: não é por isso que desce. */
  #passing: GatherNode | null = null;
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
    const reaped = (i: number): number => (trail?.nodes.includes(i) ? 1 : 0);
    const planted = config.zone.gather ?? [];
    this.nodes = [
      ...planted.map((node, i): GatherNode => ({ config: node, source: sourceAt(node, config.zone.below === true), progress: reaped(i), body: { a: node.at, b: node.at, radius: NODE_RADIUS }, grazer: null })),
      // Um bicho é um sítio de recolha que anda.
      ...(config.zone.grazers ?? []).map(({ species, at }, i): GatherNode => {
        const done = reaped(planted.length + i);
        const grazer = new Grazer(species, at, config.zone.seed * 17 + i * 101, done === 1);
        return { config: { at: grazer.pos, kind: SOURCES[species].kind }, source: species, progress: done, body: { a: grazer.pos, b: grazer.pos, radius: 0 }, grazer };
      }),
    ];
    this.last = config.zone.hand ? new LastSeconds(config.zone.hand) : null;
    this.terrain = new Terrain(
      config.zone.ground,
      config.zone.obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius })),
      [...(config.zone.chests ?? []).map(({ at }) => chestBody(at)), ...this.nodes.filter(({ progress, grazer }) => progress < 1 && !grazer).map(({ body }) => body)],
    );
    const found = config.zone.memories.slice(0, recalled);
    const last = found.at(-1);
    this.memories = config.zone.memories.slice(recalled);
    const grid = (this.#grid = new NavGrid(this.terrain));
    this.paths = new FlowField(grid);
    this.random = createRandom(config.zone.seed + 7);
    this.rules = { ...plainRules, ...config.rules };
    const past = new Set(trail?.groups);
    this.#fallen = [...past];
    this.#thoughts = past.size;
    this.birds = (config.zone.birds ?? []).filter(({ id }) => !config.found?.includes(id));
    this.keepsakes = (config.zone.keepsakes ?? []).filter((_, i) => !trail?.keepsakes?.includes(i));
    this.rushLeft = config.zone.rush ?? null;
    this.parLeft = config.zone.par || null;
    this.chests = (config.zone.chests ?? []).filter((chest, i) => (!last || chest.after > last.after) && !trail?.chests.includes(i));
    this.player = new Player(
      config,
      [...config.zone.skills, ...found.map((m) => m.skill)],
      trail?.at ?? last?.at ?? config.zone.playerStart,
      new FlowField(grid),
      config.hand !== undefined,
    );
    this.player.mount.outdoors = this.outdoors;
    const foes = config.zone.enemies.filter((spawn) => (!last || spawn.group > last.after) && !past.has(spawn.group));
    this.ambushes = (config.zone.ambushes ?? []).filter(({ group }) => (!last || group > last.after) && !past.has(group));
    this.waiting = foes.filter(({ wave }) => wave);
    this.enemies = foes.filter(({ wave }) => !wave).map((spawn) => this.#embody(spawn));
    this.enemyTotal = foes.filter((spawn) => !spawn.optional).length;
    this.#omenLeft = config.zone.omen?.every ?? 0;
    this.chart = new Chart(config.zone, trail?.chart);
    this.drops = trail?.drops ?? [];
    // Num mapa aberto o que se descobriu fica, mesmo sem ter vencido ninguém.
    if (config.zone.wide && !trail) this.#mark();
    this.boss = this.enemies.find((e) => e.config.boss) ?? null;
    const girth = this.boss?.girth ?? 0;
    this.#vast = girth > GIRTH.broad ? new FlowField(new NavGrid(this.terrain, girth + BEND)) : null;
    this.happenings = new Happenings(this);
    this.roadside = new Roadside(this);
    this.errands = new Errands(this);
    this.folds = new Folds(this);
    for (const act of ['playerCast', 'skillUsed', 'playerDodged'] as const) this.events.on(act, () => (this.#handsFull = HANDS_FULL));
    this.events.on('mounted', () => (this.#passing = this.#nodeAtHand()));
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

  /** Guarda por onde se vai. */
  mark(at: Vec2 = this.player.pos): void {
    this.#mark();
    if (this.trail) this.trail.at = copy(vec(), at);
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
      chart: this.chart.state, drops: this.drops, ...(this.trail?.below ? { below: this.trail.below } : {}),
      ...(this.trail?.passed ? { times: this.trail.times ?? 0, passed: true } : this.trail?.times !== undefined ? { times: this.trail.times } : {}),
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
    // Quem já a atravessou não a volta a encontrar fechada.
    if (this.trail?.passed) return true;
    return this.enemiesLeft === 0 && this.memories.length === 0 && this.keepsakes.length === 0;
  }

  /** Já não há nada a fazer aqui: ninguém de pé, e nenhuma arca por abrir. */
  get finished(): boolean {
    return this.cleared && this.chests.length === 0 && !this.enemies.some(({ alive }) => alive);
  }

  /** Para onde seguir agora: a próxima memória, se o caminho estiver livre, a saída, ou quem falta. */
  get goal(): Vec2 | null {
    if (this.phase !== 'playing' || this.last) return null;
    if (this.zone.free) return gateOf(this.zone, this.bound ?? 'back')?.at ?? null;
    const memory = this.memories[0];
    if (memory && !this.guarded((group) => group <= memory.after)) return memory.at;
    if (this.cleared) return this.zone.hollow ? this.#leftover : this.zone.exit;
    if (this.zone.wide) return this.#lead;
    const thing = this.keepsakes.find(({ after }) => !this.guarded((group) => group === after));
    if (thing) return thing.at;
    if (this.#quiet < LOST_AFTER) return null;
    const left = [...this.enemies.filter((e) => e.alive && !e.optional).map(({ pos, group }) => ({ at: pos, group })), ...this.ambushes].filter(({ group }) => !memory || group <= memory.after);
    return left.reduce<Vec2 | null>((best, { at }) => (!best || distance(at, this.player.pos) < distance(best, this.player.pos) ? at : best), null);
  }

  /** O que ainda prende Lucius a uma gruta: a arca ou o inimigo mais perto. */
  get #leftover(): Vec2 | null {
    const { pos } = this.player;
    const all = [...this.enemies.filter(({ alive }) => alive).map((enemy) => enemy.pos), ...this.chests.map(({ at }) => at)];
    return all.reduce<Vec2 | null>((best, at) => (!best || distance(at, pos) < distance(best, pos) ? at : best), null);
  }

  /** Num mapa aberto só se aponta para o que já se viu. Quem se perde recebe uma pista. */
  get #lead(): Vec2 | null {
    const { chart, player: { pos } } = this;
    const near = (all: readonly Vec2[]) => all.reduce<Vec2 | null>((best, at) => (!best || distance(at, pos) < distance(best, pos) ? at : best), null);
    const things = this.keepsakes.filter(({ after, at }) => chart.sees(at) && !this.guarded((group) => group === after)).map(({ at }) => at);
    if (things.length) return near(things);
    if (this.#quiet < LOST_AFTER) return null;
    const bells = this.ambushes.filter(({ bell, at }) => bell && chart.sees(at)).map(({ at }) => at);
    const foes = this.enemies.filter((e) => e.alive && !e.optional && chart.sees(e.pos)).map((e) => e.pos);
    const known = near([...bells, ...foes]);
    if (known) return known;
    if (chart.state.exit && this.keepsakes.length === 0 && ![...this.enemies, ...this.waiting].some((e) => !e.optional && !this.#byExit.has(e.group))) return this.zone.exit;
    return chart.stale > HINT_AFTER ? (chart.frontier(pos)?.at(-1) ?? null) : null;
  }

  /** Os grupos que guardam a saída. */
  get #byExit(): Set<number> {
    const { zone: { enemies, exit } } = this;
    return new Set(enemies.filter(({ at }) => distance(at, exit) < GUARDS).map(({ group }) => group));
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

  /** Que parte do tempo passa neste ponto para quem não é Lucius. `heavy`: um guardião, que custa mais a abrandar. */
  paceAt(pos: Vec2, heavy = false): number {
    let pace = 1;
    for (const { kind, at, radius } of this.fields) {
      if ((kind !== 'stasis' && kind !== 'autumn') || distance(at, pos) >= radius) continue;
      if (kind === 'stasis') return 0;
      pace = this.player.abilities.autumn[heavy ? 'heavy' : 'pace'];
    }
    return pace;
  }

  /** Lucius está dentro do quarto? */
  get sheltered(): boolean {
    return this.fields.some(({ kind, at, radius }) => kind === 'room' && distance(at, this.player.pos) < radius);
  }

  /** Quem é que este toma por Lucius, se houver um engano por perto. */
  decoyFor(enemy: Enemy): Vec2 | null {
    if (enemy.config.boss) return null;
    return this.relics.standIns.find(({ at, bait }) => bait && distance(at, enemy.pos) < bait.within)?.at ?? null;
  }

  /** Atira um ponteiro, que volta para Lucius ou fica a andar à volta dele. */
  throwHand(config: ProjectileConfig, dir: Vec2, orbit: { angle: number; radius: number; speed: number; left: number } | null): void {
    const { pos } = this.player;
    const hand = new Projectile(this.#nextProjectileId++, config, 0, add(pos, scale(dir, 0.5)), dir);
    hand.hand = { back: false, orbit };
    hand.splits = false;
    this.projectiles.push(hand);
  }

  /** Uma flecha dá meia volta e vai ter com quem a mandou. */
  turnBack(arrow: Projectile, damage: number): void {
    const dir = arrow.owner?.solid ? normalize(sub(arrow.owner.pos, arrow.pos), scale(arrow.dir, -1)) : scale(arrow.dir, -1);
    const back = new Projectile(this.#nextProjectileId++, { ...arrow.config, damage, range: 16, radius: Math.min(0.4, arrow.config.radius), knockback: 0.4 }, 0, arrow.pos, dir);
    arrow.alive = false;
    if (arrow.blow) arrow.blow.touched = true;
    this.projectiles.push(back);
    this.events.emit('arrowTurned', { at: copy(vec(), arrow.pos), dir });
  }

  /** Cobra já a todos os que estão marcados. Devolve se havia alguém. */
  callDebts(): boolean {
    const marked = this.enemies.filter(({ alive, debt }) => alive && debt);
    if (marked.length === 0) return false;
    for (const { debt } of marked) debt!.left = 0;
    this.events.emit('debtsCalled', undefined);
    return true;
  }

  /** O golpe que vinha não chega a acontecer. */
  #parry(): boolean {
    const { player } = this;
    if (!player.guard) return false;
    const { radius, damage, knockback, stun, grace } = player.abilities.parry;
    if (--player.guard.blows <= 0) player.guard = null;
    player.invulnerableLeft = Math.max(player.invulnerableLeft, grace);
    const at = copy(vec(), player.pos);
    this.events.emit('parried', { at, radius, left: player.guard?.blows ?? 0 });
    for (const enemy of [...this.enemies]) {
      if (!enemy.solid || distance(enemy.pos, at) > radius + enemy.config.radius) continue;
      this.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), knockback);
      if (enemy.solid && !enemy.config.boss && enemy.state !== 'turning') this.stunEnemy(enemy, stun);
    }
    return true;
  }

  #stepKnot(dt: number): void {
    const { knot } = this;
    if (!knot) return;
    for (const enemy of knot.held) if (!enemy.alive) knot.held.delete(enemy);
    if ((knot.left -= dt) <= 0 || knot.held.size < 2) this.knot = null;
  }

  /** O que dói a um dói aos outros. Não passa por vidro nenhum, e conta para o que cada um já deve. */
  #tug(from: Enemy, amount: number): void {
    const { knot, player } = this;
    if (!knot?.held.has(from)) return;
    const part = Math.round(amount);
    if (part < 1) return;
    for (const other of [...knot.held]) {
      if (other === from || !other.solid || other.state === 'turning') continue;
      if (other.debt) other.debt.owed += part * player.abilities.debt.share;
      this.seep(other, part);
    }
  }

  /** Aqui Lucius não levanta a arma. */
  get peaceful(): boolean {
    return this.zone.haven !== undefined || this.zone.company !== undefined || this.last !== null;
  }

  /** Céu aberto e sem pressa: aqui cabe um veado com aquelas hastes. */
  get outdoors(): boolean {
    const { haven, wide, below, company, rush, par } = this.zone;
    return (haven !== undefined || wide !== undefined) && !below && !company && !rush && !par && this.last === null;
  }

  step(dt: number, asked: PlayerIntent): void {
    if (this.phase === 'playing') this.stats.time += dt;
    const intent = this.#stride ? this.#walk(dt, asked) : asked;
    this.relics.step(dt);
    this.player.step(dt, this.peaceful ? { ...intent, attack: false, skill: null, grasp: false } : intent, this);
    stepFields(this, dt);
    this.#stepKnot(dt);
    const enemyDt = this.enemyTime(dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.#stepEnemies(enemyDt);
    for (const enemy of this.enemies) copy(enemy.velocity, scale(sub(enemy.pos, enemy.prevPos), 1 / dt));
    this.#stepProjectiles(dt, enemyDt);
    stepHazards(this, enemyDt);
    this.roadside.step(dt, enemyDt);
    this.#quiet = this.inCombat ? 0 : this.#quiet + dt;
    this.#visit();
    this.#haunt(dt);
    this.strains.step(this.enemyTime(dt));
    this.#keepVigil(dt);
    this.last?.step(this, dt);
    this.#spring();
    this.#think();
    this.#meetBoss();
    this.#findMemory();
    this.#gather(dt);
    this.#explore(dt);
    this.happenings.step(this.enemyTime(dt));
    this.errands.step(dt);
    this.#useHand(intent.open);
    this.#stepDrops(dt);
    this.#findBird();
    this.#findKeepsake();
    this.#checkExit();
    this.#hurry(dt);
  }

  /** Dá corpo a um inimigo da zona. */
  #embody(spawn: SpawnConfig): Enemy {
    const { zone, rules } = this;
    const id = this.#nextEnemyId++;
    const config = enemyFor(this.#config, rules, spawn);
    return new Enemy(id, config, spawn, giftsFor(spawn, config, zone.level ?? 1, rules.gifts, zone.seed * 13 + spawn.group * 101 + Math.round(spawn.at.x * 7)));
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
    this.raise(ambush.group);
  }

  /** A próxima vaga de um grupo. Devolve se havia mais alguém. */
  raise(group: number): boolean {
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

  /** Alguém pediu ajuda: levantam-se mais uns ao pé dele, com pouca vida. */
  call({ spawn: { type, group, optional }, pos }: Enemy, count: number): void {
    this.summon(Array.from({ length: count }, (_, i) => ({ type, group, at: add(pos, scale(fromAngle((i / count) * Math.PI * 2 + this.random()), 2.2)), patrol: [], weakened: true, ...(optional ? { optional } : {}) })), AGAIN);
  }

  /** Levanta-se mais gente do que a que cá estava, com esta parte da vida. */
  summon(spawns: SpawnConfig[], health = 1): void {
    const risen = spawns.map((spawn) => {
      this.terrain.resolve(spawn.at, 0.7);
      const enemy = this.#embody(spawn);
      enemy.health = Math.round(enemy.config.maxHealth * health);
      enemy.enter('turning');
      enemy.turnLeft = RISE_TIME;
      if (!spawn.optional) this.enemyTotal++;
      return enemy;
    });
    this.enemies.push(...risen);
    this.events.emit('waveRose', { risen });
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
    if (this.parLeft !== null && this.phase === 'playing' && !(this.boss && !this.boss.alive) && (this.parLeft -= dt) <= 0) {
      this.parLeft = null;
      this.events.emit('parMissed', undefined);
    }
    if (this.rushLeft === null || this.phase !== 'playing' || !this.player.alive || this.#stride) return;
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
    this.relics.perfect();
    this.#fillHand(this.player.config.cold.onPerfect);
    this.events.emit('perfectDodge', { from: copy(vec(), this.player.pos) });
  }

  /** O golpe da arma: apanha todos os que estiverem dentro do arco. */
  cut(dir: Vec2, finisher = false): void {
    const { player } = this;
    const { projectile, finish } = player.bolt;
    const cut = swingOf(player.bolt, finisher);
    const facing = angleOf(dir);
    const struck = new Set<Enemy>();
    for (const enemy of [...this.enemies]) {
      if (!enemy.solid) continue;
      const to = sub(enemy.pos, player.pos);
      const gap = length(to) - enemy.config.radius;
      if (gap > cut.reach) continue;
      // Encostado, acerta sempre: o corpo tapa o arco todo.
      if (gap > 0.15 && Math.abs(angleDelta(facing, angleOf(to))) > (cut.angle * Math.PI) / 360) continue;
      this.hurtEnemy(enemy, projectile.damage * cut.share * this.relics.force, normalize(to, dir), cut.knockback);
      if (finisher && finish.stun > 0 && enemy.solid && !enemy.config.boss && enemy.state !== 'turning') this.stunEnemy(enemy, finish.stun);
      struck.add(enemy);
    }
    this.events.emit('playerCut', { dir, struck: struck.size, finisher });
    this.relics.reaped(struck, finisher);
  }

  /** `share`: que parte do dano leva, para os disparos do holograma. */
  spawnBolt(origin: Vec2, dir: Vec2, share = 1, finisher = false): void {
    const { player } = this;
    const { finish } = player.bolt;
    const count = player.bolt.count + (finisher ? finish.shards : 0);
    const spread = finisher && finish.shards > 0 ? finish.spread : player.bolt.spread;
    const gaps = spread >= 360 ? count : count - 1;
    const force = (finisher ? finish.damage : 1) * share * (share === 1 ? this.relics.force : 1) * (player.has('overflow') && player.mana >= player.config.maxMana - 0.5 ? PERK.overflow : 1);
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

  /** Devolve se o golpe fez dano. `by`: de quem foi. */
  hurtPlayer(amount: number, by: Enemy | null = null): boolean {
    const { player } = this;
    if (!player.alive) return false;
    if (player.exposed && (this.#parry() || this.relics.stops())) return false;
    const { armor } = player.traits;
    const softened = (amount * this.trial.damage * 100) / (100 + armor) * (player.shelterLeft > 0 ? PERK.shelter : 1) * (this.boon?.kind === 'shell' ? BOON.shell : 1) * (this.sheltered ? player.abilities.room.ease : 1) * (player.has('holdTheLine') && this.fields.some((f) => f.kind === 'stasis') ? PERK.holdTheLine : 1);
    // A armadura nunca chega a zero, e as contas fazem-se em números inteiros, como se veem.
    amount = Math.max(1, Math.round(player.exposed ? this.relics.spare(softened) : softened));
    if (!player.hurt(amount, this)) {
      if (player.evading) this.events.emit('playerEvaded', undefined);
      return false;
    }
    this.stats.damageTaken += amount;
    this.#fillHand(player.config.cold.onHurt);
    if (by) drink(by, this);
    this.events.emit('playerHurt', { amount });
    if (player.alive) this.relics.wounded();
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
    const crit = traits.crit + (this.boon?.kind === 'keen' ? BOON.keen : 0);
    const critical = this.relics.sure() || (crit > 0 && this.random() < crit);
    amount = Math.round(amount * this.relics.might * this.player.force * (critical ? traits.critPower : 1) * (this.player.has('shatterpoint') && this.paceAt(enemy.pos) === 0 ? PERK.shatterpoint : 1) * shelterOf(enemy, this));
    if (boss?.vigil && this.player.cold.held) {
      // A mão é a dele. Bater-lhe com ela é dar-lhe mais uma razão para não parar.
      enemy.health = Math.min(maxHealth, enemy.health + amount);
      this.events.emit('handFed', { enemy, amount });
      return false;
    }
    this.#fillHand(amount / this.player.bolt.projectile.damage);
    if (!boss) copy(enemy.push, add(enemy.push, scale(dir, knockback)));
    this.alertGroup(enemy.group);
    enemy.unhurt = 0;
    // O vidro para o golpe, mas o tempo emprestado conta-o inteiro.
    const through = throughWard(enemy, this, amount);
    if (through > 0) this.#wound(enemy, through, dir, critical);
    if (enemy.debt && enemy.alive) {
      const { boss, maxHealth } = enemy.config;
      enemy.debt.owed += amount * this.player.abilities.debt.share;
      // A um guardião não se leva a luta toda numa conta só.
      if (boss) enemy.debt.owed = Math.min(enemy.debt.owed, maxHealth * this.player.abilities.debt.mostOfBoss);
      enemy.debt.hits++;
      this.events.emit('debtGrew', { enemy });
    }
    this.#tug(enemy, amount * this.player.abilities.tangle.share);
    this.relics.struck(enemy, amount, critical, dir);
    return critical;
  }

  /** O verdete tira vida sem ser um golpe: não empurra, não soma à dívida, e passa por baixo do vidro. */
  seep(enemy: Enemy, amount: number): void {
    this.#wound(enemy, amount, vec(), false, true);
  }

  /** Uma placa do chão rebentou-lhe debaixo dos pés: não conta como golpe de Lucius. */
  crush(enemy: Enemy, amount: number, dir: Vec2, stun: number): void {
    this.alertGroup(enemy.group);
    this.#wound(enemy, amount, dir, false);
    if (stun > 0 && enemy.solid && enemy.alive) this.stunEnemy(enemy, stun);
  }

  /** Um golpe crítico em quem já estava no fim. */
  cutShort(enemy: Enemy, dir: Vec2): void {
    this.events.emit('enemyCutShort', { enemy });
    this.#wound(enemy, Math.ceil(enemy.health), dir, true);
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
    // Uma conta fechada fica fechada: daqui ninguém volta atrás.
    if (taken) enemy.rewinds++;
    this.#wound(enemy, amount, normalize(sub(at, this.player.pos)), false);
    const { spill, spillRadius } = this.player.abilities.debt;
    if (taken) this.relics.collected(enemy, amount);
    if (spill === 0) return;
    for (const other of this.enemies) {
      const gap = distance(other.pos, at);
      if (other !== enemy && other.solid && gap < spillRadius + other.config.radius) this.hurtEnemy(other, amount * spill, normalize(sub(other.pos, at)), 0.5);
    }
  }

  #wound(enemy: Enemy, amount: number, dir: Vec2, critical: boolean, seeping = false): void {
    const { boss, maxHealth } = enemy.config;
    enemy.health -= amount;
    const turns = boss !== undefined && enemy.phase === 1 && enemy.health <= maxHealth * boss.turnsAt;
    // Por muito forte que seja o golpe, a segunda fase nunca se salta.
    if (turns) enemy.health = Math.max(enemy.health, maxHealth * boss.turnsAt);
    if (seeping) this.events.emit('enemySeeped', { enemy, amount });
    else this.events.emit('enemyHurt', { enemy, amount, dir, critical });
    if (turns) this.#turn(enemy);
    else if ((boss && this.#comesBack(enemy)) || (enemy.health <= 0 && this.#returns(enemy))) return;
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
    enemy.rust = null;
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

  /** Quem nasceu de um segundo devolvido também o sabe devolver, uma vez. */
  #returns(enemy: Enemy): boolean {
    if (!enemy.gifts.has('returning') || enemy.rewinds > 0 || enemy.spent) return false;
    const from = copy(vec(), enemy.pos);
    enemy.rewinds++;
    enemy.health = Math.round(enemy.config.maxHealth * GIFTS.returning.health);
    [enemy.debt, enemy.rust] = [null, null];
    for (const at of [enemy.pos, enemy.prevPos]) copy(at, enemy.past[0]?.pos ?? from);
    enemy.past = [];
    enemy.enter('chase');
    this.events.emit('enemyRewound', { enemy, from });
    return true;
  }

  /** Quem rebenta por vontade própria desaparece sem dar nada a Lucius. */
  spend(enemy: Enemy): void {
    enemy.health = 0;
    enemy.spent = true;
    this.#fall(enemy);
  }

  /** Foi-se embora, com tudo o que trazia. */
  dismiss(enemy: Enemy): void {
    enemy.gone = true;
    this.spend(enemy);
  }

  #fall(enemy: Enemy): void {
    const { group, config } = enemy;
    this.#kill(enemy);
    lastWord(enemy, this);
    this.strains.fell(enemy);
    if (!enemy.spent) {
      this.relics.fell(enemy);
      this.#tug(enemy, config.maxHealth * this.player.abilities.tangle.loss);
      harvest(this, enemy.pos);
      const { quicken } = this.player.abilities;
      if (this.player.quickLeft > 0) this.player.quickLeft = Math.min(quicken.most, this.player.quickLeft + quicken.perKill);
    }
    // Quem o guardião trouxe de volta só existe enquanto ele existir.
    if (config.boss && !enemy.optional) {
      this.waiting = [];
      for (const hazard of this.hazards) hazard.done = true;
      for (const other of this.enemies) if (other.alive) this.#kill(other);
    } else if (this.rules.again && !enemy.weakened && !enemy.spent) {
      this.waiting.push({ ...enemy.spawn, at: copy(vec(), enemy.pos), patrol: [], wave: (enemy.spawn.wave ?? 0) + 0.5, weakened: true });
      if (!enemy.optional) this.enemyTotal++;
    }
    if (!this.enemies.some((e) => e.alive && e.group === group) && !this.raise(group)) this.#settle(group);
    if (this.enemiesLeft > 0 || enemy.optional) return;
    // Com o último guarda vão-se as flechas dele: ninguém morre depois de ganhar.
    this.shatterArrows();
    if (this.cleared) this.events.emit('zoneCleared', undefined);
  }

  /** O grupo acabou: se foi um sino que o chamou, já pode tocar até ao fim. */
  #settle(group: number): void {
    const at = this.ringing.findIndex((bell) => bell.group === group);
    if (at >= 0) this.events.emit('bellRung', { ambush: this.ringing.splice(at, 1)[0]! });
    this.errands.settled(group);
    this.happenings.settle(group);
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
    if (turn) this.player.recall(turn.skill);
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

  /** Para que lado anda quem persegue Lucius. Os mais largos vão por onde cabem. */
  towardPlayer(enemy: Enemy): Vec2 {
    const { pos, girth } = enemy;
    // Com Lucius à vista vai a direito, e aí vira-se quando for preciso.
    if (this.terrain.isPathFree(pos, this.player.pos, girth)) return normalize(sub(this.player.pos, pos));
    return enemy.course.keep(this.#wayRound(enemy), this.stats.time, (dir) => this.terrain.isPathFree(pos, add(pos, scale(dir, 0.6)), girth));
  }

  #wayRound({ pos, girth }: Enemy): Vec2 {
    // Um guardião tem o caminho dele: pelo dos outros metia-se entre um caldeirão e a beira, e lá ficava.
    if (girth > GIRTH.broad && this.#vast) {
      this.#vast.setGoal(this.player.pos);
      if (this.#vast.reaches(pos)) return this.#vast.directionFrom(pos, girth);
    }
    if (girth > GIRTH.slim) {
      this.#broad ??= new FlowField(new NavGrid(this.terrain, BROAD, this.#grid));
      this.#broad.setGoal(this.player.pos);
      if (this.#broad.reaches(pos)) return this.#broad.directionFrom(pos, girth);
    }
    return this.paths.directionFrom(pos, girth);
  }

  /** Para onde foge quem foge: a clareira ao lado que fica mais longe de Lucius. */
  refugeFor({ pos }: Enemy): Vec2 {
    const { wide = [] } = this.zone;
    const here = this.player.pos;
    const near = wide[this.chart.clearingAt(pos)]?.links.filter(({ leap }) => !leap).map(({ to }) => wide[to]!.at) ?? [];
    // Entre ele e a clareira não pode estar Lucius.
    const rate = (at: Vec2) => distance(at, here) - distance(at, pos) * 0.5 - (distance(closestOnSegment(here, pos, at), here) < 3 ? 40 : 0);
    const best = near.sort((a, b) => rate(b) - rate(a))[0];
    if (best && distance(best, pos) > 3) return best;
    const away = add(pos, scale(normalize(sub(pos, here)), 7));
    this.terrain.resolve(away, 0.6);
    return away;
  }

  /** Para que lado se anda para chegar a um sítio que não é Lucius. */
  toward(goal: Vec2, { pos, girth }: Enemy): Vec2 {
    this.#detour ??= new FlowField(this.#grid);
    this.#detour.setGoal(goal);
    return this.#detour.reaches(pos) ? this.#detour.directionFrom(pos, girth) : normalize(sub(goal, pos));
  }

  /** Um campo só para quem vai sempre para o mesmo sítio. */
  fieldTo(goal: Vec2): FlowField {
    const field = new FlowField(this.#grid);
    field.setGoal(goal);
    return field;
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
      if (enemy.config.boss?.rewindsAt || enemy.config.boss?.vigil || enemy.gifts.has('returning')) enemy.remember(dt);
      // Um guardião a virar o relógio dele não para por ninguém.
      enemy.pace = enemy.alive && enemy.state !== 'turning' ? this.paceAt(enemy.pos, enemy.config.boss !== undefined) : 1;
      // Parado no tempo: os empurrões acumulam-se e só se sentem quando ele volta a andar.
      if (enemy.pace === 0) continue;
      this.#stepDebt(enemy, dt);
      this.relics.gnaw(enemy, dt);
      stepGifts(enemy, this, dt * enemy.pace);
      thinkEnemy(enemy, this, dt * enemy.pace);
      if (length(enemy.push) > 0) {
        this.terrain.move(enemy.pos, enemy.push, enemy.girth);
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
    for (const enemy of living) this.terrain.resolve(enemy.pos, enemy.girth);
    // A voltar atrás, o caminho pode passar por cima de um vão que ele atravessou com o Time Skip.
    if (!player.rewinding) this.terrain.resolve(player.pos, player.config.radius);
  }

  #stepProjectiles(dt: number, enemyDt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      if (p.hand) {
        this.#stepHand(p, dt);
        continue;
      }
      const pace = p.hostile ? this.paceAt(p.pos) : 1;
      // Suspensa em Stasis, uma flecha não anda nem magoa.
      if (pace === 0) continue;
      if (!p.hostile) this.relics.bend(p, dt);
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

  /** Um ponteiro não para em nada: corta quem apanha, uma vez à ida e outra à volta. */
  #stepHand(p: Projectile, dt: number): void {
    const over = p.wheel(this.player.pos, dt);
    const { damage, knockback } = p.config;
    for (const enemy of [...this.enemies]) {
      if (!enemy.solid || p.passed.has(enemy) || !p.touches(enemy.pos, enemy.config.radius)) continue;
      p.passed.add(enemy);
      this.hurtEnemy(enemy, damage, p.dir, knockback);
    }
    if (over) p.alive = false;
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
    blow.landed = this.hurtPlayer(p.config.damage, p.owner);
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
    this.player.recall(memory.skill);
    this.events.emit('memoryFound', { memory });
    if (this.cleared) this.events.emit('zoneCleared', undefined);
  }

  /** Recolhe-se parado e fora de combate. Quem se afasta recomeça. */
  #gather(dt: number): void {
    const { player } = this;
    const near = this.#nodeAtHand();
    if (this.#passing !== near) this.#passing = null;
    this.#handsFull = Math.max(0, this.#handsFull - dt);
    const free = player.alive && !this.inCombat && this.#handsFull <= 0 && player.mount.calling === null && length(player.velocity) <= GATHER_PACE;
    const node = free && near && !(player.mount.riding && this.#passing === near) ? near : null;
    if (node !== this.work) {
      // O golpe a meio perde-se; os que já deu ficam dados.
      if (this.work && this.work.progress < 1) this.work.progress = settled(this.work);
      this.work = node;
      if (node) this.events.emit('gatherStarted', { node });
    }
    for (const { grazer } of this.nodes) grazer?.step(this.enemyTime(dt), this, grazer === node?.grazer);
    if (!node) return;
    player.unseat(this);
    player.lookAt(node.config.at, dt);
    const { trade, swings } = SOURCES[node.source];
    const before = Math.round(settled(node) * swings);
    node.progress = Math.min(1, node.progress + (dt * this.knack(trade)) / (SWING * swings));
    const after = Math.round(settled(node) * swings);
    if (after > before) this.events.emit('worked', { node, swing: after });
    if (node.progress < 1) return;
    this.work = null;
    if (node.grazer) node.grazer.tame = true;
    else this.terrain.remove(node.body);
    this.events.emit('gathered', { node });
  }

  /** O sítio de recolha mais perto da mão de Lucius. */
  #nodeAtHand(): GatherNode | null {
    let [best, reach]: [GatherNode | null, number] = [null, GATHER_REACH];
    for (const node of this.nodes) {
      const gap = node.progress < 1 ? distance(node.config.at, this.player.pos) : Infinity;
      if (gap < reach) [best, reach] = [node, gap];
    }
    return best;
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

  /** Quanto mais depressa anda Lucius: na estrada sem ninguém, ou com a ampulheta certa a correr. */
  get swiftness(): number {
    const { stride, config } = this.player;
    return (1 + stride * config.stride.bonus) * (this.boon?.kind === 'swift' ? BOON.swift.move : 1) * (this.player.quickLeft > 0 ? this.player.abilities.quicken.move : 1);
  }

  /** Tudo o que se pode fazer aqui com a mão livre, a começar pelo que está mais perto. */
  get atHand(): Reach | null {
    const chest = this.chestAtHand;
    if (chest) return { kind: 'chest', at: chest.at, chest };
    if (this.inCombat || !this.player.alive || this.phase !== 'playing') return null;
    const { zone, player: { pos }, chart: { state } } = this;
    const within = (at: Vec2, reach: number) => distance(at, pos) < reach;
    const other = this.errands.atHand ?? this.folds.atHand ?? this.happenings.atHand;
    if (other) return other;
    const cave = state.hollow ? undefined : zone.caves?.find(({ at }) => within(at, STEP_REACH));
    if (cave) return { kind: 'cave', at: cave.at, cave };
    const dial = zone.dials?.findIndex((at, i) => !state.dials.includes(i) && within(at, STEP_REACH + 0.4)) ?? -1;
    if (dial >= 0) return { kind: 'dial', at: zone.dials![dial]!, index: dial };
    const glass = zone.boons?.findIndex(({ at }, i) => !state.boons.includes(i) && within(at, STEP_REACH + 0.3)) ?? -1;
    if (glass >= 0) return { kind: 'boon', at: zone.boons![glass]!.at, index: glass, boon: zone.boons![glass]! };
    // Acabou-se uma masmorra: sai-se de onde se estiver, sem ter de andar até lado nenhum.
    if (this.leavable && this.finished && this.stats.time >= this.#handBusy) return { kind: 'leave', at: pos };
    if (zone.hollow && within(zone.playerStart, STEP_REACH)) return { kind: 'climb', at: zone.playerStart };
    return null;
  }

  #useHand(asked: boolean): void {
    const reach = asked ? this.atHand : null;
    if (!reach) return;
    if (reach.kind === 'chest') return this.#openChest(reach.chest);
    const { chart: { state } } = this;
    this.#handBusy = this.stats.time + HAND_REST;
    this.player.halt();
    if (reach.kind === 'leave') {
      this.collect();
      return this.complete();
    }
    if (reach.kind !== 'climb') this.player.facing = angleOf(sub(reach.at, this.player.pos));
    if (reach.kind === 'cave') this.events.emit('caveEntered', { cave: reach.cave });
    if (reach.kind === 'climb') this.events.emit('climbedOut', undefined);
    if (reach.kind === 'dial') {
      state.dials.push(reach.index);
      this.chart.reveal();
      this.events.emit('exitFound', { dial: reach.at });
    }
    if (reach.kind === 'boon') {
      state.boons.push(reach.index);
      this.boon = { kind: reach.boon.kind, left: BOON.seconds };
      this.events.emit('boonTaken', { boon: reach.boon });
    }
    if (reach.kind === 'errand') this.errands.listen();
    if (reach.kind === 'shortcut') this.folds.cross(reach.fold, reach.back);
    if (reach.kind === 'clue') this.errands.read();
    if (reach.kind === 'spring') this.errands.wind(reach.index);
    if (reach.kind === 'tale') this.happenings.begin(reach.index);
    this.#mark();
  }

  /** O que Lucius descobre só por andar. */
  #explore(dt: number): void {
    if (this.boon && (this.boon.left -= dt) <= 0) {
      const { kind } = this.boon;
      this.boon = null;
      this.events.emit('boonEnded', { kind });
    }
    if (this.boon?.kind === 'swift') this.player.hasten(BOON.swift.haste * dt);
    if (this.boon?.kind === 'well') this.player.gainMana(this.player.config.manaRegen * (BOON.well - 1) * dt);
    if (this.phase !== 'playing' || !this.player.alive || this.player.rewinding) return;
    const { state } = this.chart;
    const known = state.exit;
    const index = this.chart.tread(this.player.pos, dt);
    if (index !== null) this.events.emit('clearingFound', { index });
    if (!known && state.exit) this.events.emit('exitFound', { dial: null });
  }

  /** Uma peça salta de onde estava e pousa ali ao pé, sempre em chão firme. */
  drop(item: Item, from: Vec2): void {
    const [low, high] = DROP.spread;
    const at = add(from, scale(fromAngle(this.random() * Math.PI * 2), low + this.random() * (high - low)));
    this.terrain.resolve(at, 0.5);
    const drop: Drop = { item, from: copy(vec(), from), at, age: 0 };
    this.drops.push(drop);
    this.events.emit('dropFell', { drop });
  }

  #stepDrops(dt: number): void {
    if (this.drops.length === 0) return;
    for (const drop of this.drops) drop.age += dt;
    if (this.phase === 'playing' && this.player.alive && !this.player.rewinding) this.collect(({ at, age }) => age > DROP.land && distance(at, this.player.pos) < DROP.reach);
  }

  /** Apanha o que está no chão. Sem dizer quais, apanha tudo: nada fica para trás. */
  collect(which: (drop: Drop) => boolean = () => true): void {
    // A lista é a mesma que está na gravação: muda-se, não se troca.
    for (let i = this.drops.length - 1; i >= 0; i--) if (which(this.drops[i]!)) this.events.emit('dropTaken', { drop: this.drops.splice(i, 1)[0]! });
  }

  #openChest(chest: ChestConfig): void {
    if (!this.unguarded(chest)) return;
    this.#handBusy = this.stats.time + HAND_REST;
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
    if (this.phase !== 'playing' || this.zone.hollow || this.last || !this.player.alive || this.player.rewinding || this.#stride) return;
    const { zone: { exit, way, back, sides = [], haven }, player: { pos } } = this;
    const on = distance(pos, exit);
    if (on > exit.radius + AWAY) this.#ready.way = true;
    // Em casa o portão do fundo abre o atlas: ver `#visit`.
    if (!haven && on <= exit.radius && this.#ready.way && this.passable) {
      if (way?.kind === 'road') this.#leave(way, 'way');
      else this.#pass('way');
      return;
    }
    for (const [by, gate, open] of [...(back ? [['back', back, this.open] as const] : []), ...sides.map((side) => [side.place, side, this.roads.has(side.place)] as const)]) {
      const off = distance(pos, gate.at);
      if (off > THRESHOLD + AWAY) this.#ready[by] = true;
      else if (open && this.#ready[by] && off <= THRESHOLD && !this.#pressed) return this.#leave(gate, by);
    }
  }

  /** A saída está aberta: já não há quem a guarde, ou é de quem por aqui já passou. */
  get passable(): boolean {
    return this.cleared || (this.roam && !this.#pressed);
  }

  /** A meio de uma luta. De ao pé de um guardião não se sai a andar, esteja ele onde estiver. */
  get #pressed(): boolean {
    return this.enemies.some((enemy) => enemy.alive && enemy.engaged && (enemy.config.boss || distance(enemy.pos, this.player.pos) < PRESSED));
  }

  /** Começa a andar para fora do mapa. Já ninguém lhe toca. */
  #leave({ facing }: PassageConfig, by: Gate): void {
    this.#stride = { heading: fromAngle(facing), left: STRIDE.out, by };
    this.events.emit('leaving', { by });
  }

  /** Já saiu. A primeira vez acaba o sítio; quem lá voltou só o atravessa. */
  #pass(by: Gate): void {
    if (by === 'way' && !this.trail?.passed && !this.zone.free && this.cleared) return this.complete();
    this.phase = 'won';
    this.events.emit('crossed', { by });
  }

  /** Chega a pé, por um dos portões: entra a andar, e só depois é de quem joga. */
  enter(by: Gate): void {
    const gate = gateOf(this.zone, by);
    if (!gate) return;
    const { player } = this;
    copy(player.pos, add(gate.at, scale(fromAngle(gate.facing), -STRIDE.sill)));
    copy(player.prevPos, player.pos);
    player.facing = gate.facing + Math.PI;
    this.#ready[by] = false;
    this.#stride = { heading: fromAngle(gate.facing + Math.PI), left: STRIDE.in, by: null };
  }

  /** Está a atravessar um portão: por um instante, ninguém o comanda. */
  get walkingIn(): boolean {
    return this.#stride !== null;
  }

  /** Enquanto atravessa, anda sozinho. */
  #walk(dt: number, asked: PlayerIntent): PlayerIntent {
    const { heading, by } = this.#stride!;
    this.player.invulnerableLeft = Math.max(this.player.invulnerableLeft, 0.3);
    if ((this.#stride!.left -= dt) <= 0) {
      this.#stride = null;
      this.player.halt(true);
      if (by && this.player.alive) this.#pass(by);
    }
    return { ...asked, moveTo: null, steering: false, heading, attack: false, dodge: false, rewind: false, grasp: false, open: false, ride: false, skill: null };
  }

  complete(): void {
    this.phase = 'won';
    this.events.emit('zoneCompleted', undefined);
  }
}

const loose = notes.stray;
/** Um guardião aguenta mais de um minuto do princípio ao fim da história: a vida dele cresce mais do que a dos outros, como cresce a mão de Lucius. */
const guardianHealth = ({ level = 1, night }: ZoneConfig): number =>
  // Nas noites por acabar é a fundura que os endurece, e ainda há o resto da noite para fazer.
  hero.guardian.health * (night ? 1 : 1 + Math.max(0, level - hero.guardian.from) * hero.guardian.perLevel);
/** O inimigo desta zona: o nível multiplica-lhe a vida e o dano, e os de elite são maiores. */
function enemyFor({ enemies, zone }: GameConfig, rules: Rules, { type, elite, champion, stray }: Pick<SpawnConfig, 'type' | 'elite' | 'champion' | 'stray'>): EnemyConfig {
  const base = enemies[type]!;
  const level = threatAt(zone.level ?? 1);
  const threat = { health: level.health * rules.health, damage: level.damage * rules.damage };
  if (!elite && !base.boss && threat.health === 1 && threat.damage === 1) return base;
  const by = stray ? { ...loose, health: guardianHealth(zone) * loose.health } : champion ? hero.champion : elite ? hero.elite : { health: base.boss ? guardianHealth(zone) : 1, damage: 1, scale: 1 };
  // Mais fundo, até quem não sabia voltar atrás já aprendeu.
  const returns = stray && base.boss && !base.boss.vigil ? { boss: { ...base.boss, rewindsAt: loose.returns } } : base.boss && !base.boss.rewindsAt && !base.boss.vigil && rules.returns ? { boss: { ...base.boss, rewindsAt: rules.returns > 1 ? [0.68, 0.3] : [0.3] } } : {};
  return {
    ...base, ...returns,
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
