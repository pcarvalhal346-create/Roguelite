import type { AbilitiesConfig, ColdConfig } from '../config/index.ts';
import { add, angleOf, copy, damp, distance, dot, fromAngle, lerpVec, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';

/** Quanto do golpe de Lucius vale para encher a mão, no máximo, de uma só vez. */
const MOST_AT_ONCE = 6;
/** Acabada de dar, ainda não se larga: um toque a dobrar não a gastava logo. */
const GRASP = 0.7;
/** Quanto tempo fica ao pé de quem atacou, antes de voltar para a frente de Lucius. */
const LINGER = 0.34;
/** Mais perto do que isto, os dois não cabem do mesmo lado do inimigo. */
const CLOSE = 1.9;
/** Só procura quem estiver, mais ou menos, para onde Lucius aponta. */
const AIM = Math.cos(1.25);

/**
 * A mão fria: o Lucius que nunca largou. Enche-se a combater. De mão dada, o que ia três segundos
 * atrás passa a ir à frente, e chega aos inimigos primeiro. Enquanto dura não há Rewind: não há
 * para onde voltar.
 */
export class ColdHand {
  /** Já a aceitou? */
  known: boolean;
  /** De 0 a 1. */
  charge = 0;
  /** Segundos que faltam de mão dada. */
  left = 0;
  /** Onde vai o que segue à frente. */
  readonly pos = vec();
  readonly prevPos = vec();
  facing = 0;
  #lingers = 0;

  constructor(known: boolean) {
    this.known = known;
  }

  get held(): boolean {
    return this.left > 0;
  }

  /** `units`: quantos golpes simples valeu isto. Devolve `true` quando acaba de se encher. */
  fill(units: number, { fill }: ColdConfig): boolean {
    if (!this.known || this.held || this.charge >= 1) return false;
    this.charge = Math.min(1, this.charge + Math.min(MOST_AT_ONCE, units) / fill);
    return this.charge === 1;
  }

  take(at: Vec2, facing: number, { seconds }: ColdConfig): void {
    this.left = seconds;
    this.facing = facing;
    this.#lingers = 0;
    copy(this.pos, at);
    copy(this.prevPos, at);
  }

  /** Já se pode largar? */
  ripe({ seconds }: ColdConfig): boolean {
    return this.held && seconds - this.left >= GRASP;
  }

  letGo(): void {
    this.left = this.charge = 0;
  }

  /** Anda à frente de Lucius. Devolve `true` no passo em que o tempo acaba. */
  step(world: World, dt: number): boolean {
    if (!this.held) return false;
    const { player } = world;
    const { lead, seconds } = player.config.cold;
    copy(this.prevPos, this.pos);
    this.left = Math.max(0, this.left - dt);
    this.charge = this.left / seconds;
    this.#lingers -= dt;
    if (this.#lingers <= 0) {
      const ahead = add(player.pos, scale(fromAngle(player.facing), lead));
      world.terrain.resolve(ahead, player.config.radius);
      copy(this.pos, lerpVec(this.pos, ahead, damp(9, dt)));
      this.facing = player.facing;
    }
    return this.left === 0;
  }

  /** O golpe que Lucius ainda está a preparar já aconteceu, lá à frente. */
  strike(world: World, dir: Vec2, finisher: boolean): void {
    const { player } = world;
    const { reach, radius, share, lead } = player.config.cold;
    const prey = this.#prey(world, dir, reach);
    const from = copy(vec(), this.pos);
    const way = prey ? normalize(sub(prey.pos, player.pos), dir) : dir;
    // Fica do lado de Lucius, para não tapar quem vai cair. Sem espaço para os dois, passa para trás do inimigo.
    const room = prey && distance(prey.pos, player.pos) - prey.config.radius > CLOSE;
    const at = prey ? add(prey.pos, scale(way, (prey.config.radius + 0.75) * (room ? -1 : 1))) : add(player.pos, scale(dir, lead));
    world.terrain.resolve(at, player.config.radius);
    copy(this.pos, at);
    this.facing = angleOf(way);
    this.#lingers = LINGER;
    const { projectile, finish } = player.bolt;
    const damage = projectile.damage * share * (finisher ? finish.damage : 1);
    const wide = radius * (finisher ? finish.reach : 1);
    const struck = world.enemies.filter((e) => e.solid && distance(e.pos, at) < wide + e.config.radius);
    world.events.emit('handStruck', { from, at: copy(vec(), at), dir: way, struck: struck.length, finisher });
    for (const enemy of struck) world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, player.pos), way), 0.18);
  }

  #prey({ enemies, player }: World, dir: Vec2, reach: number): Enemy | null {
    let best: Enemy | null = null;
    let least = Infinity;
    for (const enemy of enemies) {
      if (!enemy.solid) continue;
      const way = sub(enemy.pos, player.pos);
      const far = distance(enemy.pos, player.pos) - enemy.config.radius;
      const ahead = dot(normalize(way, dir), dir);
      if (far > reach || ahead < AIM) continue;
      // Quem está mais em linha com a mira ganha a quem está só mais perto.
      const cost = far + (1 - ahead) * 5;
      if (cost < least) [best, least] = [enemy, cost];
    }
    return best;
  }
}

/** As mesmas habilidades, com a mão dele por cima da de Lucius. */
export function unbridled({ temporalBolt: bolt, sweep, stasis, collapse }: AbilitiesConfig, { cost }: ColdConfig): AbilitiesConfig {
  return {
    temporalBolt: {
      ...bolt,
      windup: bolt.windup * 0.8,
      cooldown: bolt.cooldown * 0.8,
      cut: { ...bolt.cut, reach: bolt.cut.reach * 1.2, angle: Math.min(360, bolt.cut.angle * 1.25) },
      finish: { ...bolt.finish, hits: Math.max(2, bolt.finish.hits - 1) },
    },
    sweep: { ...sweep, manaCost: sweep.manaCost * cost, cooldown: sweep.cooldown * 0.45, radius: sweep.radius * 1.25, damage: sweep.damage * 1.4, strike: { ...sweep.strike, damage: sweep.strike.damage * 1.4 } },
    stasis: { ...stasis, manaCost: stasis.manaCost * cost, cooldown: stasis.cooldown * 0.5, radius: stasis.radius * 1.25, breaks: collapse.damage * 0.6 },
    collapse: { ...collapse, manaCost: collapse.manaCost * cost, cooldown: collapse.cooldown * 0.5, radius: collapse.radius * 1.3, windup: collapse.windup * 0.6, damage: collapse.damage * 1.4 },
  };
}
