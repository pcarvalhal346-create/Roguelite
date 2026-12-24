import { type Hazard, placeHazard } from '../combat/hazards.ts';
import { distance, normalize, sub, type Vec2 } from '../core/math.ts';
import data from '../data/roadside.json' with { type: 'json' };
import { threatAt } from '../hero/hero.ts';
import type { World } from './world.ts';

const { sights: SIGHTS, sight: SIGHT, trap: TRAP } = data;

/** Uma cena que alguém deixou a meio, e o que Lucius diz quando a vê. */
export interface Sight {
  name: string;
  text: string;
}
/** O que ele diz da primeira vez que pisa uma placa. */
export const PLATES: Sight = TRAP;
/** Uma placa no chão, e quanto falta para se voltar a armar. */
export interface Trap {
  at: Vec2;
  wait: number;
}

/** O que está à beira do caminho sem ninguém o pedir: o que há para ver, e o que não se deve pisar. */
export class Roadside {
  readonly traps: readonly Trap[];
  readonly #world: World;
  readonly #ahead: { at: Vec2; sight: Sight }[];

  constructor(world: World) {
    const { sights = [], traps = [] } = world.zone;
    this.#world = world;
    this.#ahead = sights.map(({ id, at }) => ({ at, sight: SIGHTS.find((one) => one.id === id)! }));
    this.traps = traps.map((at) => ({ at, wait: 0 }));
  }

  step(dt: number, enemyDt: number): void {
    const world = this.#world;
    const { player } = world;
    for (const trap of this.traps) {
      trap.wait = Math.max(0, trap.wait - enemyDt);
      // Quem lhe passa por cima com o Time Skip não chega a pousar o pé.
      if (trap.wait > 0 || !player.alive || player.dodgeLeft > 0 || distance(trap.at, player.pos) > TRAP.step) continue;
      trap.wait = TRAP.rearm;
      const { radius, fuse, damage } = TRAP;
      placeHazard(world, null, { radius, fuse, damage: Math.round(damage * threatAt(world.zone.level ?? 1).damage) }, trap.at).trap = true;
      world.events.emit('trapSprung', { trap });
    }
    if (world.inCombat || dt === 0) return;
    const index = this.#ahead.findIndex(({ at }) => distance(at, player.pos) < SIGHT.reach && !world.enemies.some((e) => e.alive && distance(e.pos, at) < SIGHT.crowded));
    if (index < 0) return;
    world.events.emit('sighted', { sight: this.#ahead.splice(index, 1)[0]!.sight });
  }
}

/** Uma placa não escolhe: apanha quem lá estiver, e a quem não é guardião leva-lhe um bom bocado. */
export function crush(world: World, { at, radius }: Hazard): void {
  for (const enemy of [...world.enemies]) {
    if (!enemy.solid || enemy.state === 'turning' || distance(enemy.pos, at) > radius + enemy.config.radius) continue;
    const { boss, maxHealth } = enemy.config;
    world.crush(enemy, Math.round(maxHealth * (boss ? TRAP.guardian : TRAP.foes)), normalize(sub(enemy.pos, at)), boss ? 0 : TRAP.stun);
  }
}
