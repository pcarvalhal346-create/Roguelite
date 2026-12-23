import { type GameConfig, gameConfig, type SpawnConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { type Vec2, vec } from '../../src/core/math.ts';
import type { PlayerIntent } from '../../src/entities/player.ts';
import { World } from '../../src/world/world.ts';

export const intent = (partial: Partial<PlayerIntent> = {}): PlayerIntent => ({
  moveTo: null,
  steering: false,
  heading: null,
  dodgeDir: null,
  rewind: false,
  attack: false,
  dodge: false,
  aim: vec(0, -10),
  ...partial,
});

/** Avança `seconds`; os toques (esquiva, clique de movimento) só contam no primeiro passo. */
export function run(world: World, seconds: number, first: PlayerIntent = intent()): void {
  const held = { ...first, moveTo: null, dodge: false };
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP, i === 0 ? first : held);
}

interface ArenaOptions {
  enemies?: { at: Vec2; group?: number }[];
  pillars?: { at: Vec2; radius?: number }[];
  start?: Vec2;
}

/** Uma arena redonda e vazia com os números reais do jogo. */
export function arena({ enemies = [], pillars = [], start = vec() }: ArenaOptions = {}): World {
  const config: GameConfig = {
    ...gameConfig,
    zone: {
      ...gameConfig.zone,
      playerStart: start,
      exit: { x: 18, z: 0, radius: 1 },
      ground: [{ a: vec(), b: vec(), radius: 20 }],
      obstacles: pillars.map((p) => ({ model: 'pillar', a: p.at, radius: p.radius ?? 0.8, height: 2 })),
      enemies: enemies.map((e): SpawnConfig => ({ type: 'warrior', group: e.group ?? 1, at: e.at, patrol: [] })),
    },
  };
  return new World(config);
}
