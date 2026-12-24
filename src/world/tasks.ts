import type { World } from './world.ts';

/** Uma coisa por fazer, tal como fica escrita por baixo do mapa. */
export interface Task {
  text: string;
  /** Do caminho, ou de quem se desvia dele. */
  side: boolean;
  done: boolean;
  /** Quantas já estão, e quantas são. */
  count?: readonly [have: number, all: number];
}

/** O que falta fazer num mapa aberto. Só se escreve o que Lucius já sabe. */
export function tasksOf(world: World): Task[] {
  const { zone, chart: { state }, keepsakes, enemies, waiting } = world;
  if (!zone.wide) return [];
  const tasks: Task[] = [];
  const main = (text: string, count?: Task['count']) => tasks.push({ text, side: false, done: count ? count[0] >= count[1] : false, ...(count ? { count } : {}) });
  const side = (text: string, done: boolean) => tasks.push({ text, side: true, done });

  const bells = (zone.ambushes ?? []).filter(({ bell }) => bell);
  if (bells.length) main('Ring the silent bells', [bells.length - world.ambushes.filter(({ bell }) => bell).length, bells.length]);
  const lost = zone.keepsakes?.length ?? 0;
  if (lost) main(zone.hollow ? 'Find what was left down here' : 'Find what was lost', [lost - keepsakes.length, lost]);
  const wanted = [...enemies.filter(({ alive }) => alive).map(({ spawn }) => spawn), ...waiting].find(({ champion, optional }) => champion && !optional);
  const guards = world.enemiesLeft > 0;

  if (zone.hollow) main(wanted ? `Defeat ${lowered(wanted.champion!)}` : guards ? 'Clear the way out' : 'Climb back up');
  else {
    if (wanted) main(`Defeat ${lowered(wanted.champion!)}`);
    if (!state.exit) main(zone.keepsakes ? 'Find the way home' : 'Find the Fracture');
    else if (world.cleared) main(zone.keepsakes ? 'Take it all home' : 'Step through the Fracture');
    else if (guards && !wanted) main('Clear the guards at the Fracture');
  }

  const { errand } = zone;
  if (errand && state.errand !== 'new') side(state.deed ? `Go back to ${lowered(errand.who)}` : errand.track, state.errand === 'kept');
  for (const { name, at } of zone.caves ?? []) if (state.hollow || world.chart.sees(at)) side(name, state.hollow);
  return tasks;
}

/** A meio de uma frase, "The Miller's Boy" passa a "the Miller's Boy". */
const lowered = (who: string): string => who.replace(/^(The|A|An) /, (article) => article.toLowerCase());
