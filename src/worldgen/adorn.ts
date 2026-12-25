import type { Capsule, GrazerConfig, ObstacleConfig, SightConfig, ZoneConfig } from '../config/types.ts';
import { distance, lerpVec, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/roadside.json' with { type: 'json' };
import { distanceToCapsule, distanceToUnion } from '../world/collision.ts';
import { isField, type Recipe } from './recipe.ts';
import { between, gapBetween, pick, type Room, toward } from './rooms.ts';

const { sights: SIGHTS, trap } = data;
/** Quanto espaço tem de sobrar à volta do que se põe: cabe um corpo. */
const ROOM = 1.5;
const TRIES = 40;
/** Virados para a câmara, com alguma folga. */
const FACING = 45;

/** Que bichos pastam em cada terra. Onde já não cresce nada, não há nenhum. */
const GRAZERS: Record<string, readonly GrazerConfig['species'][]> = {
  woods: ['brasshorn', 'woolback'], harbor: ['woolback'], sanctuary: ['brasshorn'], winter: ['brasshorn'], carnival: ['woolback'],
};
const HERD = { woolback: 3, brasshorn: 2 } as const;

const round = ({ x, z }: Vec2): Vec2 => vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);

/**
 * O que se junta a um mapa depois de ele estar feito: cenas que alguém deixou a meio, encostadas aos recantos,
 * e placas no chão que rebentam com quem estiver por perto. Tem a sua própria sorte, para o resto do mapa ficar como era.
 */
export function adorn(recipe: Recipe, { rooms, nooks }: { rooms: readonly Room[]; nooks: readonly Capsule[] }, zone: ZoneConfig): ZoneConfig {
  const random = createRandom(recipe.seed * 131 + 7);
  const { ground, exit, playerStart, errand } = zone;
  const ways: Capsule[] = [zone.road, ...(zone.paths ?? [])].flatMap((way) => way.slice(1).map((b, i) => ({ a: way[i]!, b, radius: 0 })));
  const beats: Capsule[] = zone.enemies.filter(({ patrol }) => patrol.length > 1).map(({ patrol: [a, b] }) => ({ a: a!, b: b!, radius: 0 }));
  /** Onde já há alguma coisa, e a que distância dela se fica. */
  const kept: (readonly [Vec2, number])[] = [
    [exit, 4.5], [playerStart, 3],
    ...zone.enemies.map(({ at }) => [at, 0.9] as const), ...(zone.turn?.summons ?? []).map(({ at }) => [at, 1.2] as const),
    ...[...(zone.chests ?? []), ...(zone.gather ?? []), ...(zone.birds ?? []), ...(zone.keepsakes ?? []), ...(zone.boons ?? []), ...(zone.caves ?? []), ...(zone.happenings ?? [])].map(({ at }) => [at, 1.7] as const),
    ...(zone.ambushes ?? []).map(({ at }) => [at, 2.4] as const), ...(zone.dials ?? []).map((at) => [at, 1.7] as const),
    ...(errand ? [errand.at, errand.target, errand.hidden, errand.meets, ...(errand.stops ?? [])] : []).flatMap((at) => (at ? [[at, 1.7] as const] : [])),
    ...(zone.wide ?? []).flatMap(({ links }) => links.flatMap(({ leap }) => leap ?? [])).map((at) => [at, 2.2] as const),
    ...zone.scenery.lamps.map((at) => [at, 0.4] as const),
  ];
  const obstacles: ObstacleConfig[] = [...zone.obstacles];
  const free = (at: Vec2, radius: number): boolean => distanceToUnion(at, ground) < -(radius + ROOM)
    && kept.every(([other, gap]) => distance(at, other) > radius + gap)
    && obstacles.every((o) => gapBetween({ a: at, b: at, radius }, { a: o.a, b: o.b ?? o.a, radius: o.radius }) > ROOM);
  const clear = (at: Vec2, radius: number, lines: readonly Capsule[]): boolean => lines.every((line) => distanceToCapsule(at, line) > radius + 0.9);

  const sights: SightConfig[] = [];
  if (recipe.wide && !recipe.below && !recipe.company) {
    const known = SIGHTS.filter(({ looks }) => looks.includes(recipe.look));
    // Quem espreita um recanto merece ver alguma coisa.
    const corners = [...nooks.map(({ a, radius }) => ({ at: a, reach: radius * 0.6 })), ...rooms.filter(({ kind }) => kind !== 'last' && kind !== 'cave').map(({ shape, centre }) => ({ at: centre, reach: shape.radius * 0.8 }))];
    const wanted = Math.min(known.length, 1 + Math.round(rooms.length / 9));
    for (let i = 0; i < TRIES * 6 && sights.length < wanted; i++) {
      const { id, radius, height } = pick(random, known.filter(({ id }) => !sights.some((other) => other.id === id)));
      const { at: corner, reach } = pick(random, corners.slice(0, i < TRIES * 3 && nooks.length > 1 ? nooks.length : corners.length));
      const at = round(toward(corner, random() * Math.PI * 2, reach * Math.sqrt(random())));
      if (!free(at, radius) || !clear(at, radius, ways) || !clear(at, radius, beats) || sights.some((other) => distance(other.at, at) < 24)) continue;
      sights.push({ id, at });
      kept.push([at, 1.2]);
      obstacles.push({ model: id, a: at, radius, height, facing: FACING + Math.round((random() - 0.5) * 50) });
    }
  }

  const traps: Vec2[] = [];
  if ((recipe.level ?? 1) >= trap.from && !recipe.company) {
    // Só onde há com quem a partilhar.
    const crowded = rooms.filter(({ kind }) => ['fight', 'ambush', 'side', 'den', 'last'].includes(kind) && !(kind === 'last' && recipe.boss));
    const wanted = Math.round(between(random, [trap.count[0]!, trap.count[1]!]) * Math.min(1.6, crowded.length / 5));
    for (let i = 0; i < TRIES * 4 && traps.length < wanted && crowded.length > 0; i++) {
      const { shape } = pick(random, crowded);
      const at = round(toward(lerpVec(shape.a, shape.b, random()), random() * Math.PI * 2, shape.radius * 0.7 * Math.sqrt(random())));
      if (free(at, 0.9) && traps.every((other) => distance(other, at) > 11)) traps.push(at);
    }
  }
  const grazers: GrazerConfig[] = [];
  const kinds = GRAZERS[recipe.look];
  if (kinds && isField(recipe) && !recipe.company && !recipe.rush) {
    // Pastam onde ninguém luta.
    const meadows = rooms.filter(({ kind }) => kind === 'start' || kind === 'rest' || kind === 'meet');
    for (const [i, { shape, centre }] of meadows.slice(0, 3).entries()) {
      const species = kinds[i % kinds.length]!;
      const middle = toward(centre, random() * Math.PI * 2, shape.radius * 0.45);
      for (let k = 0, tries = 0; k < HERD[species] && tries < TRIES; tries++) {
        const at = round(toward(middle, random() * Math.PI * 2, 1 + random() * 3));
        if (distanceToUnion(at, ground) > -1.4 || distance(at, playerStart) < 4 || grazers.some((other) => distance(other.at, at) < 1.6) || obstacles.some((o) => distanceToCapsule(at, { a: o.a, b: o.b ?? o.a, radius: o.radius }) < 0.9)) continue;
        grazers.push({ species, at });
        k++;
      }
    }
  }
  return { ...zone, obstacles, ...(grazers.length ? { grazers } : {}), ...(sights.length ? { sights } : {}), ...(traps.length ? { traps } : {}) };
}
