import data from '../data/arts.json' with { type: 'json' };
import type { AbilitiesConfig, Loadout, SkillId } from '../config/types.ts';
import type { Hero } from './hero.ts';
import type { HeroClass } from './weave.ts';

/** Uma maneira diferente de fazer a mesma habilidade. `set`: que números mudam. */
export interface ArtForm {
  name: string;
  text: string;
  set: Record<string, number | boolean>;
}

export interface Art {
  cls: HeroClass;
  name: string;
  /** A cor do botão. */
  tint: string;
  text: string;
  /** O mesmo, para quem joga com o polegar e não aponta. */
  touch?: string;
  tip: string;
  forms: Record<string, ArtForm>;
}

/** A segunda árvore: quatro habilidades de cada classe, por ordem, com duas variantes cada. */
export const ARTS = data as unknown as Record<SkillId, Art>;
export const ART_IDS = Object.keys(ARTS) as SkillId[];
/** Estas não se aprendem: a história é que lhas devolve. */
export const RECALLED: readonly SkillId[] = ['debt', 'stasis', 'collapse'];
export const branchOf = (cls: HeroClass): SkillId[] => ART_IDS.filter((id) => ARTS[id].cls === cls);

/** As habilidades de Lucius. É isto que se guarda. */
export interface Arts {
  /** `lance`, ou `lance.prism` para uma variante. */
  known: string[];
  slots: (SkillId | null)[];
  forms: Partial<Record<SkillId, string>>;
  /** Lições dadas por guardiões, além das do nível. */
  lessons: number;
}

/** As teclas dos três lugares. */
export const SLOT_KEYS = ['Q', 'W', 'R'] as const;
const FIRST: Loadout = ['debt', 'stasis', 'collapse'];
/** Lições que custa uma habilidade, e uma variante. */
export const PRICE = { art: 2, form: 1 };
/** De quantos em quantos níveis vem mais uma. */
const EVERY = 2;

export const newArts = (): Arts => ({ known: [], slots: [...FIRST], forms: {}, lessons: 0 });

const priceOf = (id: string): number => (id.includes('.') ? PRICE.form : RECALLED.includes(id as SkillId) ? 0 : PRICE.art);
const real = (id: string): boolean => {
  const [art, form] = id.split('.') as [SkillId, string?];
  return art in ARTS && (form === undefined || form in ARTS[art].forms);
};

/** Lições ganhas até agora, e as que ainda estão por gastar. */
export const lessonsEarned = ({ level, arts }: Pick<Hero, 'level' | 'arts'>): number => Math.floor(level / EVERY) + arts.lessons;
export const lessonsLeft = (hero: Pick<Hero, 'level' | 'arts'>): number => lessonsEarned(hero) - hero.arts.known.reduce((sum, id) => sum + priceOf(id), 0);

export const knows = ({ arts }: Pick<Hero, 'arts'>, id: string): boolean => arts.known.includes(id);

/** O que falta para se aprender isto: `null` se já se pode, ou se já se sabe. */
export function hurdle(hero: Pick<Hero, 'level' | 'arts'>, id: string): string | null {
  if (knows(hero, id)) return null;
  const [art, form] = id.split('.') as [SkillId, string?];
  if (form) {
    if (!knows(hero, art)) return `Learn ${ARTS[art].name} first.`;
  } else {
    if (RECALLED.includes(art)) return 'You haven’t remembered this one yet. The road will give it back.';
    const branch = branchOf(ARTS[art].cls);
    const before = branch[branch.indexOf(art) - 1]!;
    if (!knows(hero, before)) return `Learn ${ARTS[before].name} first.`;
  }
  const short = priceOf(id) - lessonsLeft(hero);
  return short > 0 ? `Needs ${short} more ${short === 1 ? 'lesson' : 'lessons'}.` : null;
}

/** Aprende. A primeira variante de cada habilidade fica logo escolhida. */
export function learn(hero: Hero, id: string): boolean {
  if (knows(hero, id) || hurdle(hero, id) !== null) return false;
  hero.arts.known.push(id);
  const [art, form] = id.split('.') as [SkillId, string?];
  if (form && !hero.arts.forms[art]) hero.arts.forms[art] = form;
  // Um lugar vazio não serve de nada.
  const free = hero.arts.slots.indexOf(null);
  if (!form && free >= 0) hero.arts.slots[free] = art;
  return true;
}

/** A história devolveu-lhe uma habilidade. */
export function recollect(hero: Hero, id: SkillId): void {
  if (!knows(hero, id)) hero.arts.known.push(id);
}

/** Troca de variante, ou volta à maneira de sempre. */
export function reshape(hero: Hero, art: SkillId, form: string | null): boolean {
  if (form !== null && !knows(hero, `${art}.${form}`)) return false;
  if (form === null) delete hero.arts.forms[art];
  else hero.arts.forms[art] = form;
  return true;
}

/** Põe uma habilidade num dos três lugares. Se já estava noutro, trocam. */
export function assign(hero: Hero, slot: number, art: SkillId): boolean {
  const { slots } = hero.arts;
  if (!knows(hero, art) || slot < 0 || slot >= slots.length) return false;
  const from = slots.indexOf(art);
  if (from >= 0) slots[from] = slots[slot]!;
  slots[slot] = art;
  return true;
}

/** Devolve todas as lições. É de graça: quem não experimenta não descobre. */
export function unlearn(hero: Hero): void {
  hero.arts = { ...newArts(), lessons: hero.arts.lessons, known: hero.arts.known.filter((id) => RECALLED.includes(id as SkillId)) };
}

/** Os números de origem, com as variantes escolhidas. */
export function shaped(base: AbilitiesConfig, { forms }: Arts): AbilitiesConfig {
  const changed = Object.entries(forms).map(([id, form]) => [id, { ...base[id as SkillId], ...ARTS[id as SkillId].forms[form!]?.set }]);
  return { ...base, ...Object.fromEntries(changed) };
}

/** Uma gravação pode vir de antes disto, ou de quando as habilidades eram outras. */
export function restoredArts(saved: Partial<Arts> | undefined, lessons: number): Arts {
  const fresh = newArts();
  const known = [...new Set(saved?.known ?? [])].filter((id) => typeof id === 'string' && real(id));
  const slots = fresh.slots.map((usual, i) => {
    const wanted = saved?.slots?.[i];
    const his = wanted && real(wanted) && (known.includes(wanted) || RECALLED.includes(wanted));
    return his ? wanted : wanted === null ? null : usual;
  });
  return {
    known, lessons: Number.isFinite(saved?.lessons) ? Math.max(0, saved!.lessons!) : lessons,
    slots: slots.map((id, i) => (id !== null && slots.indexOf(id) !== i ? null : id)),
    forms: Object.fromEntries(Object.entries(saved?.forms ?? {}).filter(([art, form]) => known.includes(`${art}.${form}`))),
  };
}
