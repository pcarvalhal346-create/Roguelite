import type { Rules, ZoneConfig } from '../config/types.ts';
import { bestiary } from '../config/index.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/telling.json' with { type: 'json' };
import { SLOTS } from '../hero/items.ts';
import type { SkillId } from '../config/types.ts';
import { paradoxes, type Place, realms, seedOf, type Site } from './atlas.ts';
import { modifiers } from './hours.ts';

/**
 * Contar outra vez: a história desde o princípio, com o mesmo Lucius. Não volta atrás no tempo — conta-a a um miúdo que já a sabe,
 * e as histórias crescem quando se contam. Fica numa gravação à parte; ver `newTelling` em `src/progress.ts`.
 */
export const TELLING = { name: data.name, blurb: data.blurb, terms: data.terms, apart: data.apart, opening: data.opening, closing: data.closing };
type Aside = keyof typeof data.asides;
const ASIDES = Object.keys(data.asides) as Aside[];
const RULES = new Map([...paradoxes, ...modifiers].flatMap(({ id, rules }) => (rules ? [[id, rules] as const] : [])));

/** O que Tick muda neste capítulo, desta vez. Num mesmo contar nunca se repete; no prólogo ainda está a ouvir. */
export function asideOf(telling: number, chapter: number): Aside | null {
  if (!telling || !chapter) return null;
  const random = createRandom(seedOf(`telling ${telling}`));
  const left = [...ASIDES];
  let drawn: Aside = left[0]!;
  for (let i = 0; i < chapter; i++) drawn = left.splice(Math.floor(random() * left.length), 1)[0]!;
  return drawn;
}
export const saidOf = (aside: Aside): string => data.asides[aside];

/** O nível de um sítio quando se conta outra vez: acima do que Lucius tem, e mais um bocado de cada vez. */
export function tallerThan(level: number, telling: number): number {
  const { from, share, step, most } = data.level;
  return Math.min(most, Math.round(from + share * level + step * (telling - 1)));
}

/** Só a estrada muda. O que alguém pediu a Lucius fica como foi. */
const changes = ({ kind }: Place): boolean => kind === 'story' || kind === 'dungeon' || kind === 'wild' || kind === 'lair';

/** Troca alguns por gente de outros capítulos, do mesmo tamanho: Tick mistura tudo. */
function mingled(zone: ZoneConfig, telling: number): ZoneConfig {
  const random = createRandom(seedOf(`${zone.id} ${telling}`));
  const others = [...new Set(realms.filter(({ look }) => look !== zone.look).flatMap(({ foes }) => Object.keys(foes)))];
  return {
    ...zone,
    enemies: zone.enemies.map((spawn) => {
      const own = bestiary[spawn.type]!;
      if (random() >= data.strangers || own.boss || spawn.champion || spawn.stray) return spawn;
      const alike = others.filter((id) => Math.abs(bestiary[id]!.maxHealth - own.maxHealth) < 45);
      return alike.length ? { ...spawn, type: alike[Math.floor(random() * alike.length)]! } : spawn;
    }),
  };
}

const ALL: SkillId[] = ['debt', 'stasis', 'collapse'];
/** O mesmo sítio, tal como se conta desta vez. */
export function retold({ zone, legend }: Site, place: Place, telling: number, times: number): Site {
  if (!telling || place.kind === 'haven' || place.kind === 'field' || place.kind === 'hour') return { zone, ...(legend ? { legend } : {}) };
  const level = Math.max(zone.level ?? 1, tallerThan(place.level, telling));
  const taller = { ...(changes(place) ? mingled(zone, telling) : zone), level, ...(zone.hand ? {} : { skills: ALL }) };
  // Cada guardião da estrada traz uma peça lendária, da primeira vez que se conta essa parte.
  const prize = place.kind === 'story' && place.boss && place.boss !== 'father' && !times ? { slot: SLOTS[seedOf(`${place.boss} ${telling}`) % SLOTS.length]!, chance: 1, deep: true } : undefined;
  return { zone: taller, ...(legend ?? prize ? { legend: legend ?? prize! } : {}) };
}

/** As regras da estrada: a de Tick, guardiões que se levantam outra vez, e melhor saque. */
export function tellingRules(place: Place, telling: number): { rules: Partial<Rules>; luck: number; crack: number } {
  if (!telling || !changes(place)) return { rules: {}, luck: 0, crack: 0 };
  const aside = asideOf(telling, place.chapter);
  return { rules: { gifts: telling > 1 ? 1 : 0, returns: Math.min(2, telling), ...(aside ? RULES.get(aside) : {}) }, luck: data.luck * telling, crack: data.crack };
}
