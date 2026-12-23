/** Joga a zona muitas vezes com jogadores simulados e resume o equilíbrio: `npm run balance [partidas]`. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { gameConfig } from '../../src/config/index.ts';
import { SKILLS } from './bots.ts';
import { type RunResult, simulateRun } from './simulate.ts';

function playAll(name: string, count: number): RunResult[] {
  return Array.from({ length: count }, (_, seed) => simulateRun(gameConfig, SKILLS[name]!, seed + 1));
}

function summarize(runs: RunResult[]): Record<string, string> {
  const mean = (pick: (r: RunResult) => number) => runs.reduce((sum, r) => sum + pick(r), 0) / runs.length;
  return {
    vitórias: `${Math.round(mean((r) => (r.phase === 'won' ? 1 : 0)) * 100)}%`,
    'sem fim': String(runs.filter((r) => r.phase === 'playing').length),
    derrotados: mean((r) => r.kills).toFixed(1),
    'tempo (s)': mean((r) => r.time).toFixed(0),
    'dano sofrido': mean((r) => r.damageTaken).toFixed(0),
    pontaria: `${Math.round(mean((r) => (r.shots ? r.hits / r.shots : 0)) * 100)}%`,
    esquivas: mean((r) => r.dodges).toFixed(1),
    perfeitas: mean((r) => r.perfect).toFixed(1),
    rewinds: mean((r) => r.rewinds).toFixed(1),
    evitados: mean((r) => r.evaded).toFixed(1),
    'sem mana': mean((r) => r.denied).toFixed(1),
    'contra pilar': mean((r) => r.stuns).toFixed(1),
  };
}

if (isMainThread) {
  const count = Number(process.argv[2] ?? 60);
  const names = Object.keys(SKILLS);
  const results = await Promise.all(
    names.map(
      (name) =>
        new Promise<RunResult[]>((resolve, reject) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: { name, count } });
          worker.once('message', resolve);
          worker.once('error', reject);
        }),
    ),
  );
  console.table(Object.fromEntries(names.map((name, i) => [name, summarize(results[i]!)])));
} else {
  const { name, count } = workerData as { name: string; count: number };
  parentPort!.postMessage(playAll(name, count));
}
