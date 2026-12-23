import type { GameConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { createRandom } from '../../src/core/random.ts';
import { type RunStats, World, type WorldPhase } from '../../src/world/world.ts';
import { createBot, type Skill } from './bots.ts';

export interface RunResult extends RunStats {
  phase: WorldPhase;
  kills: number;
  dodges: number;
  perfect: number;
  rewinds: number;
  denied: number;
  stuns: number;
  casts: number;
}

export function simulateRun(config: GameConfig, skill: Skill, seed: number, recalled = 0, timeLimit = 300): RunResult {
  const world = new World(config, recalled);
  const bot = createBot(skill, createRandom(seed));
  const count = { casts: 0, dodges: 0, perfect: 0, rewinds: 0, denied: 0, stuns: 0 };
  world.events.on('skillUsed', () => count.casts++);
  world.events.on('playerDodged', () => count.dodges++);
  world.events.on('perfectDodge', () => count.perfect++);
  world.events.on('playerRewound', () => count.rewinds++);
  world.events.on('manaDenied', () => count.denied++);
  world.events.on('enemyStunned', () => count.stuns++);
  for (let t = 0; t < timeLimit && world.phase === 'playing'; t += STEP) world.step(STEP, bot(world, STEP));
  return { ...world.stats, ...count, phase: world.phase, kills: world.enemyTotal - world.enemiesLeft };
}
