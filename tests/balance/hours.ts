/**
 * As noites por acabar, jogadas por quem já chegou ao fim: `node tests/balance/hours.ts [jeito] [fundo=1,5,10,20] [sementes=3] [género=clock,stand] [anos=0]`.
 * Diz quanto demora cada género a cada profundidade, quantas vezes se cai, e se alguém lá fica preso.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { floorsOf, type Hour, hourFrom, type HourMode, hourRules, hourZone, lentAt, MODES, parOf } from '../../src/campaign/hours.ts';
import { configFor, TRIALS } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { createRandom } from '../../src/core/random.ts';
import { equip, type Hero, stow } from '../../src/hero/hero.ts';
import { makeItem, SLOTS } from '../../src/hero/items.ts';
import { ALL_VIRTUES, live } from '../../src/hero/years.ts';
import { World } from '../../src/world/world.ts';
import { createBot, patient, SKILLS } from './bots.ts';
import { atLevel } from './heroes.ts';

/** Tempo de voltar a uma sala, em segundos, e quando se dá alguém por preso. */
const RETRY = 6;
const LIMIT = 900;
const STUCK = 12;
interface Night { mode: HourMode; depth: number; look: string; seconds: number; falls: number; hurt: number; early: boolean; stuck: boolean; with: string }

/** Quem lá vai: de nível 40, com peças raras ao princípio e épicas mais fundo. */
function veteran(depth: number, seed: number, years: number): Hero {
  const random = createRandom(seed * 977 + 5);
  const hero = atLevel(40, (['chronomancer', 'keeper', 'weaver'] as const)[seed % 3]!, random, 'hour' as never);
  for (const slot of SLOTS) {
    const item = { ...makeItem({ id: hero.nextId++, slot, tier: 8, rarity: depth < 4 ? 2 : 3, ...(slot === 'weapon' ? {} : { kind: hero.worn[slot]?.kind ?? 'hour' }) } as never, random), plus: depth < 4 ? 1 : 3 };
    stow(hero, item);
    equip(hero, item.id);
  }
  hero.years.lived = years;
  for (let i = 0; i < years; i++) live(hero.years, ALL_VIRTUES[i % ALL_VIRTUES.length]!, 1);
  return hero;
}

function spend(hour: Hour, seed: number, skill: string, trial: (typeof TRIALS)[keyof typeof TRIALS], years: number): Night {
  const random = createRandom(seed * 31 + hour.depth);
  const hero = veteran(hour.depth, seed, years);
  const night: Night = { mode: hour.mode, depth: hour.depth, look: hour.look, seconds: 0, falls: 0, hurt: 0, early: false, stuck: false, with: [...hour.modifiers, hour.boss ?? ''].join(' ') };
  const { rules } = hourRules(hour);
  for (let floor = 0; floor < floorsOf(hour); floor++) {
    if (floor) hero.borrowed.push(lentAt(hour, floor - 1, hero.borrowed)[0]!.id);
    const config = { ...configFor(hourZone(hour, floor), hero), rules: { ...rules, gifts: (rules.gifts ?? 0) + trial.gifts } };
    let world = new World(config);
    let spent = 0;
    for (;;) {
      world.trial = trial;
      const bot = patient(createBot({ ...SKILLS[skill]!, explores: true }, random));
      for (; spent < LIMIT && world.phase === 'playing'; spent += STEP) world.step(STEP, bot(world, STEP));
      night.hurt += world.stats.damageTaken / world.player.config.maxHealth;
      if (world.phase === 'won') break;
      night.falls++;
      spent += RETRY;
      if (night.falls >= STUCK || spent >= LIMIT) return { ...night, seconds: night.seconds + spent, stuck: true };
      world = new World(config, 0, world.trail);
    }
    night.seconds += spent;
  }
  return { ...night, early: night.seconds <= (parOf(hour) ?? -1) };
}

const { argv } = process;
const option = (name: string): string | undefined => argv.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
if (isMainThread) {
  const skill = argv.slice(2).find((arg) => !arg.includes('=')) ?? 'competente';
  const depths = (option('fundo') ?? '1,5,10,20').split(',').map(Number);
  const seeds = Number(option('sementes') ?? 3);
  const modes = (option('género')?.split(',') ?? Object.keys(MODES)) as HourMode[];
  const jobs = depths.flatMap((depth) => modes.flatMap((mode, m) => Array.from({ length: seeds }, (_, s) => ({ depth, mode, seed: 1 + s * 7 + m }))));
  const nights = (await Promise.all([0, 1, 2].map((thread) => new Promise<Night[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { jobs: jobs.filter((_, i) => i % 3 === thread), skill, trial: option('dificuldade') ?? 'steady', years: Number(option('anos') ?? 0) } });
    worker.once('message', resolve);
    worker.once('error', reject);
  })))).flat();
  const mean = (list: Night[], pick: (night: Night) => number) => list.reduce((sum, night) => sum + pick(night), 0) / list.length;
  console.table(depths.flatMap((depth) => modes.map((mode) => {
    const list = nights.filter((night) => night.depth === depth && night.mode === mode);
    return { fundo: depth, género: mode, minutos: +(mean(list, (n) => n.seconds) / 60).toFixed(1), quedas: +mean(list, (n) => n.falls).toFixed(1), 'vidas perdidas': +mean(list, (n) => n.hurt).toFixed(1), 'a tempo': list.filter((n) => n.early).length, presos: list.filter((n) => n.stuck).map((n) => `${n.look}: ${n.with}`).join(' | ') };
  })));
  if (argv.includes('tudo=1')) console.table(nights.map((n) => ({ ...n, seconds: Math.round(n.seconds), hurt: +n.hurt.toFixed(1) })));
} else {
  const { jobs, skill, trial, years } = workerData as { jobs: { depth: number; mode: HourMode; seed: number }[]; skill: string; trial: keyof typeof TRIALS; years: number };
  parentPort!.postMessage(jobs.map(({ depth, mode, seed }) => spend(hourFrom(seed * 4001 + depth * 17, depth, { mode }), seed, skill, TRIALS[trial], years)));
}
