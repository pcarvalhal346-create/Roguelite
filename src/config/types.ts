import type { Vec2 } from '../core/math.ts';

export interface PlayerConfig {
  radius: number;
  maxHealth: number;
  maxMana: number;
  moveSpeed: number;
  /** Rapidez com que a velocidade chega à desejada. Alto = resposta imediata. */
  acceleration: number;
  manaRegen: number;
  /** Fora de combate, a vida volta sozinha passado `delay`. */
  recovery: { delay: number; healthPerSecond: number };
  hitInvulnerability: number;
  dodge: {
    distance: number;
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
  projectile: ProjectileConfig;
}

/** Habilidades que Lucius vai recordando pela campanha. */
export type SkillId = 'shift' | 'stasis' | 'collapse';

interface SkillBase {
  name: string;
  manaCost: number;
  cooldown: number;
  /** Até onde chega, a partir de Lucius. */
  range: number;
  radius: number;
}

/** Salta no espaço por cima de tudo, e magoa quem estiver à chegada. */
export interface ShiftSkill extends SkillBase {
  invulnerability: number;
  damage: number;
  knockback: number;
}

/** Área onde o tempo dos inimigos não passa. */
export interface StasisSkill extends SkillBase {
  duration: number;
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

export interface AbilitiesConfig {
  temporalBolt: ProjectileAbility;
  shift: ShiftSkill;
  stasis: StasisSkill;
  collapse: CollapseSkill;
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
  /** `chase`: um a um onde Lucius está. `ring`: as horas de um mostrador, à volta de quem ataca. */
  pattern: 'chase' | 'ring';
  count: number;
  every: number;
  fuse: number;
  radius: number;
  /** Raio do mostrador, no padrão `ring`. */
  ring?: number;
}

export type AttackConfig = ConeAttack | ChargeAttack | ShotAttack | BlinkAttack | ChimesAttack;

/** O que distingue um guardião: não é empurrado nem puxado, e a meia vida o combate muda. */
export interface BossConfig {
  title: string;
  /** Fração do tempo que passa para ele dentro de Stasis. */
  pace: number;
  /** Parte da vida em que muda de fase. */
  turnsAt: number;
  turnTime: number;
}

export interface EnemyConfig {
  name: string;
  model: string;
  maxHealth: number;
  radius: number;
  height: number;
  patrolSpeed: number;
  chaseSpeed: number;
  turnSpeed: number;
  aggroRange: number;
  reactionTime: number;
  /** Distância a que espera a sua vez quando já há atacantes suficientes. */
  holdDistance: number;
  dyingTime: number;
  /** Quem luta à distância recua quando Lucius está mais perto do que isto. */
  keepAway?: number;
  boss?: BossConfig;
  elite?: boolean;
  attacks: AttackConfig[];
}

/** Segmento com espessura. Um círculo é uma cápsula com `a` igual a `b`. */
export interface Capsule {
  a: Vec2;
  b: Vec2;
  radius: number;
}

export interface ObstacleConfig {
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
}

/** Uma memória de Lucius perdida no caminho. Encontrá-la devolve-lhe uma habilidade. */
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
  groves: (Vec2 & { radius: number })[];
  lamps: Vec2[];
  ruins: (Vec2 & { model: string; y: number; yaw: number; tilt: number; scale: number })[];
  /** Mostrador monumental, de pé atrás da Fratura. */
  clock: Vec2 & { y: number; radius: number };
  /** Mostrador embutido no chão da última praça. */
  dial: Vec2 & { radius: number };
}

export interface ZoneConfig {
  id: string;
  chapter: string;
  name: string;
  objective: string;
  /** Que cenário usar; ver `src/rendering/looks.ts`. */
  look: string;
  /** O que Lucius já recorda ao chegar. */
  skills: SkillId[];
  memories: MemoryConfig[];
  /** O que acontece quando o guardião muda de fase: recorda uma habilidade e os caídos voltam. */
  turn?: { skill: SkillId; summons: { type: string; at: Vec2 }[] };
  /** Cutscenes: à chegada, quando a saída abre, a meio do combate e no fim. */
  story: { start?: string; open?: string; turn?: string; end?: string };
  seed: number;
  /** Quantos inimigos podem atacar ao mesmo tempo. */
  maxAttackers: number;
  playerStart: Vec2;
  exit: Vec2 & { radius: number };
  /** Linha da rua: só visual. */
  road: Vec2[];
  /** O chão é a união destas cápsulas; fora delas há vazio. */
  ground: Capsule[];
  obstacles: ObstacleConfig[];
  enemies: SpawnConfig[];
  /** Nível dos inimigos e do que se encontra. Sem isto, 1. */
  level?: number;
  gather?: GatherConfig[];
  chests?: ChestConfig[];
  scenery: SceneryConfig;
}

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
  kind: string;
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
}
