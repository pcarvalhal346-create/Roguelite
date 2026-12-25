import type { Vec2 } from '../core/math.ts';
import { chapters, common, evenfall, hostOf, type Place, regions, sidesOf, story } from './atlas.ts';

/**
 * Onde fica cada sítio no mapa do mundo. O mundo é um mostrador: Evenfall no meio, o campo à volta, e cada capítulo na
 * sua hora. `x` para a direita e `z` para baixo, com a costa mais longe a cerca de 1 do centro.
 */
export const onDial = (hour: number, by: number): Vec2 => ({ x: Math.sin((hour * Math.PI) / 6) * by, z: -Math.cos((hour * Math.PI) / 6) * by });

/** Até onde vai o campo à volta da cidade. */
export const COMMON = 0.27;
/** O meio de uma região, e onde fica quem lá manda. */
export const HEART = 0.64;
/**
 * Dentro de uma região o caminho sai do campo, dá a volta por fora e torna a chegar-se ao centro: é por isso que o fim de
 * uma fica ao pé do princípio da seguinte. `from` e `to` em radianos, à volta do coração dela.
 */
const LOOP = { from: (238 * Math.PI) / 180, to: (-46 * Math.PI) / 180, long: 0.27, wide: 0.3 };

const along = (hour: number, t: number, more = 1): Vec2 => {
  const angle = LOOP.from + (LOOP.to - LOOP.from) * t;
  return onDial(hour + LOOP.wide * more * Math.cos(angle), HEART + LOOP.long * more * Math.sin(angle));
};

/** O caminho de um capítulo, por ordem, sem o guardião. */
export const roadOf = (chapter: number): Place[] => story.filter((place) => place.chapter === chapter && !place.boss);

const spots = new Map<Place, Vec2>();
/** Onde está este sítio. `null`: não é deste mundo, ou não se sabe onde fica. */
export function spotOf(place: Place): Vec2 | null {
  if (place === evenfall) return { x: 0, z: 0 };
  if (place === common) return onDial(6, COMMON * 0.62);
  if (place.kind === 'promise' || place.kind === 'hour') return null;
  let at = spots.get(place);
  if (!at) spots.set(place, (at = drawn(place)));
  return at;
}

function drawn(place: Place): Vec2 {
  const { chapter } = place;
  if (chapter === 0) return onDial(0, 0.56);
  if (place.boss && place.kind === 'story') return onDial(chapter, HEART);
  const road = roadOf(chapter);
  if (place.kind === 'story' || place.kind === 'dungeon') return along(chapter, road.indexOf(place) / (road.length - 1));
  // Um desvio fica para fora do caminho, ao lado do mapa de onde parte.
  return along(chapter, road.indexOf(hostOf(place)!) / (road.length - 1), 1.42);
}

/** As estradas entre sítios que não são do mesmo caminho. */
export const crossings: readonly (readonly [Place, Place])[] = [
  ...regions.map((region) => [common, region] as const),
  ...story.flatMap((place) => sidesOf(place).filter((to) => to.chapter >= place.chapter && !regions.includes(place)).map((to) => [place, to] as const)),
];
export const HOURS_SEEN = chapters.length;
