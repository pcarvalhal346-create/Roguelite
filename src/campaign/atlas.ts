import { bestiary, campaign as crafted } from '../config/index.ts';
import type { GameConfig, Gate, HappeningKind, PassageKind, Rules, SkillId, Whisper, ZoneConfig } from '../config/types.ts';
import { add, angleOf, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/campaign.json' with { type: 'json' };
import errands from '../data/errands.json' with { type: 'json' };
import happenings from '../data/happenings.json' with { type: 'json' };
import hollows from '../data/hollows.json' with { type: 'json' };
import oaths from '../data/promises.json' with { type: 'json' };
import scenes from '../data/scenes.json' with { type: 'json' };
import whispers from '../data/whispers.json' with { type: 'json' };
import type { Guest } from '../hero/guests.ts';
import type { Form, Mods } from '../hero/stats.ts';
import { type Family, type Slot, SLOTS } from '../hero/items.ts';
import { generate } from '../worldgen/generate.ts';
import { type Gates, joined } from '../worldgen/passage.ts';
import { type ErrandRecipe, HOURS, type Recipe } from '../worldgen/recipe.ts';
import type { Sprawl } from '../worldgen/sprawl.ts';
import townsfolk from '../data/evenfall.json' with { type: 'json' };
import { birdText, haven } from './evenfall.ts';
import { green } from './green.ts';

export { birdText };

/** `story` é o caminho; `dungeon` desce-se por andares; `wild` e `lair` são para quem se desvia dele; a `promise` vai-se porque alguém pediu; as `hour` são as noites por acabar, depois do fim: ver `hours.ts`. O `field` é o campo à volta da cidade. */
export type PlaceKind = 'story' | 'dungeon' | 'wild' | 'lair' | 'promise' | 'haven' | 'hour' | 'field';
export type Twist = 'road' | 'bells' | 'ambush' | 'hunt' | 'siege' | 'storm' | 'chasm' | 'race' | 'quiet';

/** Um sítio do mapa. O mapa todo cabe na memória; as zonas só se fazem quando lá se entra. */
export interface Place {
  id: string;
  /** Posição em `chapters`; 0 é o prólogo. */
  chapter: number;
  kind: PlaceKind;
  name: string;
  objective: string;
  look: string;
  level: number;
  /** Quantos andares a história pede. Fora das masmorras é 1. */
  floors: number;
  twist?: Twist;
  /** O guardião que lá está, e a peça lendária que ele guarda. */
  boss?: string;
  legend?: { slot: Slot; kind?: Form | Family };
  blurb?: string;
  /** Quem pediu a Lucius que lá fosse. */
  whose?: string;
  /** Pássaros de papel que lá se escondem. */
  birds: readonly string[];
  /** Pode-se lá ir quando a história chegar a este ponto. */
  opens: number;
  /** `times`: quantas vezes já se lá foi. Cada visita tem outro desenho. */
  zone(floor: number, times?: number, met?: Met, after?: boolean): ZoneConfig;
  /** A gruta que lá se abre, se houver. */
  cave?(times?: number): ZoneConfig;
}

interface Stage {
  name: string;
  objective: string;
  kind: string;
  bird?: string;
  champion?: string[];
  look?: string;
  foes?: Record<string, number>;
}
interface Optional { id: string; name: string; objective: string; boss: string; slot: string; kind?: string; look: string; blurb: string }
interface Chapter {
  numeral: string;
  title: string;
  look: string;
  blurb: string;
  foes: Record<string, number>;
  /** Em que etapa aparece pela primeira vez quem não está lá desde o princípio. */
  debuts?: Record<string, number>;
  boss?: string;
  summons: string[];
  bossPlace?: string[];
  stages: Stage[];
  dungeon?: { name: string; objective: string; champions: string[]; blurb: string };
  wild?: Optional;
  lair?: Optional;
  resident?: string;
}

/** Um episódio da história de um habitante. As falas são `Quem: o que diz`. */
export interface Episode {
  /** Quantos capítulos têm de ter acabado. */
  from: number;
  name: string;
  ask: string[];
  place: { name: string; objective: string; look: string; twist: string; champion?: [type: string, name: string] };
  finds: [name: string, text: string][];
  kept: string[];
  /** Quem aparece ao lado dos dois depois da última fala; Wren, só como eco. */
  echo?: string;
  /** Em que fala largam os pássaros de papel. */
  flock?: number;
}
export interface Oath { heirloom: { name: string; text: string; mods: Mods }; episodes: Episode[] }
const OATHS = oaths as unknown as Record<string, Oath>;
/** Quem em Evenfall tem uma história para contar, pela ordem em que volta. */
export const oathOf = (who: string): Oath | undefined => OATHS[who];
export const episodesOf = (who: string): readonly Episode[] => OATHS[who]?.episodes ?? [];

const CHAPTERS = data.chapters as unknown as Chapter[];
/** Cada capítulo ocupa cinco níveis, e abre um tier de equipamento. */
const SPAN = 5;
const ALL: SkillId[] = ['debt', 'stasis', 'collapse'];
/** Depois de quantas etapas do capítulo aparece a masmorra. */
const DUNGEON_AFTER = 5;

export const chapters: readonly { name: string; title: string; blurb: string; look: string }[] = [
  { name: 'Prologue', title: 'Clockmakers’ Row', blurb: data.prologue.blurb, look: 'street' },
  ...CHAPTERS.map(({ numeral, title, blurb, look }) => ({ name: `Chapter ${numeral}`, title, blurb, look })),
];
/** Quem volta a Evenfall no fim de cada capítulo. */
export const residents: readonly (string | null)[] = [null, 'tamsin', ...CHAPTERS.slice(1).map(({ resident }) => resident ?? null)];

/** Um número a partir de um nome, para cada sítio ter sempre a mesma semente. */
export function seedOf(name: string): number {
  let hash = 2166136261;
  for (const char of name) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) % 100000;
}

const label = (chapter: number): string => {
  const { name, title } = chapters[chapter]!;
  return chapter ? `${name} · ${title}` : name;
};

/** A partir deste nível, uma etapa junta duas coisas: um cerco com tempestade, sinos com emboscadas. */
const TWICE = 11;
const SECOND = ['ambush', 'storm', 'chasm', 'bells'] as const;
/** O que a etapa traz para além do que é. As duas primeiras de cada capítulo são mais simples: mostram gente nova. */
function alsoAt(place: Omit<Place, 'zone' | 'opens'>, stage: number): Twist | null {
  if (place.level < TWICE || stage < 2) return null;
  const others = SECOND.filter((twist) => twist !== place.twist);
  return others[(seedOf(place.id) + stage) % others.length]!;
}

/** Quanto pesa uma sala: a campanha começa com poucos e acaba com a praça cheia. */
export const crowdOf = (level: number) => ({ weight: 3.1 + 0.055 * level, waves: 1.75 + 0.022 * level, maxAttackers: level < 4 ? 2 : level < 16 ? 3 : level < 30 ? 4 : 5 });

function recipeFor(place: Omit<Place, 'zone' | 'opens'>, foes: Record<string, number>, more: Partial<Recipe>, level = place.level, also: Twist | null = null): Recipe {
  const twist = place.twist ?? 'road';
  const crowd = crowdOf(level);
  const twists: Record<Twist, Partial<Recipe>> = {
    road: {},
    bells: { bells: 2 + (level > 15 ? 1 : 0) },
    ambush: { ambush: 0.75 },
    hunt: { hunt: true },
    siege: { siege: 5 + Math.floor(level / 14) },
    storm: { omen: { every: 3.4 - 0.03 * level, count: 3 + Math.floor(level / 12), radius: 1.6, fuse: 1.15, spread: 5.5, damage: 12 } },
    chasm: { gaps: 2 },
    race: { rush: 1.3, sides: 0, waves: 1 },
    quiet: { sides: 0 },
  };
  return {
    id: place.id, chapter: label(place.chapter), name: place.name, objective: place.objective, look: place.look, level, seed: seedOf(place.id),
    skills: place.chapter > 1 ? ALL : ['debt', 'stasis'], story: {}, foes, rooms: data.rooms[twist], sides: 3, ...crowd, ...(also ? twists[also] : {}), ...twists[twist], ...more,
  };
}

/** Quem manda num mapa pesa isto a mais. */
const LEAD = 2.2;
/**
 * Quem anda por uma etapa. Os novos vão chegando ao longo do capítulo, e o mapa em que chegam é deles; nos outros
 * manda um de cada vez, e outro fica em casa: dois mapas seguidos não se jogam da mesma maneira.
 */
export function castOf({ foes, debuts = {} }: Pick<Chapter, 'foes' | 'debuts'>, stage: number): Record<string, number> {
  const here = Object.keys(foes).filter((name) => (debuts[name] ?? 1) <= stage);
  const fresh = here.find((name) => debuts[name] === stage);
  const lead = fresh ?? here[stage % here.length]!;
  const away = here.length > 3 ? here[(here.indexOf(lead) + 1 + (stage % 2)) % here.length] : null;
  return Object.fromEntries(here.filter((name) => name !== away).map((name) => [name, foes[name]! * (name === lead ? LEAD : 1)]));
}

/** O que ele pensa em cada sítio. */
/** A partir daqui já se conhece a mão fria, e a partir dali ela já não é fria. */
const after = (id: string): number => story.findIndex((place) => place.id === id) + 1;

/** Que mão o segura, com `done` etapas da história feitas. */
export function handAt(done: number, telling = 0): GameConfig['hand'] {
  // Quem a conta outra vez já fez as pazes com ela, menos na parte em que ainda não.
  return done >= after('father') ? 'warm' : done >= after('gardener') ? 'cold' : telling ? 'warm' : undefined;
}

const thoughtsAt = (id: string): Whisper[] => ((whispers as Record<string, (string | Whisper)[]>)[id] ?? []).map((said) => (typeof said === 'string' ? { text: said } : said));

/** `met`: por quem já se decidiu alguma coisa, e onde. Essas pessoas não voltam a pedir nada noutro sítio. */
type Met = Readonly<Record<string, Guest>>;
/** `after`: a história já acabou, e o mundo mudou um pouco. */
type Draw = (floor: number, times: number, met: Met, after: boolean) => ZoneConfig;
const lazily = (make: Draw): Place['zone'] => {
  let made: { key: string; zone: ZoneConfig } | null = null;
  return (floor, times = 0, met = {}, after = false) => {
    // Só fica a última: voltar atrás é raro, e refazer demora milésimos.
    const key = `${floor}/${times}/${after}/${Object.entries(met).map(([id, { at }]) => `${id}@${at}`)}`;
    if (made?.key !== key) made = { key, zone: make(floor, times, met, after) };
    return made.zone;
  };
};

/** As formas que um mapa aberto pode ter, à vez: duas etapas seguidas nunca têm a mesma. */
const FORMS: readonly Sprawl[] = ['web', 'hub', 'ring', 'strand'];
/** O desenho de um sítio nesta visita: a mesma visita dá sempre o mesmo mapa, a seguinte dá outro. */
const drawnAs = (id: string, turn: number, times: number): Pick<Recipe, 'seed' | 'wide'> => ({ seed: seedOf(id) + times * 1009, wide: FORMS[(turn + times) % FORMS.length]! });
/** Que horas são lá. Dois sítios seguidos do mesmo capítulo nunca estão à mesma. */
const hourAt = (turn: number, times: number): Pick<Recipe, 'air'> => ({ air: HOURS[(turn + times * 3) % HOURS.length]! });

/** Depois do fim o relógio voltou a andar, e amanheceu: é a mesma terra, com a luz que nunca lá tinha chegado. */
const morningAt = (turn: number, times: number): Pick<Recipe, 'air'> => ({ air: (turn + times) % 4 === 3 ? hourAt(turn, times).air! : (turn + times) % 2 ? 'bloom' : 'dawn' });

interface Hollow { name: string; champion: string; find: [name: string, text: string] }
const HOLLOWS = hollows as unknown as Record<string, Hollow[]>;
export const ERRANDS = errands as unknown as Record<string, ErrandRecipe[]>;

/** Espalha uma lista pelas etapas de um capítulo. Numa visita seguinte calha outra coisa, e o que já não serve dá lugar ao que vem a seguir. */
function shared<T>(list: readonly T[], stage: number, stages: number, times: number, serves: (one: T) => boolean = () => true): T | undefined {
  const at = list.findIndex((_, i) => Math.round((i * (stages - 1)) / Math.max(1, list.length - 1)) === stage);
  if (at < 0) return undefined;
  const stride = list.length % 3 ? 3 : 5;
  return list.map((_, i) => list[(at + times * stride + i) % list.length]!).find(serves);
}

const DECK = happenings.deck as readonly HappeningKind[];
/** O que está a acontecer lá desta vez: uma coisa à primeira passagem, duas a quem volta. Dois sítios seguidos nunca têm a mesma. */
const happeningsAt = (turn: number, times: number, level: number, count = times ? 2 : 1, after = false): Pick<Recipe, 'happenings'> => {
  const drawn = Array.from({ length: count }, (_, k) => DECK[(turn + times * 3 + k * 2) % DECK.length]!);
  // Antes de haver dons não há maldições.
  const kinds = drawn.map((kind) => (kind === 'altar' && level < happenings.altar.from ? 'leak' : kind));
  // Depois do fim, num mapa em cada dois alguém deixou uma porta aberta.
  if (after && times && (turn + times) % 2 === 0) kinds[0] = 'door';
  return { happenings: kinds };
};

/** Uma gruta despacha-se depressa: quase nunca vem mais gente. */
const HOLLOW_WAVES = 1.1;

/** Uma gruta: pequena, escura, com alguém lá no fundo e uma coisa que alguém deixou. */
function hollowOf(base: Omit<Place, 'zone' | 'opens'>, foes: Record<string, number>, { name, champion, find }: Hollow, times: number): ZoneConfig {
  const id = `${base.id}-cave`;
  const lead = leadOf(foes, createRandom(seedOf(id) + times));
  const drawn = generate({
    ...recipeFor({ ...base, id, name, objective: 'Reach the bottom.', twist: 'road' }, foes, { rooms: 3, sides: 1, elites: 1, ambush: 0.4, waves: HOLLOW_WAVES, champion: [lead, champion], keepsakes: [find], prize: 2, story: {}, below: true }, base.level + 1),
    ...drawnAs(id, 3, times), chapter: base.name,
  });
  return { ...drawn, below: true, hollow: true, scenery: { ...drawn.scenery, ruins: [] } };
}

export const leadOf = (foes: Record<string, number>, random: () => number): string => {
  const heavy = Object.keys(foes).filter((name) => bestiary[name]!.maxHealth >= 80);
  return heavy[Math.floor(random() * heavy.length)] ?? Object.keys(foes)[0]!;
};

/** A campanha pela ordem em que se atravessa, com as masmorras de cada capítulo no sítio delas. */
export const story: Place[] = [];
/** O que fica fora do caminho. */
export const detours: Place[] = [];

/** A meio de um capítulo, só daqui se sai por uma Fratura: é a porta que ele fechou. */
const TORN = new Set(['vii-11']);
/** O último capítulo passa por todos os outros, e entre eles não há estrada nenhuma. */
const SCATTERED = 'evening';

/**
 * Como se vai a pé de um sítio da história para o seguinte. `null`: por uma Fratura. São as que contam: a do
 * prólogo, a que se abre quando um guardião descansa, e as da última noite.
 */
export function linkOf(place: Place): { kind: PassageKind; next: Place } | null {
  const next = story[story.indexOf(place) + 1];
  if (!story.includes(place) || !next || place.kind === 'dungeon' || next.chapter !== place.chapter || chapters[place.chapter]!.look === SCATTERED || TORN.has(place.id)) return null;
  return { kind: next.kind === 'dungeon' ? 'stairs' : 'road', next };
}
/**
 * De onde se veio a pé, se houver estrada até lá. Uma masmorra não se torna a subir, e o bosque do princípio
 * fecha-se atrás dele. O primeiro mapa de cada região dá para o campo à volta de Evenfall.
 */
export function priorOf(place: Place): Place | null {
  if (regions.includes(place)) return common;
  if (place.kind === 'wild' || place.kind === 'lair') return hostOf(place);
  const prior = story[story.indexOf(place) - 1];
  return prior && story.includes(place) && prior.id !== woods.id && linkOf(prior)?.kind === 'road' ? prior : null;
}

/** De que mapa parte o trilho para um desvio: aquele aonde se chega quando ele se abre, ou um a seguir. */
export function hostOf(detour: Place): Place | null {
  const near = story.slice(detour.opens).filter(({ chapter, kind, boss }) => chapter === detour.chapter && kind === 'story' && !boss);
  return near[detours.filter(({ chapter }) => chapter === detour.chapter).indexOf(detour)] ?? null;
}

/** Onde acaba a região anterior a esta: há sempre uma estrada de uma para a outra. */
const edgeOf = (region: Place): Place | null => story.filter(({ chapter, kind, boss }) => chapter === region.chapter - 1 && kind === 'story' && !boss).at(-1) ?? null;

/** Para onde dão os portões do lado: os desvios, e a região que se segue ou que ficou para trás. */
export function sidesOf(place: Place): Place[] {
  if (place === common) return [...regions];
  if (place === evenfall) return [common];
  const [before] = regions.includes(place) && place.chapter > 1 ? [edgeOf(place)] : [];
  const onward = regions.find((region) => region.chapter > 1 && edgeOf(region) === place);
  return [...detours.filter((detour) => hostOf(detour) === place), ...(before ? [before] : []), ...(onward ? [onward] : [])];
}

/** Para onde se vai por este portão. */
export const across = (place: Place, by: Gate): Place | null =>
  by === 'back' ? priorOf(place) : by !== 'way' ? (placeOf(by) ?? null) : place === common ? evenfall : (linkOf(place)?.next ?? null);

/** Por que portão se chega a `next`, vindo a pé daqui: pelo que dá para cá. */
export const arrival = (here: Place, next: Place, by: Gate): Gate =>
  next === evenfall ? common.id : here === evenfall ? 'way' : sidesOf(next).includes(here) ? here.id : by === 'back' ? 'way' : 'back';

/** As portas de um sítio: a que segue, a que volta e as do lado. */
function gatesOf(id: string): Gates {
  const place = placeOf(id)!;
  if (place.kind === 'dungeon') return { next: { kind: 'stairs', name: place.name } };
  const link = linkOf(place);
  const next = place.kind === 'wild' || place.kind === 'lair' ? { kind: 'road' as const, name: data.haven.name } : link && { kind: link.kind, name: link.next.name };
  return { next, prior: priorOf(place)?.name ?? null, sides: sidesOf(place).map(({ id: to, name, look }) => ({ place: to, name, look })) };
}

function make(place: Omit<Place, 'zone' | 'opens'>, zone: Draw): Place {
  const thoughts = thoughtsAt(place.id);
  return {
    ...place, opens: story.length, zone: lazily((...now) => {
      const drawn = joined(zone(...now), gatesOf(place.id));
      return thoughts.length ? { ...drawn, whispers: thoughts } : drawn;
    }),
  };
}

const byHand = (zone: ZoneConfig, chapter: number, level: number, more: Partial<Place> = {}): Place =>
  make({ id: zone.id, chapter, kind: 'story', name: zone.name, objective: zone.objective, look: zone.look, level, floors: 1, birds: (zone.birds ?? []).map(({ id }) => id), ...more }, () => ({ ...zone, level }));

const [street, woods, churchyard] = crafted as [ZoneConfig, ZoneConfig, ZoneConfig];
story.push(byHand(street, 0, 1), byHand(woods, 1, 2));

for (const [index, chapter] of CHAPTERS.entries()) {
  const number = index + 1;
  const first = index * SPAN + (number === 1 ? 2 : 1);
  const final = (index + 1) * SPAN;
  const { stages, foes, dungeon } = chapter;
  const known = Object.fromEntries(Object.entries(foes).filter(([name]) => (chapter.debuts?.[name] ?? 1) <= DUNGEON_AFTER));
  const levelAt = (i: number) => Math.min(final, Math.round(first + ((final - first) * i) / (stages.length + 1)));

  for (const [i, stage] of stages.entries()) {
    if (i === DUNGEON_AFTER && dungeon) {
      const base = { id: `${chapter.look}-below`, chapter: number, kind: 'dungeon' as const, name: dungeon.name, objective: dungeon.objective, look: chapter.look, level: levelAt(i), floors: dungeon.champions.length, blurb: dungeon.blurb, birds: [] };
      story.push(make(base, (floor, times) => floorOf(base, known, dungeon.champions, floor, times)));
    }
    const look = stage.look ?? chapter.look;
    const base = { id: `${chapter.numeral.toLowerCase()}-${i + 1}`, chapter: number, kind: 'story' as const, name: stage.name, objective: stage.objective, look, level: levelAt(i + 0.4), floors: 1, twist: stage.kind as Twist, birds: stage.bird ? [stage.bird] : [] };
    const { champion } = stage;
    const guests = stage.foes ?? castOf(chapter, i + 1);
    const turn = story.length;
    const hollow = (times: number) => shared(HOLLOWS[chapter.numeral]!, i, stages.length, times);
    const made = make(base, (_, times, met, after) => {
      const below = hollow(times);
      const here = `${base.id}/${drawnAs(base.id, i + index, times).seed}`;
      const errand = shared(ERRANDS[chapter.numeral]!, i, stages.length, times, ({ id }) => !id || !met[id] || met[id].at === here);
      return generate(recipeFor(base, guests, {
        birds: [...base.birds], ...(champion ? { champion: champion as [string, string] } : {}), story: scenesOf(base.id), sides: 2,
        ...(below ? { caves: 1, cellars: [below.name] } : {}), ...(errand ? { errand } : {}), ...drawnAs(base.id, i + index, times),
        // O bosque já se atravessou uma vez, ao natural.
        ...(after ? morningAt(i, times) : hourAt(number === 1 ? i + 1 : i, times)),
        // O primeiro mapa aberto já tem novidades que cheguem.
        ...(number === 1 && i === 0 && !times ? {} : happeningsAt(turn, times, base.level, undefined, after)),
      }, base.level, alsoAt(base, i)));
    });
    if (hollow(0)) made.cave = (times = 0) => hollowOf(base, guests, hollow(times)!, times);
    story.push(made);
  }

  if (number === 1) story.push(byHand(churchyard, 1, final, { boss: 'guardian' }));
  else {
    const [name, objective] = chapter.bossPlace as [string, string];
    const base = { id: chapter.boss!, chapter: number, kind: 'story' as const, name, objective, look: chapter.look, level: final, floors: chapter.boss === 'father' ? 2 : 1, boss: chapter.boss!, birds: [] };
    const father = chapter.boss === 'father';
    story.push(make(base, (floor) => father && floor > 0 ? lastSeconds() : generate(recipeFor(base, foes, { rooms: father ? 0 : 1, sides: 0, waves: 2, boss: chapter.boss!, summons: chapter.summons, story: scenesOf(base.id) }))));
  }

  for (const [kind, optional] of [['wild', chapter.wild], ['lair', chapter.lair]] as const) {
    if (!optional) continue;
    const { id, name, objective, boss, slot, kind: form, blurb, look } = optional;
    const base = { id, chapter: number, kind, name, objective, look, level: final, floors: 1, boss, birds: [], blurb, legend: { slot: slot as Slot, ...(form ? { kind: form as Form } : {}) } };
    const guests = look === chapter.look ? foes : { ...foes, errant: 2 };
    // Abre a meio do capítulo; os covis pedem que se siga caminho, as terras bravas que se explore.
    detours.push({ ...make(base, (_, times) => generate(recipeFor(base, guests, { boss, rooms: kind === 'wild' ? 8 : 5, sides: kind === 'wild' ? 4 : 2, gaps: 0, elites: 3, story: {}, ...(kind === 'wild' ? { ...drawnAs(id, index, times), ...hourAt(index + 2, times), ...happeningsAt(index + 1, times, final, 2) } : { seed: seedOf(id) + times * 1009 }) }))), opens: story.length - Math.ceil(stages.length / 2) });
  }
}

/** Para onde manda cada promessa. O nível sobe com Lucius: vai-se lá quando se quiser. */
export const promises: Place[] = Object.keys(OATHS).flatMap((who) => {
  const { name: called } = (townsfolk.residents as { model: string; name: string }[]).find(({ model }) => model === who)!;
  return OATHS[who]!.episodes.map(({ from, place: { name, objective, look, twist, champion }, finds }, i) => {
    // Na cidade ao serão anda quem se junta à volta da praça na última noite.
    const foes = look === 'evening' ? CHAPTERS.at(-1)!.stages.at(-1)!.foes! : CHAPTERS.find((chapter) => chapter.look === look)!.foes;
    const base = { id: `${who}-${i + 1}`, chapter: from, kind: 'promise' as const, name, objective, look, level: Math.min(CHAPTERS.length * SPAN, from * SPAN + 2), floors: 1, twist: twist as Twist, birds: [], whose: who };
    const opens = story.findIndex(({ chapter }) => chapter > from);
    // A canção corre a direito, e um passeio também; o resto procura-se.
    const short = twist === 'race' || twist === 'quiet' ? {} : { rooms: data.rooms.promise, sides: 1, ...drawnAs(base.id, i, 0), ...happeningsAt(i + from, 0, base.level), ...(look === 'evening' ? {} : hourAt(i + from, 0)) };
    const recipe = { ...recipeFor(base, foes, { ...short, keepsakes: finds, ...(champion ? { champion } : {}), ...(twist === 'quiet' ? { company: who } : {}) }), chapter: `A promise to ${called}` };
    return { ...base, opens: opens < 0 ? story.length : opens, zone: lazily(() => joined(generate(recipe), { next: { kind: 'road', name: data.haven.name } })) };
  });
});

/** O fim do caminho: a rua onde tudo começou, na noite da festa, sem ninguém contra quem lutar. */
function lastSeconds(): ZoneConfig {
  const { dial, clock } = street.scenery;
  const forward = normalize(sub(clock, dial));
  const along = (metres: number): Vec2 => add(dial, scale(forward, metres));
  const facing = (angleOf(forward) * 180) / Math.PI;
  const beside = add(along(0), scale(vec(forward.z, -forward.x), 0.68));
  return {
    ...street, id: 'three-seconds', chapter: label(CHAPTERS.length), name: 'Three Seconds', objective: 'Take her hand. Stay.', level: 1,
    skills: [], memories: [], enemies: [], gather: [], chests: [], obstacles: [], birds: [], story: scenesOf('three-seconds'),
    ground: [{ a: along(-9), b: along(3), radius: 6 }], playerStart: along(-8), exit: { ...along(8), radius: 1 }, road: [along(-9), along(-8), along(0), along(8)],
    hand: { at: beside, facing, radius: 1.5, seconds: 4 },
  };
}

/** Lá em baixo não há caravanas nem fogueiras. O primeiro andar é só o que é. */
const BELOW: readonly (HappeningKind | null)[] = [null, 'altar', 'thief', 'leak'];

/** Um andar de masmorra. Depois dos que a história pede continua a haver mais, cada vez mais fundos. */
function floorOf(base: Omit<Place, 'zone' | 'opens'>, foes: Record<string, number>, champions: readonly string[], floor: number, times: number): ZoneConfig {
  const lead = leadOf(foes, createRandom(seedOf(base.id) + floor * 101 + times));
  const twist = (['road', 'ambush', 'siege', 'storm', 'ambush', 'hunt'] as const)[floor % 6]!;
  const level = base.level + Math.floor(floor / 2);
  const champion = [lead, champions[floor % champions.length]!] as const;
  // Conta-se uma coisa à entrada, e outra ao fim do último andar que a história pede.
  const { start, end } = scenesOf(base.id) ?? {};
  const story = { ...(start && floor === 0 ? { start } : {}), ...(end && floor === base.floors - 1 ? { end } : {}) };
  const drawn = generate(recipeFor({ ...base, twist }, foes, { rooms: data.rooms.dungeon, sides: 1, ambush: 0.5, elites: 2, champion, story, below: true, ...drawnAs(`${base.id}-${floor}`, floor, times), ...(BELOW[(floor + times) % BELOW.length] ? { happenings: [BELOW[(floor + times) % BELOW.length]!] } : {}) }, level));
  return {
    ...drawn, below: true, scenery: { ...drawn.scenery, ruins: [] },
    id: `${base.id}-${floor}`, name: `${base.name} · Floor ${floor + 1}`,
  };
}

/** As cenas de cada sítio. Numa masmorra, a do fim é a do último andar que a história pede. */
const scenesOf = (id: string): ZoneConfig['story'] => (scenes as Record<string, ZoneConfig['story']>)[id] ?? {};

export const evenfall: Place = {
  id: data.haven.id, chapter: 0, kind: 'haven', name: data.haven.name, objective: data.haven.objective, look: 'evening', level: 1, floors: 1, blurb: data.haven.blurb,
  birds: [], opens: story.findIndex(({ id }) => id === churchyard.id) + 1,
  // Aqui o andar é quantos capítulos já se acabaram.
  zone: haven,
};

/** As regiões a que se chega a pé, pelo primeiro mapa de cada uma. Ao Paradoxo e à última noite só se vai por uma Fratura. */
const AFOOT = 6;
export const regions: readonly Place[] = Array.from({ length: AFOOT }, (_, i) => story.find(({ chapter, id }) => chapter === i + 1 && id !== woods.id)!);

/** O campo à volta de Evenfall, com uma estrada para cada região. Aqui o andar é o mesmo que na cidade. */
export const common: Place = {
  id: 'long-green', chapter: 0, kind: 'field', name: data.field.name, objective: data.field.objective, look: 'green', level: 1, floors: 1, blurb: data.field.blurb,
  birds: [], opens: evenfall.opens,
  zone: (done, grown = 0) => green(regions.map(({ id, chapter }) => ({ hour: chapter, place: id, name: chapters[chapter]!.title, look: chapters[chapter]!.look })), done, grown),
};

export const places: readonly Place[] = [...story, ...detours, ...promises, evenfall, common];

/** Um ambiente do jogo, com a gente dele: é daqui que se fazem as horas por escrever. */
export interface Realm {
  look: string;
  title: string;
  foes: Record<string, number>;
  champions: readonly string[];
}
export const realms: readonly Realm[] = CHAPTERS.map(({ look, title, foes, stages, dungeon }) => ({
  look, title: look === 'woods' ? 'Echo Woods' : title, foes: dungeon ? foes : stages.at(-1)!.foes!, champions: dungeon?.champions ?? [],
}));
/** Todos os guardiões que se podem voltar a encontrar, e quem se levanta com eles. O último descansou. */
export const guardians: readonly { boss: string; summons: string[] }[] = [
  ...CHAPTERS.map(({ boss, summons }) => ({ boss: boss ?? 'guardian', summons })).filter(({ boss }) => boss !== 'father'),
  ...detours.map(({ boss }) => ({ boss: boss!, summons: [] })),
];
/** Onde ficam as noites por acabar. O mapa de cada uma sai de `hours.ts`: aqui só está o sítio. */
export const unwritten: Place = {
  id: 'unwritten', chapter: 0, kind: 'hour', name: 'The Unwritten Hours', objective: '', look: 'evening', level: story.at(-1)!.level, floors: 1, birds: [], opens: story.length,
  zone: () => { throw new Error('Uma hora faz-se com hourZone'); },
};
export const placeOf = (id: string): Place | undefined => (id === unwritten.id ? unwritten : places.find((place) => place.id === id));
export const ALL_BIRDS: readonly string[] = story.flatMap(({ birds }) => birds);

/** O que uma masmorra pode ter de torto, a pedido de quem lá entra. Quanto pior, melhor o que se traz. */
export interface Paradox {
  id: string;
  name: string;
  text: string;
  rules: Partial<Rules>;
  /** Quanto junta à sorte do saque, em percentagem. */
  luck: number;
}
export const MAX_PARADOXES = 3;
export const paradoxes = data.paradoxes as unknown as readonly Paradox[];

/** As regras de uma descida: o que se juntou, multiplicado ou somado. */
export function twisted(ids: readonly string[]): { rules: Partial<Rules>; luck: number } {
  const chosen = paradoxes.filter(({ id }) => ids.includes(id));
  return { rules: Object.assign({}, ...chosen.map(({ rules }) => rules)), luck: chosen.reduce((sum, { luck }) => sum + luck, 0) };
}

/** Com que sorte larga a peça lendária quem já foi vencido uma vez, e o eco dele à solta. */
const AGAIN = { lair: 0.3, echo: 0.2 };

/** Um sítio pronto a jogar, e a peça lendária que o guardião dele pode largar. */
export interface Site {
  zone: ZoneConfig;
  legend?: { slot: Slot; kind?: Form | Family; chance: number; deep?: boolean };
}

/** O sítio tal como está hoje, ou a gruta que lá se abre. Onde já se venceu, tudo sobe até perto de Lucius e anda um eco à solta. */
export function visit(place: Place, floor: number, times: number, heroLevel: number, reached = 0, below = false, met: Met = {}, loose: { boss: string; level: number; chance: number } | null = null): Site {
  const drawn = below && place.cave ? place.cave(times) : place.zone(floor, times, met, reached >= story.length);
  // O que se recordou não se volta a esquecer, mesmo num sítio de antes disso.
  const known = reached >= evenfall.opens && !drawn.hand ? { ...drawn, skills: ALL, memories: [] } : drawn;
  // Quem volta a um sítio já lá pensou o que tinha a pensar.
  const zone = times ? { ...known, whispers: [] } : known;
  if (drawn.hollow) return { zone: times ? raised(zone, heroLevel) : zone };
  if (place.kind === 'promise') return { zone: raised(zone, heroLevel) };
  if (place.kind === 'haven' || place.kind === 'dungeon') return { zone };
  if (place.kind === 'field') return { zone: raised(zone, heroLevel) };
  if (place.legend) return { zone: times ? raised(zone, heroLevel) : zone, legend: { ...place.legend, chance: times ? AGAIN.lair : 1 } };
  const spots = zone.enemies.filter(({ optional }) => optional);
  const { at, group } = (spots.length ? spots : zone.enemies).at(-1) ?? { at: zone.exit, group: 0 };
  if (loose && !place.boss) {
    // Quem alguém viu à solta toma o lugar do eco, e o sítio inteiro sente-o.
    const stray = { type: loose.boss, group, at, patrol: [], optional: true, stray: true };
    const own = detours.find(({ boss }) => boss === loose.boss)?.legend;
    return { zone: { ...zone, level: Math.max(zone.level ?? 1, loose.level), enemies: [...zone.enemies, stray] }, legend: { ...(own ?? { slot: SLOTS[seedOf(loose.boss) % SLOTS.length]! }), chance: loose.chance, deep: true } };
  }
  const roamer = times > 0 && !place.boss ? roamerOf(place, times) : null;
  if (!roamer) return { zone: times ? raised(zone, heroLevel) : zone };
  const echo = { type: roamer.boss!, group, at, patrol: [], optional: true };
  return { zone: { ...raised(zone, heroLevel), enemies: [...zone.enemies, echo] }, legend: { ...roamer.legend!, chance: AGAIN.echo } };
}

const raised = (zone: ZoneConfig, heroLevel: number): ZoneConfig => ({ ...zone, level: Math.max(zone.level ?? 1, Math.min(story.at(-1)!.level, heroLevel - 1)) });

/** Que guardião deixou o eco que anda num sítio já vencido. Muda a cada visita. */
export function roamerOf(place: Place, times: number): Place | null {
  if (place.chapter === 0 || place.kind !== 'story') return null;
  const known = detours.filter(({ chapter }) => chapter <= place.chapter);
  return known[(seedOf(place.id) + times) % known.length] ?? null;
}
