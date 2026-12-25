import type { AmbushConfig, BoonConfig, Capsule, CaveConfig, ChestConfig, ErrandConfig, GatherConfig, HappeningConfig, KeepsakeConfig, ObstacleConfig, SpawnConfig, ZoneConfig } from '../config/types.ts';
import { add, angleOf, distance, fromAngle, lerpVec, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Gift } from '../combat/gifts.ts';
import { bestiary } from '../config/index.ts';
import { createRandom } from '../core/random.ts';
import favors from '../data/favors.json' with { type: 'json' };
import happenings from '../data/happenings.json' with { type: 'json' };
import player from '../data/player.json' with { type: 'json' };
import { distanceToCapsule, distanceToUnion, Terrain } from '../world/collision.ts';
import { adorn } from './adorn.ts';
import { DRESSING, type Recipe } from './recipe.ts';
import { APART, between, CORRIDOR, edgeAlong, edgeOf, GAP, gapBetween, INTO, type Kind, pick, type Plan, type Random, type Room, SIZES, toward, UPWARDS } from './rooms.ts';
import { type SetName, stage } from './sets.ts';
import { sprawl } from './sprawl.ts';

/** O caminho a direito anda sempre mais ou menos para o alto do ecrã: assim vê-se o que vem. */
const DRIFT = 1.15;
const TRIES = 60;
const BODY = 0.6;
/** A que velocidade anda Lucius, em metros por segundo: as corridas contam-se por ela. */
const PACE = player.moveSpeed;
/** Quantos desenhos se tentam. Os mapas abertos falham mais vezes: têm mais condições. */
const DRAWINGS = 160;
/** A boca de uma gruta: a pedra que ocupa, e a que distância dela se desce. */
const MOUTH = { radius: 1.9, height: 3.4, step: 1.15 };
/** Um relógio de sol, uma ampulheta, e quantos há num mapa aberto. */
const SUNDIAL = { radius: 0.7, height: 1 };
const HOURGLASS = { radius: 0.6, height: 1.9 };
const BOONS = ['swift', 'keen', 'shell', 'well'] as const;
const SPRING = { radius: 0.5, height: 1.3 };

const round = ({ x, z }: Vec2): Vec2 => vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);

/** Faz uma zona inteira a partir da receita. A mesma semente dá sempre a mesma zona. */
export function generate(recipe: Recipe): ZoneConfig {
  for (let attempt = 0; attempt < DRAWINGS; attempt++) {
    const plan = (recipe.wide ? sprawl : layOut)(recipe, createRandom(recipe.seed + attempt * 7919));
    if (plan) return adorn(recipe, plan, furnish(recipe, plan, createRandom(recipe.seed * 31 + attempt)));
  }
  throw new Error(`Não coube nenhum desenho para "${recipe.id}"`);
}

/** Que salas há, por ordem. */
function sequence(recipe: Recipe, random: Random): Kind[] {
  const { rooms, bells = 0, ambush = recipe.rush ? 0 : 0.25 } = recipe;
  if (recipe.company) return ['start', ...Array.from({ length: rooms }, () => 'rest' as const), 'last'];
  const kinds: Kind[] = Array.from({ length: rooms }, () => (random() < ambush ? 'ambush' : 'fight'));
  // Os sinos ficam espaçados; a primeira sala é sempre um combate à vista.
  kinds[0] = 'fight';
  for (let i = 0; i < bells; i++) kinds[Math.round(((i + 1) * rooms) / (bells + 0.6)) - 1] = 'bell';
  if (rooms > 5 && !recipe.rush) kinds.splice(Math.ceil(rooms / 2), 0, 'rest');
  return ['start', ...kinds, 'last'];
}

function layOut(recipe: Recipe, random: Random): Plan | null {
  const rooms: Room[] = [];
  const corridors: Capsule[] = [];
  const road: Vec2[] = [];
  const kinds = sequence(recipe, random);
  let gaps = recipe.gaps ?? 0;
  let heading = UPWARDS + (random() - 0.5) * 0.8;
  let group = 0;

  const shapeAt = (kind: Kind, centre: Vec2, along: number): Capsule => {
    const radius = kind === 'last' && recipe.boss ? 13 : between(random, SIZES[kind]);
    // Algumas salas são compridas em vez de redondas.
    const stretch = kind === 'fight' && random() < 0.45 ? between(random, [2, 5]) : 0;
    const side = scale(fromAngle(along + (random() < 0.5 ? 0 : Math.PI / 2)), stretch / 2);
    return { a: sub(centre, side), b: add(centre, side), radius: stretch ? radius * 0.86 : radius };
  };
  const clear = (shape: Capsule, but: readonly Capsule[] = []) => [...rooms.map((r) => r.shape), ...corridors].every((other) => but.includes(other) || gapBetween(shape, other) > APART);

  for (const [index, kind] of kinds.entries()) {
    const before = rooms.at(-1);
    if (!before) {
      const shape = shapeAt(kind, vec(), heading);
      rooms.push({ kind, shape, centre: vec(), heading, group: 0, doors: [], links: [], deep: 0 });
      road.push(toward(vec(), heading + Math.PI, 3), vec());
      continue;
    }
    let placed = false;
    for (let i = 0; i < TRIES && !placed; i++) {
      const bend = UPWARDS + Math.max(-DRIFT, Math.min(DRIFT, heading - UPWARDS + (random() - 0.5) * 2.1));
      const jump = gaps > 0 && index > 2 && kind !== 'last' && random() < 0.5;
      const length = jump ? GAP : between(random, CORRIDOR.length);
      const probe = shapeAt(kind, vec(), bend);
      const centre = toward(before.centre, bend, edgeOf(before, bend) + length + edgeAlong(probe, bend));
      const shape = { a: add(probe.a, centre), b: add(probe.b, centre), radius: probe.radius };
      // Um corredor vai do meio de uma sala ao meio da outra: assim a passagem nunca aperta.
      const corridor: Capsule = { a: toward(before.centre, bend, edgeOf(before, bend) - INTO), b: toward(centre, bend + Math.PI, edgeAlong(probe, bend) - INTO), radius: between(random, CORRIDOR.radius) };
      if (!clear(shape) || (!jump && !clear(corridor, [before.shape, ...before.doors]))) continue;
      heading = bend;
      if (jump) gaps--;
      else {
        corridors.push(corridor);
        before.doors.push(corridor);
      }
      if (kind !== 'rest') group++;
      rooms.push({ kind, shape, centre, heading, group: kind === 'rest' ? 0 : group, doors: jump ? [] : [corridor], links: [], deep: index / kinds.length });
      if (jump) road.push(toward(before.centre, bend, edgeOf(before, bend) - 0.9), toward(centre, bend + Math.PI, edgeAlong(probe, bend) - 0.9));
      else road.push(lerpVec(corridor.a, corridor.b, 0.5));
      road.push(centre);
      placed = true;
    }
    if (!placed) return null;
  }

  // Salas laterais: becos com alguma coisa que valha a pena.
  const spine = rooms.slice(1, -1).filter(({ kind }) => kind !== 'rest');
  for (let made = 0, i = 0; made < (recipe.sides ?? 0) && i < TRIES * 4; i++) {
    const from = pick(random, spine);
    const angle = from.heading + (random() < 0.5 ? 1 : -1) * between(random, [0.9, 1.9]);
    const probe = shapeAt('side', vec(), angle);
    const centre = toward(from.centre, angle, edgeOf(from, angle) + between(random, [3.5, 6]) + probe.radius);
    const shape = { a: centre, b: centre, radius: probe.radius };
    const corridor: Capsule = { a: toward(from.centre, angle, edgeOf(from, angle) - INTO), b: toward(centre, angle + Math.PI, probe.radius - INTO), radius: 2.7 };
    if (!clear(shape) || !clear(corridor, [from.shape, ...from.doors])) continue;
    corridors.push(corridor);
    from.doors.push(corridor);
    rooms.push({ kind: 'side', shape, centre, heading: angle, group: 100 + made, doors: [corridor], links: [], deep: from.deep });
    made++;
  }
  const last = rooms.find(({ kind }) => kind === 'last')!;
  road.push(toward(last.centre, heading, last.shape.radius - 2.4));
  return { rooms, corridors, road, paths: [], nooks: [] };
}

const QUIET_ENOUGH: readonly Kind[] = ['side', 'fight', 'ambush', 'rest'];

/** Quanto se anda desta sala a cada uma das outras, sem saltar vãos, e por onde. */
function walks(rooms: readonly Room[], from: Room): { far: number[]; back: number[] } {
  const far = rooms.map((room) => (room === from ? 0 : Infinity));
  const back = rooms.map(() => -1);
  const open = new Set(rooms.keys());
  while (open.size) {
    const at = [...open].reduce((best, i) => (far[i]! < far[best]! ? i : best));
    open.delete(at);
    if (far[at] === Infinity) break;
    for (const { to, leap } of rooms[at]!.links) {
      const total = far[at]! + distance(rooms[at]!.centre, rooms[to]!.centre);
      if (!leap && total < far[to]!) (far[to] = total), (back[to] = at);
    }
  }
  return { far, back };
}

interface Visited { stops: Room[]; tour: number; spare?: Room }

/** Um rasto: três salas no caminho de quem pede até à mais distante a que se chega a andar. */
function alongTrail(rooms: readonly Room[], meet: Room): Visited | null {
  const { far, back } = walks(rooms, meet);
  const fit = rooms.map((_, i) => i).filter((i) => rooms[i] !== meet && far[i]! < Infinity && QUIET_ENOUGH.includes(rooms[i]!.kind)).sort((a, b) => far[a]! - far[b]!);
  if (fit.length < 3) return null;
  const end = fit.at(-1)!;
  const path: number[] = [];
  for (let i = back[end]!; i >= 0; i = back[i]!) if (fit.includes(i)) path.unshift(i);
  // Se o caminho é curto, o rasto dá uma volta por outra sala.
  for (const i of fit) if (path.length < 2 && i !== end && !path.includes(i)) path.push(i);
  path.sort((a, b) => far[a]! - far[b]!);
  const stops = [path[Math.floor((path.length - 1) / 3)]!, path[Math.max(1, Math.round(((path.length - 1) * 2) / 3))]!, end].map((i) => rooms[i]!);
  return { stops, tour: far[end]! };
}

/** Três salas a uma volta que se possa correr de seguida, e uma quarta à parte. */
function around(rooms: readonly Room[], meet: Room): Visited | null {
  const { far: near } = walks(rooms, meet);
  const fit = rooms.filter((room, i) => room !== meet && near[i]! < Infinity && QUIET_ENOUGH.includes(room.kind));
  if (fit.length < 4) return null;
  const far = fit.map((from) => { const { far: all } = walks(rooms, from); return fit.map((to) => all[rooms.indexOf(to)]!); });
  let best: Visited | null = null;
  let miss = Infinity;
  for (let a = 0; a < fit.length; a++) for (let b = a + 1; b < fit.length; b++) for (let c = b + 1; c < fit.length; c++) {
    const [ab, bc, ca] = [far[a]![b]!, far[b]![c]!, far[c]![a]!];
    const tour = ab + bc + ca - Math.max(ab, bc, ca);
    if (Math.abs(tour - favors.wind.tour) >= miss) continue;
    miss = Math.abs(tour - favors.wind.tour);
    best = { stops: [fit[a]!, fit[b]!, fit[c]!], tour };
  }
  return { ...best!, spare: fit.filter((room) => !best!.stops.includes(room)).sort((x, y) => x.links.length - y.links.length || y.deep - x.deep)[0]! };
}

/** Mobília, gente, luz e tudo o que se encontra. */
function furnish(recipe: Recipe, { rooms, corridors, road, paths, nooks }: Plan, random: Random): ZoneConfig {
  const ground = [...rooms.map((r) => r.shape), ...corridors, ...nooks];
  const dressing = DRESSING[recipe.look] ?? DRESSING.woods!;
  const last = rooms.find(({ kind }) => kind === 'last')!;
  const exit = road.at(-1)!;
  const roadSegments: Capsule[] = [road, ...paths].flatMap((way) => way.slice(1).map((b, i) => ({ a: way[i]!, b, radius: 0 })));
  const obstacles: ObstacleConfig[] = [];
  const taken: Capsule[] = [];
  const free = (at: Vec2, radius: number) => new Terrain(ground, obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius }))).isFree(at, radius) && taken.every((t) => distanceToCapsule(at, t) > radius);

  /** Um sítio livre dentro da sala, longe do que já lá está. */
  const spot = (room: Room, radius: number, reach: readonly [number, number] = [0, 0.8], tries = 80): Vec2 | null => {
    for (let i = 0; i < tries; i++) {
      const angle = random() * Math.PI * 2;
      const at = round(toward(lerpVec(room.shape.a, room.shape.b, random()), angle, room.shape.radius * Math.sqrt(between(random, [reach[0] ** 2, reach[1] ** 2]))));
      if (free(at, radius) && distance(at, exit) > 3) return at;
    }
    return null;
  };
  const reserve = (at: Vec2, radius: number) => taken.push({ a: at, b: at, radius });

  // De onde e para onde se salta, não pode haver nada.
  const keepLeaps = () => {
    for (const { links } of rooms) for (const { leap } of links) if (leap) reserve(leap[0], 1.5);
  };
  keepLeaps();
  // Primeiro o que se vem procurar; a mobília ajeita-se à volta.
  const offRoad = (at: Vec2, radius: number) => roadSegments.every((s) => distanceToCapsule(at, s) > radius);
  const stand = (room: Room, model: string, { radius, height }: { radius: number; height: number }, reach: readonly [number, number] = [0.15, 0.62]): Vec2 | null => {
    for (let i = 0; i < 60; i++) {
      const at = spot(room, radius + 1.1, reach, 1);
      if (!at || !offRoad(at, radius + 1)) continue;
      obstacles.push({ model, a: at, radius, height });
      reserve(at, radius + 1.7);
      return at;
    }
    return null;
  };
  const caves: CaveConfig[] = [];
  for (const room of rooms.filter(({ kind }) => kind === 'cave')) {
    const angle = room.heading;
    const lip = toward(room.centre, angle, edgeOf(room, angle) - 0.5);
    const at = round(toward(lip, angle + Math.PI, MOUTH.radius + MOUTH.step));
    obstacles.push({ model: 'mouth', a: round(lip), radius: MOUTH.radius, height: MOUTH.height, facing: Math.round(((angle + Math.PI) * 180) / Math.PI) });
    reserve(at, 1.6);
    caves.push({ at, name: recipe.cellars![caves.length]! });
  }
  const dials: Vec2[] = [];
  const boons: BoonConfig[] = [];
  if (recipe.wide && !recipe.below) {
    const calm = rooms.filter(({ kind }) => kind === 'rest');
    const busy = rooms.filter(({ kind }) => kind === 'fight' || kind === 'ambush').sort((a, b) => a.deep - b.deep);
    // Um relógio de sol a meio caminho: quem o encontra já procurou um bocado.
    for (const room of calm.length ? calm : busy.slice(2, 3)) {
      const at = stand(room, 'sundial', SUNDIAL);
      if (at) dials.push(at);
    }
    for (const room of [busy.at(-1)!, ...(random() < 0.5 ? [busy[0]!] : [])]) {
      const at = stand(room, 'hourglass', HOURGLASS);
      if (at) boons.push({ at, kind: pick(random, BOONS) });
    }
  }
  const meet = rooms.find(({ kind }) => kind === 'meet');
  let errand: ErrandConfig | null = null;
  let quarry: Room | null = null;
  if (meet && recipe.errand) {
    const { errand: told } = recipe;
    const at = spot(meet, 0.9, [0.1, 0.45]) ?? round(meet.centre);
    reserve(at, 1.7);
    // O que se pede está longe de quem o pede.
    const visited = told.kind === 'trail' ? alongTrail(rooms, meet) : told.kind === 'wind' ? around(rooms, meet) : null;
    quarry = told.kind === 'stand' ? meet : (visited?.stops.at(-1) ?? rooms.filter(({ kind }) => ['side', 'fight', 'ambush'].includes(kind)).sort((a, b) => distance(b.centre, meet.centre) - distance(a.centre, meet.centre))[0]!);
    if (told.kind === 'stand') meet.group = rooms.length + 1;
    errand = { ...told, at, facing: Math.round((angleOf(sub(meet.centre, at)) * 180) / Math.PI), group: quarry.group, target: round(quarry.centre) };
    // Um desenho sem onde pôr um rasto não o tem.
    if (!visited && (told.kind === 'trail' || told.kind === 'wind')) errand = null;
    else if (visited) {
      const post = told.kind === 'wind';
      const put = (room: Room, reach: readonly [number, number]): Vec2 => {
        const place = (post ? stand(room, 'spring', SPRING, reach) : null) ?? spot(room, 1.1, reach) ?? spot(room, 0.8) ?? round(room.centre);
        reserve(place, 1.7);
        return place;
      };
      errand.stops = visited.stops.map((room) => put(room, [0.1, 0.55]));
      if (post) {
        errand.seconds = Math.round((visited.tour / PACE) * favors.wind.slack + favors.wind.extra);
        // O que ninguém mencionou fica encostado à beira de outra clareira.
        errand.hidden = put(visited.spare!, [0.55, 0.8]);
      } else {
        const end = errand.stops.at(-1)!;
        errand.meets = Array.from({ length: 24 }, (_, i) => round(toward(end, (i / 24) * Math.PI * 2 + 0.7, 2.1))).find((p) => free(p, 0.5)) ?? end;
      }
    }
  }

  /** Põe um cenário inteiro na sala, fora dos caminhos. Devolve onde ficou o meio dele. */
  const set = (room: Room, name: SetName): Vec2 | null => {
    for (let i = 0; i < 120; i++) {
      const at = round(toward(room.centre, random() * Math.PI * 2, Math.sqrt(random()) * room.shape.radius * 0.6));
      const pieces = stage(name, at, random() < 0.5);
      const fits = pieces.every(({ a, b = a, radius }) => [a, lerpVec(a, b, 0.5), b].every((p) => free(p, radius + 1.3) && offRoad(p, radius + (i < 60 ? 1 : 0.7)) && distance(p, exit) > 5));
      if (!fits) continue;
      obstacles.push(...pieces);
      return at;
    }
    return null;
  };
  // O que está a acontecer escolhe lugar antes das pedras. Se não couber, é uma clareira como as outras.
  const tales: (HappeningConfig & { room: Room })[] = [];
  const stories = [...(recipe.happenings ?? [])];
  for (const room of rooms.filter(({ kind }) => kind === 'tale')) {
    const kind = stories.shift()!;
    const at = kind === 'altar' || kind === 'camp' || kind === 'caravan' ? set(room, kind) : spot(room, 1.4, [0, 0.35]);
    if (!at) {
      room.kind = 'fight';
      continue;
    }
    reserve(at, kind === 'thief' ? 1 : 1.9);
    tales.push({
      kind, at, facing: 45, group: room.group, room,
      ...(kind === 'altar' ? { curse: pick(random, happenings.altar.curses) as Gift } : {}), ...(kind === 'leak' ? { pool: Object.keys(recipe.foes) } : {}),
    });
  }

  for (const room of rooms) {
    if (room.kind === 'bell') reserve(room.centre, 1.6);
    const wanted = room.kind === 'start' ? 1 : room.kind === 'rest' || room.kind === 'meet' || room.kind === 'cave' || room.kind === 'tale' ? 1 : room.kind === 'last' ? (recipe.boss ? 5 : 3) : room.kind === 'side' ? 1 : 2 + Math.floor(random() * 2);
    for (let i = 0, made = 0; i < 50 && made < wanted; i++) {
      const [model, radius, height, length = 0] = pick(random, dressing.obstacles);
      const at = spot(room, radius + 1.5, recipe.boss && room.kind === 'last' ? [0.6, 0.75] : [0.35, 0.8], 12);
      if (!at) continue;
      const half = scale(fromAngle(random() * Math.PI), length / 2);
      const [a, b] = [round(sub(at, half)), round(add(at, half))];
      const shape: Capsule = { a, b, radius };
      // Contorna-se sempre: há espaço para um corpo entre isto e a borda, e a rua fica livre.
      const roomy = [a, b].every((p) => distanceToUnion(p, ground) < -(radius + 1.5));
      const aside = roadSegments.every((s) => gapBetween(shape, { ...s, radius: 0 }) > 1.5);
      const alone = obstacles.every((o) => gapBetween(shape, { a: o.a, b: o.b ?? o.a, radius: o.radius }) > 1.6);
      if (!roomy || !aside || !alone || distance(at, exit) < 4) continue;
      obstacles.push({ model, a, ...(length ? { b } : {}), radius, height: Math.round(height * between(random, [0.85, 1.15]) * 10) / 10 });
      made++;
    }
  }

  const enemies: SpawnConfig[] = [];
  const ambushes: AmbushConfig[] = [];
  const chests: ChestConfig[] = [];
  const gather: GatherConfig[] = [];
  const party = createParty(recipe, random);
  let elites = recipe.elites ?? Math.max(1, Math.round(recipe.rooms / 3));
  const spine = rooms.filter(({ kind }) => kind !== 'side');
  /** Num mapa aberto só conta o que a etapa pede; o resto é de quem o quiser. */
  const asked = (kind: Kind) => !recipe.wide || kind === 'last' || kind === 'bell' || kind === 'den';
  /** Quem está metido no que se passa numa clareira. */
  const castOf = ({ kind, room, at: centre, curse }: (typeof tales)[number]): SpawnConfig[] => {
    const { group } = room;
    const cast: SpawnConfig[] = [];
    const wave = (load: number, more: (i: number) => Partial<SpawnConfig>, reach: readonly [number, number] = [0.3, 0.8]) => {
      for (const [i, type] of party(load).entries()) {
        const at = spot(room, BODY + 0.65, reach);
        if (at) cast.push({ type, group, at, patrol: [], optional: true, ...more(i) });
      }
    };
    const { weight = 3 } = recipe;
    if (kind === 'thief') cast.push({ type: 'thief', group, at: centre, patrol: [], optional: true });
    if (kind === 'altar') for (let n = 1; n <= happenings.altar.waves; n++) wave(weight * (0.75 + 0.15 * n), (i) => ({ wave: n, curse: curse!, ...(n === happenings.altar.waves && i === 0 ? { elite: true } : {}) }));
    if (kind === 'camp') wave(weight * happenings.camp.weight, (i) => ({ drowsy: true, ...(i < happenings.camp.elites ? { elite: true } : {}) }), [0.1, 0.65]);
    if (kind === 'caravan') for (const n of [0, 1]) wave(weight * happenings.caravan.weight, (i) => ({ ...(n ? { wave: 1 } : {}), ...(n && i === 0 ? { elite: true } : {}) }), [0.15, 0.7]);
    // Quem lá está olha para o que lhe interessa.
    if (kind === 'camp' || kind === 'caravan') for (const one of cast) one.facing = Math.round((angleOf(sub(centre, one.at)) * 180) / Math.PI);
    return cast;
  };
  for (const room of rooms) {
    const { kind, group } = room;
    if (kind === 'start' || kind === 'rest' || recipe.company) continue;
    if (kind === 'meet' && errand?.kind !== 'stand') continue;
    if (kind === 'tale') {
      enemies.push(...castOf(tales.find((tale) => tale.room === room)!));
      continue;
    }
    const optional = kind === 'side' || recipe.rush || !asked(kind) ? { optional: true } : {};
    if (kind === 'last' && recipe.boss) {
      enemies.push({ type: recipe.boss, group, at: round(toward(room.centre, room.heading, 3)), patrol: [], facing: Math.round(((room.heading + Math.PI) * 180) / Math.PI) });
      continue;
    }
    const deep = recipe.wide ? room.deep : spine.indexOf(room) / spine.length;
    const load = (recipe.weight ?? 3) * (kind === 'side' || kind === 'cave' ? 0.8 : 0.85 + 0.35 * deep) * (kind === 'last' || (kind === 'den' && !recipe.hunt) ? 1.25 : 1);
    const guest = room === quarry && errand?.kind === 'hunt';
    const waves = kind === 'side' || kind === 'cave' ? 1 : kind === 'meet' ? 3 : Math.max(kind === 'bell' ? 3 : kind === 'last' ? (recipe.siege ?? 2) : 1, Math.round((recipe.waves ?? 1.7) + (random() - 0.5) * 0.9));
    const sprung = kind === 'ambush' || kind === 'bell' || kind === 'meet';
    if (sprung && kind !== 'meet') ambushes.push({ group, at: round(room.centre), radius: kind === 'bell' ? 2.2 : 4, ...(kind === 'bell' ? { bell: true } : {}) });
    const leads = kind === 'last' || kind === 'side' || kind === 'den' || guest || (elites > 0 && kind === 'fight' && deep > 0.25 && random() < 0.6);
    if (leads && kind === 'fight') elites--;
    for (let wave = 0; wave < waves; wave++) {
      for (const [i, type] of party(load * (wave ? 0.85 : 1)).entries()) {
        const at = spot(room, BODY + 0.65, sprung ? [0.35, 0.8] : [0.15, 0.75]);
        if (!at) continue;
        const elder = leads && wave === (waves > 1 ? waves - 1 : 0) && i === 0;
        const named = !elder ? undefined : guest ? errand!.foe : kind === (recipe.hunt ? 'den' : 'last') ? recipe.champion : undefined;
        const beat = !sprung && wave === 0 && random() < 0.45 ? spot(room, BODY + 0.65, [0.1, 0.7]) : null;
        const patrol = beat && distance(beat, at) < 7 && pathFree(at, beat, ground, obstacles) ? [beat, at] : [];
        enemies.push({
          type: named?.[0] ?? type, group, at, patrol, ...optional, ...(elder ? { elite: true } : {}), ...(named ? { champion: named[1] } : {}),
          ...(wave + (sprung ? 1 : 0) > 0 ? { wave: wave + (sprung ? 1 : 0) } : {}),
        });
        if (wave === 0) reserve(at, 0.5);
      }
    }
  }
  taken.length = 0;
  keepLeaps();
  for (const { at } of tales) reserve(at, 1.5);
  // Quem se levanta do chão a meio do combate não pode sair de dentro de uma arca.
  for (const { at } of enemies) reserve(at, 0.6);
  for (const room of rooms) if (room.kind === 'bell') reserve(room.centre, 2.2);

  const place = (room: Room, radius: number, reach: readonly [number, number]): Vec2 | null => {
    const at = spot(room, radius, reach);
    if (at) reserve(at, 1);
    return at;
  };
  // O que se veio buscar fica espalhado pelo caminho, e a última coisa na última sala.
  const wanted = recipe.keepsakes ?? [];
  const thing = errand?.kind === 'find' ? place(quarry!, 0.9, [0.1, 0.6]) : null;
  if (thing) errand!.target = thing;
  const along = recipe.wide && !recipe.below
    ? rooms.filter(({ kind }) => ['side', 'fight', 'ambush', 'cave'].includes(kind)).sort((a, b) => a.links.length - b.links.length || b.deep - a.deep).slice(0, wanted.length).sort((a, b) => a.deep - b.deep)
    : spine.filter(({ kind }) => kind !== 'start').sort((a, b) => (a.kind === 'last' ? 1 : b.kind === 'last' ? -1 : a.deep - b.deep));
  const keepsakes = wanted.flatMap(([name, text], i): KeepsakeConfig[] => {
    const room = along[Math.round(((i + 1) * along.length) / wanted.length) - 1]!;
    const at = place(room, 1, [0.25, 0.7]) ?? round(room.centre);
    return [{ at, name, text, after: room.group }];
  });
  // Arcas e veios têm corpo: a rua fica livre.
  for (const segment of roadSegments) taken.push({ ...segment, radius: 0.6 });
  // Cada sala lateral guarda uma arca boa; no caminho há mais uma ou duas, pequenas.
  for (const room of rooms) {
    if (room.kind === 'tale') {
      const { kind } = tales.find((tale) => tale.room === room)!;
      const at = kind === 'altar' || kind === 'camp' ? place(room, 1.1, [0.3, 0.7]) : null;
      if (at) chests.push({ at, after: room.group, worth: happenings[kind as 'altar' | 'camp'].worth });
      continue;
    }
    if (!['side', 'bell', 'den'].includes(room.kind) && !(room.kind === 'last' && !recipe.boss) && random() > 0.18) continue;
    if (recipe.company || room.kind === 'start' || room.kind === 'rest' || room.kind === 'meet' || (room.kind === 'last' && recipe.boss)) continue;
    const at = place(room, 1.1, [0.55, 0.85]);
    if (at) chests.push({ at, after: room.group, worth: room.kind === 'last' && recipe.prize !== undefined ? recipe.prize : room.kind === 'side' ? (random() < 0.35 ? 2 : 1) : room.kind === 'last' || room.kind === 'den' ? 1 : 0 });
  }
  for (const room of rooms) {
    const share = recipe.company || recipe.rush ? 0 : room.kind === 'rest' ? 3 : room.kind === 'meet' ? 1 : room.kind === 'last' && recipe.boss ? 0 : random() < 0.6 ? 1 : 0;
    for (let i = 0; i < share; i++) {
      const at = place(room, 0.9, [0.6, 0.9]);
      if (at) gather.push({ kind: pick(random, ['metal', 'cloth', 'glass']), at });
    }
  }
  const hideouts = [...rooms.filter(({ kind }) => kind === 'side'), ...rooms.filter(({ kind }) => kind === 'rest'), ...rooms.filter(({ kind }) => kind === 'fight')];
  const birds = (recipe.birds ?? []).flatMap((id, i) => {
    const at = place(hideouts[i % hideouts.length]!, 0.8, [0.65, 0.9]);
    return at ? [{ id, at }] : [];
  });

  const summons = (recipe.summons ?? []).map((type, i, all) => ({ type, at: round(toward(last.centre, last.heading + Math.PI + ((i + 0.5) / all.length - 0.5) * 3.6, 8)) }))
    .map((s) => ({ ...s, at: nudge(s.at, ground, obstacles) }));
  return {
    id: recipe.id, chapter: recipe.chapter, name: recipe.name, objective: recipe.objective, look: recipe.look, skills: recipe.skills, memories: [],
    ...(recipe.boss && summons.length + (recipe.turnStory ? 1 : 0) > 0 ? { turn: { skill: 'collapse' as const, summons } } : {}),
    story: recipe.story, level: recipe.level, seed: recipe.seed, maxAttackers: recipe.maxAttackers ?? 2,
    playerStart: round(road[1]!), exit: { ...round(exit), radius: 2 }, road: road.map(round), ground: ground.map(({ a, b, radius }) => ({ a: round(a), b: round(b), radius: Math.round(radius * 100) / 100 })),
    ...(recipe.air ? { air: recipe.air } : {}),
    ...(recipe.wide ? {
      paths: paths.map((way) => way.map(round)),
      wide: rooms.map(({ centre, shape, links }) => ({ at: round(centre), radius: Math.round((shape.radius + distance(shape.a, shape.b) / 2) * 10) / 10, links: links.map(({ to, leap }) => ({ to, ...(leap ? { leap: [round(leap[0]), round(leap[1])] as [Vec2, Vec2] } : {}) })) })),
      caves, dials, boons, ...(errand ? { errand } : {}), ...(tales.length ? { happenings: tales.map(({ room: _, ...tale }) => tale) } : {}),
    } : {}),
    obstacles, enemies, ambushes, gather, chests, birds, ...(recipe.omen ? { omen: recipe.omen } : {}),
    ...(keepsakes.length ? { keepsakes } : {}), ...(recipe.company ? { company: recipe.company } : {}),
    ...(recipe.rush ? { rush: Math.round(roadSegments.reduce((sum, { a, b }) => sum + distance(a, b), 0) / PACE * recipe.rush) } : {}),
    scenery: dress(recipe, rooms, ground, road, last, random),
  };
}

const pathFree = (a: Vec2, b: Vec2, ground: readonly Capsule[], obstacles: readonly ObstacleConfig[]): boolean =>
  new Terrain(ground, obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius }))).isPathFree(a, b, BODY);

function nudge(at: Vec2, ground: readonly Capsule[], obstacles: readonly ObstacleConfig[]): Vec2 {
  const to = vec(at.x, at.z);
  new Terrain(ground, obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius }))).resolve(to, 0.8);
  return round(to);
}

/** Quanto pesa cada inimigo numa sala. Quem não está aqui pesa 1. */
const BURDEN: Record<string, number> = { smith: 1.8, stilt: 1.6, drowned: 1.3, reaper: 1.4, page: 0.5, cinder: 0.5, lantern: 0.6, hollow: 1.3, sentry: 1.3, ironclad: 1.6, deckhand: 1.2, frostguard: 1.4, halfway: 1.2, taken: 1.7 };
/** Destes basta um por sala: dois a proteger-se um ao outro nunca mais acabavam. */
const ALONE = new Set(['crier']);
/** Quem dispara de longe e lá fica. Em cada grupo são quando muito metade: uma sala cheia deles é só fugir. */
const shoots = (type: string): boolean => (bestiary[type]?.holdDistance ?? 0) >= 7;

/** Junta gente até encher a sala, sem deixar uma sala só com quem luta de longe. */
function createParty({ foes }: Recipe, random: Random): (load: number) => string[] {
  const names = Object.keys(foes);
  const mixed = names.some((name) => !shoots(name) && !ALONE.has(name));
  const total = Object.values(foes).reduce((a, b) => a + b, 0);
  const draw = () => {
    let roll = random() * total;
    return names.find((name) => (roll -= foes[name]!) < 0) ?? names[0]!;
  };
  return (load) => {
    const party: string[] = [];
    for (let left = load; left > 0.35 && party.length < 9;) {
      const type = draw();
      if (ALONE.has(type) && party.includes(type)) {
        // Sem isto uma sala só com um tipo não acabava de se encher.
        if (names.every((name) => ALONE.has(name))) break;
        continue;
      }
      if (mixed && shoots(type) && party.filter(shoots).length >= 1 + Math.floor(party.length / 2)) continue;
      // Os pequenos andam aos três.
      const count = (BURDEN[type] ?? 1) <= 0.5 ? 3 : 1;
      for (let i = 0; i < count; i++) party.push(type);
      left -= (BURDEN[type] ?? 1) * count;
    }
    return party.sort((a, b) => (BURDEN[b] ?? 1) - (BURDEN[a] ?? 1));
  };
}

/** Matas, luzes e destroços. Nada disto tapa o caminho: a câmara olha de baixo do ecrã para cima. */
function dress({ look, boss }: Recipe, rooms: readonly Room[], ground: readonly Capsule[], road: readonly Vec2[], last: Room, random: Random): ZoneConfig['scenery'] {
  const { ruins: models, groves: thick, lampEvery } = DRESSING[look] ?? DRESSING.woods!;
  const outline = ground.flatMap((g) => {
    const count = Math.max(6, Math.round((g.radius * 6.3) / 2.2));
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      return { at: toward(angle > Math.PI ? g.a : g.b, angle, g.radius), angle };
    });
  }).filter(({ at }) => distanceToUnion(at, ground) > -0.3);
  const exit = road.at(-1)!;
  const beyond = normalize(sub(exit, last.centre));
  const clock = add(exit, scale(beyond, boss ? 6.4 : 5.4));
  const groves: ZoneConfig['scenery']['groves'] = [];
  const lamps: Vec2[] = [];
  for (const { at, angle } of outline) {
    // De frente para a câmara, uma árvore tapava quem passa.
    const front = Math.cos(angle - UPWARDS - Math.PI);
    const radius = between(random, [2.2, 3.2]);
    const centre = round(toward(at, angle, radius * 0.72));
    if (front < 0.25 && random() < thick * 0.75 && distance(centre, clock) > 7.5 && distance(centre, exit) > 6 && distanceToUnion(centre, ground) > radius - 1.3
      && groves.every((g) => distance(g, centre) > g.radius + radius * 0.8)) groves.push({ ...centre, radius: Math.round(radius * 10) / 10 });
  }
  for (const { at, angle } of outline) {
    const spot = round(toward(at, angle, -0.05));
    if (lamps.every((l) => distance(l, spot) > lampEvery) && groves.every((g) => distance(g, spot) > g.radius * 0.6) && distance(spot, exit) > 4 && distanceToUnion(spot, ground) > -0.3) lamps.push(spot);
  }
  const ruins: ZoneConfig['scenery']['ruins'] = [];
  for (let i = 0; i < 260 && ruins.length < rooms.length * 1.6; i++) {
    const from = pick(random, rooms);
    const angle = random() * Math.PI * 2;
    const at = toward(from.centre, angle, from.shape.radius + between(random, [4, 14]));
    const gap = distanceToUnion(at, ground);
    const front = Math.cos(angle - UPWARDS - Math.PI);
    if (gap < 3.6 || gap > 13 || distance(at, clock) < 9 || ruins.some((r) => distance(r, at) < 9) || groves.some((g) => distance(g, at) < g.radius + 2.6)) continue;
    // Do lado da câmara, só bem lá em baixo.
    const y = front > 0.1 ? between(random, [-5.5, -3.6]) : between(random, [-3, -0.6]);
    if (front > 0.1 && gap < 6) continue;
    ruins.push({ model: pick(random, models), ...round(at), y: Math.round(y * 10) / 10, yaw: Math.round(random() * 360), tilt: Math.round((random() - 0.5) * 34), scale: Math.round(between(random, [0.95, 1.35]) * 100) / 100 });
  }
  return { groves, lamps, ruins, clock: { ...round(clock), y: boss ? 2.4 : 1.4, radius: boss ? 6.4 : 4.4 }, dial: { ...round(last.centre), radius: boss ? 7.2 : 3.8 } };
}
