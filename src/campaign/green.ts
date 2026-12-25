import type { Capsule, GrazerConfig, ObstacleConfig, SideConfig, ZoneConfig } from '../config/types.ts';
import { add, distance, fromAngle, scale, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { distanceToCapsule, distanceToUnion } from '../world/collision.ts';
import { UPWARDS } from '../worldgen/rooms.ts';

/** O raio da muralha de Evenfall vista de fora, e a que distância dela se anda. */
export const WALLS = 16.5;
/** Onde ficam os portões das regiões, e quanta estrada se vê para lá deles. */
const GATES = { at: 49, reach: 12 };
/** Onde se entra na cidade. */
const DOOR = 19.6;
/** O lago fica do lado das horas a que ninguém vai. */
const LAKE = { hour: 9.2, at: 50, radius: 15 };
/** A largura do campo ao longo do mostrador, hora a hora a partir do meio-dia: aperta-se entre a muralha e o lago. */
const WIDTHS = [10, 9.4, 8.6, 9.6, 8.8, 9.2, 10.4, 9, 7.6, 5.8, 7.4, 9.6];
const FAR = [34, 32, 30.5, 32, 31, 32, 33, 31.5, 29.5, 27.6, 29.5, 33];
const NODES = 15;
/** O que lá cresce, por ordem: o vidro dá em árvores. */
const GROWS = [['metal', 'vein'], ['glass', 'tree'], ['cloth', 'bloom'], ['glass', 'tree'], ['glass', 'shard']] as const;
/** Os rebanhos: a que hora do campo, a que distância da cidade, e quantos são. */
const HERDS = [['woolback', 1.5, 34, 4], ['woolback', 7.6, 34, 3], ['brasshorn', 4, 35, 3], ['brasshorn', 10.9, 33, 3]] as const;

const tidy = ({ x, z }: Vec2): Vec2 => vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);
/** Um ponto do mostrador que é este mapa: a que horas, e a quantos metros do centro. Visto de cima, o meio-dia é para longe. */
export const atHour = (hour: number, by: number): Vec2 => scale(fromAngle(UPWARDS - (hour * Math.PI) / 6), by);
const facingAt = (hour: number): number => UPWARDS - (hour * Math.PI) / 6;

/** Lê-se um valor entre duas horas. */
const along = (list: readonly number[], hour: number): number => {
  const [from, part] = [Math.floor(hour), hour - Math.floor(hour)];
  return list[from % 12]! * (1 - part) + list[(from + 1) % 12]! * part;
};

/**
 * O campo à volta de Evenfall. É o mostrador onde o mundo assenta: a cidade está no meio, e em cada hora há uma
 * estrada para uma região. Ninguém luta aqui. `roads`: para que sítio dá cada hora. `grown`: muda o que lá cresceu.
 */
export function green(roads: readonly { hour: number; place: string; name: string; look: string }[], done: number, grown: number): ZoneConfig {
  const steps = 24;
  const ring = Array.from({ length: steps }, (_, i) => ({ hour: i / 2, at: atHour(i / 2, along(FAR, i / 2)), radius: along(WIDTHS, i / 2) }));
  const ground: Capsule[] = ring.map(({ at, radius }, i) => ({ a: tidy(at), b: tidy(ring[(i + 1) % steps]!.at), radius: Math.round(radius * 100) / 100 }));
  for (const { hour } of roads) ground.push({ a: tidy(atHour(hour, 36)), b: tidy(atHour(hour, GATES.at - 4)), radius: 5.4 }, { a: tidy(atHour(hour, 40)), b: tidy(atHour(hour, GATES.at - 2.6)), radius: 4.2 });
  const door = atHour(6, DOOR);
  ground.push({ a: tidy(atHour(6, 27)), b: tidy(atHour(6, DOOR + 2.4)), radius: 4 });
  const edgeOf = (hour: number): Vec2 => {
    let by = GATES.at - 4;
    while (distanceToUnion(atHour(hour, by), ground) < 0) by += 0.1;
    return tidy(atHour(hour, by));
  };
  const sides: SideConfig[] = roads.map(({ hour, place, name, look }) => ({ kind: 'road', to: name, place, look, at: edgeOf(hour), facing: facingAt(hour), reach: GATES.reach }));
  const obstacles: ObstacleConfig[] = [
    // Um poste em cada estrada, para se saber qual é qual antes de lá chegar.
    ...roads.map(({ hour }) => ({ model: 'signpost', a: tidy(add(atHour(hour, 38.5), scale(fromAngle(facingAt(hour) + Math.PI / 2), 3))), radius: 0.4, height: 2.4, facing: Math.round((facingAt(hour) * 180) / Math.PI) })),
    { model: 'cart', a: tidy(atHour(4.5, 26)), b: tidy(atHour(4.72, 26)), radius: 0.95, height: 1.9 },
    { model: 'bench', a: tidy(atHour(8.75, 25.4)), radius: 0.6, height: 1, facing: Math.round((facingAt(9) * 180) / Math.PI) },
    { model: 'scarecrow', a: tidy(atHour(0.4, 38)), radius: 0.5, height: 2.2, facing: 45 },
    { model: 'telescope', a: tidy(atHour(11.4, 37)), radius: 0.5, height: 1.7, facing: 200 },
    { model: 'menhir', a: tidy(atHour(2.5, 38)), radius: 0.8, height: 2.6 },
    { model: 'stump', a: tidy(atHour(5.5, 38.5)), radius: 0.9, height: 1 },
    { model: 'menhir', a: tidy(atHour(10.4, 34)), radius: 0.8, height: 3 },
  ];
  const paths: Vec2[][] = [
    // À volta da cidade, e um trilho para cada hora.
    [...ring, ring[0]!].map(({ at }) => tidy(at)),
    ...roads.map(({ hour }, i) => [tidy(atHour(hour, along(FAR, hour))), sides[i]!.at]),
  ];
  const random = createRandom(4400 + grown * 31);
  const bodies = [...obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius }))];
  const gather: NonNullable<ZoneConfig['gather']> = [];
  for (let i = 0; i < 600 && gather.length < NODES; i++) {
    const hour = random() * 12;
    const at = tidy(atHour(hour, 24 + random() * 20));
    if (distanceToUnion(at, ground) > -1.3 || bodies.some((body) => distanceToCapsule(at, body) < 2.4) || gather.some((node) => distance(node.at, at) < 7)) continue;
    if ([...sides, { at: door }].some((gate) => distance(gate.at, at) < 5) || paths.some((path) => path.slice(1).some((p, k) => distanceToCapsule(at, { a: path[k]!, b: p, radius: 0 }) < 1.8))) continue;
    const [kind, from] = GROWS[gather.length % GROWS.length]!;
    gather.push({ kind, from, at });
  }
  const grazers: GrazerConfig[] = [];
  for (const [species, hour, by, many] of HERDS) {
    for (let tries = 0, k = 0; k < many && tries < 60; tries++) {
      const at = tidy(add(atHour(hour, by), scale(fromAngle(random() * Math.PI * 2), 1 + random() * 3.4)));
      if (distanceToUnion(at, ground) > -1.4 || bodies.some((body) => distanceToCapsule(at, body) < 1) || gather.some((node) => distance(node.at, at) < 1.6) || grazers.some((other) => distance(other.at, at) < 1.7)) continue;
      grazers.push({ species, at });
      k++;
    }
  }
  const start = atHour(6, DOOR + 3.4);
  const lake = { ...tidy(atHour(LAKE.hour, LAKE.at)), radius: LAKE.radius };
  return {
    id: 'long-green', chapter: '', name: 'The Long Green', look: 'green', objective: 'Every road starts here.',
    skills: ['debt', 'stasis', 'collapse'], memories: [], story: {}, seed: 1200 + grown, level: 1, maxAttackers: 0, free: true,
    playerStart: tidy(start), exit: { ...tidy(atHour(6, DOOR + 1.6)), radius: 1.6 }, way: { kind: 'road', to: 'Evenfall', at: tidy(door), facing: UPWARDS, reach: 2.4 }, sides,
    road: [tidy(atHour(6, 33)), tidy(atHour(6, 27)), tidy(door)], paths, ground, obstacles, enemies: [], gather, grazers,
    wide: ring.filter((_, i) => i % 2 === 0).map(({ at, radius }, i) => ({ at: tidy(at), radius, links: [{ to: (i + 1) % 12 }, { to: (i + 11) % 12 }] })),
    scenery: {
      groves: [[11, 45, 3.2], [11.7, 47, 3], [0.5, 46.5, 3.2], [1.55, 44, 2.8], [2.5, 43.5, 3], [3.5, 45, 2.6], [10.2, 41, 2.8], [7.4, 44, 2.6], [4.5, 43, 2.4]].map(([hour, by, radius]) => ({ ...tidy(atHour(hour!, by!)), radius: radius! })),
      lamps: [5.55, 6.45].flatMap((hour) => [21.5, 26.5].map((by) => tidy(atHour(6 + (hour - 6) * (22 / by), by)))),
      ruins: [], clock: { ...tidy(atHour(6, 0)), y: 12, radius: 3 }, dial: { ...tidy(atHour(6, 33)), radius: 4.2 },
      town: { x: 0, z: 0, radius: WALLS, homes: done }, lake,
    },
  };
}
