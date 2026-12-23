import { isThreatened } from '../../src/combat/shapes.ts';
import { add, distance, fromAngle, length, normalize, scale, sub, type Vec2, vec } from '../../src/core/math.ts';
import type { Enemy } from '../../src/entities/enemy.ts';
import type { PlayerIntent } from '../../src/entities/player.ts';
import type { World } from '../../src/world/world.ts';

export type Bot = (world: World, dt: number) => PlayerIntent;

/** Percurso até à saída, para os bots não ficarem presos nas curvas da rua. */
const ROUTE: Vec2[] = [vec(0, -4), vec(0, -14), vec(-1, -22), vec(-10, -23.5), vec(-20, -24)];

export interface Skill {
  /** Segundos entre a telegrafia aparecer e o jogador reagir. */
  reaction: number;
  /** Probabilidade de nem reparar num golpe. */
  lapse: number;
  /** Erro de pontaria, em metros. */
  aimError: number;
  dodges: boolean;
  /** Afasta-se dos inimigos enquanto dispara? */
  kites: boolean;
  /** Sai das áreas de perigo a andar? */
  sidesteps: boolean;
  /** Dispara? */
  attacks: boolean;
}

export const SKILLS: Record<string, Skill> = {
  'só corre': { reaction: 0.3, lapse: 0, aimError: 0, dodges: false, kites: false, sidesteps: false, attacks: false },
  'parado a disparar': { reaction: 0.3, lapse: 0, aimError: 0.3, dodges: false, kites: false, sidesteps: false, attacks: true },
  'recua a disparar': { reaction: 0.3, lapse: 0, aimError: 0.4, dodges: false, kites: true, sidesteps: false, attacks: true },
  'principiante': { reaction: 0.45, lapse: 0.4, aimError: 0.6, dodges: true, kites: true, sidesteps: false, attacks: true },
  'competente': { reaction: 0.3, lapse: 0.2, aimError: 0.35, dodges: true, kites: true, sidesteps: true, attacks: true },
  'experiente': { reaction: 0.2, lapse: 0.06, aimError: 0.15, dodges: true, kites: true, sidesteps: true, attacks: true },
};

export function createBot(skill: Skill, random: () => number): Bot {
  let waypoint = 0;
  /** Quando é que cada golpe foi visto pela primeira vez. */
  const seen = new WeakMap<object, number>();
  let time = 0;

  const threats = (world: World): Enemy[] =>
    world.enemies.filter((e) => {
      if (!e.attack || e.attack.phase === 'recover') return false;
      if (!seen.has(e.attack)) seen.set(e.attack, random() < skill.lapse ? Infinity : time);
      return time - seen.get(e.attack)! >= skill.reaction;
    });

  return (world, dt) => {
    time += dt;
    const me = world.player.pos;
    const intent: PlayerIntent = { moveTo: null, steering: true, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, aim: add(me, vec(0, -1)) };

    const awake = world.enemies.filter((e) => e.alive && (e.engaged || distance(e.pos, me) < 11));
    const target = awake.sort((a, b) => distance(a.pos, me) - distance(b.pos, me))[0];

    if (!target || !skill.attacks) {
      const goal = ROUTE[waypoint] ?? world.zone.exit;
      if (distance(me, goal) < 1.2 && waypoint < ROUTE.length) waypoint++;
      intent.moveTo = goal;
      return intent;
    }

    const away = normalize(sub(me, target.pos));
    const gap = distance(me, target.pos);

    for (const enemy of threats(world)) {
      const { config, dir, phase, time: spent } = enemy.attack!;
      if (!isThreatened(config, enemy.pos, dir, me, world.player.config.radius)) continue;
      const left = config.windup - spent;
      const toMe = sub(me, enemy.pos);
      const side = dir.x * toMe.z - dir.z * toMe.x >= 0 ? 1 : -1;
      const lateral = vec(-dir.z * side, dir.x * side);
      // De uma investida sai-se para o lado; de um golpe de espada, para trás.
      const escape = config.kind === 'charge' ? lateral : normalize(add(normalize(toMe), scale(lateral, 0.4)));
      if (skill.dodges && (phase === 'strike' || left < 0.2 + random() * 0.1)) {
        intent.aim = add(me, scale(escape, 5));
        intent.dodge = true;
        return intent;
      }
      if (skill.sidesteps) {
        intent.moveTo = add(me, scale(escape, 3));
        return intent;
      }
    }

    const error = fromAngle(random() * Math.PI * 2);
    intent.aim = add(target.pos, scale(error, skill.aimError * random()));
    intent.attack = gap < 11;
    if (gap > 9.5) intent.moveTo = target.pos;
    else if (skill.kites && gap < 6) {
      // Recua a contornar o centro da sala, para não acabar encostado à borda.
      const centre = ROUTE.reduce((a, b) => (distance(a, me) < distance(b, me) ? a : b));
      const inward = sub(centre, me);
      const pull = Math.min(1, length(inward) / 6);
      intent.moveTo = add(me, scale(normalize(add(away, scale(normalize(inward), pull * 1.3))), 3));
    } else intent.moveTo = me;
    return intent;
  };
}
