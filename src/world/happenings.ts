import type { HappeningConfig } from '../config/index.ts';
import { add, distance, fromAngle, scale, type Vec2 } from '../core/math.ts';
import data from '../data/happenings.json' with { type: 'json' };
import type { Reach, World } from './world.ts';

/** A que distância se mexe num relógio amaldiçoado ou numa fenda, e se fala com quem vende. */
const REACH = { altar: 2.3, leak: 2.4, caravan: 2.6, door: 2.4 } as const;
/** Os que saem da fenda levantam-se à volta dela. */
const AROUND = [3.2, 6.4] as const;

/** Uma fenda aberta: quanto lhe falta, quando sai o próximo, e quantos já caíram. */
export interface Leak {
  index: number;
  left: number;
  next: number;
  felled: number;
}

/**
 * O que está a acontecer num mapa quando Lucius lá passa. Nada disto é preciso para seguir caminho:
 * um ladrão que foge, um relógio amaldiçoado, uma vendedora em apuros, um acampamento a dormir, uma fenda.
 */
export class Happenings {
  readonly all: readonly HappeningConfig[];
  leak: Leak | null = null;
  readonly #world: World;

  constructor(world: World) {
    this.#world = world;
    this.all = world.zone.happenings ?? [];
    const { state } = world.chart;
    // O que ficou a meio recomeça: quem caiu volta a poder escolher.
    state.begun = state.begun.filter((i) => state.ended.includes(i));
    if (this.all.length === 0) return;
    world.events.on('enemyAlerted', ({ enemy: { group } }) => {
      const index = this.#of(group);
      if (index >= 0 && !this.begun(index)) this.#start(index);
    });
    world.events.on('enemyDied', ({ enemy }) => {
      const index = this.#of(enemy.group);
      if (enemy.gone && index >= 0 && this.all[index]!.kind === 'thief') this.#end(index, -1);
      if (this.leak && !enemy.spent && enemy.group === this.all[this.leak.index]!.group) this.leak.felled++;
    });
  }

  begun(index: number): boolean {
    return this.#world.chart.state.begun.includes(index);
  }

  ended(index: number): boolean {
    return this.#world.chart.state.ended.includes(index);
  }

  /** Que arca se merece com tantos caídos, ou -1. */
  worthOf(felled: number): number {
    return data.leak.steps.filter((step) => felled >= step).length - 1;
  }

  #of(group: number): number {
    return this.all.findIndex((tale) => tale.group === group);
  }

  get atHand(): Reach | null {
    const { pos } = this.#world.player;
    for (const [index, tale] of this.all.entries()) {
      const { kind, at } = tale;
      if (kind === 'thief' || kind === 'camp' || distance(at, pos) > REACH[kind]) continue;
      if (kind === 'caravan' ? this.ended(index) : !this.begun(index)) return { kind: 'tale', at, index, tale };
    }
    return null;
  }

  /** Lucius mexeu-lhe. */
  begin(index: number): void {
    const world = this.#world;
    const tale = this.all[index]!;
    if (tale.kind === 'caravan') return world.events.emit('traded', { tale });
    this.#start(index);
    if (tale.kind === 'altar') world.raise(tale.group);
    if (tale.kind === 'door') this.#end(index, 0);
    if (tale.kind === 'leak') this.leak = { index, left: data.leak.seconds, next: 0, felled: 0 };
  }

  #start(index: number): void {
    this.#world.chart.state.begun.push(index);
    this.#world.events.emit('taleBegun', { tale: this.all[index]! });
  }

  /** Caiu o último de um grupo. */
  settle(group: number): void {
    const index = this.#of(group);
    // A fenda fecha-se quando o tempo dela acaba, e não quando se despacha quem já saiu.
    if (index < 0 || this.ended(index) || this.leak?.index === index) return;
    this.#end(index, 0);
  }

  #end(index: number, worth: number): void {
    const tale = this.all[index]!;
    this.#world.chart.state.ended.push(index);
    this.#world.events.emit('taleEnded', { tale, at: tale.at, worth });
  }

  step(dt: number): void {
    const { leak } = this;
    const world = this.#world;
    if (!leak || world.phase !== 'playing') return;
    const { at, group, pool } = this.all[leak.index]!;
    const { every, crowd, health, leash } = data.leak;
    leak.left -= dt;
    // Quem se afasta deixa-a fechar.
    if (leak.left <= 0 || distance(world.player.pos, at) > leash) return this.#close(leak);
    const out = world.enemies.filter((e) => e.alive && e.group === group).length;
    leak.next -= dt;
    if (leak.next > 0 || out >= Math.round(crowd[0]! + crowd[1]! * (world.zone.level ?? 1))) return;
    leak.next = every;
    const { random } = world;
    const spot: Vec2 = add(at, scale(fromAngle(random() * Math.PI * 2), AROUND[0] + random() * (AROUND[1] - AROUND[0])));
    world.summon([{ type: pool![Math.floor(random() * pool!.length)]!, group, at: spot, patrol: [], optional: true, weakened: true, thin: true }], health);
  }

  #close({ index, felled }: Leak): void {
    const world = this.#world;
    const { group } = this.all[index]!;
    this.leak = null;
    this.#end(index, this.worthOf(felled));
    // Quem ainda cá estava vai-se com ela.
    for (const enemy of [...world.enemies]) if (enemy.alive && enemy.group === group) world.dismiss(enemy);
    world.mark();
  }
}
