/**
 * Qual é o Lucius mais partido do jogo? `node tests/balance/builds.ts [minutos=5] [fundo=20] [ficheiro=…] [desde=…]`
 * Cria centenas de Lucius de nível 40 com tudo o que há no jogo, manda-os às noites mais fundas, e cruza os melhores entre si.
 * O que conta é acabar depressa: cair custa tempo. `desde`: um JSON com `[{ build }]`, para partir de Lucius já conhecidos.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { floorsOf, hourFrom, type HourMode, hourRules, hourZone } from '../../src/campaign/hours.ts';
import { configFor, type SkillId, TRIALS } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { createRandom } from '../../src/core/random.ts';
import { ART_IDS, ARTS } from '../../src/hero/arts.ts';
import { canTake, gainXp, type Hero, newHero, take, xpToNext } from '../../src/hero/hero.ts';
import { type Affix, FAMILIES, type Family, type Item, legendsFor, SLOTS } from '../../src/hero/items.ts';
import type { Perk } from '../../src/hero/stats.ts';
import { NODES, nodeOf, priceOf } from '../../src/hero/weave.ts';
import items from '../../src/data/items.json' with { type: 'json' };
import oaths from '../../src/data/promises.json' with { type: 'json' };
import { World } from '../../src/world/world.ts';
import { createBot, patient, SKILLS } from './bots.ts';

export interface Build {
  legends: Perk[];
  families: Family[];
  affixes: Affix['stat'][][];
  /** Por que ordem quer os nós da grelha. */
  weave: string[];
  arts: SkillId[];
  forms: (string | null)[];
  style: 'longe' | 'perto';
  bursts: boolean;
}

const POINTS = 47;
type Random = () => number;
const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;
const some = <T>(list: readonly T[], count: number, random: Random): T[] => {
  const left = [...list];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0]!);
};
const pool = (slot: (typeof SLOTS)[number]) => (items.affixes as Record<string, Affix['stat'][]>)[slot]!.filter((stat) => stat !== 'luck' && stat !== 'yield');
const BIG = NODES.filter(({ kind }) => kind !== 'minor').map(({ id }) => id);

/** O caminho mais barato até este nó, a partir do que já se tem. */
function path(taken: ReadonlySet<string>, to: string): string[] {
  const from = new Map<string, string | null>();
  const queue = NODES.filter((node) => !taken.has(node.id) && (node.ring === 1 || near(node.id).some((id) => taken.has(id)))).map(({ id }) => id);
  for (const id of queue) from.set(id, null);
  for (const id of queue) {
    if (id === to) break;
    for (const next of near(id)) if (!from.has(next) && !taken.has(next)) (from.set(next, id), queue.push(next));
  }
  const way: string[] = [];
  for (let at: string | null | undefined = from.has(to) ? to : null; at; at = from.get(at)) way.unshift(at);
  return way;
}
const NEAR = new Map(NODES.map((node) => [node.id, NODES.filter((other) => (other.hour === node.hour && Math.abs(other.ring - node.ring) === 1) || (other.ring === node.ring && [2, 4, 5].includes(node.ring) && [1, 11].includes((other.hour - node.hour + 12) % 12))).map(({ id }) => id)]));
const near = (id: string): string[] => NEAR.get(id)!;

export function dress(build: Build): Hero {
  const hero = newHero();
  while (hero.level < 40) gainXp(hero, xpToNext(hero.level) - hero.xp);
  hero.years.lived = 0;
  hero.gifts = POINTS - 39;
  hero.tier = 8;
  hero.heirlooms = Object.keys(oaths).filter((who) => 'heirloom' in (oaths as Record<string, object>)[who]!);
  SLOTS.forEach((slot, i) => {
    const legend = legendsFor(slot).find(({ perk }) => perk === build.legends[i])!;
    hero.worn[slot] = {
      id: hero.nextId++, slot, kind: slot === 'weapon' ? legend.form! : build.families[i]!, tier: 8, rarity: 4, plus: 5, legend: legend.perk,
      affixes: build.affixes[i]!.map((stat) => ({ stat, roll: 0.75 })),
    } as Item;
  });
  for (const wanted of [...build.weave, ...NODES.map(({ id }) => id)]) {
    const way = path(new Set(hero.weave), wanted);
    const spent = hero.weave.reduce((sum, id) => sum + priceOf(nodeOf(id)!), 0);
    if (way.length && way.reduce((sum, id) => sum + priceOf(nodeOf(id)!), spent) <= POINTS) for (const id of way) if (canTake(hero, id)) take(hero, id);
  }
  hero.arts = { known: [...ART_IDS, ...ART_IDS.flatMap((id) => Object.keys(ARTS[id].forms).map((form) => `${id}.${form}`))], lessons: 60, slots: [...build.arts], forms: Object.fromEntries(build.arts.flatMap((id, i) => (build.forms[i] ? [[id, build.forms[i]]] : []))) };
  return hero;
}

const formFor = (id: SkillId, random: Random) => pick([null, ...Object.keys(ARTS[id].forms)], random);
export function invent(random: Random): Build {
  const arts = some(ART_IDS, 3, random);
  const family = pick(FAMILIES, random);
  return {
    legends: SLOTS.map((slot) => pick(legendsFor(slot), random).perk),
    families: SLOTS.map(() => (random() < 0.7 ? family : pick(FAMILIES, random))),
    affixes: SLOTS.map((slot) => some(pool(slot), 3, random)),
    weave: some(BIG, 9, random), arts, forms: arts.map((id) => formFor(id, random)),
    style: random() < 0.4 ? 'perto' : 'longe', bursts: random() < 0.5,
  };
}

function change(old: Build, random: Random): Build {
  const build = structuredClone(old);
  for (let again = 1 + Math.floor(random() * 2); again > 0; again--) {
    const i = Math.floor(random() * SLOTS.length);
    const kind = Math.floor(random() * 8);
    if (kind === 0) build.legends[i] = pick(legendsFor(SLOTS[i]!), random).perk;
    else if (kind === 1) build.families[i] = pick(FAMILIES, random);
    else if (kind === 2) build.affixes[i] = some(pool(SLOTS[i]!), 3, random);
    else if (kind === 3 || kind === 4) build.weave = [...new Set([...some(BIG, 1 + Math.floor(random() * 2), random), ...build.weave])].slice(0, 12);
    else if (kind === 5) {
      const slot = Math.floor(random() * 3);
      const id = pick(ART_IDS.filter((art) => !build.arts.includes(art)), random);
      build.arts[slot] = id;
      build.forms[slot] = formFor(id, random);
    } else if (kind === 6) {
      const slot = Math.floor(random() * 3);
      build.forms[slot] = formFor(build.arts[slot]!, random);
    } else if (random() < 0.5) build.style = build.style === 'perto' ? 'longe' : 'perto';
    else build.bursts = !build.bursts;
  }
  return build;
}

function cross(a: Build, b: Build, random: Random): Build {
  const mix = <T>(x: readonly T[], y: readonly T[]) => x.map((one, i) => (random() < 0.5 ? one : y[i]!));
  const arts = random() < 0.5 ? a : b;
  return structuredClone({ legends: mix(a.legends, b.legends), families: random() < 0.5 ? a.families : b.families, affixes: mix(a.affixes, b.affixes), weave: random() < 0.5 ? a.weave : b.weave, arts: arts.arts, forms: arts.forms, style: arts.style, bursts: arts.bursts });
}

export interface Result { seconds: number; falls: number; hurt: number; boss: number }
export interface Trial { mode: HourMode; seed: number; depth: number; boss?: string; limit: number; skill: string; difficulty: keyof typeof TRIALS }

export function fight(build: Build, { mode, seed, depth, limit, skill, difficulty }: Trial): Result {
  const random = createRandom(seed * 31 + depth);
  const hero = dress(build);
  const hour = hourFrom(seed * 4001 + depth * 17, depth, { mode });
  const { rules } = hourRules(hour);
  const trial = TRIALS[difficulty];
  const result: Result = { seconds: 0, falls: 0, hurt: 0, boss: 0 };
  const plays = { ...SKILLS[skill]!, kites: build.style === 'longe', brawls: build.style === 'perto', bursts: build.bursts };
  const config = { ...configFor(hourZone(hour, floorsOf(hour) - 1), hero), rules: { ...rules, gifts: (rules.gifts ?? 0) + trial.gifts } };
  let world = new World(config);
  while (result.seconds < limit) {
    world.trial = trial;
    const bot = patient(createBot(plays, random));
    for (; result.seconds < limit && world.phase === 'playing'; result.seconds += STEP) {
      world.step(STEP, bot(world, STEP));
      if (world.boss?.engaged && world.boss.alive) result.boss += STEP;
    }
    result.hurt += world.stats.damageTaken / world.player.config.maxHealth;
    if (world.phase === 'won') return result;
    if (world.phase === 'playing') break;
    result.falls++;
    result.seconds += 12;
    world = new World(config, 0, world.trail);
  }
  return { ...result, seconds: limit };
}

const nights = (depth: number, seeds: readonly number[], limit = 240, difficulty: keyof typeof TRIALS = 'steady', skill = 'experiente'): Trial[] =>
  seeds.flatMap((seed) => (['clock', 'stand'] as const).map((mode) => ({ mode, seed, depth, limit, skill, difficulty })));
/** Média geométrica do tempo, e um pouco pelo que se perdeu: entre dois iguais, ganha quem nem se magoa. */
export const scoreOf = (results: readonly Result[]): number => Math.exp(results.reduce((sum, { seconds, falls, hurt }) => sum + Math.log(seconds + 10 * falls + 4 * Math.min(5, hurt)), 0) / results.length);
export const tell = ({ legends, families, arts, forms, weave, affixes, style, bursts }: Build): string =>
  `${arts.map((id, i) => id + (forms[i] ? `.${forms[i]}` : '')).join(' + ')} | ${legends.join(' ')} | ${families.slice(1).map((family) => family.slice(0, 3)).join(' ')} | ${style}${bursts ? ' rebenta' : ''} | ${dress({ legends, families, arts, forms, weave, affixes, style, bursts }).weave.filter((id) => nodeOf(id)!.kind !== 'minor').map((id) => nodeOf(id)!.name).join(', ')} | ${affixes.map((a) => a.join('/')).join(' ')}`;

if (import.meta.main && isMainThread) {
  const option = (name: string) => process.argv.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
  const minutes = Number(option('minutos') ?? 5);
  const depth = Number(option('fundo') ?? 20);
  const file = option('ficheiro');
  const random = createRandom(Number(option('semente') ?? 1));
  const trials = nights(depth, [1, 2], 240, (option('dificuldade') ?? 'steady') as keyof typeof TRIALS);
  const best: { build: Build; score: number; results: Result[] }[] = [];
  const until = Date.now() + minutes * 60000;
  const known = option('desde') ? (JSON.parse(readFileSync(option('desde')!, 'utf8')) as { build: Build }[]).map(({ build }) => build) : [];
  let made = 0;
  if (file) writeFileSync(file, '');
  const next = (): Build => {
    made++;
    if (known.length) return known.shift()!;
    if (best.length < 10 || made <= (option('desde') ? 0 : 90) || random() < 0.12) return invent(random);
    const parent = () => best[Math.floor(random() ** 1.7 * Math.min(24, best.length))]!.build;
    return change(random() < 0.35 ? cross(parent(), parent(), random) : parent(), random);
  };
  await Promise.all(Array.from({ length: Number(option('filas') ?? 3) }, () => new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { trials } });
    worker.on('error', reject);
    worker.on('message', (done: { build: Build; results: Result[] } | null) => {
      if (done) {
        const score = scoreOf(done.results);
        best.push({ ...done, score });
        best.sort((a, b) => a.score - b.score);
        if (file) appendFileSync(file, `${JSON.stringify({ score, ...done })}\n`);
      }
      if (Date.now() < until) worker.postMessage(next());
      else worker.terminate().then(() => resolve(), reject);
    });
  })));
  console.log(`${made} Lucius experimentados. Metade fica abaixo de ${best[Math.floor(best.length / 2)]!.score.toFixed(0)} s.`);
  for (const { build, score, results } of best.slice(0, 12)) console.log(`${score.toFixed(1)}  ${results.map((r) => `${r.seconds.toFixed(0)}s/${r.falls}q/${r.hurt.toFixed(1)}`).join(' ')}  ${tell(build)}`);
} else if (workerData?.trials) {
  const { trials } = workerData as { trials: Trial[] };
  parentPort!.on('message', (build: Build) => parentPort!.postMessage({ build, results: trials.map((trial) => fight(build, trial)) }));
  parentPort!.postMessage(null);
}
