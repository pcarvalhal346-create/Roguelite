import { birdText, chapters, detours, evenfall, MAX_PARADOXES, paradoxes, type Place, placeOf, roamerOf, story, unwritten } from '../../campaign/atlas.ts';
import { bestiary } from '../../config/index.ts';
import { legendsFor } from '../../hero/items.ts';
import { BOARD, isDone } from '../../campaign/notes.ts';
import { CALENDAR, pagesOn } from '../../campaign/calendar.ts';
import { TELLING } from '../../campaign/telling.ts';
import { chaptersDone, isOpen, isOver, type Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { engrave, rosette, ticks } from '../engraving.ts';
import { ROMAN } from './art.ts';
import { BOARD_PLACE, BoardPage } from './board.ts';
import { CALENDAR_PLACE, CalendarPage } from './calendar.ts';
import { HoursPage } from './hours.ts';
import { TELLING_PLACE, TellingPage } from './telling.ts';
import { deed, type Desk, type Tab } from './shared.ts';

const KINDS: Record<Place['kind'], string> = { story: 'The road', dungeon: 'Dungeon', wild: 'Off the road', lair: 'Off the road', promise: 'A promise', haven: 'Home', hour: 'After the end' };

/** Sinais gravados que dizem, sem palavras, o que é cada sítio. */
const SIGNS: Record<string, string> = {
  road: '<path d="M12 3 20 12 12 21 4 12Z"/>',
  dungeon: '<path d="M3 5h6v4h5v4h5v7H3Z"/>',
  boss: '<path d="M4 8l4 4 4-8 4 8 4-4-2 11H6Z"/>',
  detour: '<path d="M12 2 14.500 9.500 22 12 14.500 14.500 12 22 9.500 14.500 2 12 9.500 9.500Z"/>',
  home: '<path d="M12 3 21 11h-2.500v9h-5v-6h-3v6h-5v-9H3Z"/>',
  book: '<path d="M3 5c3-1.500 6-1.500 8.300.500V20C9 18.300 6 18.300 3 19.500Zm18 0c-3-1.500-6-1.500-8.300.500V20c2.300-1.700 5.300-1.700 8.300-.500Z"/>',
  bird: '<path d="M2 5 13 9 21 4 17 13 22 16 12 17 7 22 8 14Z"/>',
};
const sign = (name: string, className = ''): SVGSVGElement => engrave('0 0 24 24', `sign ${className}`.trim(), SIGNS[name]!);
const signOf = (place: Place): string => (place.kind === 'haven' ? 'home' : place.kind === 'dungeon' ? 'dungeon' : place.kind !== 'story' ? 'detour' : place.boss ? 'boss' : 'road');

const BIRDS = 'birds';
/** A hora do mostrador onde ficam as noites por acabar: a seguir à última da história. */
const NINTH = chapters.length;
const [TENTH, ELEVENTH] = [NINTH + 1, NINTH + 2];

/** O mapa: um relógio com os capítulos nas horas, e o que há em cada um. A noite parou às oito. */
export class Atlas implements Tab {
  readonly root = el('section', 'atlas');
  #chapter = -1;
  #chosen = '';
  #floor = 0;
  readonly #twists = new Set<string>();
  #at = '';
  #desk!: Desk;
  readonly #hours = new HoursPage();
  readonly #board = new BoardPage();
  readonly #calendar = new CalendarPage();
  readonly #telling = new TellingPage();

  render(desk: Desk): void {
    this.#desk = desk;
    const { progress } = desk;
    // Ao chegar a um sítio novo, o mapa abre no que vem a seguir.
    const key = `${progress.place} ${progress.story} ${progress.telling}`;
    if (key !== this.#at) {
      this.#at = key;
      this.#board.forget();
      this.#telling.forget();
      // Depois do fim, o mapa abre nas noites que faltam.
      if (isOver(progress) && progress.hours.told && (progress.place === evenfall.id || progress.place === unwritten.id)) [this.#chapter, this.#chosen] = progress.board.notes.some(isDone) ? [TENTH, BOARD_PLACE] : [NINTH, unwritten.id];
      else this.#choose(progress.place === evenfall.id ? (story[progress.story] ?? evenfall) : placeOf(progress.place)!);
    }
    const set = (change: () => void) => this.#set(change);
    const pages = this.#chosen === unwritten.id
      ? [this.#hours.list(progress, set), this.#hours.detail(progress, desk)]
      : this.#chosen === BOARD_PLACE ? [this.#board.list(progress, set), this.#board.detail(progress, desk, set)]
        : this.#chosen === CALENDAR_PLACE ? [this.#calendar.list(progress, set), this.#calendar.detail(progress, desk)]
          : this.#chosen === TELLING_PLACE ? [this.#telling.list(progress, this.#spots(progress)), this.#telling.detail(progress, desk, set)] : [this.#list(progress), this.#detail(progress)];
    this.root.replaceChildren(this.#dial(progress), ...pages);
  }

  /** Abre na página de contar outra vez: é o que Tick pede. */
  tell(): void {
    this.#set(() => ([this.#chapter, this.#chosen] = [0, TELLING_PLACE]));
  }

  #choose(place: Place): void {
    this.#chapter = place.kind === 'haven' ? Math.max(Math.min(this.#chapter, NINTH - 1), 0) : place.chapter;
    this.#chosen = place.id;
    this.#floor = -1;
  }

  #set(change: () => void): void {
    change();
    const scrolled = this.root.querySelector('.places')?.scrollTop ?? 0;
    const held = (document.activeElement as HTMLElement | null)?.dataset?.key;
    this.render(this.#desk);
    this.root.querySelector('.places')?.scrollTo(0, scrolled);
    if (held) this.root.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
  }

  /** Os capítulos nas horas do mostrador; em casa, no centro. */
  #dial(progress: Progress): HTMLElement {
    const now = story[Math.min(progress.story, story.length - 1)]!.chapter;
    const face = engrave(
      '-100 -100 200 200', 'hours',
      `<circle r="98" fill="url(#enamel)" fill-opacity=".9"/><circle r="97" fill="none" stroke="url(#brass)" stroke-width="2.400"/>
      <path d="${ticks(60, 91, 94.500, 5)}" class="fine"/><path d="${ticks(12, 88.500, 94.500)}" stroke="url(#brass)" stroke-width="1.600"/>
      <path d="${rosette(47, 9, 24, 4)}" class="turned"/><circle r="60" class="fine"/><circle r="33" class="fine"/>
      <g class="reach" transform="rotate(${this.#chapter * 30})"><path d="M-1.700 -30 -.500 -58 0 -62 .500 -58 1.700 -30Z" fill="url(#steel)"/><circle cy="-46" r="3.200" fill="none" stroke="url(#steel)" stroke-width="1.300"/></g>`,
    );
    const hours = chapters.map(({ name }, i) => {
      const button = el('button', `hour ${i === this.#chapter ? 'chosen' : ''} ${i < now ? 'past' : i === now ? 'now' : ''}`.trim(), i ? ROMAN[i - 1]! : '0');
      button.type = 'button';
      button.dataset.key = `hour-${i}`;
      button.disabled = i > now;
      button.setAttribute('aria-label', name);
      button.style.setProperty('--hour', String(i));
      button.addEventListener('click', () => this.#set(() => {
        this.#chapter = i;
        const here = story.filter(({ chapter }) => chapter === i);
        this.#chosen = (here.find((place) => place === story[progress.story]) ?? here[0]!).id;
        this.#floor = -1;
      }));
      return button;
    });
    // Só depois de Maren lhe falar delas.
    const later = (hour: number, id: string, name: string, key: string, calls = false) => {
      const button = el('button', `hour ninth ${this.#chosen === id ? 'chosen' : ''} ${calls ? 'calls' : ''}`.trim(), ROMAN[hour - 1]!);
      button.type = 'button';
      button.dataset.key = `hour-${key}`;
      button.setAttribute('aria-label', name);
      button.style.setProperty('--hour', String(hour));
      button.addEventListener('click', () => this.#set(() => ([this.#chapter, this.#chosen] = [hour, id])));
      hours.push(button);
    };
    if (isOver(progress) && progress.hours.told) {
      later(NINTH, unwritten.id, unwritten.name, 'ninth');
      later(TENTH, BOARD_PLACE, BOARD.name, 'tenth', progress.board.notes.some(isDone));
      later(ELEVENTH, CALENDAR_PLACE, CALENDAR.name, 'eleventh', !progress.calendar.pages[pagesOn(new Date())[0]]);
    }
    const home = el('button', `home ${this.#chosen === evenfall.id ? 'chosen' : ''}`.trim(), sign('home'), el('span', '', 'Evenfall'));
    home.type = 'button';
    home.dataset.key = 'home';
    home.disabled = !isOpen(evenfall, progress);
    home.addEventListener('click', () => this.#set(() => this.#choose(evenfall)));
    return el('div', 'clock', face, ...hours, home);
  }

  /** Os sítios deste capítulo onde já se pode ir. */
  #spots(progress: Progress): HTMLElement {
    const road = story.filter(({ chapter }) => chapter === this.#chapter);
    const open = road.filter((place) => isOpen(place, progress));
    const off = detours.filter((place) => place.chapter === this.#chapter && isOpen(place, progress));
    const birds = road.flatMap((place) => place.birds);
    const row = (id: string, icon: SVGSVGElement, label: string, note: string, state: string) => {
      const button = el('button', `spot ${state} ${id === this.#chosen ? 'chosen' : ''}`.trim(), icon, el('span', '', label), el('small', '', note));
      button.type = 'button';
      button.dataset.key = `spot-${id}`;
      button.addEventListener('click', () => this.#set(() => {
        this.#chosen = id;
        this.#floor = -1;
      }));
      return button;
    };
    const spot = (place: Place) => {
      const done = place.kind === 'story' ? place.opens < progress.story : (progress.cleared[place.id] ?? 0) >= place.floors;
      return row(place.id, sign(signOf(place)), place.name, place.id === progress.place ? 'here' : `Lv ${place.level}`, done ? 'done' : 'new');
    };
    const found = birds.filter((id) => progress.birds.includes(id)).length;
    return el(
      'div', 'places',
      ...off.map(spot),
      // O mais recente primeiro: é quase sempre o que se procura.
      ...[...open].reverse().map(spot),
      ...(birds.length ? [row(BIRDS, sign('bird'), 'Paper birds', `${found} of ${birds.length}`, found === birds.length ? 'done' : 'new')] : []),
      // Contar tudo outra vez começa onde tudo começou.
      ...(this.#chapter === 0 && ((isOver(progress) && progress.hours.told) || progress.telling) ? [row(TELLING_PLACE, sign('book'), TELLING.name, progress.telling ? 'now' : '', 'new')] : []),
    );
  }

  #list(progress: Progress): HTMLElement {
    const { name, title, blurb } = chapters[this.#chapter]!;
    const ahead = story.filter((place) => place.chapter === this.#chapter && !isOpen(place, progress)).length;
    return el(
      'div', 'chapter-page',
      el('p', 'kind', this.#chapter ? name : ''), el('h3', '', title), el('p', 'flavor', blurb),
      this.#spots(progress),
      ...(ahead > 0 ? [el('p', 'why', `${ahead} more ${ahead === 1 ? 'place' : 'places'} down the road.`)] : []),
    );
  }

  #detail(progress: Progress): HTMLElement {
    if (this.#chosen === BIRDS) return this.#shelf(progress);
    const place = placeOf(this.#chosen)!;
    const { kind, boss, legend, level, floors } = place;
    const times = progress.cleared[place.id] ?? 0;
    const lines: Node[] = [];
    if (legend) {
      const { name: piece } = legendsFor(legend.slot, legend.kind)[0]!;
      lines.push(el('p', 'perk', times ? `${bestiary[boss!]!.name} may still be carrying ${piece}.` : `${bestiary[boss!]!.name} is carrying something legendary.`));
    }
    const roamer = kind === 'story' && times > 0 && !boss ? roamerOf(place, times) : null;
    if (roamer) lines.push(el('p', 'perk', `An echo of ${bestiary[roamer.boss!]!.name} is loose here.`));
    if (kind === 'dungeon') lines.push(...this.#descent(place, times));
    const here = progress.place === place.id && kind !== 'dungeon';
    const settled = this.#desk.settled;
    const why = here ? 'You’re already here.' : settled ? '' : progress.hours.now ? 'Finish this night first.' : progress.run ? 'Finish this floor first.' : 'Not in the middle of a fight.';
    const verb = kind === 'haven' ? 'Go Home' : kind === 'dungeon' ? 'Go Down' : times ? 'Go Back' : 'Set Out';
    const go = deed(verb, !here && settled, () => this.#desk.travel(place, Math.max(0, this.#floor), [...this.#twists]), this.#desk.refuse, 'main');
    return el(
      'div', 'detail',
      go, ...(why ? [el('p', 'why', why)] : []),
      el('h3', '', place.name),
      el('p', 'kind', [KINDS[kind], kind === 'haven' ? '' : `Level ${level}`, floors > 1 && times < floors ? `${times} of ${floors} floors` : ''].filter(Boolean).join(' · ')),
      el('p', 'said', place.blurb ?? place.objective), ...lines,
    );
  }

  /** Antes de descer: a que andar, e com que regras. */
  #descent(place: Place, times: number): Node[] {
    if (this.#floor < 0) this.#floor = times;
    const step = (label: string, by: number, able: boolean) => {
      const button = el('button', 'step', label);
      button.type = 'button';
      button.dataset.key = `floor${by}`;
      button.disabled = !able;
      button.setAttribute('aria-label', by > 0 ? 'Deeper' : 'Higher');
      button.addEventListener('click', () => this.#set(() => (this.#floor += by)));
      return button;
    };
    const depth = el('div', 'depth', step('−', -1, this.#floor > 0), el('b', '', `Floor ${this.#floor + 1}`), step('+', 1, this.#floor < times));
    // Os paradoxos só fazem sentido a quem já lá esteve em baixo.
    if (times < place.floors) return [depth, el('p', 'why', `Beat all ${place.floors} floors to unlock Paradoxes.`)];
    const luck = paradoxes.filter(({ id }) => this.#twists.has(id)).reduce((sum, paradox) => sum + paradox.luck, 0);
    const twists = paradoxes.map(({ id, name, text, luck: gain }) => {
      const on = this.#twists.has(id);
      const button = el('button', 'twist', el('b', '', name), el('small', '', text), el('i', '', `+${gain}%`));
      button.type = 'button';
      button.dataset.key = `twist-${id}`;
      button.setAttribute('aria-pressed', String(on));
      button.disabled = !on && this.#twists.size >= MAX_PARADOXES;
      button.addEventListener('click', () => this.#set(() => (on ? this.#twists.delete(id) : this.#twists.add(id))));
      return button;
    });
    return [depth, el('p', 'why', luck ? `Paradoxes: +${luck}% luck on everything you find.` : `Paradoxes make it worse, and make it worth it. Pick up to ${MAX_PARADOXES}.`), el('div', 'twists', ...twists)];
  }

  /** O que ela escreveu, pela ordem em que por ali passou. */
  #shelf(progress: Progress): HTMLElement {
    const birds = story.filter(({ chapter }) => chapter === this.#chapter).flatMap((place) => place.birds.map((id) => ({ id, place })));
    const done = chaptersDone(progress.story);
    return el(
      'div', 'detail shelf', el('h3', '', 'Paper birds'),
      ...birds.map(({ id, place }) => {
        const found = progress.birds.includes(id);
        return el('div', `paper-note ${found ? '' : 'missing'}`.trim(), sign('bird'), el('p', '', found ? birdText(id, done) : isOpen(place, progress) ? `There’s one somewhere in ${place.name}.` : 'Not yet.'));
      }),
    );
  }
}
