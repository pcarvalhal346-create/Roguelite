import { placeHazard } from '../combat/hazards.ts';
import type { SpawnConfig } from '../config/index.ts';
import { add, distance, fromAngle, scale, sub, angleOf, type Vec2, vec } from '../core/math.ts';
import data from '../data/hours.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { World } from './world.ts';

const { follow, broken } = data.strains;
/** Quem vai atrás de Lucius não é de grupo nenhum. */
const NOBODY = 9999;

/** O que uma hora tem de torto e não cabe num número: quem cai rebenta, e há alguém que nunca o larga. */
export class Strains {
  readonly #world: World;
  /** Segundos até ele aparecer. Só contam enquanto não está cá. */
  #next = follow.first;
  #stalker: Enemy | null = null;
  #met = false;

  constructor(world: World) {
    this.#world = world;
  }

  /** Quem anda atrás de Lucius agora, se andar. */
  get stalker(): Enemy | null {
    return this.#stalker?.alive ? this.#stalker : null;
  }

  step(dt: number): void {
    const world = this.#world;
    if (!world.rules.follow || world.phase !== 'playing' || !world.player.alive || this.stalker) return;
    // Um guardião basta, e quem já tem o caminho livre também o merece.
    if (world.cleared || world.boss?.engaged) return;
    if ((this.#next -= dt) > 0) return;
    this.#next = follow.again;
    const spawn: SpawnConfig = { type: follow.type, group: NOBODY, at: this.#behind(), patrol: [], optional: true, elite: true, champion: follow.name, hunts: true, ...(this.#met ? { thin: true } : {}) };
    this.#met = true;
    world.summon([spawn]);
    this.#stalker = world.enemies.at(-1)!;
    world.events.emit('followed', { enemy: this.#stalker });
  }

  /** Nas costas dele, e em chão firme. */
  #behind(): Vec2 {
    const { player, terrain } = this.#world;
    const back = angleOf(sub(vec(), fromAngle(player.facing)));
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.4, Math.PI]) {
      const at = add(player.pos, scale(fromAngle(back + turn), follow.behind));
      if (terrain.isFree(at, 0.8)) return at;
    }
    const near = add(player.pos, scale(fromAngle(back), 4));
    terrain.resolve(near, 0.8);
    return near;
  }

  /** Alguém caiu: numa hora partida, ainda não acabou. */
  fell(enemy: Enemy): void {
    const world = this.#world;
    if (!world.rules.broken || enemy.spent || enemy.config.boss || distance(enemy.pos, world.player.pos) > 30) return;
    placeHazard(world, null, { radius: broken.radius, fuse: broken.fuse, damage: Math.round(enemy.config.attacks[0]!.damage * broken.share) }, enemy.pos);
  }
}
