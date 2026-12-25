import { add, angleOf, copy, distance, fromAngle, scale, sub, type Vec2, vec } from '../core/math.ts';
import data from '../data/favors.json' with { type: 'json' };
import type { Reach, World } from './world.ts';

const { shortcut: SHORTCUT } = data;
/** Para onde a câmara olha: o que fica para esse lado aparece atrás. */
const BEHIND = Math.PI * 1.25;

/** O tempo dobrado entre dois sítios do mesmo mapa. `far` é onde Lucius estava quando se abriu, `near` fica ao pé do destino. */
export interface Fold {
  to: 'errand' | 'exit';
  far: Vec2;
  near: Vec2;
  /** Onde ele põe os pés ao sair do lado do destino. */
  land: Vec2;
  /** Lucius já lá passou. */
  crossed: boolean;
}

/** Quando já só falta andar por um mapa vazio, abre-se uma passagem. Quem quiser continua a ir a pé. */
export class Folds {
  readonly #world: World;

  constructor(world: World) {
    this.#world = world;
    const wayOut = () => {
      const { zone: { wide, hollow, exit }, chart: { state } } = world;
      if (wide && !hollow && world.cleared && state.exit) this.open('exit', exit, exit.radius + SHORTCUT.near);
    };
    world.events.on('zoneCleared', wayOut);
    world.events.on('exitFound', wayOut);
  }

  /** As que estão abertas. A lista é a da gravação. */
  get all(): Fold[] {
    return this.#world.chart.state.folds;
  }

  to(what: Fold['to']): Fold | undefined {
    return this.all.find(({ to }) => to === what);
  }

  /** `beside`: a que distância do destino se abre a outra ponta. Perto não se abre nada. */
  open(to: Fold['to'], goal: Vec2, beside: number): void {
    const { player: { pos }, terrain } = this.#world;
    if (this.to(to)) return;
    const way = this.#world.fieldTo(goal);
    // Do outro lado de um vão não há caminho a pé que se meça: conta a distância a direito.
    if ((way.reaches(pos) ? way.lengthFrom(pos) : distance(goal, pos)) < SHORTCUT.from) return;
    // Primeiro atrás e para o lado, como a câmara os vê: assim a passagem não tapa ninguém.
    const spot = (centre: Vec2, away: number) => Array.from({ length: 24 }, (_, i) => add(centre, scale(fromAngle(BEHIND + (i % 2 ? -1 : 1) * (0.9 + (i >> 1) * 0.19)), away)))
      .find((at) => terrain.isFree(at, SHORTCUT.girth) && terrain.isPathFree(centre, at, 0.4) && this.all.every(({ far, near }) => distance(at, far) > 2 && distance(at, near) > 2));
    const [far, near] = [spot(pos, SHORTCUT.far), spot(goal, beside)];
    if (!far || !near) return;
    const close = add(near, scale(sub(goal, near), SHORTCUT.step / beside));
    this.all.push({ to, far, near, land: terrain.isFree(close, this.#world.player.config.radius) ? close : near, crossed: false });
    this.#world.events.emit('folded', { to });
  }

  shut(to: Fold['to']): void {
    const at = this.all.findIndex((fold) => fold.to === to);
    if (at >= 0) this.all.splice(at, 1);
  }

  get atHand(): Reach | null {
    const { pos } = this.#world.player;
    for (const fold of this.all) for (const back of [false, true]) {
      const at = back ? fold.near : fold.far;
      if (distance(at, pos) < SHORTCUT.reach) return { kind: 'shortcut', at, back, fold };
    }
    return null;
  }

  /** Lucius passa para a outra ponta. */
  cross(fold: Fold, back: boolean): void {
    const { player, events, errands } = this.#world;
    const from = copy(vec(), player.pos);
    player.leap(back ? fold.far : fold.land);
    if (!back) player.facing = angleOf(sub(fold.land, fold.near));
    fold.crossed = true;
    // Já se agradeceu e já se voltou: não há por que lá ir outra vez.
    if (back && fold.to === 'errand' && !errands.owing) this.shut('errand');
    events.emit('shortcutTaken', { from, to: copy(vec(), player.pos), back });
  }
}
