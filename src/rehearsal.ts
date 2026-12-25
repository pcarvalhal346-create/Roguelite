import { bestiary, configFor, type EnemyConfig, type GameConfig, type SkillId, type ZoneConfig } from './config/index.ts';
import { angleOf, clamp, distance, sub, type Vec2, vec } from './core/math.ts';
import { STEP } from './core/loop.ts';
import data from './data/rehearsals.json' with { type: 'json' };
import type { PlayerIntent } from './entities/player.ts';
import { newArts, RECALLED } from './hero/arts.ts';
import type { Hero } from './hero/hero.ts';
import { World } from './world/world.ts';

/** Um sítio visto do ecrã: metros para a direita, e metros para cima. */
type Mark = [number, number];

/** O que acontece quando se ensaia uma habilidade. Tempos em segundos, desde o princípio. */
export interface RehearsalScene {
  me: Mark;
  foes: [type: string, right: number, up: number][];
  /** Quantos golpes de Lucius aguenta cada um. */
  tough?: number;
  /** Ninguém se mexe nem bate. */
  still?: boolean;
  /** Batem, mas de onde estão. */
  planted?: boolean;
  /** Parte da vida que Lucius perde logo no princípio. */
  wound?: number;
  /** Quando, e onde. */
  cast: [time: number, right: number, up: number];
  /** Só quando um golpe está mesmo a chegar. */
  onBlow?: boolean;
  /** Usa-a outra vez. */
  again?: number;
  attack?: [from: number, to: number];
  walk?: [from: number, to: number, right: number, up: number];
  span: number;
}

const SCENES = data as unknown as Record<SkillId, RehearsalScene & { forms?: Record<string, Partial<RehearsalScene>> }>;

export function sceneOf(id: SkillId, form: string | null): RehearsalScene {
  const { forms, ...scene } = SCENES[id];
  return { ...scene, ...(form ? forms?.[form] : {}) };
}

/** A câmara do jogo está a 45 graus: o que no ecrã é para a direita, no chão é na diagonal. */
const DIAGONAL = Math.SQRT1_2;
const mark = (right: number, up: number): Vec2 => vec((right - up) * DIAGONAL, (-right - up) * DIAGONAL);

/** Um adro à noite, longe de tudo, com um mostrador no chão. */
const ZONE: ZoneConfig = {
  id: 'rehearsal', chapter: '', name: '', objective: '', look: 'court', air: 'night', skills: [...RECALLED], memories: [], story: {}, seed: 5, maxAttackers: 3,
  playerStart: vec(), exit: { x: -44, z: -44, radius: 2 }, road: [mark(-12, 0), mark(12, 0)], ground: [{ a: vec(), b: vec(), radius: 14 }], obstacles: [], enemies: [],
  scenery: { groves: [], lamps: [mark(-8.5, 6.5), mark(8.5, 6.5)], ruins: [], clock: { x: -46, y: 1.6, z: -46, radius: 4.8 }, dial: { ...vec(), radius: 3.6 } },
};

/** Golpes que cada um aguenta, e quanto da vida de Lucius leva cada um dos deles. */
const TOUGH = 16;
const BLOW = 0.13;
/** Quem não se mexe anda a isto: a zero, os passos dele dividiam por nada. */
const PLANTED = 0.001;
/** Quanto falta para o golpe cair quando ele o para. */
const LATE = 0.22;

/** Um ensaio: Lucius usa esta habilidade contra inimigos a sério, e quem está a ver não faz nada. */
export class Rehearsal {
  readonly world: World;
  readonly scene: RehearsalScene;
  readonly #id: SkillId;
  #time = 0;
  #cast = false;
  #again = false;

  /** Com o equipamento e a grelha que ele tem: é o que lhe vai acontecer. */
  constructor(hero: Hero, id: SkillId, form: string | null) {
    this.#id = id;
    const scene = (this.scene = sceneOf(id, form));
    const known = { ...newArts(), slots: [id, null, null], known: [id, ...(form ? [`${id}.${form}`] : [])], forms: form ? { [id]: form } : {} };
    const [right, up] = scene.me;
    const zone: ZoneConfig = { ...ZONE, playerStart: mark(right, up), enemies: scene.foes.map(([type, r, u]) => ({ type, group: 1, at: mark(r, u), patrol: [] })) };
    const config = configFor(zone, { ...hero, arts: known });
    this.world = new World({ ...config, enemies: { ...config.enemies, ...this.#tamed(config) } });
    const { player, enemies } = this.world;
    const [first] = enemies;
    if (first) player.facing = angleOf(sub(first.pos, player.pos));
    // O holograma do Rewind era mais uma coisa para onde olhar.
    player.rewindCooldown = Infinity;
    this.world.alertGroup(1);
  }

  /** Os mesmos inimigos, à medida da força dele. */
  #tamed({ abilities, player }: GameConfig): Record<string, EnemyConfig> {
    const { tough = TOUGH, still = false, planted = still, foes } = this.scene;
    return Object.fromEntries([...new Set(foes.map(([type]) => type))].map((type) => {
      const foe = bestiary[type]!;
      // Uma investida atravessava a janela toda, e não era ela que se queria mostrar.
      const attacks = still ? [] : foe.attacks.filter(({ kind }) => kind !== 'charge').map((attack) => ({ ...attack, damage: player.maxHealth * BLOW }));
      return [type, { ...foe, attacks, maxHealth: Math.round(abilities.temporalBolt.projectile.damage * tough), ...(planted ? { chaseSpeed: PLANTED, patrolSpeed: PLANTED } : {}) } as EnemyConfig];
    }));
  }

  get done(): boolean {
    return this.#time >= this.scene.span;
  }

  /** De 0 a 1: quanto se vê. Entre um ensaio e o seguinte, escurece. */
  get light(): number {
    return clamp(Math.min(this.#time / 0.3, (this.scene.span - this.#time) / 0.25), 0, 1);
  }

  step(): void {
    const { world, scene } = this;
    const { player } = world;
    if (this.#time === 0 && scene.wound) player.hurt(player.config.maxHealth * scene.wound, world);
    player.mana = player.config.maxMana;
    world.step(STEP, this.#intent());
    this.#time += STEP;
  }

  #intent(): PlayerIntent {
    const { world: { player, enemies }, scene } = this;
    const time = this.#time;
    const [nearest] = enemies.filter(({ alive }) => alive).sort((a, b) => distance(a.pos, player.pos) - distance(b.pos, player.pos));
    const [when, right, up] = scene.cast;
    const at = mark(right, up);
    const due = scene.onBlow ? enemies.some(({ attack }) => attack?.phase === 'windup' && attack.config.windup - attack.time < LATE) : time >= when;
    const again = scene.again !== undefined && time >= scene.again && !this.#again;
    const use = (due && !this.#cast) || again;
    if (due) this.#cast = true;
    if (again) this.#again = true;
    const [from, to, r, u] = scene.walk ?? [0, 0, 0, 0];
    return {
      moveTo: null, steering: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false,
      heading: time >= from && time < to ? mark(r, u) : null,
      attack: scene.attack !== undefined && nearest !== undefined && time >= scene.attack[0] && time < scene.attack[1],
      skill: use ? { id: this.#id, at } : null,
      aim: use || !nearest ? at : nearest.pos,
    };
  }
}

/** Onde fica Lucius enquanto se olha para outra pessoa: fora da janela. */
const AWAY: Mark = [0, -13];
/** Virado para quem vê, e quanto roda para cada lado. */
const TOWARDS = Math.PI / 4;
const SWAY = 0.75;

/** Alguém que Lucius já conheceu, parado no mesmo adro, a virar-se devagar. Não vê ninguém nem bate em ninguém. */
export class Exhibit {
  readonly world: World;
  readonly done = false;
  #time = 0;

  constructor(hero: Hero, type: string) {
    const zone: ZoneConfig = { ...ZONE, playerStart: mark(...AWAY), scenery: { ...ZONE.scenery, lamps: [] }, enemies: [{ type, group: 1, at: vec(), patrol: [] }] };
    const config = configFor(zone, hero);
    const foe = bestiary[type]!;
    this.world = new World({ ...config, enemies: { ...config.enemies, [type]: { ...foe, attacks: [], aggroRange: 0, chaseSpeed: PLANTED, patrolSpeed: PLANTED } as EnemyConfig } });
  }

  get light(): number {
    return clamp(this.#time / 0.3, 0, 1);
  }

  step(): void {
    const [foe] = this.world.enemies;
    this.world.step(STEP, { moveTo: null, steering: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, heading: null, attack: false, skill: null, aim: vec() });
    if (foe) foe.facing = TOWARDS + Math.sin(this.#time * 0.55) * SWAY;
    this.#time += STEP;
  }
}
