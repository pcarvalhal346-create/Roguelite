import type { HappeningKind } from './config/index.ts';
import type { Gift } from './combat/gifts.ts';
import { ALL_GIFTS } from './combat/gifts.ts';
import { type Item, nameOf, RARITIES, whole } from './hero/items.ts';
import type { Sight } from './world/roadside.ts';
import { PLATES } from './world/roadside.ts';
import type { World } from './world/world.ts';

/** O que Lucius já viu e fez, sítio a sítio. É disto que se faz o diário. */
export interface Memoir {
  /** Quantos de cada inimigo já venceu, e os que tinham nome próprio. */
  foes: Record<string, number>;
  champions: string[];
  /** Dons que já viu nos outros: da primeira vez, diz-se para que servem. */
  gifts: Gift[];
  /** As peças lendárias que já lhe passaram pelas mãos, pelo nome. */
  legends: string[];
  /** Grutas até ao fundo, e o que lá e noutros sítios alguém deixou. */
  caves: string[];
  curios: string[];
  /** O que já se passou nos mapas, e quantas vezes acabou bem. */
  tales: Partial<Record<HappeningKind, number>>;
}

export const newMemoir = (): Memoir => ({ foes: {}, champions: [], gifts: [], legends: [], caves: [], curios: [], tales: {} });

const names = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((name): name is string => typeof name === 'string'))] : []);

const counts = (value: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {}).filter(([, n]) => Number.isFinite(n) && n > 0));

/** Uma gravação de antes do diário, ou estragada, começa-o em branco. */
export function restoredMemoir(saved: Partial<Memoir> | undefined): Memoir {
  return {
    foes: counts(saved?.foes), tales: counts(saved?.tales), champions: names(saved?.champions), gifts: ALL_GIFTS.filter((gift) => saved?.gifts?.includes(gift)),
    legends: names(saved?.legends), caves: names(saved?.caves), curios: names(saved?.curios),
  };
}

const note = <T>(list: T[], what: T): boolean => !list.includes(what) && list.push(what) > 0;

/** Uma lendária que se teve nas mãos já não se esquece: dá para a voltar a fazer. */
export const noteLegend = (memoir: Memoir, item: Item): boolean => item.rarity === RARITIES.length - 1 && note(memoir.legends, nameOf(whole(item)));

/** Vai escrevendo à medida que as coisas acontecem. `onGift` e `onSight`: é a primeira vez que o vê. */
export function writeMemoir(memoir: Memoir, world: World, onGift: (gift: Gift) => void = () => {}, onSight: (sight: Sight) => void = () => {}): void {
  const { events, zone } = world;
  events.on('enemyDied', ({ enemy: { spawn, spent } }) => {
    if (spent) return;
    memoir.foes[spawn.type] = (memoir.foes[spawn.type] ?? 0) + 1;
    if (spawn.champion) note(memoir.champions, spawn.champion);
  });
  events.on('enemyAlerted', ({ enemy }) => {
    const fresh = [...enemy.gifts].find((gift) => !memoir.gifts.includes(gift));
    if (fresh && note(memoir.gifts, fresh)) onGift(fresh);
  });
  events.on('dropTaken', ({ drop: { item } }) => noteLegend(memoir, item));
  events.on('keepsakeFound', ({ keepsake: { name } }) => note(memoir.curios, name));
  events.on('sighted', ({ sight }) => note(memoir.curios, sight.name) && onSight(sight));
  events.on('trapSprung', () => note(memoir.curios, PLATES.name) && onSight(PLATES));
  events.on('taleEnded', ({ tale: { kind }, worth }) => worth >= 0 && (memoir.tales[kind] = (memoir.tales[kind] ?? 0) + 1));
  events.on('zoneCompleted', () => zone.hollow && note(memoir.caves, zone.name));
}
