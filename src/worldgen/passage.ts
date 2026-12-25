import type { Capsule, Gate, PassageConfig, PassageKind, SideConfig, ZoneConfig } from '../config/types.ts';
import { add, angleOf, distance, fromAngle, scale, sub, type Vec2, vec } from '../core/math.ts';
import { distanceToCapsule, distanceToUnion, Terrain } from '../world/collision.ts';
import { UPWARDS } from './rooms.ts';

/** Quanta estrada se vê para lá do portão, em metros, e de que largura. */
const ROAD = { length: 14, enough: 11, radius: 2.7 };
/** O que a estrada precisa de ter livre dos dois lados. */
const CLEAR = 4.4;
/** A quantos metros do portão se fica quando se chega por ele. */
export const INSIDE = 3.4;
const BODY = 0.6;
/** Ao pé do portão por onde se chegou não há nada para apanhar: quem lá fosse buscá-lo voltava para trás sem querer. */
export const UNTOUCHED = 4.2;

const onwards = (from: Vec2, angle: number, by: number): Vec2 => add(from, scale(fromAngle(angle), by));
const round = ({ x, z }: Vec2): Vec2 => vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);

/** Até onde vai o chão a partir daqui, a andar sempre em frente. `null` se não acaba dentro destes metros. */
function edge(ground: readonly Capsule[], from: Vec2, angle: number, most: number): Vec2 | null {
  for (let by = 0; by <= most; by += 0.1) {
    const at = onwards(from, angle, by);
    if (distanceToUnion(at, ground) > 0) return at;
  }
  return null;
}

/** Quantos metros de estrada cabem a partir desta borda, sem passar por cima de mais nada. */
function room(ground: readonly Capsule[], from: Vec2, angle: number): number {
  let free = 0;
  for (let by = 0.5; by <= ROAD.length; by += 0.5) {
    if (distanceToUnion(onwards(from, angle, by), ground) < Math.min(by * 0.75, CLEAR)) break;
    free = by;
  }
  return free;
}

/** A saída, com o chão que se vê para lá dela. */
function outOf({ ground, exit, road }: ZoneConfig, kind: PassageKind, to: string): PassageConfig {
  const facing = angleOf(sub(exit, road.at(-2)!));
  const at = edge(ground, exit, facing, 5) ?? onwards(exit, facing, 2.4);
  return { kind, to, at: round(at), facing, reach: kind === 'road' ? Math.max(4, room(ground, at, facing)) : 0 };
}

/** Por onde se entrou a pé: na clareira da chegada, de preferência pelo lado de baixo do ecrã, que é por onde se saiu da outra. */
function intoFrom({ ground, road, obstacles, playerStart, gather = [] }: ZoneConfig, to: string): PassageConfig | null {
  const centre = road[1] ?? playerStart;
  const bodies = [...obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius })), ...gather.map(({ at }) => ({ a: at, b: at, radius: 0.6 }))];
  const terrain = new Terrain(ground, bodies);
  let best: PassageConfig | null = null;
  for (let k = 0; k < 63; k++) {
    const angle = UPWARDS + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1;
    const at = edge(ground, centre, angle, 11);
    if (!at || distance(at, centre) < INSIDE || bodies.some((body) => distanceToCapsule(at, body) < 1.4)) continue;
    const inside = onwards(at, angle, -INSIDE);
    if (!terrain.isFree(inside, BODY) || !terrain.isPathFree(onwards(at, angle, -BODY - 0.2), centre, BODY)) continue;
    const reach = room(ground, at, angle);
    if (reach > (best?.reach ?? 3)) best = { kind: 'road', to, at: round(at), facing: angle, reach };
    if (reach >= ROAD.enough) break;
  }
  return best;
}

/** Quanto um portão do lado se afasta dos outros, em metros, e a estrada que tem de ter à vista. */
const ASIDE = { apart: 15, reach: 7 };
/** Um portão para um sítio fora do caminho: na beira de uma clareira onde haja lugar, e de preferência longe das outras portas. */
function aside(zone: ZoneConfig, place: string, to: string, look: string, gates: readonly PassageConfig[]): SideConfig | null {
  const { ground, obstacles, gather = [], wide = [], caves = [], exit } = zone;
  const bodies = [...obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius })), ...gather.map(({ at }) => ({ a: at, b: at, radius: 0.6 }))];
  const terrain = new Terrain(ground, bodies);
  let best: SideConfig | null = null;
  let most = 0;
  for (const { at: centre, radius } of wide) for (let k = 0; k < 42; k++) {
    const angle = UPWARDS + Math.PI + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.15;
    const at = edge(ground, centre, angle, radius + 5);
    if (!at || distance(at, centre) < INSIDE + 1 || bodies.some((body) => distanceToCapsule(at, body) < 1.4)) continue;
    const near = Math.min(distance(at, exit), ...gates.map((gate) => distance(at, gate.at)), ...caves.map((cave) => distance(at, cave.at)));
    if (near < ASIDE.apart || !terrain.isFree(onwards(at, angle, -INSIDE), BODY) || !terrain.isPathFree(onwards(at, angle, -BODY - 0.2), centre, BODY)) continue;
    const reach = room(ground, at, angle);
    if (reach < ASIDE.reach || gates.some((gate) => distance(onwards(at, angle, reach), onwards(gate.at, gate.facing, gate.reach)) < ROAD.radius * 3)) continue;
    const worth = Math.min(reach, ROAD.enough) * 3 + Math.min(near, 40);
    if (worth > most) [best, most] = [{ kind: 'road', to, place, look, at: round(at), facing: angle, reach }, worth];
  }
  return best;
}

/** O portão com este nome, se o mapa o tiver. */
export const gateOf = ({ way, back, sides }: Pick<ZoneConfig, 'way' | 'back' | 'sides'>, by: Gate): PassageConfig | undefined =>
  by === 'way' ? way : by === 'back' ? back : sides?.find(({ place }) => place === by);

/** O chão que só se vê, de um lado e do outro do mapa. */
export const beyond = ({ way, back, sides = [] }: Pick<ZoneConfig, 'way' | 'back' | 'sides'>): Capsule[] =>
  [way, back, ...sides].flatMap((gate) => (gate?.reach ? [{ a: onwards(gate.at, gate.facing, -1.5), b: onwards(gate.at, gate.facing, gate.reach), radius: ROAD.radius }] : []));

/** Acaba numa Fratura? De um mapa ligado sai-se pelo portão, e de uma gruta não há saída à vista: quem acabou diz que se quer ir embora. */
export const torn = ({ way, hollow }: Pick<ZoneConfig, 'way' | 'hollow'>): boolean => !way && !hollow;

/** Onde fica quem acabou de chegar por aqui. */
export const insideOf = ({ at, facing }: PassageConfig): Vec2 => onwards(at, facing, -INSIDE);

/** Os portões que um mapa tem. */
export interface Gates {
  next?: { kind: PassageKind; name: string } | null;
  prior?: string | null;
  sides?: readonly { place: string; name: string; look: string }[];
}
/**
 * Liga um mapa ao seguinte, ao anterior e aos do lado. O que se pisa não muda: acrescenta-se o portão, e a estrada que
 * se vê para lá dele. Quem chega a pé começa ao pé da entrada, e não a meio da clareira.
 */
export function joined(zone: ZoneConfig, { next, prior, sides: asked = [] }: Gates): ZoneConfig {
  const way = next ? outOf(zone, next.kind, next.name) : null;
  const back = prior ? intoFrom(zone, prior) : null;
  const sides: SideConfig[] = [];
  for (const { place, name, look } of asked) {
    const side = aside(zone, place, name, look, [way, back, ...sides].filter((gate) => gate !== null));
    if (side) sides.push(side);
  }
  if (!way && !back && !sides.length) return zone;
  const links = { ...(way ? { way } : {}), ...(back ? { back, playerStart: round(insideOf(back)) } : {}), ...(sides.length ? { sides } : {}) };
  const strips = beyond(links);
  const off = (p: Vec2, gap: number): boolean => strips.every((strip) => distanceToCapsule(p, strip) > gap) && [way, back, ...sides].every((gate) => !gate || distance(p, gate.at) > gap + 2.4);
  const centreOf = ({ at }: PassageConfig): Vec2 => (zone.wide ?? []).map((clearing) => clearing.at).sort((a, b) => distance(a, at) - distance(b, at))[0] ?? zone.playerStart;
  const { groves, lamps, ruins } = zone.scenery;
  return {
    ...zone, ...links,
    ...(back && zone.gather ? { gather: zone.gather.filter(({ at }) => distance(at, back.at) > UNTOUCHED) } : {}),
    // Um trilho até cada portão do lado: é o que diz que ali há um.
    ...(sides.length ? { paths: [...(zone.paths ?? []), ...sides.map((side) => [centreOf(side), side.at])] } : {}),
    scenery: { ...zone.scenery, groves: groves.filter((g) => off(g, g.radius - 0.6)), lamps: lamps.filter((p) => off(p, 0.6)), ruins: ruins.filter((r) => off(r, 3.4)) },
  };
}
