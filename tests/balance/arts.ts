/**
 * A mesma luta com cada habilidade da segunda árvore, sozinha: `node tests/balance/arts.ts [nível] [sementes] [só=hands]`.
 * Dois grupos e um inimigo grande, na dificuldade mais dura. Diz quanto cada uma encurta a luta e quanto dano poupa, em relação a não levar nenhuma.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { configFor, type SkillId, TRIALS, type ZoneConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { fromAngle, scale, vec } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { ART_IDS, ARTS, newArts, RECALLED } from '../../src/hero/arts.ts';
import type { Hero } from '../../src/hero/hero.ts';
import { World } from '../../src/world/world.ts';
import { createBot, SKILLS } from './bots.ts';
import { atLevel } from './heroes.ts';

const LIMIT = 150;
type Row = { what: string; seconds: number; hurt: number; lost: number };

const arena = (level: number, seed: number): ZoneConfig => ({
  id: 'arena', chapter: '', name: '', objective: '', look: 'court', skills: [...RECALLED], memories: [], story: {}, seed, maxAttackers: 2, level,
  playerStart: vec(0, 10), exit: { x: 300, z: 300, radius: 1 }, road: [vec(0, 10), vec(0, -10)], ground: [{ a: vec(), b: vec(), radius: 16 }], obstacles: [], chests: [], gather: [],
  enemies: [
    ...[1, 2].flatMap((group) => [0, 1, 2, 3, 4, 5].map((i) => ({ type: i < 4 ? 'warrior' : 'archer', group, at: scale(fromAngle((i / 6) * Math.PI * 2 + seed + group), group * 5), patrol: [] }))),
    { type: 'warrior', group: 3, at: vec(1, -10), patrol: [], elite: true },
  ],
  scenery: { groves: [], lamps: [], ruins: [], clock: { x: 0, y: 0, z: -60, radius: 3 }, dial: { x: 0, z: 0, radius: 3 } },
} as unknown as ZoneConfig);

function fight(what: string, level: number, seeds: number): Row {
  const [id, form] = what.split('.') as [SkillId | 'nada', string?];
  const total = { seconds: 0, hurt: 0, lost: 0 };
  for (let seed = 1; seed <= seeds; seed++) {
    const cls = (['chronomancer', 'keeper', 'weaver'] as const)[seed % 3]!;
    const hero: Hero = atLevel(level, cls, createRandom(seed * 91), 'hour' as never);
    hero.arts = { ...newArts(), slots: id === 'nada' ? [null, null, null] : [id, null, null], known: id === 'nada' ? [] : [id, ...(form ? [what] : [])], forms: form ? { [id]: form } : {} };
    const world = new World(configFor(arena(level, seed), hero));
    world.trial = TRIALS.merciless;
    const bot = createBot(SKILLS.competente!, createRandom(seed));
    let t = 0;
    for (; t < LIMIT && world.phase === 'playing' && world.enemiesLeft > 0; t += STEP) world.step(STEP, bot(world, STEP));
    total.seconds += t;
    total.hurt += world.stats.damageTaken / world.player.config.maxHealth;
    if (world.enemiesLeft > 0) total.lost++;
  }
  return { what, seconds: total.seconds / seeds, hurt: total.hurt / seeds, lost: total.lost / seeds };
}

if (isMainThread) {
  const [level = 15, seeds = 24] = process.argv.slice(2).filter((arg) => !arg.includes('=')).map(Number);
  const only = process.argv.find((arg) => arg.startsWith('só='))?.slice(4).split(',');
  const all = ['nada', ...ART_IDS.filter((id) => !only || only.includes(id)).flatMap((id) => [id, ...Object.keys(ARTS[id].forms).map((form) => `${id}.${form}`)])];
  const rows = (await Promise.all([0, 1, 2].map((thread) => new Promise<Row[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { all: all.filter((_, i) => i % 3 === thread), level, seeds } });
    worker.once('message', resolve);
    worker.once('error', reject);
  })))).flat();
  const none = rows.find(({ what }) => what === 'nada')!;
  console.table(Object.fromEntries(all.map((what) => {
    const { seconds, hurt, lost } = rows.find((row) => row.what === what)!;
    return [what, { segundos: seconds.toFixed(1), 'mais depressa': `${Math.round((1 - seconds / none.seconds) * 100)}%`, 'vidas perdidas': hurt.toFixed(2), 'menos dano': `${Math.round((1 - hurt / none.hurt) * 100)}%`, derrotas: `${Math.round(lost * 100)}%` }];
  })));
} else {
  const { all, level, seeds } = workerData as { all: string[]; level: number; seeds: number };
  parentPort!.postMessage(all.map((what) => fight(what, level, seeds)));
}
