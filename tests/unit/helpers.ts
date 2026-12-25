import { type GameConfig, gameConfig, type SpawnConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { angleOf, normalize, sub, type Vec2, vec } from '../../src/core/math.ts';
import { type ActiveAttack, type Enemy, startAttack } from '../../src/entities/enemy.ts';
import type { PlayerIntent } from '../../src/entities/player.ts';
import { type GameEvents, World } from '../../src/world/world.ts';

export const intent = (partial: Partial<PlayerIntent> = {}): PlayerIntent => ({
  moveTo: null,
  steering: false,
  heading: null,
  dodgeDir: null,
  rewind: false, grasp: false, open: false, ride: false,
  skill: null,
  attack: false,
  dodge: false,
  aim: vec(0, -10),
  ...partial,
});

/** Avança `seconds`; os toques (esquiva, Rewind, habilidade, clique de movimento) só contam no primeiro passo. */
export function run(world: World, seconds: number, first: PlayerIntent = intent()): void {
  const held = { ...first, moveTo: null, dodge: false, rewind: false, grasp: false, open: false, ride: false, skill: null };
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP, i === 0 ? first : held);
}

interface ArenaOptions {
  enemies?: { at: Vec2; group?: number; type?: string }[];
  pillars?: { at: Vec2; radius?: number }[];
  start?: Vec2;
  traits?: Partial<GameConfig['traits']>;
  zone?: Partial<GameConfig['zone']>;
}

/** Uma arena redonda e vazia com os números reais do jogo. */
export function arena({ enemies = [], pillars = [], start = vec(), traits, zone }: ArenaOptions = {}): World {
  const config: GameConfig = {
    ...gameConfig,
    // Sem golpes críticos ao calhas, as contas dos testes são exatas.
    traits: { ...gameConfig.traits, crit: 0, ...traits },
    zone: {
      ...gameConfig.zone,
      playerStart: start,
      exit: { x: 18, z: 0, radius: 1 },
      ground: [{ a: vec(), b: vec(), radius: 20 }],
      obstacles: pillars.map((p) => ({ model: 'pillar', a: p.at, radius: p.radius ?? 0.8, height: 2 })),
      enemies: enemies.map((e): SpawnConfig => ({ type: e.type ?? 'warrior', group: e.group ?? 1, at: e.at, patrol: [] })),
      ...zone,
    },
  };
  return new World(config);
}

/** Quantas vezes aconteceu cada evento pedido. */
export function count<K extends keyof GameEvents>(world: World, ...events: K[]): Record<K, number> {
  const seen = Object.fromEntries(events.map((e) => [e, 0])) as Record<K, number>;
  for (const e of events) world.events.on(e, () => seen[e]++);
  return seen;
}

/** Põe um inimigo a meio de um ataque, já com a direção presa em Lucius. */
export function windup(world: World, enemy: Enemy, attackId: string, left: number): ActiveAttack {
  const config = enemy.config.attacks.find((a) => a.id === attackId)!;
  const dir = normalize(sub(world.player.pos, enemy.pos));
  enemy.enter('attack');
  enemy.facing = angleOf(dir);
  enemy.attack = startAttack(config, enemy.pos, dir);
  enemy.attack.time = config.windup - left;
  return enemy.attack;
}
