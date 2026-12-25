import type { ZoneConfig } from '../config/types.ts';
import { copy, distance, type Vec2, vec } from '../core/math.ts';
import { distanceToUnion } from './collision.ts';
import type { Fold } from './folds.ts';

/** O que já se sabe de um mapa. Cabe numa gravação, e quem cai não o esquece. */
export interface ChartState {
  /** De que desenho é: se o mapa mudou entretanto, isto já não serve. */
  map: string;
  /** Por onde Lucius passou, um ponto de poucos em poucos metros. */
  seen: Vec2[];
  clearings: number[];
  /** Já se sabe onde fica a saída. */
  exit: boolean;
  /** Relógios de sol lidos e ampulhetas viradas. */
  dials: number[];
  boons: number[];
  errand: ErrandState;
  /** O que se pedia já está feito. */
  deed: boolean;
  /** Quantas pistas já se leram, e se já se deu com o que ninguém mencionou. */
  step: number;
  fourth: boolean;
  /** As passagens abertas. */
  folds: Fold[];
  /** Já não há nada lá em baixo. */
  hollow: boolean;
  /** O que já começou a acontecer, o que já acabou, e o que a vendedora já vendeu. */
  begun: number[];
  ended: number[];
  sold: number[];
}

/** Por ouvir, aceite, ou agradecido. */
export type ErrandState = 'new' | 'asked' | 'kept';

/** De quanto em quanto fica marcado por onde se passou, e até onde se vê a partir daí, em metros. */
const STRIDE = 3;
export const SIGHT = 14;
/** A que distância se dá com a saída. */
const GLIMPSE = 15;
/** Quanto é preciso entrar numa clareira para a dar por descoberta. */
const INSIDE = 1;

export const stampOf = ({ id, seed, ground, enemies, exit }: ZoneConfig): string => `${id}/${seed}/${ground.length}/${enemies.length}/${exit.x}/${exit.z}`;

/** Medem-se os mapas aos quadrados, com tantos metros de lado. */
const SQUARE = 3;
/** Os últimos cantos não têm nada, e ninguém os vai pisar um a um. */
const ENOUGH = 0.97;

export class Chart {
  readonly state: ChartState;
  /** Segundos desde que se descobriu alguma coisa. */
  stale = 0;
  readonly #zone: ZoneConfig;
  readonly #last = vec(Infinity, Infinity);
  /** O chão que falta ver, aos quadrados. Só se mede quando alguém abre o mapa. */
  #squares: Vec2[] | null = null;
  #all = 0;

  constructor(zone: ZoneConfig, state?: ChartState) {
    this.#zone = zone;
    // O campo à volta de casa conhece-o ele de cor.
    const blank: ChartState = { map: stampOf(zone), seen: zone.free ? [...(zone.wide ?? []).map(({ at }) => at), ...(zone.sides ?? []).map(({ at }) => at)] : [], clearings: [], exit: zone.free ?? false, dials: [], boons: [], errand: 'new', deed: false, step: 0, fourth: false, folds: [], hollow: false, begun: [], ended: [], sold: [] };
    // Continua a ser a mesma que está na gravação, com o que ela ainda não tinha.
    this.state = state ? Object.assign(state, { ...blank, ...state }) : blank;
  }

  /** Lucius passou por aqui. Devolve a clareira que acabou de descobrir, ou `null`. */
  tread(pos: Vec2, dt: number): number | null {
    this.stale += dt;
    if (distance(pos, this.#last) < 1) return null;
    copy(this.#last, pos);
    const { seen, clearings } = this.state;
    if (!seen.some((point) => distance(point, pos) < STRIDE)) seen.push(vec(Math.round(pos.x * 10) / 10, Math.round(pos.z * 10) / 10));
    if (!this.state.exit && distance(pos, this.#zone.exit) < GLIMPSE) this.reveal();
    const at = (this.#zone.wide ?? []).findIndex(({ at: centre, radius }, i) => !clearings.includes(i) && distance(centre, pos) < radius - INSIDE);
    if (at < 0) return null;
    clearings.push(at);
    this.stale = 0;
    return at;
  }

  reveal(): void {
    this.state.exit = true;
    this.stale = 0;
  }

  /** Já se viu este sítio? */
  sees(at: Vec2): boolean {
    return this.state.seen.some((point) => distance(point, at) < SIGHT);
  }

  /** Quanto do chão já se viu, de 0 a 1. */
  get share(): number {
    if (!this.#squares) {
      const { ground } = this.#zone;
      const ends = ground.flatMap(({ a, b, radius }) => [a, b].map(({ x, z }) => ({ x, z, radius })));
      const side = (axis: 'x' | 'z') => [Math.min(...ends.map((end) => end[axis] - end.radius)), Math.max(...ends.map((end) => end[axis] + end.radius))] as const;
      const [[x0, x1], [z0, z1]] = [side('x'), side('z')];
      this.#squares = [];
      for (let x = x0; x <= x1; x += SQUARE) for (let z = z0; z <= z1; z += SQUARE) if (distanceToUnion(vec(x, z), ground) <= 0) this.#squares.push(vec(x, z));
      this.#all = this.#squares.length;
    }
    // O que já se viu não torna a esconder-se.
    this.#squares = this.#squares.filter((at) => !this.sees(at));
    const share = 1 - this.#squares.length / Math.max(1, this.#all);
    return share >= ENOUGH ? 1 : share;
  }

  /** A clareira onde este ponto está, ou a mais próxima. */
  clearingAt(pos: Vec2): number {
    const wide = this.#zone.wide ?? [];
    let best = 0;
    let gap = Infinity;
    wide.forEach(({ at, radius }, i) => {
      const far = distance(at, pos) - radius;
      if (far < gap) [best, gap] = [i, far];
    });
    return best;
  }

  /** Por onde se vai daqui até uma destas clareiras: a mais perta, a andar, e os pontos do caminho até lá. */
  way(pos: Vec2, wanted: (clearing: number) => boolean): { to: number; via: Vec2[] } | null {
    const wide = this.#zone.wide ?? [];
    if (wide.length === 0) return null;
    const start = this.clearingAt(pos);
    const far = wide.map(() => Infinity);
    const from = wide.map(() => -1);
    const done = new Set<number>();
    far[start] = 0;
    for (;;) {
      let at = -1;
      far.forEach((metres, i) => {
        if (!done.has(i) && metres < Infinity && (at < 0 || metres < far[at]!)) at = i;
      });
      if (at < 0) return null;
      if (wanted(at)) {
        const via: Vec2[] = [];
        for (let i = at; i !== start; i = from[i]!) via.unshift(...(wide[from[i]!]!.links.find(({ to }) => to === i)!.leap ?? []), wide[i]!.at);
        return { to: at, via: via.length ? via : [wide[at]!.at] };
      }
      done.add(at);
      for (const { to } of wide[at]!.links) {
        const total = far[at]! + distance(wide[at]!.at, wide[to]!.at);
        if (total < far[to]!) (far[to] = total), (from[to] = at);
      }
    }
  }

  /** O caminho até à clareira por descobrir que está mais perto. */
  frontier(pos: Vec2): Vec2[] | null {
    return this.way(pos, (i) => !this.state.clearings.includes(i))?.via ?? null;
  }
}

/** Isto ainda serve para esta zona? As gravações de antes dos mapas abertos, e as de outro desenho, não. */
export function fits(trail: { chart?: ChartState }, zone: ZoneConfig): boolean {
  return trail.chart ? trail.chart.map === stampOf(zone) : !zone.wide;
}
