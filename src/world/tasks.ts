import happenings from '../data/happenings.json' with { type: 'json' };
import type { ZoneConfig } from '../config/types.ts';
import type { World } from './world.ts';

/** Uma coisa por fazer, tal como fica escrita por baixo do mapa. */
export interface Task {
  text: string;
  /** Do caminho, ou de quem se desvia dele. */
  side: boolean;
  done: boolean;
  /** Quantas já estão, e quantas são. */
  count?: readonly [have: number, all: number];
  /** Segundos que faltam. */
  left?: number;
}

/** O que falta fazer num mapa aberto. Só se escreve o que Lucius já sabe. */
export function tasksOf(world: World): Task[] {
  const { zone, chart: { state }, keepsakes, enemies, waiting } = world;
  if (!zone.wide) return [];
  const tasks: Task[] = [];
  const main = (text: string, count?: Task['count']) => tasks.push({ text, side: false, done: count ? count[0] >= count[1] : false, ...(count ? { count } : {}) });
  const side = (text: string, done: boolean, more: Pick<Task, 'count' | 'left'> = {}) => tasks.push({ text, side: true, done, ...more });

  if (zone.free) {
    const gate = zone.sides?.find(({ place }) => place === world.bound);
    main(gate ? `Take the road to ${lowered(gate.to)}` : 'Go home. The next place is through the Fracture');
    return tasks;
  }
  const bells = (zone.ambushes ?? []).filter(({ bell }) => bell);
  if (bells.length) main('Ring the silent bells', [bells.length - world.ambushes.filter(({ bell }) => bell).length, bells.length]);
  const lost = zone.keepsakes?.length ?? 0;
  if (lost) main(zone.hollow ? 'Find what was left down here' : 'Find what was lost', [lost - keepsakes.length, lost]);
  const wanted = [...enemies.filter(({ alive }) => alive).map(({ spawn }) => spawn), ...waiting].find(({ champion, optional }) => champion && !optional);
  const guards = world.enemiesLeft > 0;

  if (zone.hollow) {
    // Daqui só se sai com tudo feito: diz-se o que falta.
    if (wanted) main(`Defeat ${lowered(wanted.champion!)}`);
    else if (guards || enemies.some(({ alive }) => alive)) main('Clear out everyone left');
    const all = zone.chests?.length ?? 0;
    if (all) main(all > 1 ? 'Open every chest' : 'Open the chest', [all - world.chests.length, all]);
    if (world.finished) main('Leave whenever you’re ready');
  } else {
    if (wanted) main(`Defeat ${lowered(wanted.champion!)}`);
    const { find, take, at } = onwards(zone);
    if (!state.exit) main(find);
    else if (world.cleared) main(take);
    else if (guards && !wanted) main(`Clear the guards at ${at}`);
  }

  const { errand } = zone;
  if (errand && state.errand !== 'new') {
    const { running, winding, trailing } = world.errands;
    const { left, count } = running;
    const all = errand.stops?.length ?? 0;
    side(
      state.deed ? `${errand.meets ? 'Speak with' : 'Go back to'} ${lowered(errand.who)}` : errand.track, state.errand === 'kept',
      winding ? { count: [count, all], ...(count ? { left: Math.ceil(left) } : {}) } : trailing ? { count: [state.step, all] } : {},
    );
  }
  for (const { name, at } of zone.caves ?? []) if (state.hollow || world.chart.sees(at)) side(name, state.hollow);
  // Quem anda à solta já se sabe que lá está: foi por ele que se veio.
  const stray = world.enemies.find(({ spawn }) => spawn.stray);
  if (stray) side(`Put ${lowered(stray.config.name)} to rest`, !stray.alive);
  // O que acontece só se escreve depois de se ver; um ladrão, só depois de ele fugir.
  world.happenings.all.forEach(({ kind, at }, i) => {
    if (kind === 'thief' ? state.begun.includes(i) : world.chart.sees(at)) side(happenings[kind].track, state.ended.includes(i));
  });
  return tasks;
}

/** Como se diz que é preciso achar a saída, passar por ela, e quem a guarda; e o que se anuncia quando ela aparece e quando abre. */
interface Onwards { find: string; take: string; at: string; found: string; opened: readonly [title: string, line: string] }
const HOME: Onwards = { find: 'Find the way home', take: 'Take it all home', at: 'the gate', found: 'The Way Home', opened: ['That’s Everything', 'Take it home.'] };
const TORN: Onwards = { find: 'Find the Fracture', take: 'Step through the Fracture', at: 'the Fracture', found: 'The Fracture', opened: ['The Fracture Is Open', 'Step through.'] };
export function onwards({ way, keepsakes, hollow }: ZoneConfig): Onwards {
  if (keepsakes && !hollow) return HOME;
  if (!way) return TORN;
  const to = lowered(way.to);
  if (way.kind === 'road') return { find: `Find the road to ${to}`, take: `Take the road to ${to}`, at: 'the gate', found: `The Road to ${to}`, opened: ['The Gate Is Open', `The road goes to ${to}.`] };
  return { find: 'Find the way down', take: `Go down to ${to}`, at: 'the stairs', found: 'The Way Down', opened: ['The Stairs Are Open', `They go down to ${to}.`] };
}

/** A meio de uma frase, "The Miller's Boy" passa a "the Miller's Boy". */
const lowered = (who: string): string => who.replace(/^(The|A|An) /, (article) => article.toLowerCase());
