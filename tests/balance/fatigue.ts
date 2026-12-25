/**
 * Onde é que o jogo cansa: `npm run fatigue [jogador] [semente] [--cada=3] [--guardioes] [--habilidades] [--so=i-2,iv-1]`.
 * Joga sítios da história com um Lucius a par e mede o que não se vê na duração: quanto se anda sem nada acontecer,
 * quanto disso é voltar por onde já se passou, quantas lutas seguidas são iguais, e quanto tempo levam a cair os inimigos.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { handAt, type Place, story, visit } from '../../src/campaign/atlas.ts';
import { configFor } from '../../src/config/index.ts';
import { distance, type Vec2 } from '../../src/core/math.ts';
import { STEP } from '../../src/core/loop.ts';
import { createRandom } from '../../src/core/random.ts';
import type { Enemy } from '../../src/entities/enemy.ts';
import { FAMILIES } from '../../src/hero/items.ts';
import { World } from '../../src/world/world.ts';
import { createBot, patient, SKILLS } from './bots.ts';
import { atLevel } from './heroes.ts';

/** Uma luta é o que há à volta de Lucius; acaba quando fica tudo em paz por este tempo. */
const NEAR = 15;
const PEACE = 2.5;
/** Um sítio já é conhecido quando se passou por ele há mais do que isto, em segundos. */
const STALE = 12;
const CELL = 6;
const LIMIT = 1500;

export interface Tale {
  id: string; seconds: number; fight: number; quiet: number; longestQuiet: number; quietAt: string; again: number;
  fights: number; longestFight: number; same: number; kinds: number; deaths: number; kill: number; finds: number; boss: number; foes: number;
}

function tell(place: Place, skill: string, seed: number): Tale {
  const random = createRandom(seed * 977 + story.indexOf(place) * 31);
  const cls = (['chronomancer', 'keeper', 'weaver'] as const)[seed % 3]!;
  const hero = atLevel(place.level, cls, random, FAMILIES[seed % FAMILIES.length]!);
  const at = story.indexOf(place);
  const { zone } = visit(place, 0, 0, hero.level, at);
  const tale: Tale = { id: place.id, seconds: 0, fight: 0, quiet: 0, longestQuiet: 0, quietAt: '', again: 0, fights: 0, longestFight: 0, same: 0, kinds: 0, deaths: 0, kill: 0, finds: 0, boss: 0, foes: 0 };
  const kills: number[] = [];
  const mixes: string[] = [];
  const all = new Set<string>();
  const visited = new Map<string, number>();
  let trail: World['trail'] = null;
  for (;;) {
    const world: World = new World({ ...configFor(zone, hero), hand: handAt(at) }, 0, trail);
    const bot = patient(createBot({ ...SKILLS[skill]!, ...(process.argv.includes('--habilidades') ? { casts: true } : {}), explores: !process.argv.includes('--a-direito') }, random));
    const met = new Map<Enemy, number>();
    /** O que mexe com quem joga, para lá de uma luta. */
    let last = 0;
    const stir = () => {
      last = tale.seconds;
      tale.finds++;
    };
    for (const event of ['chestOpened', 'gathered', 'memoryFound', 'birdFound', 'keepsakeFound', 'boonTaken', 'exitFound', 'clueRead', 'dropTaken', 'caveEntered'] as const) world.events.on(event as never, stir);
    world.events.on('enemyHurt', ({ enemy }) => met.has(enemy) || met.set(enemy, tale.seconds));
    world.events.on('caveEntered', () => (world.chart.state.hollow = true));
    world.events.on('enemyDied', ({ enemy }) => {
      const took = tale.seconds - (met.get(enemy) ?? tale.seconds);
      if (enemy.config.boss) tale.boss = took;
      else kills.push(took);
      tale.foes++;
    });
    let [since, calm, mix] = [0, PEACE, new Set<string>()];
    for (; tale.seconds < LIMIT && world.phase === 'playing'; tale.seconds += STEP) {
      world.step(STEP, bot(world, STEP));
      const me: Vec2 = world.player.pos;
      const close = world.enemies.filter((e) => e.alive && e.engaged && distance(e.pos, me) < NEAR);
      if (close.length) {
        if (calm >= PEACE) [since, mix] = [tale.seconds, new Set()];
        calm = 0;
        for (const { config: { name: id } } of close) {
          mix.add(id);
          all.add(id);
        }
        tale.fight += STEP;
        last = tale.seconds;
      } else {
        const before = calm;
        calm += STEP;
        if (before < PEACE && calm >= PEACE && mix.size) {
          tale.fights++;
          tale.longestFight = Math.max(tale.longestFight, tale.seconds - since - PEACE);
          const name = [...mix].sort().join('+');
          if (mixes.at(-1) === name) tale.same++;
          mixes.push(name);
        }
        const key = `${Math.round(me.x / CELL)},${Math.round(me.z / CELL)}`;
        const seen = visited.get(key);
        if (seen !== undefined && tale.seconds - seen > STALE) tale.again += STEP;
        else visited.set(key, seen ?? tale.seconds);
        if (tale.seconds - last > 4) tale.quiet += STEP;
        if (tale.seconds - last > tale.longestQuiet) {
          tale.longestQuiet = tale.seconds - last;
          tale.quietAt = `${Math.round(me.x)},${Math.round(me.z)}`;
        }
      }
    }
    if (world.phase === 'won' || tale.seconds >= LIMIT || ++tale.deaths > 6) break;
    trail = world.trail;
    tale.seconds += 4;
  }
  kills.sort((a, b) => a - b);
  tale.kill = kills[Math.floor(kills.length / 2)] ?? 0;
  tale.kinds = all.size;
  return tale;
}

if (isMainThread) {
  const [skill = 'competente', seed = '1'] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  const every = Number(process.argv.find((arg) => arg.startsWith('--cada='))?.split('=')[1] ?? 3);
  const named = process.argv.find((arg) => arg.startsWith('--so='))?.split('=')[1]!.split(',');
  const some = named ?? story.filter((place, i) => place.kind === 'story' && (place.boss || (i % every === 0 && !process.argv.includes('--guardioes')))).map(({ id }) => id);
  const tales = (await Promise.all([0, 1, 2].map((k) => new Promise<Tale[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { ids: some.filter((_, i) => i % 3 === k), skill, seed: Number(seed) }, argv: process.argv.slice(2) });
    worker.once('message', resolve);
    worker.once('error', reject);
  })))).flat().sort((a, b) => some.indexOf(a.id) - some.indexOf(b.id));
  const n = (x: number, wide = 6, digits = 0) => x.toFixed(digits).padStart(wide);
  console.log('sítio          min  luta%  parado%  pior(s)  repisado%  lutas  iguais  maior(s)  tipos  inimigos  cai em(s)  achados  mortes  guardião(s)');
  for (const t of tales) {
    console.log(t.id.padEnd(12), n(t.seconds / 60, 5, 1), n((100 * t.fight) / t.seconds), n((100 * t.quiet) / t.seconds, 8), n(t.longestQuiet, 8), n((100 * t.again) / t.seconds, 10), n(t.fights), n(t.same, 7), n(t.longestFight, 9), n(t.kinds), n(t.foes, 9), n(t.kill, 10, 1), n(t.finds, 8), n(t.deaths, 7), t.boss ? n(t.boss, 12) : '', t.longestQuiet > 25 ? `  ${t.quietAt}` : '');
  }
  const mean = (pick: (t: Tale) => number, of = tales.filter((t) => !t.boss)) => of.reduce((sum, t) => sum + pick(t), 0) / of.length;
  console.log(`\nmédia: ${n(mean((t) => t.seconds / 60), 0, 1)} min · a lutar ${n(mean((t) => (100 * t.fight) / t.seconds), 0)}% · sem nada ${n(mean((t) => (100 * t.quiet) / t.seconds), 0)}% · repisado ${n(mean((t) => (100 * t.again) / t.seconds), 0)}% · pior espera ${n(mean((t) => t.longestQuiet), 0)} s · ${n(mean((t) => t.fights), 0, 1)} lutas, ${n(mean((t) => t.same), 0, 1)} iguais à anterior · um inimigo cai em ${n(mean((t) => t.kill), 0, 1)} s`);
} else {
  const { ids, skill, seed } = workerData as { ids: string[]; skill: string; seed: number };
  parentPort!.postMessage(ids.map((id) => tell(story.find((place) => place.id === id)!, skill, seed)));
}
