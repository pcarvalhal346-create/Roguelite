import { bestiary } from '../../config/index.ts';
import { detours, guardians } from '../../campaign/atlas.ts';
import { MODES, type HourMode, nightsLeft } from '../../campaign/hours.ts';
import hours from '../../data/hours.json' with { type: 'json' };
import hollows from '../../data/hollows.json' with { type: 'json' };
import items from '../../data/items.json' with { type: 'json' };
import data from '../../data/journal.json' with { type: 'json' };
import roadside from '../../data/roadside.json' with { type: 'json' };
import oaths from '../../data/promises.json' with { type: 'json' };
import { familyCount } from '../../hero/hero.ts';
import { ALL_LEGENDS, FAMILIES, type Family, type Legend, makeItem, RARITIES, SETS, type Slot, TOP_TIER } from '../../hero/items.ts';
import { PERKS, type Stat, STATS } from '../../hero/stats.ts';
import { calledBy, dyeOf, DYES, type Honor, HONORS, honorOf, towards } from '../../honors.ts';
import { spentHere } from '../../progress.ts';
import { el } from '../dom.ts';
import { engrave } from '../engraving.ts';
import { clock } from '../time.ts';
import { plate } from './art.ts';
import { deed, type Desk, type Shown, type Tab } from './shared.ts';

type Section = 'deeds' | 'foes' | 'guardians' | 'legends' | 'things' | 'count';
const SECTIONS: readonly [Section, string, string][] = [
  ['deeds', 'Things I Did', '<path d="M4 12.500 9.500 18 20.500 6.500l-2.300-2-8.700 9.300L6.200 10.300Z"/>'],
  ['foes', 'Who I Met', '<path d="M12 2c4 0 7 3 7 7.500V22h-4v-6H9v6H5V9.500C5 5 8 2 12 2Zm-5 7v2h10V9Z"/>'],
  ['guardians', 'Guardians', '<path d="M4 8l4 4 4-8 4 8 4-4-2 11H6Z"/>'],
  ['legends', 'Legendaries', '<path d="M12 2 20 9 12 22 4 9Zm0 3.500L7.500 9.500h9Z"/>'],
  ['things', 'Left Behind', '<path d="M5 2h11l4 4v16H5Z" opacity=".5"/><path d="M8 9h9v1.800H8Zm0 4h9v1.800H8Zm0 4h6v1.800H8Z"/>'],
  ['count', 'The Count', '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z"/><path d="M11 7h2v4.500l4 2.300-1 1.700-5-3Z"/>'],
];
const sign = (shape: string): SVGSVGElement => engrave('0 0 24 24', 'sign', shape);
const signOf = (section: Section): string => SECTIONS.find(([id]) => id === section)![2];
const grouped = (n: number): string => Math.round(n).toLocaleString('en-US');
const times = (n: number): string => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${grouped(n)} times`);

const FOES = Object.keys(data.foes);
const NOTES = data.foes as Record<string, string[]>;
/** Todos os guardiões, pela ordem da história; o último também conta. */
const BOSSES = [...guardians.map(({ boss }) => boss), 'father'];
/** O que se pode encontrar pelo caminho, e o que lá está escrito. */
const THINGS = new Map<string, string>([
  ...Object.values(hollows as unknown as Record<string, { find: [string, string] }[]>).flatMap((caves) => caves.map(({ find }) => find)),
  ...Object.values(oaths as unknown as Record<string, { episodes: { finds: [string, string][] }[] }>).flatMap(({ episodes }) => episodes.flatMap(({ finds }) => finds)),
  ...[...roadside.sights, roadside.trap].map(({ name, text }): [string, string] => [name, text]),
  ...(hours.tried as [string, string][]),
]);
const LEGENDS = [...new Map(ALL_LEGENDS.map((legend) => [legend.name, legend])).values()];

/** Uma linha da lista: o que diz, o que diz à direita, e se já está feito. */
interface Row { id: string; label: string; note: string; done: boolean; shape?: string }

/** O diário: quem conheceu, o que encontrou, o que fez, e como lhe chamam por isso. */
export class Journal implements Tab {
  readonly root = el('section', 'journal-page');
  #section: Section = 'deeds';
  readonly #chosen: Partial<Record<Section, string>> = {};
  #desk!: Desk;

  /** Quem se vê pela janela: só nas páginas de pessoas. */
  get showing(): Shown | null {
    const foe = this.#section === 'foes' || this.#section === 'guardians' ? this.#chosen[this.#section] : undefined;
    return foe && foe in bestiary ? { foe } : null;
  }

  render(desk: Desk): void {
    this.#desk = desk;
    const rows = this.#rows();
    // Abre no primeiro que há, e não se perde quando a lista muda.
    if (!rows.some(({ id }) => id === this.#chosen[this.#section])) {
      if (rows[0]) this.#chosen[this.#section] = rows[0].id;
      else delete this.#chosen[this.#section];
    }
    this.root.className = `journal-page in-${this.#section}`;
    this.root.replaceChildren(this.#index(), ...(this.#section === 'count' ? [this.#figures()] : [this.#list(rows), this.#detail()]));
  }

  #set(change: () => void): void {
    const section = this.#section;
    const scrolled = this.root.querySelector('.places')?.scrollTop ?? 0;
    const held = (document.activeElement as HTMLElement | null)?.dataset?.key;
    change();
    this.render(this.#desk);
    if (section === this.#section) this.root.querySelector('.places')?.scrollTo(0, scrolled);
    if (held) this.root.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
    this.#desk.look();
  }

  /** Quanto há em cada página, e quanto já lá está. */
  #tally(section: Section): string {
    const { memoir, honors } = this.#desk.progress;
    const of = (have: number, all: number) => `${have} of ${all}`;
    switch (section) {
      case 'deeds': return of(honors.length, HONORS.length);
      case 'foes': return of(FOES.filter((id) => memoir.foes[id]).length, FOES.length);
      case 'guardians': return of(BOSSES.filter((id) => this.#rested(id)).length, BOSSES.length);
      case 'legends': return of(LEGENDS.filter(({ name }) => memoir.legends.includes(name)).length, LEGENDS.length);
      case 'things': return of(memoir.curios.filter((name) => THINGS.has(name)).length, THINGS.size);
      case 'count': return '';
    }
  }

  #index(): HTMLElement {
    return el('nav', 'sections', ...SECTIONS.map(([id, name, shape]) => {
      const button = el('button', `spot new ${id === this.#section ? 'chosen' : ''}`.trim(), sign(shape), el('span', '', name), el('small', '', this.#tally(id)));
      button.type = 'button';
      button.dataset.key = `section-${id}`;
      button.setAttribute('aria-pressed', String(id === this.#section));
      button.addEventListener('click', () => this.#set(() => (this.#section = id)));
      return button;
    }));
  }

  /** Quantas vezes já o pôs a descansar. Quem jogava antes de haver diário só tem o sítio dado por feito. */
  #rested(boss: string): number {
    const { memoir, cleared, telling, story } = this.#desk.progress;
    const place = detours.find((one) => one.boss === boss)?.id ?? (boss === 'guardian' ? 'adro' : boss);
    return memoir.foes[boss] ?? (cleared[place] || (telling && story === 0) ? 1 : 0);
  }

  #rows(): Row[] {
    const { progress } = this.#desk;
    const { memoir } = progress;
    switch (this.#section) {
      case 'deeds': return HONORS.map((honor) => {
        const done = progress.honors.includes(honor.id);
        const [have, need] = towards(progress, honor);
        return { id: honor.id, label: honor.name, note: done ? '' : need > 1 ? `${grouped(have)} of ${grouped(need)}` : 'Not yet', done };
      });
      case 'foes': return FOES.filter((id) => memoir.foes[id]).map((id) => ({ id, label: bestiary[id]!.name, note: grouped(memoir.foes[id]!), done: true, shape: signOf('foes') }));
      case 'guardians': return BOSSES.filter((id) => this.#rested(id)).map((id) => ({ id, label: bestiary[id]!.name, note: this.#rested(id) > 1 ? times(this.#rested(id)) : '', done: true, shape: signOf('guardians') }));
      case 'legends': return [
        ...LEGENDS.map(({ name, slot }) => ({ id: name, label: memoir.legends.includes(name) ? name : '…', note: items.slots[slot].name, done: memoir.legends.includes(name), shape: signOf('legends') })),
        ...FAMILIES.map((family) => ({ id: `set-${family}`, label: `${items.families[family].name}’s Set`, note: `${familyCount(progress.hero)[family]} worn`, done: true, shape: '<path d="M12 2 21 12 12 22 3 12Zm0 5-4.500 5 4.500 5 4.500-5Z"/>' })),
      ];
      case 'things': return memoir.curios.filter((name) => THINGS.has(name)).reverse().map((name) => ({ id: name, label: name, note: '', done: true, shape: signOf('things') }));
      case 'count': return [];
    }
  }

  #list(rows: readonly Row[]): HTMLElement {
    const [, name] = SECTIONS.find(([id]) => id === this.#section)!;
    const left: Partial<Record<Section, number>> = { foes: FOES.length - rows.length, guardians: BOSSES.length - rows.length, things: THINGS.size - rows.length };
    const more = left[this.#section] ?? 0;
    const why = rows.length === 0 ? 'Nothing yet.' : more > 0 ? `${more} more out there.` : '';
    return el(
      'div', 'chapter-page',
      el('h3', '', this.#section === 'deeds' ? calledBy(this.#desk.progress) : name),
      el('div', 'places', ...rows.map(({ id, label, note, done, shape }) => {
        const button = el('button', `spot ${done ? 'done' : 'new undone'} ${id === this.#chosen[this.#section] ? 'chosen' : ''}`.trim(), sign(shape ?? (done ? signOf('deeds') : '<path d="M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z"/>')), el('span', '', label), el('small', '', note));
        button.type = 'button';
        button.dataset.key = `entry-${id}`;
        button.addEventListener('click', () => this.#set(() => (this.#chosen[this.#section] = id)));
        return button;
      })),
      ...(why ? [el('p', 'why', why)] : []),
    );
  }

  #detail(): HTMLElement {
    const id = this.#chosen[this.#section];
    if (!id) return el('div', 'detail');
    switch (this.#section) {
      case 'deeds': return this.#honor(honorOf(id)!);
      case 'foes': return this.#person(id, this.#desk.progress.memoir.foes[id] ?? 0, 'met', NOTES[id]!);
      case 'guardians': return this.#person(id, this.#rested(id), 'rest', [(data.guardians as Record<string, string>)[id]!]);
      case 'legends': return id.startsWith('set-') ? this.#family(id.slice(4) as Family) : this.#legend(LEGENDS.find(({ name }) => name === id)!);
      default: return el('div', 'detail', el('h3', '', id), el('div', 'pinned', el('p', '', THINGS.get(id)!)));
    }
  }

  /** Alguém que conheceu, visto pela janela, e o que apontou dele. */
  #person(id: string, count: number, kind: 'met' | 'rest', lines: readonly string[]): HTMLElement {
    const { name, boss } = bestiary[id]!;
    const strays = this.#desk.progress.board.strays[id] ?? 0;
    const [look, trick] = lines;
    return el(
      'div', 'detail person',
      el('div', 'theatre', el('div', 'glass')),
      el('h3', '', name),
      el('p', 'kind', kind === 'met' ? `Put down ${times(count).toLowerCase()}` : boss!.title),
      el('p', 'said', look!),
      ...(trick ? [el('p', 'perk', trick)] : []),
      ...(strays ? [el('p', 'why', `Loose on the road, and walked home: ${times(strays).toLowerCase()}.`)] : []),
    );
  }

  #honor(honor: Honor): HTMLElement {
    const { progress, changed, refuse } = this.#desk;
    const { id, name, text, title, dye } = honor;
    const done = progress.honors.includes(id);
    const [have, need] = towards(progress, honor);
    const share = el('div', 'share', el('i'));
    share.style.setProperty('--share', (done ? 1 : have / need).toFixed(3));
    const called = progress.title === id;
    const worn = dyeOf(progress) === dye;
    const swatch = (color: string) => {
      const chip = el('i', 'swatch');
      chip.style.background = color;
      return chip;
    };
    const wear = (label: string, on: boolean, run: () => void) => deed(label, done, () => {
      run();
      changed('equip');
    }, refuse, on ? 'quiet' : 'main');
    return el(
      'div', 'detail honor',
      el('h3', '', name), el('p', 'said', text),
      share, el('p', 'kind', done ? 'Done' : need > 1 ? `${grouped(have)} of ${grouped(need)}` : 'Not yet'),
      ...(title ? [el('p', 'perk', `They can call you “Lucius, ${title}.”`), wear(called ? 'Just Lucius' : 'Go By That', called, () => (progress.title = called ? null : id))] : []),
      ...(dye ? [el('p', 'perk dyed', swatch(DYES[dye].outer), swatch(DYES[dye].lining), el('span', '', `A cape in ${DYES[dye].name}.`)), wear(worn ? 'Back to the Old One' : 'Wear It', worn, () => (progress.dye = worn ? null : dye))] : []),
    );
  }

  #legend({ name, perk, flavor, deep, slot, form }: Legend & { slot: Slot }): HTMLElement {
    const held = this.#desk.progress.memoir.legends.includes(name);
    const kind = form ? items.forms[form].name : items.slots[slot].name;
    // A primeira de cada lugar tem dono; as outras andam por aí.
    const carrier = detours.find(({ legend }) => legend?.slot === slot && (!form || legend.kind === form) && LEGENDS.find((one) => one.slot === slot && (!form || one.form === form))?.name === name);
    const where = deep ? 'You won’t find it on the road. Look in the Unwritten Hours.' : carrier ? `${bestiary[carrier.boss!]!.name} is carrying it, in ${carrier.name.replace(/^The /, 'the ')}.` : 'Anybody could be carrying it. Elders and guardians are your best bet.';
    const face = plate(makeItem({ id: 0, tier: TOP_TIER, rarity: RARITIES.length - 1, slot, kind: form ?? 'scholar', legend: perk }, () => 0.5), 'hood');
    return el(
      'div', `detail legendary shown${held ? '' : ' unmet'}`, face, el('h3', '', held ? name : 'Somebody Has It'), el('p', 'kind', kind),
      ...(held ? [el('p', 'perk', PERKS[perk]), el('p', 'flavor', flavor), el('p', 'why', 'You’ve held it, so you can make it again. Workshop, From Memory.')] : [el('p', 'said', where)]),
    );
  }

  #family(family: Family): HTMLElement {
    const worn = familyCount(this.#desk.hero)[family];
    return el(
      'div', 'detail', el('h3', '', `${items.families[family].name}’s Set`), el('p', 'kind', `${worn} worn`),
      el('ol', 'steps', ...SETS[family].map(({ pieces, mods, perk }) => el('li', worn >= pieces ? 'done' : '', el('b', '', `${pieces} pieces`), el('p', '', perk ? PERKS[perk] : (Object.entries(mods!) as [Stat, number][]).map(([stat, value]) => `+${value}${STATS[stat].unit} ${STATS[stat].name}`).join(', '))))),
    );
  }

  /** Tudo contado. Lucius sempre contou. */
  #figures(): HTMLElement {
    const { progress } = this.#desk;
    const { stats, memoir, hours: nights, hero, calendar, board, told, telling } = progress;
    const sum = (counts: Record<string, number | undefined>) => Object.values(counts).reduce<number>((all, n) => all + (n ?? 0), 0);
    const figure = (name: string, value: string, note = '') => el('div', '', el('dt', '', name), el('dd', '', value), ...(note ? [el('small', '', note)] : []));
    const long = (time: number) => (time < 3600 ? clock(time) : `${Math.floor(time / 3600)} h ${Math.floor((time % 3600) / 60)} min`);
    const best = (Object.keys(MODES) as HourMode[]).flatMap((mode) => (nights.best[mode] ? [figure(MODES[mode].name, `Depth ${nights.best[mode]!.depth}`, clock(nights.best[mode]!.time))] : []));
    const group = (title: string, figures: HTMLElement[]) => (figures.length ? [el('section', '', el('h3', '', title), el('dl', 'results', ...figures))] : []);
    return el(
      'div', 'ledger',
      ...group('On the road', [
        figure('Time on your feet', long(stats.time), telling ? `${long(spentHere(progress).time)} in this telling` : ''),
        figure('Put down', grouped(sum(memoir.foes)), `${memoir.champions.length} with names`),
        figure('Accuracy', `${stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0}%`), figure('Hits evaded', grouped(stats.evaded)),
        figure('Rewinds', grouped(stats.rewinds), 'Each one left a night open'), figure('Damage taken', grouped(stats.damageTaken)),
        figure('Caves', grouped(memoir.caves.length)), figure('Strange things', grouped(sum(memoir.tales)), sum(memoir.tales) ? 'That ended well' : ''),
      ]),
      ...(nights.told ? group('After the end', [
        figure('Nights closed', grouped(nights.closed), `${grouped(nightsLeft(nights, stats.rewinds))} still open`), figure('Years on', String(hero.years.lived)),
        figure('Off the board', grouped(board.done)), figure('Pages signed', grouped(calendar.total), calendar.clean ? `${calendar.clean} with every stamp` : ''),
        ...(told ? [figure('Told to Tick', times(told))] : []),
      ]) : []),
      ...group('Your best nights', best),
    );
  }
}
