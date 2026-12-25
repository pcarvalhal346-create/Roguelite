import data from '../data/weave.json' with { type: 'json' };
import type { Mods, Perk } from './stats.ts';

export type HeroClass = keyof typeof data.classes;

/** Um nó da grelha: hora do mostrador e anel, a contar do centro. */
export interface WeaveNode {
  id: string;
  cls: HeroClass;
  hour: number;
  ring: number;
  kind: 'minor' | 'notable' | 'keystone';
  name: string;
  text?: string;
  perk?: Perk;
  skill?: string;
  mods?: Mods;
}

/** Os três caminhos de um Chronomancer. Lucius é sempre isso, e mais nada: só muda por onde vai. */
export const CLASSES = data.classes;
export const CALLING = 'Chronomancer';
export const NODES = data.nodes as WeaveNode[];
const BY_ID = new Map(NODES.map((node) => [node.id, node]));
export const nodeOf = (id: string): WeaveNode | undefined => BY_ID.get(id);
/** Um nó-chave muda a maneira de jogar, e custa o dobro. */
export const priceOf = ({ kind }: WeaveNode): number => (kind === 'keystone' ? 2 : 1);

/** Pares de nós ligados: ao longo de cada hora, e entre horas vizinhas nos anéis com arco. */
export const LINKS: readonly (readonly [WeaveNode, WeaveNode])[] = NODES.flatMap((node) => {
  const beyond = BY_ID.get(`${node.hour}.${node.ring + 1}`);
  const beside = data.arcs.includes(node.ring) ? BY_ID.get(`${(node.hour + 1) % 12}.${node.ring}`) : undefined;
  return [beyond, beside].filter((other) => other !== undefined).map((other) => [node, other] as const);
});

const NEIGHBOURS = new Map<string, string[]>(NODES.map(({ id }) => [id, []]));
for (const [a, b] of LINKS) {
  NEIGHBOURS.get(a.id)!.push(b.id);
  NEIGHBOURS.get(b.id)!.push(a.id);
}

/** O primeiro anel toca no centro. Os outros precisam de um vizinho. */
export const reachable = (node: WeaveNode, taken: ReadonlySet<string>): boolean =>
  !taken.has(node.id) && (node.ring === 1 || NEIGHBOURS.get(node.id)!.some((id) => taken.has(id)));

export const spentOn = (taken: Iterable<string>, cls?: HeroClass): number =>
  [...taken].reduce((sum, id) => {
    const node = BY_ID.get(id);
    return sum + (node && (!cls || node.cls === cls) ? priceOf(node) : 0);
  }, 0);

/** O nome que se dá a quem joga assim: a classe com mais pontos. */
export function classOf(taken: Iterable<string>): HeroClass | null {
  const ids = [...taken];
  const ranked = (Object.keys(data.classes) as HeroClass[]).map((cls) => [spentOn(ids, cls), cls] as const).sort((a, b) => b[0] - a[0]);
  return ranked[0]![0] >= 3 ? ranked[0]![1] : null;
}
