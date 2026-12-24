/**
 * A campanha inteira jogada por jogadores simulados, com níveis, saque, grelha e oficina: `npm run journey [jogador] [semente]`.
 * `--amostra=3` joga uma em cada três etapas parecidas e estima as outras; `--a-direito` não explora; `--tudo` mostra cada sítio.
 * Mede quanto tempo dura a jogar, quantas vezes se morre, e se o nível de Lucius acompanha o da história.
 * Cada fio joga dois capítulos e começa-os com um Lucius a par; se acabar o capítulo a par, as contas batem certo.
 */
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { handAt, story, visit } from '../../src/campaign/atlas.ts';
import { configFor } from '../../src/config/index.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import { amount, canTake, craft, equip, gainXp, type Hero, newHero, pointsLeft, salvage, stow, take, tierAt, upgrade, xpToNext } from '../../src/hero/hero.ts';
import { FAMILIES, FORMS, makeItem, MATERIALS, ratingOf, SLOTS } from '../../src/hero/items.ts';
import { Journey } from '../../src/hero/journey.ts';
import { type HeroClass, NODES } from '../../src/hero/weave.ts';
import type { PlayerIntent } from '../../src/entities/player.ts';
import { World } from '../../src/world/world.ts';
import { type Bot, createBot, SKILLS } from './bots.ts';

/** Segundos entre cair e voltar a mexer-se. */
const RETRY = 4;
/** Ao fim destas mortes seguidas, um jogador volta atrás para se fortalecer. */
const STUCK = 5;
const LIMIT = 1500;

interface Stop { id: string; chapter: number; level: number; hero: number; seconds: number; deaths: number; detour: number; stuck: boolean; played: boolean; left: string }

/** Gasta o que houver: veste o melhor, desfaz o resto, melhora e fabrica o que ficou para trás. */
function manage(hero: Hero, cls: HeroClass, random: () => number): void {
  for (const item of [...hero.bag]) {
    const worn = hero.worn[item.slot];
    // Muda-se de arma quando o ganho se nota.
    if (!worn || ratingOf(item) > ratingOf(worn) * (item.slot === 'weapon' ? 1.05 : 1)) equip(hero, item.id);
  }
  for (const item of [...hero.bag]) salvage(hero, item.id);
  for (const slot of SLOTS) {
    const worn = hero.worn[slot];
    if (worn && worn.tier >= hero.tier) continue;
    const made = craft(hero, { slot, tier: hero.tier, kind: worn?.kind ?? (slot === 'weapon' ? FORMS[0]! : FAMILIES[seed % FAMILIES.length]!) }, 0, random);
    if (made && (!worn || ratingOf(made) > ratingOf(worn))) equip(hero, made.id);
  }
  for (const slot of ['weapon', 'coat', 'hood', 'boots'] as const) while (hero.worn[slot] && hero.worn[slot].tier === hero.tier && upgrade(hero, hero.worn[slot].id));
  while (pointsLeft(hero) > 0) {
    const open = NODES.filter(({ id }) => !hero.weave.includes(id) && canTake(hero, id)).sort((a, b) => Number(b.cls === cls) - Number(a.cls === cls) || random() - 0.5);
    if (!open[0] || !take(hero, open[0].id)) break;
  }
}

/** Um Lucius como costuma chegar a este nível. */
function atLevel(level: number, cls: HeroClass, random: () => number): Hero {
  const hero = newHero();
  while (hero.level < level) gainXp(hero, xpToNext(hero.level) - hero.xp);
  hero.tier = Math.max(1, tierAt(level));
  const tier = Math.max(1, tierAt(level - 1));
  if (level > 1) for (const slot of SLOTS) stow(hero, makeItem({ id: hero.nextId++, slot, tier, rarity: slot === 'weapon' ? 2 : 1 }, random));
  manage(hero, cls, random);
  return hero;
}

/** Diante do Pai não basta bater: fica-se ao lado dele. */
function patient(bot: Bot): Bot {
  return (world, dt) => {
    const intent = bot(world, dt);
    const { boss } = world;
    if (!boss?.alive || world.vigil === null) return intent;
    const calm: PlayerIntent = { ...intent, attack: false, skill: null, rewind: false };
    if (intent.dodge && !world.keeping) return calm;
    return { ...calm, dodge: false, moveTo: distance(boss.pos, world.player.pos) > 1.8 ? boss.pos : world.player.pos };
  };
}

function walk(chapters: number[], skill: string, seed: number, sample: number): Stop[] {
  const random = createRandom(seed * 977 + chapters[0]! * 31);
  const cls: HeroClass = (['chronomancer', 'keeper', 'weaver'] as const)[seed % 3]!;
  const stops: Stop[] = [];
  for (const chapter of chapters) {
    const from = story.findIndex((place) => place.chapter === chapter);
    let hero = atLevel(Math.max(1, story[from]!.level), cls, random);
    if (chapter === 1) hero = stops.length ? lastHero! : hero;
    const play = (at: number, floor: number, times: number): { seconds: number; deaths: number; won: boolean } => {
      const place = story[at]!;
      const { zone, legend } = visit(place, floor, times, hero.level, at);
      let [seconds, deaths, recalled] = [0, 0, 0];
      let world = new World({ ...configFor(zone, hero), hand: handAt(at) });
      for (;;) {
        const bot = patient(createBot({ ...SKILLS[skill]!, explores: !process.argv.includes('--a-direito') }, random));
        world.events.on('memoryFound', () => recalled++);
        const journey = new Journey(hero, random, legend ? { legend } : {});
        journey.onLevel = () => {
          manage(hero, cls, random);
          world.player.heal(Infinity);
        };
        journey.attach(world);
        let t = 0;
        for (; t < LIMIT && world.phase === 'playing'; t += STEP) world.step(STEP, bot(world, STEP));
        seconds += t;
        if (world.phase === 'won') break;
        deaths++;
        seconds += RETRY;
        manage(hero, cls, random);
        if (deaths >= STUCK || t >= LIMIT) return { seconds, deaths, won: false };
        world = new World({ ...configFor(zone, hero), hand: handAt(at) }, recalled, world.trail);
      }
      manage(hero, cls, random);
      return { seconds, deaths, won: true };
    };
    for (let at = from; at < story.length && story[at]!.chapter === chapter; at++) {
      const place = story[at]!;
      hero.tier = Math.max(hero.tier, place.chapter);
      const stop: Stop = { id: place.id, chapter, level: place.level, hero: hero.level, seconds: 0, deaths: 0, detour: 0, stuck: false, played: true, left: '' };
      // Por amostra: as etapas parecidas umas com as outras contam-se sem se jogarem, mas o que dão, dão.
      if (sample > 1 && place.kind === 'story' && !place.boss && at > 1 && (at - from) % sample !== 1) {
        const world = new World(configFor(visit(place, 0, 0, hero.level, at).zone, hero));
        const journey = new Journey(hero, random);
        journey.attach(world);
        for (const enemy of world.enemies) world.events.emit('enemyDied', { enemy });
        for (const chest of world.chests) world.events.emit('chestOpened', { chest });
        for (const node of world.nodes) world.events.emit('gathered', { node });
        world.events.emit('zoneCompleted', undefined);
        manage(hero, cls, random);
        stops.push({ ...stop, played: false });
        continue;
      }
      for (let floor = 0; floor < (place.kind === 'dungeon' ? place.floors : 1); floor++) {
        for (let tries = 0; ; tries++) {
          const go = play(at, floor, 0);
          stop.seconds += go.seconds;
          stop.deaths += go.deaths;
          if (go.won) break;
          if (tries >= 3) {
            stop.stuck = true;
            break;
          }
          // Volta a um sítio já vencido para se fortalecer.
          const back = play(Math.max(from, at - 1 - Math.floor(random() * 3)), 0, 1);
          stop.detour += back.seconds;
          stop.deaths += back.deaths;
        }
      }
      stops.push(stop);
    }
    // O que sobrou do material deste capítulo, depois de vestido: é com isto que se reconstrói a cidade.
    stops.at(-1)!.left = [...MATERIALS, 'dust' as const].map((name) => amount(hero, name, hero.tier)).join(' ');
    lastHero = hero;
  }
  return stops;
}
const { seed = 1 } = (workerData ?? {}) as { seed?: number };
let lastHero: Hero | undefined;

if (isMainThread) {
  const skill = process.argv[2] ?? 'competente';
  const seed = Number(process.argv[3] ?? 1);
  const detail = process.argv.includes('--tudo');
  const sample = Number(process.argv.find((arg) => arg.startsWith('--amostra='))?.split('=')[1] ?? 1);
  const shares = [[0, 1, 8], [2, 7], [3, 6], [4, 5]];
  const all = (await Promise.all(shares.map((chapters) => new Promise<Stop[]>((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { chapters, skill, seed, sample } });
    worker.once('message', resolve);
    worker.once('error', reject);
  })))).flat().sort((a, b) => story.findIndex(({ id }) => id === a.id) - story.findIndex(({ id }) => id === b.id));
  for (const skipped of all.filter(({ played }) => !played)) {
    const alike = all.filter((s) => s.played && s.chapter === skipped.chapter && /^[ivx]+-\d+$/.test(s.id));
    skipped.seconds = alike.reduce((n, s) => n + s.seconds, 0) / alike.length;
  }
  const rows = [...new Set(all.map(({ chapter }) => chapter))].map((chapter) => {
    const stops = all.filter((s) => s.chapter === chapter);
    const sum = (pick: (s: Stop) => number) => stops.reduce((n, s) => n + pick(s), 0);
    return [chapter, {
      paragens: stops.length, 'minutos': +(sum((s) => s.seconds) / 60).toFixed(1), 'por paragem': +(sum((s) => s.seconds) / 60 / stops.length).toFixed(1), 'a treinar': +(sum((s) => s.detour) / 60).toFixed(1),
      mortes: sum((s) => s.deaths), 'nível': `${stops[0]!.hero} → ${stops.at(-1)!.hero}`, pedido: `${stops[0]!.level} → ${stops.at(-1)!.level}`, presos: stops.filter((s) => s.stuck).map((s) => s.id).join(' '), 'metal fio vidro pó': stops.at(-1)!.left,
    }] as const;
  });
  console.table(Object.fromEntries(rows));
  if (detail) console.table(all.map((s) => ({ ...s, seconds: Math.round(s.seconds), detour: Math.round(s.detour) })));
  const hours = all.reduce((n, s) => n + s.seconds + s.detour, 0) / 3600;
  console.log(`${skill}: ${hours.toFixed(1)} h a jogar a história, ${all.reduce((n, s) => n + s.deaths, 0)} mortes`);
} else {
  const { chapters, skill, sample } = workerData as { chapters: number[]; skill: string; sample: number };
  parentPort!.postMessage(walk(chapters, skill, seed, sample));
}
