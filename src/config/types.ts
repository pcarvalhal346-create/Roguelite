import type { Gift } from '../combat/gifts.ts';
import type { Vec2 } from '../core/math.ts';
import type { Mods } from '../hero/stats.ts';
import type { Hour } from '../worldgen/recipe.ts';

export interface PlayerConfig {
  radius: number;
  maxHealth: number;
  maxMana: number;
  moveSpeed: number;
  /** Rapidez com que a velocidade chega à desejada. Alto = resposta imediata. */
  acceleration: number;
  /** Sem ninguém à vista, passado `after` a andar, a passada alarga-se até `bonus` a mais. */
  stride: { after: number; ramp: number; bonus: number };
  manaRegen: number;
  /** Fora de combate, a vida volta sozinha passado `delay`. */
  recovery: { delay: number; healthPerSecond: number };
  hitInvulnerability: number;
  dodge: {
    distance: number;
    /** Até onde chega quando o que tem à frente é um vão ou uma parede. */
    leap: number;
    /** Quanto demora a voltar a ter mãos, depois de aparecer do outro lado. */
    duration: number;
    invulnerability: number;
    cooldown: number;
    manaCost: number;
    /** Um toque dado ligeiramente cedo ainda conta. */
    inputBuffer: number;
    /** Esquivar com um golpe a menos de `window` segundos de acertar abranda o mundo. */
    perfect: { window: number; slowDuration: number; slowScale: number; manaRefund: number };
  };
  rewind: {
    seconds: number;
    manaCost: number;
    cooldown: number;
    /** Quanto demora a voltar pelo caminho andado. Durante a viagem nada lhe toca. */
    travel: number;
    /** A que velocidade corre o resto do mundo enquanto ele volta. */
    worldPace: number;
    /** Proteção depois de chegar. */
    invulnerability: number;
    /** Ao chegar, os três segundos desfeitos rebentam à volta dele. */
    radius: number;
    damage: number;
    knockback: number;
    stun: number;
  };
  cold: ColdConfig;
}

/** A mão fria: a transformação de Lucius. */
export interface ColdConfig {
  /** Quanto dura. */
  seconds: number;
  /** Quantos golpes simples a enchem. Acertar em cheio conta mais; levar também. */
  fill: number;
  /** Quanto enche levar um golpe, e esquivar no último instante. */
  onHurt: number;
  onPerfect: number;
  /** A que distância segue à frente, e até onde salta para bater. */
  lead: number;
  reach: number;
  radius: number;
  /** Que parte do dano de Lucius fazem os golpes dele. */
  share: number;
  /** Que parte da mana custa cada habilidade. */
  cost: number;
  /** Ao dar a mão: até onde se sente, e por quanto tempo ficam atordoados. */
  burst: { radius: number; damage: number; knockback: number; stun: number };
}

export interface ProjectileConfig {
  speed: number;
  range: number;
  radius: number;
  damage: number;
  knockback: number;
}

export interface CutConfig {
  reach: number;
  /** Abertura total, em graus. */
  angle: number;
  /** Que parte do dano do estilhaço leva a lâmina. */
  share: number;
  knockback: number;
}

export interface ProjectileAbility {
  name: string;
  /** Que arma é: `forms` em items.json. */
  arm: string;
  windup: number;
  cooldown: number;
  /** Abrandamento de quem dispara: é o preço de atacar. */
  slow: { multiplier: number; duration: number };
  manaOnHit: number;
  /** Quantos estilhaços saem de cada vez, em quantos graus, e quantos inimigos atravessam. */
  count: number;
  spread: number;
  pierce: number;
  /** O golpe da própria arma, antes de o estilhaço sair: apanha quem estiver à frente e perto. */
  cut: CutConfig;
  /** O golpe que fecha a sequência. */
  finish: FinishConfig;
  projectile: ProjectileConfig;
}

/** Golpes seguidos somam: o último da sequência é maior, e cada arma tem o seu. */
export interface FinishConfig {
  /** De quantos em quantos golpes. */
  hits: number;
  /** Segundos sem atacar até a sequência se perder. */
  window: number;
  /** Quanto multiplica o dano, o alcance, a abertura e o empurrão. */
  damage: number;
  reach: number;
  angle: number;
  knockback: number;
  /** Estilhaços a mais, e em quantos graus se abrem todos. */
  shards: number;
  spread: number;
  /** Segundos que atordoa quem a lâmina apanha. */
  stun: number;
}

/** O que a dificuldade muda: só os inimigos. A história, o saque e o fim são os mesmos para todos. */
export interface Trial {
  name: string;
  /** Quanto dói o que acerta em Lucius. */
  damage: number;
  /** Quantos a mais, ou a menos, atacam ao mesmo tempo. */
  crowd: number;
  /** A que ritmo voltam a atacar. */
  haste: number;
  /** Quantos dons a mais têm os de elite, e quanto melhora o que se encontra, em percentagem. */
  gifts: number;
  luck: number;
  /** Por quanto se multiplica o que dói, a cada queda seguida no mesmo sítio. */
  mercy: number;
}

/** As três que a história lhe devolve, e as nove que aprende por ele; ver `arts.json` e `src/hero/arts.ts`. */
export type SkillId =
  | 'debt' | 'stasis' | 'collapse'
  | 'hands' | 'lance' | 'quicken'
  | 'room' | 'parry' | 'mend'
  | 'double' | 'tangle' | 'autumn';
/** O que está em cada um dos três lugares: Q, W e R. */
export type Loadout = readonly (SkillId | null)[];

interface SkillBase {
  name: string;
  manaCost: number;
  cooldown: number;
  /** Até onde chega, a partir de Lucius. */
  range: number;
  radius: number;
}

/** Marca quem apanha: vive de tempo emprestado. Parte de cada golpe fica em dívida, e ela cobra-se toda no fim. */
export interface DebtSkill extends SkillBase {
  /** Segundos até à cobrança. Param de contar para quem está em Stasis. */
  term: number;
  /** Que parte de cada golpe fica em dívida. */
  share: number;
  /** Quem ficar com menos do que esta fração da vida depois de pagar, cai. Um guardião aguenta quase até ao fim. */
  execute: number;
  executeBoss: number;
  /** A parte da vida de um guardião que uma conta só pode levar. */
  mostOfBoss: number;
  /** Que parte da dívida de cada um pagam os que estão ao pé, e até onde. */
  spill: number;
  spillRadius: number;
  /** Usar outra vez cobra logo a todos. */
  call?: boolean;
}

/** Área onde o tempo dos inimigos não passa, guardiões incluídos. */
export interface StasisSkill extends SkillBase {
  duration: number;
  /** De mão dada, o vidro parte-se no fim com este dano. */
  breaks?: number;
}

/** Puxa quem apanha para o centro e rebenta. */
export interface CollapseSkill extends SkillBase {
  windup: number;
  /** Velocidade a que puxa, em metros por segundo. */
  pull: number;
  damage: number;
  knockback: number;
  stun: number;
}

/** Ponteiros que saem de Lucius e voltam. Com `orbit`, ficam esses segundos à volta dele. */
export interface HandsSkill extends SkillBase {
  count: number;
  spread: number;
  speed: number;
  size: number;
  damage: number;
  knockback: number;
  orbit?: number;
}

/** Uma linha de luz, depois de um instante. `repeat`: que parte do dano dá a segunda vez. */
export interface LanceSkill extends SkillBase {
  windup: number;
  count: number;
  spread: number;
  damage: number;
  knockback: number;
  repeat: number;
}

/** Lucius fica mais depressa do que o resto. `toll`: que parte da vida custa. */
export interface QuickenSkill extends SkillBase {
  duration: number;
  haste: number;
  move: number;
  force: number;
  toll: number;
  /** Segundos que cada queda acrescenta, e até quantos. */
  perKill: number;
  most: number;
}

/** Um círculo onde as flechas não entram e os golpes doem menos. */
export interface RoomSkill extends SkillBase {
  duration: number;
  /** Que parte do dano ainda passa, e quanto da vida volta em cada segundo. */
  ease: number;
  mend: number;
  follows: boolean;
  /** As flechas voltam para quem as mandou, com este dano. */
  mirror: number;
}

/** Os próximos golpes não chegam a acontecer, e quem está perto leva a resposta. */
export interface ParrySkill extends SkillBase {
  window: number;
  blows: number;
  /** Depois de cada golpe parado, nada lhe toca durante este tempo. */
  grace: number;
  damage: number;
  knockback: number;
  stun: number;
  /** A que velocidade puxa quem está à volta, logo ao usar. */
  pull: number;
}

/** Fecha as feridas recentes. As frações são da vida toda. */
export interface MendSkill extends SkillBase {
  window: number;
  least: number;
  most: number;
  share: number;
  /** Em quantos segundos; 0 é já. */
  over: number;
  /** O que levam os que estão perto, se a ferida for a maior que se pode fechar. */
  damage: number;
}

/** Outros Lucius, parados a disparar por ele. Com `bait`, chamam os inimigos até essa distância e rebentam no fim. */
export interface DoubleSkill extends SkillBase {
  duration: number;
  count: number;
  every: number;
  share: number;
  sight: number;
  bait: number;
  damage: number;
}

/** Ata os inimigos uns aos outros. */
export interface TangleSkill extends SkillBase {
  duration: number;
  /** Que parte do dano de um sentem os outros, e quantos se podem atar. */
  share: number;
  most: number;
  pull: number;
  /** Que parte da vida toda de quem cai perdem os outros. */
  loss: number;
}

/** Chão onde o tempo passa a mais: abranda e rói. */
export interface AutumnSkill extends SkillBase {
  duration: number;
  /** A que ritmo anda lá dentro quem não é guardião, e quem é. */
  pace: number;
  heavy: number;
  every: number;
  damage: number;
  /** A que velocidade vai atrás do inimigo mais perto. */
  drift: number;
  /** Metros que ganha com cada um que cai lá dentro. */
  grow: number;
}

export interface Skills {
  debt: DebtSkill;
  stasis: StasisSkill;
  collapse: CollapseSkill;
  hands: HandsSkill;
  lance: LanceSkill;
  quicken: QuickenSkill;
  room: RoomSkill;
  parry: ParrySkill;
  mend: MendSkill;
  double: DoubleSkill;
  tangle: TangleSkill;
  autumn: AutumnSkill;
}

export interface AbilitiesConfig extends Skills {
  temporalBolt: ProjectileAbility;
}

interface AttackBase {
  id: string;
  minRange: number;
  maxRange: number;
  reach: number;
  windup: number;
  /** Parte da preparação em que ainda segue o alvo. Depois disso a direção fica presa. */
  trackFraction: number;
  recover: number;
  cooldown: number;
  damage: number;
  /** Só a partir desta fase do combate com um guardião. */
  phase?: number;
}

export interface ConeAttack extends AttackBase {
  kind: 'cone';
  /** Abertura total, em graus. */
  angle: number;
}

export interface ChargeAttack extends AttackBase {
  kind: 'charge';
  width: number;
  speed: number;
  /** Tempo atordoado se bater em algo sólido. */
  wallStun: number;
}

/** Disparo à distância: a telegrafia é a linha por onde a flecha vai passar. */
export interface ShotAttack extends AttackBase {
  kind: 'shot';
  width: number;
  /** Velocidade da flecha. O dano é o do ataque. */
  speed: number;
  /** Quantas de cada vez, abertas em quantos graus. Sem isto, uma só. */
  count?: number;
  spread?: number;
  /** Quantas salvas, de quanto em quanto tempo, e quantos graus roda cada uma. */
  volleys?: number;
  every?: number;
  twist?: number;
}

/** Desaparece e cai onde Lucius estava. O círculo no chão mostra onde e quando. */
export interface BlinkAttack extends AttackBase {
  kind: 'blink';
  radius: number;
  /** Segundos entre o círculo aparecer e o golpe. */
  fuse: number;
}

/** Badaladas: círculos que rebentam no chão, uns atrás dos outros. */
export interface ChimesAttack extends AttackBase {
  kind: 'chimes';
  /**
   * `chase`: um a um onde Lucius está. `ring`: as horas de um mostrador, à volta de quem ataca.
   * `line`: em fila, para a frente. `spiral`: a abrir em caracol. `rain`: ao calhas perto de Lucius.
   * `self`: um só, aos pés de quem o faz.
   */
  pattern: 'chase' | 'ring' | 'line' | 'spiral' | 'rain' | 'self';
  count: number;
  every: number;
  fuse: number;
  radius: number;
  /** Raio do mostrador em `ring`, do caracol em `spiral` e da zona em `rain`. */
  ring?: number;
  /** Quantas filas em `line`, ou braços em `spiral`, e em quantos graus se abrem as filas. */
  lanes?: number;
  spread?: number;
  /** Quem o faz desaparece com ele. */
  spent?: boolean;
}

export type AttackConfig = ConeAttack | ChargeAttack | ShotAttack | BlinkAttack | ChimesAttack;

/** O que distingue um guardião: não é empurrado nem puxado, e a meia vida o combate muda. */
export interface BossConfig {
  title: string;
  /** Parte da vida em que muda de fase. */
  turnsAt: number;
  turnTime: number;
  /** Volta três segundos atrás ao chegar a estas partes da vida, como Lucius. */
  rewindsAt?: number[];
  /** Não se vence: volta sempre atrás. Só para quando alguém fica ao lado dele. */
  vigil?: { radius: number; seconds: number };
}

export interface EnemyConfig {
  name: string;
  model: string;
  /** Quanto cresce o modelo, e de que cor se tinge. */
  scale?: number;
  tint?: string;
  maxHealth: number;
  radius: number;
  height: number;
  /** O que todos os deste tipo sabem fazer. */
  innate?: readonly Gift[];
  patrolSpeed: number;
  chaseSpeed: number;
  turnSpeed: number;
  aggroRange: number;
  reactionTime: number;
  /** Distância a que espera a sua vez quando já há atacantes suficientes. */
  holdDistance: number;
  dyingTime: number;
  /** Experiência que rende, com um guarda a valer 10. */
  worth?: number;
  /** Quem luta à distância recua quando Lucius está mais perto do que isto. */
  keepAway?: number;
  boss?: BossConfig;
  /** Não luta: foge com o que roubou, durante estes segundos. */
  flees?: number;
  elite?: boolean;
  /** Nome próprio de um chefe de sala: aparece com o nome por cima. */
  champion?: boolean;
  attacks: AttackConfig[];
}

/** Segmento com espessura. Um círculo é uma cápsula com `a` igual a `b`. */
export interface Capsule {
  a: Vec2;
  b: Vec2;
  radius: number;
}

export interface ObstacleConfig {
  /** Para onde está virado, em graus. Sem isto, calha. */
  facing?: number;
  model: string;
  a: Vec2;
  b?: Vec2;
  radius: number;
  height: number;
}

export interface SpawnConfig {
  type: string;
  group: number;
  at: Vec2;
  patrol: Vec2[];
  /** Para onde está virado, em graus. Sem isto, calha. */
  facing?: number;
  /** Maior, mais forte, e larga melhor. */
  elite?: boolean;
  /** Só se levanta quando a vaga anterior do mesmo grupo cair. */
  wave?: number;
  /** Fora do caminho: a saída abre sem ele. */
  optional?: boolean;
  /** Tem nome próprio: é por ele que a zona existe. */
  champion?: string;
  /** Já caiu uma vez e voltou, com menos vida. */
  weakened?: boolean;
  /** O que sabe fazer a mais, se já estiver decidido. Sem isto, sorteia-se. */
  gifts?: readonly Gift[];
  /** Um dom que o sítio dá a toda a gente que lá está. */
  curse?: Gift;
  /** Está a dormir: só acorda com Lucius quase em cima. */
  drowsy?: boolean;
  /** Vem de uma fenda, à pressa: rende pouco e não larga nada. */
  thin?: boolean;
  /** Anda atrás de Lucius: nunca o perde de vista nem volta para trás. */
  hunts?: boolean;
  /** Um guardião à solta depois do fim: mais forte do que era em casa dele. */
  stray?: boolean;
}

/** Um grupo que só aparece quando Lucius chega aqui. Com sino, é ele que os chama. */
export interface AmbushConfig {
  group: number;
  at: Vec2;
  radius: number;
  bell?: boolean;
}

/** O céu da zona também ataca: círculos que caem perto de Lucius durante o combate. */
export interface OmenConfig {
  every: number;
  count: number;
  radius: number;
  fuse: number;
  /** Até que distância de Lucius podem cair. */
  spread: number;
  damage: number;
}

/** Um pássaro de papel, deixado por alguém que queria ser encontrado. */
export interface BirdConfig {
  id: string;
  at: Vec2;
}

/** Regras que uma masmorra pode torcer, a pedido de quem lá entra. */
export interface Rules {
  /** Quanto multiplicam a vida e o dano dos inimigos. */
  health: number;
  damage: number;
  /** O holograma magoa Lucius se lhe tocar. */
  shadow: boolean;
  /** Cada caído levanta-se uma vez. */
  again: boolean;
  /** A vida não volta sozinha. */
  bleak: boolean;
  /** Que parte da mana volta. */
  mana: number;
  /** Quantos podem atacar a mais, ao mesmo tempo. */
  crowd: number;
  /** Quantos dons a mais tem cada um dos que se destacam. */
  gifts: number;
  /** Quantas vezes volta atrás um guardião que não o sabia fazer. */
  returns: number;
  /** Só se vê ao perto, e eles também. As habilidades de Lucius acendem a rua por um instante. */
  dark: boolean;
  /** Quem cai rebenta um segundo depois. */
  broken: boolean;
  /** Há alguém atrás de Lucius que volta sempre. */
  follow: boolean;
  /** Segundos que as outras habilidades esperam depois de se usar uma. */
  single: number;
}

/** Uma memória de Lucius perdida no caminho. Encontrá-la devolve-lhe uma habilidade. */
export interface Whisper {
  text: string;
  /** Quem fala, se não for ele. */
  who?: string;
}

export interface MemoryConfig {
  at: Vec2;
  skill: SkillId;
  /** Até que grupo já passou quem aqui chega. É também um ponto de regresso. */
  after: number;
  /** Cutscene que a conta. */
  story: string;
}

/** Só visual: nada disto conta para as colisões, por isso fica fora do chão pisável. */
export interface SceneryConfig {
  /** Evenfall vista de fora: até onde vai a muralha, e quantas casas já têm gente. */
  town?: Vec2 & { radius: number; homes: number };
  /** Água que está sempre no mesmo sítio, calhe o terreno como calhar. */
  lake?: Vec2 & { radius: number };
  groves: (Vec2 & { radius: number })[];
  lamps: Vec2[];
  ruins: (Vec2 & { model: string; y: number; yaw: number; tilt: number; scale: number })[];
  /** Mostrador monumental, de pé atrás da Fratura. */
  clock: Vec2 & { y: number; radius: number };
  /** Mostrador embutido no chão da última praça. */
  dial: Vec2 & { radius: number };
}

/** Uma casa que voltou. */
export interface HomeConfig {
  at: Vec2;
  /** Para onde dá a porta, em graus. */
  facing: number;
  seed: number;
  /** De quem é, e até onde já se reconstruiu. */
  who: string;
  stage: number;
}

/** Quem voltou com ela, e o que diz a quem se chega. */
export interface ResidentConfig {
  model: string;
  name: string;
  trade: string;
  at: Vec2;
  facing: number;
  lines: string[];
  /** O que se pode fazer ao pé dele. */
  opens?: 'workshop' | 'town' | 'stall';
  /** Não é da rua: veio de um mapa com Lucius. */
  guest?: string;
}

export interface HandConfig {
  /** Onde Wren está, e para onde olha, em graus. */
  at: Vec2;
  facing: number;
  radius: number;
  seconds: number;
}

export interface HavenConfig {
  homes: HomeConfig[];
  residents: ResidentConfig[];
}

export interface ZoneConfig {
  id: string;
  chapter: string;
  name: string;
  objective: string;
  /** Que cenário usar; ver `src/rendering/looks.ts`. */
  look: string;
  /** Debaixo de terra: há paredes à volta e está escuro. */
  below?: boolean;
  /** O que Lucius já recorda ao chegar. */
  skills: SkillId[];
  memories: MemoryConfig[];
  /** O que acontece quando o guardião muda de fase: recorda uma habilidade e os caídos voltam. */
  turn?: { skill: SkillId; summons: { type: string; at: Vec2 }[] };
  /** Cutscenes: à chegada, ao ver o guardião, quando a saída abre, a meio do combate e no fim. */
  story: { start?: string; meet?: string; open?: string; turn?: string; end?: string };
  seed: number;
  /** Quantos inimigos podem atacar ao mesmo tempo. */
  maxAttackers: number;
  playerStart: Vec2;
  exit: Vec2 & { radius: number };
  /** Por onde se segue a pé. Sem isto, a saída é uma Fratura. */
  way?: PassageConfig;
  /** Por onde se chegou a pé, e se pode voltar atrás. */
  back?: PassageConfig;
  /** Os outros portões. */
  sides?: SideConfig[];
  /** Terra de ninguém: não se acaba, atravessa-se. */
  free?: true;
  /** Linha da rua: só visual. */
  road: Vec2[];
  /** O chão é a união destas cápsulas; fora delas há vazio. */
  ground: Capsule[];
  obstacles: ObstacleConfig[];
  enemies: SpawnConfig[];
  /** Nível dos inimigos e do que se encontra. Sem isto, 1. */
  level?: number;
  gather?: GatherConfig[];
  grazers?: GrazerConfig[];
  chests?: ChestConfig[];
  ambushes?: AmbushConfig[];
  omen?: OmenConfig;
  birds?: BirdConfig[];
  /** O que Lucius pensa pelo caminho, uma linha de cada vez que um combate acaba. */
  whispers?: Whisper[];
  /** O que alguém de Evenfall pediu a Lucius: só se sai com tudo. */
  keepsakes?: KeepsakeConfig[];
  /** Segundos para lá chegar. Ninguém tem de ser vencido. */
  rush?: number;
  /** Segundos para lá chegar a tempo de um prémio melhor. Passado esse tempo nada se perde. */
  par?: number;
  /** Um passeio: aqui também não se luta. Quem vai ao lado de Lucius. */
  company?: string;
  /** Que hora é e que tempo faz; ver `src/rendering/airs.ts`. */
  air?: Hour;
  /** Um mapa aberto: as clareiras e por onde se passa de uma a outra. A saída está escondida até se dar com ela. */
  wide?: ClearingConfig[];
  /** Os caminhos que não são o da saída. */
  paths?: Vec2[][];
  caves?: CaveConfig[];
  /** O que alguém deixou a meio, e as placas que não se devem pisar; ver `data/roadside.json`. */
  sights?: SightConfig[];
  traps?: Vec2[];
  /** Uma noite por acabar. */
  night?: boolean;
  /** Uma gruta: sai-se por onde se entrou, ou pelo fundo. */
  hollow?: boolean;
  /** Relógios de sol: a sombra deles aponta para a Fratura. */
  dials?: Vec2[];
  boons?: BoonConfig[];
  errand?: ErrandConfig;
  happenings?: HappeningConfig[];
  /** Evenfall: aqui ninguém luta. Não conta como partida. */
  haven?: HavenConfig;
  /** O fim: três segundos sem inimigos, e uma mão para dar. */
  hand?: HandConfig;
  scenery: SceneryConfig;
}

/** Uma estrada para o mapa ao lado, ou uma escada para o andar de baixo ou para a luz. */
export type PassageKind = 'road' | 'stairs';
export interface PassageConfig {
  kind: PassageKind;
  /** O nome do sítio para onde vai. */
  to: string;
  /** À beira do chão, e para onde se sai, em radianos. */
  at: Vec2;
  facing: number;
  /** Quantos metros de estrada se veem para lá do portão. */
  reach: number;
}
/** Um portão ao lado do caminho: dá para outro sítio do mundo, quando já se lá pode ir. */
export interface SideConfig extends PassageConfig {
  place: string;
  /** O ambiente do lado de lá: o portão é feito à maneira dele. */
  look: string;
}
/** Por onde se sai de um mapa a pé: pela saída, por onde se entrou, ou pelo portão que dá para um certo sítio. */
export type Gate = 'way' | 'back' | (string & {});

/** O que distingue este Lucius e não cabe nos números das habilidades. */
export interface Traits {
  armor: number;
  /** De 0 a 1. */
  crit: number;
  /** Quanto multiplica um golpe crítico. */
  critPower: number;
  /** Parte da vida que cada inimigo derrotado devolve. */
  leech: number;
  /** Regras especiais; ver `PERKS` em `src/hero/stats.ts`. */
  perks: ReadonlySet<string>;
}

/** Um sítio onde se recolhe material, parando ao pé. */
export interface GatherConfig {
  at: Vec2;
  /** A matéria que dá. */
  kind: string;
  /** De onde vem, se não for de onde é costume: ver `harvest.ts`. */
  from?: 'vein' | 'shard' | 'tree' | 'bloom' | 'woolback' | 'brasshorn';
}

/** Um bicho que se tosquia. */
export interface GrazerConfig {
  species: 'woolback' | 'brasshorn';
  at: Vec2;
}

/** Uma coisa de alguém. `after`: o grupo que a guarda; 0, ninguém. */
export interface KeepsakeConfig {
  at: Vec2;
  name: string;
  text: string;
  after: number;
}

/** Uma clareira de um mapa aberto. `leap`: de onde e para onde se salta, se pelo meio houver um vão. */
export interface ClearingConfig {
  at: Vec2;
  radius: number;
  links: { to: number; leap?: [Vec2, Vec2] }[];
}

/** A boca de uma gruta. `at` é onde se para antes de descer. */
export interface SightConfig {
  id: string;
  at: Vec2;
}

export interface CaveConfig {
  at: Vec2;
  name: string;
}

/** Uma ampulheta que se vira uma vez só. */
export interface BoonConfig {
  at: Vec2;
  kind: BoonKind;
}
export type BoonKind = 'swift' | 'keen' | 'shell' | 'well';

/** Vencer alguém, trazer uma coisa, ou não deixar ninguém sozinho. */
/** Vencer, encontrar, proteger, seguir um rasto, pôr três coisas a trabalhar. */
export type ErrandKind = 'hunt' | 'find' | 'stand' | 'trail' | 'wind';

/** Um eco de alguém, preso num sítio, e o que pede a quem passa. */
export interface ErrandConfig {
  kind: ErrandKind;
  who: string;
  model: string;
  at: Vec2;
  facing: number;
  ask: string[];
  thanks: string[];
  track: string;
  /** Quem é preciso vencer, e onde está o que se pede. */
  group: number;
  target: Vec2;
  foe?: readonly [type: string, name: string];
  thing?: string;
  /** Onde estão as pistas, por ordem, ou os mecanismos. Só em `trail` e `wind`. */
  stops?: Vec2[];
  /** Quem deixou o rasto: anda à frente de Lucius, feito de luz. E o que se lê em cada paragem. */
  trace?: string;
  clues?: readonly (readonly [name: string, text: string])[];
  /** Onde quem pediu aparece no fim do rasto: vinha atrás. */
  meets?: Vec2;
  /** O que se faz a cada mecanismo, e o que ele é. Cada um trabalha `seconds` e para. */
  device?: readonly [act: string, what: string];
  seconds?: number;
  /** Um mecanismo a mais, de que ninguém fala, e o que se diz a quem o encontrou. */
  hidden?: Vec2;
  fourth?: string[];
  /** Com que nome fica para sempre: só as pessoas que mudam alguma coisa em Evenfall o têm. */
  id?: string;
  parting?: PartingConfig;
  comes?: Pick<PartingConfig, 'name' | 'trade' | 'lines'>;
}

/** O que Lucius escolhe no fim por alguém: que venha para Evenfall, ou que descanse ali. */
export interface PartingConfig {
  /** O que diz quem vem, e quem fica. */
  home: string;
  gone: string;
  /** Quem é em Evenfall, o que lá diz, e o que a sua companhia dá a Lucius. */
  name: string;
  trade: string;
  lines: string[];
  mods: Mods;
}

/** O que pode estar a acontecer num mapa quando Lucius lá passa; ver `src/world/happenings.ts`. */
export type HappeningKind = 'thief' | 'altar' | 'caravan' | 'camp' | 'leak' | 'door';
export interface HappeningConfig {
  kind: HappeningKind;
  at: Vec2;
  facing: number;
  /** Quem lá está, ou quem se levanta. */
  group: number;
  /** O que o relógio amaldiçoado dá a quem chama. */
  curse?: Gift;
  /** Quem sai da fenda. */
  pool?: string[];
}

/** Uma arca: abre-se quando o grupo que a guarda cai. */
export interface ChestConfig {
  at: Vec2;
  after: number;
  /** De 0 a 2: quanto melhor é o que lá está dentro. */
  worth: number;
}

export interface GameConfig {
  player: PlayerConfig;
  abilities: AbilitiesConfig;
  traits: Traits;
  enemies: Record<string, EnemyConfig>;
  zone: ZoneConfig;
  /** As habilidades que leva; sem isto, as três que a história devolve. */
  loadout?: Loadout;
  rules?: Partial<Rules>;
  /** Pássaros já encontrados noutro dia: não voltam a aparecer. */
  found?: readonly string[];
  /** A mão que o segura, se já a aceitou: fria, ou quente depois de o Pai descansar. */
  hand?: 'cold' | 'warm' | undefined;
}
