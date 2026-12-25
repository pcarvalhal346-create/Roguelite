/**
 * A campanha inteira jogada por jogadores simulados, com níveis, saque, grelha e oficina: `npm run journey [jogador] [semente]`.
 * `--amostra=3` joga uma em cada três etapas parecidas e estima as outras; `--a-direito` não explora; `--dificuldade=merciless` muda a dificuldade; `--tudo` mostra cada sítio.
 * Mede quanto tempo dura a jogar, quantas vezes se morre, e se o nível de Lucius acompanha o da história.
 * `--a-volta` joga só o que está fora da estrada: os desvios e as promessas.
 * `--seguido` joga tudo de uma ponta à outra com o mesmo Lucius, como quem tem uma só gravação: demora mais, e mostra se ele se adianta à história.
 * Cada fio joga dois capítulos e começa-os com um Lucius a par; se acabar o capítulo a par, as contas batem certo.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { handAt, type Place, places, story, visit } from '../../src/campaign/atlas.ts';
import { configFor, type Difficulty, trialAfter, type ZoneConfig } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { createRandom } from '../../src/core/random.ts';
import { amount, type Hero } from '../../src/hero/hero.ts';
import { FAMILIES, MATERIALS } from '../../src/hero/items.ts';
import { Journey, type Spoils } from '../../src/hero/journey.ts';
import { type HeroClass } from '../../src/hero/weave.ts';
import { World } from '../../src/world/world.ts';
import { createBot, patient, SKILLS } from './bots.ts';
import { atLevel, manage } from './heroes.ts';

/** Segundos entre cair e voltar a mexer-se. */
const RETRY = 4;
/** Ao fim destas mortes seguidas, um jogador volta atrás para se fortalecer. */
const STUCK = 5;
const LIMIT = 1500;
const onward = process.argv.includes('--seguido');
const difficulty = (process.argv.find((arg) => arg.startsWith('--dificuldade='))?.split('=')[1] ?? 'steady') as Difficulty;
const trial = trialAfter(difficulty);

/** O que não é preciso para acabar a história, posto a par de onde ela já vai. */
const ASIDE = places.filter(({ kind }) => kind !== 'story' && kind !== 'dungeon' && kind !== 'haven' && kind !== 'field' && kind !== 'hour');
/** Por quantos fios se repartem. */
const ASIDES = 4;
const reachedBy = ({ chapter }: Place): number => story.findLastIndex((place) => place.chapter === chapter);

interface Stop { id: string; chapter: number; level: number; hero: number; seconds: number; deaths: number; detour: number; stuck: boolean; played: boolean; left: string; hurt: number }

function walk(chapters: number[], skill: string, seed: number, sample: number): Stop[] {
  const random = createRandom(seed * 977 + chapters[0]! * 31);
  const cls: HeroClass = (['chronomancer', 'keeper', 'weaver'] as const)[seed % 3]!;
  const family = FAMILIES[seed % FAMILIES.length]!;
  const stops: Stop[] = [];
  let hero!: Hero;
  /** Quantas vidas inteiras já lhe tiraram, ao todo. */
  let hurt = 0;
  const play = (place: Place, at: number, floor: number, times: number): { seconds: number; deaths: number; won: boolean } => {
    const { zone, legend } = visit(place, floor, times, hero.level, at);
    return clear(zone, at, legend, place.cave?.(times));
  };
  const clear = (zone: ZoneConfig, at: number, legend: Spoils['legend'], cave?: ZoneConfig): { seconds: number; deaths: number; won: boolean } => {
    let [seconds, deaths, recalled] = [0, 0, 0];
    /** Como o jogo a monta: a dificuldade também dá dons aos inimigos, e mais saque. */
    const enter = (recalled = 0, trail?: World['trail']): World => {
      const made = new World({ ...configFor(zone, hero), rules: { gifts: trial.gifts }, hand: handAt(at) }, recalled, trail);
      made.trial = trialAfter(difficulty, deaths);
      return made;
    };
    let world = enter();
    for (;;) {
      const bot = patient(createBot({ ...SKILLS[skill]!, explores: !process.argv.includes('--a-direito') }, random));
      world.events.on('memoryFound', () => recalled++);
      const journey = new Journey(hero, random, { luck: trial.luck, ...(legend ? { legend } : {}) });
      journey.onLevel = () => {
        manage(hero, cls, random, family);
        world.player.heal(Infinity);
      };
      journey.attach(world);
      let t = 0;
      let below = false;
      world.events.on('caveEntered', () => (below = true));
      for (; t < LIMIT && world.phase === 'playing'; t += STEP) {
        world.step(STEP, bot(world, STEP));
        if (!below) continue;
        // Desce, e volta a sair pelo mesmo sítio: o que está cá em cima espera.
        below = false;
        world.chart.state.hollow = true;
        const down = clear(cave!, at, undefined);
        seconds += down.seconds;
        deaths += down.deaths;
      }
      seconds += t;
      hurt += world.stats.damageTaken / world.player.config.maxHealth;
      if (world.phase === 'won') break;
      deaths++;
      seconds += RETRY;
      manage(hero, cls, random, family);
      if (deaths >= STUCK || t >= LIMIT) return { seconds, deaths, won: false };
      world = enter(recalled, world.trail);
    }
    manage(hero, cls, random, family);
    return { seconds, deaths, won: true };
  };
  for (const chapter of chapters) {
    if (chapter < 0) {
      // Fora da estrada: cada sítio com um Lucius a par da história.
      for (const place of ASIDE.filter((_, i) => i % ASIDES === -chapter - 1)) {
        hero = atLevel(place.level, cls, random, family);
        hero.tier = Math.max(1, place.chapter);
        const go = play(place, reachedBy(place), 0, 0);
        stops.push({ id: place.id, chapter: 0, level: place.level, hero: hero.level, seconds: go.seconds, deaths: go.deaths, detour: 0, stuck: !go.won, played: true, left: place.kind, hurt: 0 });
      }
      continue;
    }
    const from = story.findIndex((place) => place.chapter === chapter);
    hero = lastHero && (onward || chapter === 1) ? lastHero : atLevel(Math.max(1, story[from]!.level), cls, random, family);
    for (let at = from; at < story.length && story[at]!.chapter === chapter; at++) {
      const place = story[at]!;
      hero.tier = Math.max(hero.tier, place.chapter);
      const stop: Stop = { id: place.id, chapter, level: place.level, hero: hero.level, seconds: 0, deaths: 0, detour: 0, stuck: false, played: true, left: '', hurt: 0 };
      hurt = 0;
      // Por amostra: as etapas parecidas umas com as outras contam-se sem se jogarem, mas o que dão, dão.
      if (sample > 1 && place.kind === 'story' && !place.boss && at > 1 && (at - from) % sample !== 1) {
        const world = new World(configFor(visit(place, 0, 0, hero.level, at).zone, hero));
        const journey = new Journey(hero, random);
        journey.attach(world);
        for (const enemy of world.enemies) world.events.emit('enemyDied', { enemy });
        for (const chest of world.chests) world.events.emit('chestOpened', { chest });
        for (const node of world.nodes) world.events.emit('gathered', { node });
        world.events.emit('zoneCompleted', undefined);
        manage(hero, cls, random, family);
        stops.push({ ...stop, played: false });
        continue;
      }
      for (let floor = 0; floor < (place.kind === 'dungeon' ? place.floors : 1); floor++) {
        for (let tries = 0; ; tries++) {
          const go = play(place, at, floor, 0);
          stop.seconds += go.seconds;
          stop.deaths += go.deaths;
          if (go.won) break;
          if (tries >= 3) {
            stop.stuck = true;
            break;
          }
          // Volta a um sítio já vencido para se fortalecer.
          const before = Math.max(from, at - 1 - Math.floor(random() * 3));
          const back = play(story[before]!, before, 0, 1);
          stop.detour += back.seconds;
          stop.deaths += back.deaths;
        }
      }
      stop.hurt = +hurt.toFixed(1);
      stops.push(stop);
    }
    // O que sobrou do material deste capítulo, depois de vestido: é com isto que se reconstrói a cidade.
    stops.at(-1)!.left = [...MATERIALS, 'dust' as const].map((name) => amount(hero, name, hero.tier)).join(' ');
    lastHero = hero;
  }
  return stops;
}
let lastHero: Hero | undefined;

if (isMainThread) {
  const skill = process.argv[2] ?? 'competente';
  const seed = Number(process.argv[3] ?? 1);
  const detail = process.argv.includes('--tudo');
  const sample = Number(process.argv.find((arg) => arg.startsWith('--amostra='))?.split('=')[1] ?? 1);
  const around = process.argv.includes('--a-volta');
  const shares = around ? [[-1], [-2], [-3], [-4]] : onward ? [[0, 1, 2, 3, 4, 5, 6, 7, 8]] : [[0, 1, 8], [2, 7], [3, 6], [4, 5]];
  const all = (await Promise.all(shares.map((chapters) => new Promise<Stop[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { chapters, skill, seed, sample }, argv: process.argv.slice(2) });
    worker.once('message', resolve);
    worker.once('error', reject);
  })))).flat().sort((a, b) => story.findIndex(({ id }) => id === a.id) - story.findIndex(({ id }) => id === b.id));
  if (around) {
    for (const kind of [...new Set(all.map(({ left }) => left))]) {
      const some = all.filter(({ left }) => left === kind);
      const minutes = some.reduce((n, s) => n + s.seconds, 0) / 60;
      console.log(`${kind}: ${some.length} sítios, ${minutes.toFixed(0)} min, ${(minutes / some.length).toFixed(1)} cada, ${some.reduce((n, s) => n + s.deaths, 0)} mortes, presos: ${some.filter((s) => s.stuck).map((s) => s.id).join(' ') || 'nenhum'}`);
    }
    process.exit();
  }
  for (const skipped of all.filter(({ played }) => !played)) {
    const alike = all.filter((s) => s.played && s.chapter === skipped.chapter && /^[ivx]+-\d+$/.test(s.id));
    skipped.seconds = alike.reduce((n, s) => n + s.seconds, 0) / alike.length;
  }
  const rows = [...new Set(all.map(({ chapter }) => chapter))].map((chapter) => {
    const stops = all.filter((s) => s.chapter === chapter);
    const sum = (pick: (s: Stop) => number) => stops.reduce((n, s) => n + pick(s), 0);
    return [chapter, {
      paragens: stops.length, 'minutos': +(sum((s) => s.seconds) / 60).toFixed(1), 'por paragem': +(sum((s) => s.seconds) / 60 / stops.length).toFixed(1), 'a treinar': +(sum((s) => s.detour) / 60).toFixed(1),
      mortes: sum((s) => s.deaths), 'vidas perdidas': +sum((s) => s.hurt).toFixed(1), 'nível': `${stops[0]!.hero} → ${stops.at(-1)!.hero}`, pedido: `${stops[0]!.level} → ${stops.at(-1)!.level}`, presos: stops.filter((s) => s.stuck).map((s) => s.id).join(' '), 'metal fio vidro pó': stops.at(-1)!.left,
    }] as const;
  });
  console.table(Object.fromEntries(rows));
  if (detail) console.table(all.map((s) => ({ ...s, seconds: Math.round(s.seconds), detour: Math.round(s.detour) })));
  const hours = all.reduce((n, s) => n + s.seconds + s.detour, 0) / 3600;
  console.log(`${skill}: ${hours.toFixed(1)} h a jogar a história, ${all.reduce((n, s) => n + s.deaths, 0)} mortes`);
} else {
  const { chapters, skill, seed, sample } = workerData as { chapters: number[]; skill: string; seed: number; sample: number };
  parentPort!.postMessage(walk(chapters, skill, seed, sample));
}
