import type { Capsule } from '../config/types.ts';
import { add, angleDelta, angleOf, distance, lerpVec, scale, sub, type Vec2, vec } from '../core/math.ts';
import { distanceToCapsule, distanceToUnion } from '../world/collision.ts';
import { isField, type Recipe } from './recipe.ts';
import { APART, between, edgeAlong, edgeOf, GAP, gapBetween, INTO, type Kind, pick, type Plan, type Random, type Room, SIZES, toward, UPWARDS } from './rooms.ts';

/** A forma de um mapa aberto: uma teia de clareiras, um anel à volta do vazio, uma praça com braços, ou dois caminhos que se cruzam. */
export type Sprawl = 'web' | 'ring' | 'hub' | 'strand';

const TURN = Math.PI * 2;
const TRIES = 90;
/** Um mapa maior do que isto demora a atravessar mais do que diverte. */
const WIDEST = 158;
/** Num mapa aberto as passagens são quase tão largas como as clareiras: anda-se à vontade. */
const PASSAGE = { length: [4, 8], radius: [3.7, 5.2] } as const;
const CLEARING = [7.6, 10.4] as const;
/** Um atalho entre duas clareiras: a que distância têm de estar uma da outra. */
const SHORTCUT = [3, 14] as const;
/** A Fratura fica sempre na metade mais longe. */
const FAR = 0.62;
/** E nunca a menos destas clareiras da chegada: num mapa pequeno, metade. */
const HOPS = 5;
/** E nunca à vista de lá, por muitas voltas que o caminho dê: tantos metros, ou tantos por clareira num mapa pequeno. */
const AFAR = [46, 4] as const;
/** O relógio partido fica atrás da saída, em cima do vazio: precisa deste espaço. */
const CLOCK = { behind: 5.4, room: 5.6 };
const EXIT_INSET = 2.4;
/**
 * Um campo: a que distância ficam os meios de duas clareiras vizinhas, e a largura do que as liga. Como se tocam quase
 * todas, o que sobra pelo meio são lagos e penedos.
 */
const FIELD = { apart: [16.5, 20.5], least: 15.4, size: [8.2, 10.4], neck: [5.4, 7.6], reach: 25, shut: 0.24, lake: 13.5, lane: 15 } as const;
/** A praça de um guardião. */
const ARENA = 13;

/** Que salas há, além da chegada. A ordem é a prioridade com que escolhem lugar. */
function wanted(recipe: Recipe, random: Random): Kind[] {
  const { rooms, bells = 0, ambush = 0.25, sides = 2, hunt = false, caves = 0, errand, happenings = [] } = recipe;
  const fights = Math.max(2, rooms - 1 - bells - (hunt ? 1 : 0) - happenings.length);
  return [
    ...(hunt ? ['den' as const] : []),
    ...Array.from({ length: caves }, () => 'cave' as const),
    ...Array.from({ length: bells }, () => 'bell' as const),
    ...(errand ? ['meet' as const] : []),
    ...happenings.map(() => 'tale' as const),
    ...(rooms > 5 ? ['rest' as const] : []),
    ...Array.from({ length: sides }, () => 'side' as const),
    ...Array.from({ length: fights }, () => (random() < ambush ? 'ambush' as const : 'fight' as const)),
  ];
}

/** Desenha um mapa aberto. `null` quando os dados não deixaram; tenta-se com outros. */
export function sprawl(recipe: Recipe, random: Random): Plan | null {
  const form = recipe.wide!;
  const kinds = wanted(recipe, random);
  const total = kinds.length + 2;
  const rooms: Room[] = [];
  const corridors: Capsule[] = [];

  const clear = (shape: Capsule, but: readonly Capsule[] = []) => [...rooms.map((r) => r.shape), ...corridors].every((other) => but.includes(other) || gapBetween(shape, other) > APART);
  const field = isField(recipe);
  const add_ = (shape: Capsule, centre: Vec2, heading: number): number => rooms.push({ kind: 'fight', shape, centre, heading, group: 0, doors: [], links: [], deep: 0 }) - 1;
  const corridorBetween = (a: Room, b: Room, angle: number): Capsule =>
    ({ a: toward(a.centre, angle, edgeOf(a, angle) - INTO), b: toward(b.centre, angle + Math.PI, edgeOf(b, angle + Math.PI) - INTO), radius: between(random, PASSAGE.radius) });
  const join = (i: number, j: number, corridor: Capsule) => {
    corridors.push(corridor);
    for (const [from, to] of [[i, j], [j, i]] as const) {
      rooms[from]!.doors.push(corridor);
      rooms[from]!.links.push({ to });
    }
  };
  const shapeOf = (size: readonly [number, number], along: number): Capsule => {
    const radius = between(random, size);
    const stretch = random() < 0.35 ? between(random, [2, 5.5]) : 0;
    const half = scale(toward(vec(), along + (random() < 0.5 ? 0 : Math.PI / 2), 1), stretch / 2);
    return { a: sub(vec(), half), b: half, radius: stretch ? radius * 0.86 : radius };
  };

  /** Mais uma clareira, ligada a `from`. Devolve se coube. */
  const grow = (from: number, angle: number, size: readonly [number, number] = CLEARING, leap = false): boolean => {
    const parent = rooms[from]!;
    const probe = shapeOf(size, angle);
    const length = leap ? GAP : between(random, PASSAGE.length);
    const centre = toward(parent.centre, angle, edgeOf(parent, angle) + length + edgeAlong(probe, angle));
    const shape = { a: add(probe.a, centre), b: add(probe.b, centre), radius: probe.radius };
    if (!clear(shape)) return false;
    const room = { shape, centre } as Room;
    const corridor = corridorBetween(parent, room, angle);
    if (!leap && !clear(corridor, [parent.shape, ...parent.doors])) return false;
    const index = add_(shape, centre, angle);
    if (!leap) join(from, index, corridor);
    else {
      const brink = [toward(parent.centre, angle, edgeOf(parent, angle) - 0.9), toward(centre, angle + Math.PI, edgeAlong(probe, angle + Math.PI) - 0.9)] as const;
      parent.links.push({ to: index, leap: brink });
      rooms[index]!.links.push({ to: from, leap: [brink[1], brink[0]] });
    }
    return true;
  };
  const spread = (from: () => number, angle: (parent: Room) => number, until: number, leaps = 0): boolean => {
    for (let i = 0; rooms.length < until; i++) {
      if (i > TRIES * until) return false;
      const at = from();
      // Os vãos vêm quando já há mapa de um lado, e nunca saem da chegada.
      const leap = leaps > 0 && rooms.length >= 4 && at > 0 && random() < 0.5;
      if (grow(at, angle(rooms[at]!), undefined, leap) && leap) leaps--;
    }
    return leaps === 0;
  };
  const anywhere = () => random() * TURN;
  const loose = (most: number) => () => {
    const open = rooms.map((_, i) => i).filter((i) => rooms[i]!.links.length < (i === 0 ? 2 : most));
    // Metade das vezes segue-se pela última: assim há caminhos, e não só um molho.
    return random() < 0.5 && open.includes(rooms.length - 1) ? rooms.length - 1 : pick(random, open);
  };

  /** Mais um pedaço de campo ao pé de outro, à distância certa de todos. */
  const settle = (from: number, angle: number, size: readonly [number, number] = FIELD.size): boolean => {
    const centre = toward(rooms[from]!.centre, angle, between(random, FIELD.apart) + Math.max(0, size[0] - FIELD.size[0]) + Math.max(0, rooms[from]!.shape.radius - FIELD.size[1]));
    const wide = (room: Room) => FIELD.least + Math.max(0, room.shape.radius - FIELD.size[1]) + Math.max(0, size[0] - FIELD.size[0]);
    if (distanceToCapsule(centre, lane) < FIELD.lane || rooms.some((room) => distance(room.centre, centre) < wide(room)) || (form === 'ring' && distance(centre, middle) < FIELD.lake)) return false;
    const shape = shapeOf(size, angle);
    add_({ a: add(shape.a, centre), b: add(shape.b, centre), radius: shape.radius }, centre, angle);
    bonds.push([from, rooms.length - 1]);
    return true;
  };
  const bonds: [number, number][] = [];
  // Por onde se entra a pé, do lado de cá do ecrã: a estrada que lá vem dar fica livre.
  const entry = UPWARDS + Math.PI + (random() - 0.5) * 1.6;
  const lane: Capsule = { a: toward(vec(), entry, 6), b: toward(vec(), entry, 26), radius: 0 };
  let middle = vec();
  if (field) {
    const heading = entry + Math.PI + (random() - 0.5) * 1.6;
    add_({ a: vec(), b: vec(), radius: between(random, [6.6, 7.6]) }, vec(), heading);
    // À volta de um lago, ao comprido num vale, à roda de um terreiro, ou para onde calhar.
    middle = toward(vec(), heading, FIELD.lake + 4);
    if (form === 'hub') for (let i = 0; rooms.length < 2; i++) if (i > TRIES || !settle(0, heading, [13, 14.5])) return null;
    for (let i = 0; rooms.length < total; i++) {
      if (i > TRIES * total) return null;
      const from = form === 'strand' ? Math.max(0, rooms.length - 1 - Math.floor(random() ** 2 * 6)) : Math.floor(random() * rooms.length);
      settle(from, form === 'strand' ? heading + (random() - 0.5) * 3 : anywhere());
    }
    const bound = (i: number, j: number) => bonds.some(([a, b]) => (a === i && b === j) || (a === j && b === i));
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
      const [a, b] = [rooms[i]!.centre, rooms[j]!.centre];
      const gap = distance(a, b);
      const between_ = lerpVec(a, b, 0.5);
      // Vizinhas são as que não têm outra pelo meio.
      const next = gap < FIELD.reach + Math.max(0, rooms[i]!.shape.radius + rooms[j]!.shape.radius - 2 * FIELD.size[1]) && rooms.every((room, k) => k === i || k === j || distance(room.centre, between_) > gap / 2);
      if (!bound(i, j) && (!next || random() < FIELD.shut || (form === 'ring' && distance(between_, middle) < FIELD.lake - 3))) continue;
      join(i, j, { a: toward(a, angleOf(sub(b, a)), 2), b: toward(b, angleOf(sub(a, b)), 2), radius: between(random, FIELD.neck) });
    }
  } else if (form === 'ring') {
    const around = Math.max(5, Math.min(8, Math.round(total * 0.55)));
    const radius = (around * 23.5) / TURN;
    const tilt = random() * TURN;
    for (let i = 0; i < around; i++) {
      const at = toward(vec(), tilt + (i / around) * TURN, radius + (random() - 0.5) * 3);
      const probe = shapeOf(i ? [7.4, 8.8] : SIZES.start, tilt);
      const shape = { a: add(at, probe.a), b: add(at, probe.b), radius: probe.radius };
      if (!clear(shape)) return null;
      add_(shape, at, 0);
    }
    // Um dos lados do anel pode ter-se partido: dá-se a volta pelo outro.
    const broken = random() < 0.4 ? 1 + Math.floor(random() * (around - 2)) : -1;
    for (let i = 0; i < around; i++) {
      const j = (i + 1) % around;
      if (i === broken) continue;
      const [a, b] = [rooms[i]!, rooms[j]!];
      const corridor = corridorBetween(a, b, angleOf(sub(b.centre, a.centre)));
      if (!clear(corridor, [a.shape, b.shape, ...a.doors, ...b.doors])) return null;
      join(i, j, corridor);
    }
    const outwards = (room: Room) => (random() < 0.2 ? angleOf(sub(vec(), room.centre)) : angleOf(room.centre) + (random() - 0.5) * 2.2);
    if (!spread(() => (random() < 0.75 ? Math.floor(random() * around) : loose(3)()), outwards, total, recipe.gaps ?? 0)) return null;
  } else {
    const heading = anywhere();
    add_({ a: vec(), b: vec(), radius: between(random, SIZES.start) }, vec(), heading);
    if (form === 'hub') {
      if (!grow(0, heading, [12.5, 14])) return null;
      if (!spread(() => (random() < 0.45 && rooms[1]!.links.length < 6 ? 1 : loose(3)()), anywhere, total, recipe.gaps ?? 0)) return null;
    } else if (form === 'strand') {
      const onward = () => heading + (random() - 0.5) * 2.5;
      if (!spread(() => (random() < 0.7 ? rooms.length - 1 : loose(3)()), onward, total, recipe.gaps ?? 0)) return null;
    } else if (!spread(loose(4), anywhere, total, recipe.gaps ?? 0)) return null;
  }

  // Atalhos: sem voltas, um mapa aberto é só uma fila com becos.
  const linked = (i: number, j: number) => rooms[i]!.links.some(({ to }) => to === j);
  const pairs = rooms.flatMap((a, i) => rooms.slice(i + 1).map((b, k) => ({ i, j: i + 1 + k, gap: gapBetween(a.shape, b.shape) })))
    .filter(({ i, j, gap }) => i > 0 && gap > SHORTCUT[0] && gap < SHORTCUT[1] && !linked(i, j)).sort((a, b) => a.gap - b.gap);
  let shortcuts = field ? 0 : form === 'ring' ? 1 : form === 'web' ? 3 : 2;
  // Onde há vãos, um atalho a pé tirava-lhes o sentido.
  const cut = rooms.some(({ links }) => links.some(({ leap }) => leap));
  const side = cut ? sidesOf(rooms) : rooms.map(() => 0);
  for (const { i, j } of pairs) {
    if (shortcuts === 0) break;
    const [a, b] = [rooms[i]!, rooms[j]!];
    if (side[i] !== side[j]) continue;
    const corridor = corridorBetween(a, b, angleOf(sub(b.centre, a.centre)));
    if (!clear(corridor, [a.shape, b.shape, ...a.doors, ...b.doors])) continue;
    join(i, j, corridor);
    shortcuts--;
  }

  const ground = [...rooms.map((r) => r.shape), ...corridors];
  const [xs, zs] = [ground.flatMap(({ a, b }) => [a.x, b.x]), ground.flatMap(({ a, b }) => [a.z, b.z])];
  if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) > WIDEST) return null;

  const far = depths(rooms);
  const deepest = Math.max(...far);
  rooms.forEach((room, i) => (room.deep = far[i]! / deepest));
  rooms[0]!.kind = 'start';
  const settled = settleLast(rooms, corridors, random, cut ? side : null, recipe.boss !== undefined, field);
  if (settled < 0 || !settleRest(rooms, kinds, settled, ground)) return null;

  // Os grupos contam-se do mais perto para o mais longe: é por essa ordem que se guardam as arcas e se abrem as pistas.
  let group = 0;
  for (const room of [...rooms].sort((a, b) => a.deep - b.deep)) if (!['start', 'rest', 'meet'].includes(room.kind)) room.group = ++group;

  const nooks: Capsule[] = [];
  for (const room of rooms) {
    if (room.kind === 'last' || room.kind === 'cave') continue;
    for (let i = 0; i < 5; i++) {
      const angle = random() * TURN;
      const at = toward(room.centre, angle, edgeOf(room, angle) * between(random, [0.8, 1]));
      const nook = { a: at, b: at, radius: between(random, [3.4, 5.6]) };
      const others = [...rooms.filter((r) => r !== room).map((r) => r.shape), ...corridors.filter((c) => !room.doors.includes(c)), ...nooks];
      const leaps = room.links.flatMap(({ leap }) => leap ?? []);
      const loose = field ? distanceToUnion(at, others) > -0.6 && nooks.every((other) => distance(other.a, at) > 9) : others.every((other) => gapBetween(nook, other) > APART);
      if (loose && leaps.every((brink) => distance(brink, at) > nook.radius + GAP + 1)
        && distance(at, toward(rooms[settled]!.centre, rooms[settled]!.heading, rooms[settled]!.shape.radius + 4)) > 13) nooks.push(nook);
    }
  }

  const last = rooms[settled]!;
  const way = pathTo(rooms, settled);
  // Num campo não há estradas para todo o lado: só para onde vive ou se esconde alguém.
  const worn = new Set(rooms.flatMap((room, i) => (['rest', 'meet', 'cave', 'tale', 'den'].includes(room.kind) ? pathTo(rooms, i).flatMap((p, k, all) => (k ? [`${all[k - 1]!.x},${all[k - 1]!.z}|${p.x},${p.z}`] : [])) : [])));
  const trodden = (a: Vec2, b: Vec2): boolean => !field || worn.has(`${a.x},${a.z}|${b.x},${b.z}`) || worn.has(`${b.x},${b.z}|${a.x},${a.z}`);
  const first = way[1] ?? last.centre;
  return {
    rooms, corridors, nooks,
    road: [toward(rooms[0]!.centre, angleOf(sub(rooms[0]!.centre, first)), 3), ...way, toward(last.centre, last.heading, last.shape.radius - EXIT_INSET)],
    paths: rooms.flatMap((room, i) => room.links.filter(({ to, leap }) => to > i && !leap).map(({ to }) => [room.centre, rooms[to]!.centre])).filter(([a, b]) => trodden(a!, b!) && !way.some((p, k) => (p === a && way[k + 1] === b) || (p === b && way[k + 1] === a))),
  };
}

/** Que clareiras se alcançam a pé umas das outras: um número por cada lado dos vãos. */
function sidesOf(rooms: readonly Room[]): number[] {
  const side = rooms.map(() => -1);
  rooms.forEach((_, start) => {
    if (side[start]! >= 0) return;
    const found = [start];
    side[start] = start;
    for (const at of found) for (const { to, leap } of rooms[at]!.links) if (!leap && side[to]! < 0) (side[to] = start), found.push(to);
  });
  return side;
}

/** Metros da chegada a cada clareira, pelos caminhos que há. */
function depths(rooms: readonly Room[], from = 0): number[] {
  const far = rooms.map(() => Infinity);
  far[from] = 0;
  const queue = [from];
  for (const at of queue) {
    for (const { to } of rooms[at]!.links) {
      const total = far[at]! + distance(rooms[at]!.centre, rooms[to]!.centre);
      if (total < far[to]! - 1e-6) (far[to] = total), queue.push(to);
    }
  }
  return far;
}

/** Quantas clareiras se atravessam da chegada a cada uma. */
function hopsFrom(rooms: readonly Room[]): number[] {
  const hops = rooms.map(() => Infinity);
  hops[0] = 0;
  const queue = [0];
  for (const at of queue) for (const { to } of rooms[at]!.links) if (hops[to] === Infinity) (hops[to] = hops[at]! + 1), queue.push(to);
  return hops;
}

/** O caminho mais curto da chegada até lá, com as beiras dos vãos pelo meio. */
function pathTo(rooms: readonly Room[], goal: number): Vec2[] {
  const far = depths(rooms, goal);
  const way = [rooms[0]!.centre];
  for (let at = 0; at !== goal;) {
    const { to, leap } = [...rooms[at]!.links].sort((a, b) => far[a.to]! + distance(rooms[a.to]!.centre, rooms[at]!.centre) - far[b.to]! - distance(rooms[b.to]!.centre, rooms[at]!.centre))[0]!;
    way.push(...(leap ?? []), rooms[to]!.centre);
    at = to;
  }
  return way;
}

/** Escolhe onde fica a Fratura: longe, e com céu atrás para o relógio partido. Devolve em que clareira, ou -1. */
function settleLast(rooms: Room[], corridors: readonly Capsule[], random: Random, side: readonly number[] | null, boss: boolean, field: boolean): number {
  const hops = hopsFrom(rooms);
  const afar = Math.min(AFAR[0], rooms.length * AFAR[1]);
  const choices = rooms.map((_, i) => i)
    .filter((i) => i > 0 && rooms[i]!.deep >= FAR && hops[i]! >= Math.min(HOPS, Math.floor(rooms.length / 2)) && rooms[i]!.shape.radius < 12 && distance(rooms[i]!.centre, rooms[0]!.centre) >= afar && (!side || side[i] !== side[0]))
    .sort((a, b) => rooms[a]!.links.length - rooms[b]!.links.length || random() - 0.5);
  for (const i of choices) {
    const room = rooms[i]!;
    const others = [...rooms.filter((r) => r !== room).map((r) => r.shape), ...corridors.filter((c) => !room.doors.includes(c))];
    const radius = boss ? ARENA : between(random, SIZES.last);
    const shape = { a: room.centre, b: room.centre, radius };
    // Os vãos medem-se da borda: uma clareira com um não pode crescer.
    if (room.links.some(({ leap }) => leap) || (!field && others.some((other) => gapBetween(shape, other) < APART - 1.4))) continue;
    const ground = [shape, ...others, ...room.doors];
    // Vira-se sempre para o fundo do ecrã: de frente para a câmara, o relógio tapava a praça.
    const heading = Array.from({ length: 15 }, (_, k) => UPWARDS + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.14).find((angle) =>
      distanceToUnion(toward(room.centre, angle, radius - EXIT_INSET + CLOCK.behind), ground) > CLOCK.room - 2.9 && room.doors.every((door) => distanceToUnion(toward(room.centre, angle, radius), [door]) > 2.4)
      && others.every((other) => distanceToUnion(toward(room.centre, angle, radius - EXIT_INSET + CLOCK.behind), [other]) > CLOCK.room));
    if (heading === undefined) continue;
    Object.assign(room, { kind: 'last', shape, heading });
    return i;
  }
  return -1;
}

/** Distribui o resto pelas clareiras: o que se esconde fica nos becos, o que se procura fica longe uma coisa da outra. */
function settleRest(rooms: Room[], kinds: readonly Kind[], last: number, ground: readonly Capsule[]): boolean {
  const free = new Set(rooms.map((_, i) => i).filter((i) => i > 0 && i !== last));
  const taken = [last];
  const away = (i: number) => Math.min(...taken.map((j) => distance(rooms[i]!.centre, rooms[j]!.centre)));
  const dead = (i: number) => (rooms[i]!.links.length === 1 ? 14 : 0);
  const score: Partial<Record<Kind, (i: number) => number>> = {
    den: (i) => away(i) + dead(i) + rooms[i]!.deep * 20,
    cave: (i) => away(i) * 0.6 + dead(i),
    bell: (i) => away(i),
    // O que acontece precisa de espaço.
    tale: (i) => away(i) * 0.7 + rooms[i]!.shape.radius * 6,
    meet: (i) => -Math.abs(rooms[i]!.deep - 0.3) * 40,
    rest: (i) => -Math.abs(rooms[i]!.deep - 0.5) * 40,
    side: (i) => dead(i) * 2 + away(i) * 0.2,
  };
  for (const kind of kinds) {
    const rate = score[kind] ?? (() => 0);
    const best = [...free].filter((i) => kind !== 'cave' || mouthOf(rooms[i]!, ground) !== null).sort((a, b) => rate(b) - rate(a))[0];
    if (best === undefined) return false;
    rooms[best]!.kind = kind;
    if (kind === 'cave') rooms[best]!.heading = mouthOf(rooms[best]!, ground)!;
    free.delete(best);
    if (score[kind] && kind !== 'side') taken.push(best);
  }
  return free.size === 0;
}

/** Onde cabe a boca de uma gruta: na borda do fundo, longe das passagens. Devolve o ângulo a partir do centro. */
export function mouthOf({ centre, shape, doors, links }: Room, ground: readonly Capsule[]): number | null {
  for (let k = 0; k < 9; k++) {
    const angle = UPWARDS + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2;
    const at = toward(centre, angle, edgeOf({ centre, shape }, angle));
    const behind = toward(at, angle, 2.6);
    if (doors.some((door) => distanceToUnion(at, [door]) < 2.6) || links.some(({ leap }) => leap && distance(leap[0], at) < 5)) continue;
    if (distanceToUnion(behind, ground) > 1.6 && Math.abs(angleDelta(angle, UPWARDS)) < 1) return angle;
  }
  return null;
}
