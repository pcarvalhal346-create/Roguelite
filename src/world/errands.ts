import type { ErrandConfig } from '../config/index.ts';
import { add, angleOf, copy, distance, fromAngle, scale, sub, type Vec2, vec } from '../core/math.ts';
import data from '../data/favors.json' with { type: 'json' };
import type { FlowField } from './navigation.ts';
import type { Reach, World } from './world.ts';

const { reach: REACH, guide: GUIDE, shortcut: SHORTCUT } = data;

/** Para onde a câmara olha: o que fica para esse lado aparece atrás. */
const BEHIND = Math.PI * 1.25;

/** O eco de quem por ali passou. Anda à frente de Lucius, e espera por ele. */
export interface Guide {
  pos: Vec2;
  prevPos: Vec2;
  facing: number;
  moving: boolean;
}

/** Um mecanismo. `left`: quantos segundos ainda trabalha. `secret`: ninguém falou dele. */
export interface Spring {
  at: Vec2;
  left: number;
  secret: boolean;
}

/** O que se decide por alguém no fim de um pedido. */
export type Parting = 'home' | 'gone';

/**
 * O pedido que alguém faz num mapa: vencer, encontrar, proteger, seguir um rasto ou pôr três coisas a
 * trabalhar ao mesmo tempo. O que se sabe dele fica no mapa (`ChartState`), e por isso na gravação.
 */
export class Errands {
  readonly config: ErrandConfig | null;
  /** Só existe enquanto há rasto para seguir. */
  guide: Guide | null = null;
  readonly springs: Spring[];
  readonly #world: World;
  #way: { to: Vec2; field: FlowField } | null = null;

  constructor(world: World) {
    this.#world = world;
    this.config = world.zone.errand ?? null;
    const { state } = world.chart;
    const { stops = [], hidden, kind } = this.config ?? {};
    this.springs = kind === 'wind' ? [...stops.map((at) => ({ at, left: state.deed ? Infinity : 0, secret: false })), ...(hidden ? [{ at: hidden, left: state.fourth ? Infinity : 0, secret: true }] : [])] : [];
    // Quem caiu a proteger alguém volta a oferecer-se.
    if (kind === 'stand' && state.errand === 'asked' && !state.deed) state.errand = 'new';
    if (this.trailing) this.#rise(this.config!.stops![state.step - 1] ?? this.config!.at);
    world.events.on('enemyDied', ({ enemy: { group, spawn } }) => {
      if (kind === 'hunt' && spawn.champion && group === this.config!.group) this.fulfil();
    });
  }

  get #state() {
    return this.#world.chart.state;
  }

  /** Há um rasto por acabar de seguir. */
  get trailing(): boolean {
    return this.config?.kind === 'trail' && this.#state.errand === 'asked' && !this.#state.deed;
  }

  /** Há mecanismos por pôr a trabalhar. */
  get winding(): boolean {
    return this.config?.kind === 'wind' && this.#state.errand === 'asked' && !this.#state.deed;
  }

  /** Quantos dos três trabalham agora, e quanto falta para parar o primeiro. */
  get running(): { count: number; left: number } {
    const on = this.springs.filter(({ left, secret }) => !secret && left > 0);
    return { count: on.length, left: on.length ? Math.min(...on.map(({ left }) => left)) : 0 };
  }

  /** Onde está agora quem pediu: no fim de um rasto, vinha atrás. */
  get where(): Vec2 {
    const { at, meets } = this.config!;
    return this.#state.deed && meets ? meets : at;
  }

  /** O que ainda se procura, e onde. É à volta disto que o mapa grande faz um círculo. */
  get sought(): Vec2[] {
    const { config } = this;
    if (!config || this.#state.errand !== 'asked' || this.#state.deed) return [];
    if (config.kind === 'trail') return [config.stops![this.#state.step]!];
    if (config.kind === 'wind') return this.springs.filter(({ at, secret }) => !secret && !this.#world.chart.sees(at)).map(({ at }) => at);
    return config.kind === 'stand' ? [] : [config.target];
  }

  get atHand(): Reach | null {
    const { config } = this;
    if (!config) return null;
    const { pos } = this.#world.player;
    const { errand, deed, step } = this.#state;
    if ((errand === 'new' || (errand === 'asked' && deed)) && distance(this.where, pos) < REACH.talk) return { kind: 'errand', at: this.where, errand: config };
    if (errand === 'new') return null;
    const end = this.shortcut?.findIndex((at) => distance(at, pos) < SHORTCUT.reach) ?? -1;
    if (end >= 0) return { kind: 'shortcut', at: this.shortcut![end]!, back: end === 1, errand: config };
    if (this.trailing && distance(config.stops![step]!, pos) < REACH.clue) return { kind: 'clue', at: config.stops![step]!, clue: config.clues![step]! };
    const index = this.springs.findIndex(({ at, left, secret }) => (secret ? left === 0 : !deed && left < config.seconds! - 1) && distance(at, pos) < REACH.spring);
    return index < 0 ? null : { kind: 'spring', at: this.springs[index]!.at, index, spring: this.springs[index]! };
  }

  /** Ouve o que lhe pedem, ou entrega o que lhe pediram. */
  listen(): void {
    const config = this.config!;
    const { events } = this.#world;
    if (this.#state.deed) {
      // Há quem precise que se decida alguma coisa por ele.
      if (config.parting) return events.emit('partingReached', { errand: config });
      return this.#keep(config.comes ? 'home' : null);
    }
    this.#state.errand = 'asked';
    events.emit('errandAsked', { errand: config });
    if (config.kind === 'stand') this.#world.raise(config.group);
    if (config.kind === 'trail') this.#rise(config.at);
  }

  /** Lucius decidiu. */
  settle(parting: Parting): void {
    if (this.#state.deed && this.#state.errand === 'asked') this.#keep(parting);
  }

  #keep(parting: Parting | null): void {
    this.#state.errand = 'kept';
    // Quem veio a pé já não precisa dela; quem veio por ela ainda pode voltar.
    if (!this.#state.crossed) this.#state.shortcut = null;
    this.#world.events.emit('errandKept', { errand: this.config!, at: this.where, parting, extra: this.#state.fourth });
    this.#world.mark();
  }

  /** Lê a pista: a seguinte só se procura depois. */
  read(): void {
    const { clues, stops } = this.config!;
    const index = this.#state.step++;
    this.#world.events.emit('clueRead', { clue: clues![index]!, index, last: index === stops!.length - 1 });
    if (index === stops!.length - 1) {
      this.guide = null;
      this.fulfil();
    } else this.#rise(stops![index]!);
  }

  wind(index: number): void {
    const spring = this.springs[index]!;
    spring.left = spring.secret ? Infinity : this.config!.seconds!;
    if (spring.secret) this.#state.fourth = true;
    this.#world.events.emit('springWound', { spring, count: this.running.count });
    if (this.winding && this.running.count === this.config!.stops!.length) {
      for (const one of this.springs) if (!one.secret) one.left = Infinity;
      this.fulfil();
    }
  }

  fulfil(): void {
    const { deed } = this.#state;
    if (deed) return;
    this.#state.deed = true;
    if (this.#state.errand === 'asked') this.#fold();
    this.#world.events.emit('errandDone', { errand: this.config! });
  }

  /** As duas pontas da passagem, se houver uma: onde se fez o que era pedido, e ao pé de quem o pediu. */
  get shortcut(): readonly [far: Vec2, near: Vec2] | null {
    return this.#state.shortcut;
  }

  /** Entregar um pedido não é voltar o mapa inteiro atrás: se for longe, o tempo dobra-se entre os dois sítios. */
  #fold(): void {
    const { player: { pos }, terrain } = this.#world;
    const { at, meets } = this.config!;
    if (meets) return;
    const way = this.#world.fieldTo(at);
    if (!way.reaches(pos) || way.lengthFrom(pos) < SHORTCUT.from) return;
    // Primeiro atrás e para o lado, como a câmara os vê: assim a passagem não tapa ninguém.
    const beside = (centre: Vec2, away: number) => Array.from({ length: 24 }, (_, i) => add(centre, scale(fromAngle(BEHIND + (i % 2 ? -1 : 1) * (0.9 + (i >> 1) * 0.19)), away)))
      .find((spot) => terrain.isFree(spot, SHORTCUT.girth) && terrain.isLineClear(centre, spot, 0.2) && way.reaches(spot));
    const [far, near] = [beside(pos, SHORTCUT.far), beside(at, SHORTCUT.near)];
    if (far && near) this.#state.shortcut = [far, near];
  }

  /** Lucius passa para a outra ponta. A passagem fecha-se atrás dele quando já não há por que voltar. */
  cross(back: boolean): void {
    const [far, near] = this.shortcut!;
    const { player, terrain } = this.#world;
    const from = copy(vec(), player.pos);
    // Sai já ao alcance da voz de quem está à espera.
    const close = add(this.config!.at, scale(sub(near, this.config!.at), SHORTCUT.land / SHORTCUT.near));
    player.leap(back ? far : terrain.isFree(close, player.config.radius) ? close : near);
    if (!back) player.facing = angleOf(sub(this.config!.at, player.pos));
    this.#state.crossed = true;
    if (back && this.#state.errand === 'kept') this.#state.shortcut = null;
    this.#world.events.emit('shortcutTaken', { from, to: copy(vec(), player.pos), back });
  }

  /** Caiu o último de um grupo. */
  settled(group: number): void {
    if (this.config?.kind === 'stand' && group === this.config.group) this.fulfil();
  }

  #rise(at: Vec2): void {
    this.guide = { pos: copy(vec(), at), prevPos: copy(vec(), at), facing: this.config!.facing * (Math.PI / 180), moving: false };
    this.#world.events.emit('guideRose', { at: this.guide.pos });
  }

  step(dt: number): void {
    const { config } = this;
    const world = this.#world;
    if (!config || world.phase !== 'playing') return;
    if (this.guide) this.#lead(this.guide, dt);
    // Pode encontrar-se antes de alguém o pedir.
    if (config.kind === 'find' && !this.#state.deed && !world.inCombat && distance(config.target, world.player.pos) < REACH.find) this.fulfil();
    // Enquanto se luta, a corda não corre: não é uma corrida contra uma emboscada.
    if (config.kind !== 'wind' || world.inCombat) return;
    for (const spring of this.springs) {
      if (spring.left <= 0 || spring.left === Infinity) continue;
      spring.left = Math.max(0, spring.left - dt);
      if (spring.left === 0) world.events.emit('springStopped', { spring });
    }
  }

  /** Vai sempre um pouco à frente. Se Lucius se atrasa ou está a lutar, espera virado para ele. */
  #lead(guide: Guide, dt: number): void {
    const world = this.#world;
    const { pos: here } = world.player;
    const goal = this.config!.stops![this.#state.step]!;
    copy(guide.prevPos, guide.pos);
    guide.moving = false;
    const gap = distance(guide.pos, here);
    const left = distance(guide.pos, goal);
    if (left < GUIDE.arrived) return;
    const ahead = distance(here, goal) < left;
    if (!ahead && (world.inCombat || gap > GUIDE.leash)) {
      guide.facing = angleOf(sub(here, guide.pos));
      return;
    }
    if (this.#way?.to !== goal) this.#way = { to: goal, field: world.fieldTo(goal) };
    const { field } = this.#way;
    // Um eco também não anda por cima do vazio; se ficou num sítio sem saída, reaparece à frente.
    if (!field.reaches(guide.pos)) return void copy(guide.pos, goal);
    const pace = (ahead ? GUIDE.hurry : gap < GUIDE.close ? GUIDE.quick : GUIDE.speed) * dt;
    const dir = field.directionFrom(guide.pos, GUIDE.girth);
    copy(guide.pos, add(guide.pos, scale(dir, Math.min(pace, left))));
    guide.facing = angleOf(dir);
    guide.moving = true;
  }
}
