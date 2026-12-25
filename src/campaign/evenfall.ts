import type { Capsule, HomeConfig, ObstacleConfig, ResidentConfig, ZoneConfig } from '../config/types.ts';
import { add, angleOf, fromAngle, scale, type Vec2, vec } from '../core/math.ts';
import campaign from '../data/campaign.json' with { type: 'json' };
import data from '../data/evenfall.json' with { type: 'json' };
import favors from '../data/favors.json' with { type: 'json' };
import happenings from '../data/happenings.json' with { type: 'json' };
import { arrived, nellIsHome, settledAs } from '../hero/guests.ts';
import type { Hero } from '../hero/hero.ts';

/** Para cima no ecrã: a praça abre-se para quem a vê. */
const UPWARDS = angleOf(vec(-1, -1));
const SQUARE = 11.5;
const DOORSTEP = 13.4;
/** A que distância do meio da praça fica o portão da cidade. */
const TOWN_GATE = 14.6;
/** Onde fica cada casa, à volta da praça. A de Lucius é a última a acender. */
const PLOTS = [-0.62, 0.62, -1.02, 1.02, -1.42, 1.42, -1.82, 1.82];
/** Quantos capítulos tem a história: a partir daí a cidade está inteira. */
const WHOLE = 8;

const BIRDS: Readonly<Record<string, string>> = data.birds;
/** Até chegar ao porto Lucius não consegue ler a letra dela. */
export const LEGIBLE_FROM = 3;
export const birdText = (id: string, chaptersDone: number): string =>
  chaptersDone >= LEGIBLE_FROM - 1 ? (BIRDS[id] ?? '') : 'A child’s handwriting. You can almost read it.';

const tidy = ({ x, z }: Vec2): Vec2 => vec(Math.round(x * 100) / 100, Math.round(z * 100) / 100);

/** A mesma cidade, com as obras até onde chegaram. */
export const rebuilt = (zone: ZoneConfig, works: Readonly<Record<string, number>>): ZoneConfig =>
  zone.haven ? { ...zone, haven: { ...zone.haven, homes: zone.haven.homes.map((home) => ({ ...home, stage: works[home.who] ?? 0 })) } } : zone;

/** Onde fica quem veio de fora: na praça, entre os candeeiros e a fonte. Os primeiros lugares são de quem vende e de quem a esperava. */
const SPOTS = [0.42, -0.42, 1.3, -1.3, 2.05, -2.05, 0.86, -0.86, 1.7, -1.7, 2.6, -2.6];
const AMONG = 7.1;

/** A cidade com quem Lucius trouxe dos mapas: os últimos que chegaram, que a praça é pequena. */
export function peopled(zone: ZoneConfig, hero: Pick<Hero, 'guests'>): ZoneConfig {
  if (!zone.haven) return zone;
  const come = arrived(hero);
  const nell = nellIsHome(hero);
  const { name, model, homecoming } = happenings.caravan;
  const guests: Omit<ResidentConfig, 'at' | 'facing'>[] = [
    ...(nell ? [{ model, name, trade: homecoming.trade, lines: homecoming.lines, opens: 'stall' as const, guest: 'nell' }] : []),
    ...come.map((one) => ({ model: one.model, guest: one.id, ...settledAs(one) })).map(({ model, guest, name, trade, lines }) => ({ model, guest, name, trade, lines: [...lines] })).reverse().sort((a, b) => Number(b.guest === 'supper') - Number(a.guest === 'supper')).slice(0, favors.guests),
  ];
  const residents = guests.map((guest, i): ResidentConfig => {
    const angle = UPWARDS + SPOTS[i]!;
    return { ...guest, at: tidy(scale(fromAngle(angle), AMONG)), facing: Math.round(((angle + Math.PI) * 180) / Math.PI) };
  });
  return { ...zone, haven: { ...zone.haven, residents: [...zone.haven.residents, ...residents] } };
}

/** Evenfall, com o que já voltou: uma casa e uma pessoa por cada capítulo acabado. */
export function haven(done: number): ZoneConfig {
  const { field: { name: field } } = campaign;
  const residents: ResidentConfig[] = [];
  const homes: HomeConfig[] = [];
  const ground: Capsule[] = [{ a: vec(), b: vec(), radius: SQUARE }];
  const obstacles: ObstacleConfig[] = [];
  PLOTS.forEach((turn, i) => {
    const angle = UPWARDS + turn;
    const out = fromAngle(angle);
    const side = fromAngle(angle + Math.PI / 2);
    const at = scale(out, DOORSTEP);
    const back = i + 1 <= done;
    // O chão estende-se até à porta, e a casa fecha-o.
    ground.push({ a: tidy(scale(out, SQUARE - 3)), b: tidy(scale(out, DOORSTEP)), radius: 3.6 });
    if (back) homes.push({ at: tidy(add(at, scale(out, 1.1))), facing: Math.round(((angle + Math.PI) * 180) / Math.PI), seed: 11 + i * 17, who: data.residents[i]!.model, stage: 0 });
    obstacles.push({ model: back ? 'home' : 'wall', a: tidy(add(at, scale(side, -1.7))), b: tidy(add(at, scale(side, 1.7))), radius: back ? 1.7 : 0.45, height: 0.9 });
    const { model, name, trade, lines, opens } = data.residents[i]!;
    const said = lines.filter(({ from }) => from <= done).reverse();
    if (!back || said.length === 0) return;
    // À frente de casa, um pouco para o lado da porta.
    const stand = add(scale(out, DOORSTEP - 3.1), scale(side, turn < 0 ? 1.1 : -1.1));
    residents.push({
      model, name, trade, at: tidy(stand), facing: Math.round(((angle + Math.PI) * 180) / Math.PI),
      // O mais recente primeiro: é o que ainda não se ouviu.
      lines: said.map(({ text }) => text), opens: opens ? ('workshop' as const) : ('town' as const),
    });
  });
  const gate = scale(fromAngle(UPWARDS), 14.5);
  const beyond = scale(fromAngle(UPWARDS), 20.5);
  // Do lado de cá, o portão da cidade: dá para o campo, e do campo vai-se a todo o lado.
  const south = UPWARDS + Math.PI;
  ground.push({ a: tidy(scale(gate, 0.6)), b: tidy(gate), radius: 3 }, { a: tidy(scale(fromAngle(south), 8)), b: tidy(scale(fromAngle(south), TOWN_GATE - 3)), radius: 3 });
  const lamps = [-0.32, 0.32, 0.95 + Math.PI / 2, -0.95 - Math.PI / 2, Math.PI - 0.35, Math.PI + 0.35].map((turn) => tidy(scale(fromAngle(UPWARDS + turn), SQUARE - 0.4)));
  return {
    id: `evenfall-${done}`, chapter: '', name: 'Evenfall', look: 'evening',
    objective: done >= WHOLE ? 'You’re home.' : 'What you bring back comes back here.',
    skills: ['debt', 'stasis', 'collapse'], memories: [], story: {}, seed: 759, level: 1, maxAttackers: 0,
    playerStart: tidy(scale(fromAngle(UPWARDS), 1.5)), exit: { ...tidy(gate), radius: 1.8 },
    sides: [{ kind: 'road', to: field, place: 'long-green', look: 'green', at: tidy(scale(fromAngle(south), TOWN_GATE)), facing: south, reach: 9 }],
    road: [tidy(scale(fromAngle(south), TOWN_GATE)), vec(), tidy(gate)],
    ground, obstacles, enemies: [], haven: { homes, residents },
    scenery: {
      groves: [2.75, -2.75, 2.25, -2.25].map((turn) => ({ ...tidy(scale(fromAngle(UPWARDS + turn), SQUARE + 3)), radius: 2.4 })),
      lamps, ruins: [
        { model: 'house', ...tidy(scale(fromAngle(UPWARDS - 0.35), 31)), y: -2, yaw: 30, tilt: 8, scale: 1.2 },
        { model: 'arch', ...tidy(scale(fromAngle(UPWARDS + 0.4), 29)), y: -1.5, yaw: 200, tilt: -9, scale: 1.2 },
      ],
      clock: { ...tidy(beyond), y: 2 + done * 0.12, radius: 5.2 }, dial: { x: 0, z: 0, radius: 4.4 },
    },
  };
}
