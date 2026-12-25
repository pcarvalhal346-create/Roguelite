import type { Place } from '../../campaign/atlas.ts';
import type { Hour } from '../../campaign/hours.ts';
import type { Progress } from '../../progress.ts';
import { lessonsLeft } from '../../hero/arts.ts';
import { MAX_LEVEL, nextCost, pointsLeft } from '../../hero/hero.ts';
import { LIFETIME, yearsLeft } from '../../hero/years.ts';
import { el } from '../dom.ts';
import { icon } from '../icons.ts';
import { Atlas } from './atlas.ts';
import { ArtsTab } from './arts.ts';
import { Gear } from './gear.ts';
import { Journal } from './journal.ts';
import type { FolioSound, Shown, Tab } from './shared.ts';
import { Stall, type StallInfo } from './stall.ts';
import { Town } from './town.ts';
import { WeaveTab } from './weave.ts';
import { Workshop } from './workshop.ts';

export type FolioPage = 'gear' | 'weave' | 'arts' | 'workshop' | 'atlas' | 'town' | 'journal' | 'stall';

/** O que o caderno precisa de saber ao abrir. */
export interface FolioView {
  progress: Progress;
  settled: boolean;
  calm: boolean;
  /** Está-se à conversa com quem vende. */
  stall?: StallInfo;
}

const PAGES: [FolioPage, string][] = [['gear', 'Gear'], ['weave', 'The Weave'], ['arts', 'Skills'], ['workshop', 'Workshop'], ['atlas', 'Atlas'], ['town', 'Evenfall'], ['journal', 'Journal']];

/** O caderno de Lucius: equipamento, grelha, oficina e mapa. Cobre o jogo, que fica parado por trás. */
export class Folio {
  readonly root = el('div', 'folio');
  /** Mudou alguma coisa em Lucius: há que o refazer e guardar. */
  onChange: () => void = () => {};
  onClose: () => void = () => {};
  /** Reconstruiu-se mais um pedaço da cidade. */
  onWorks: (who: string) => void = () => {};
  onTravel: (place: Place, floor: number, paradoxes: string[]) => void = () => {};
  onEnter: (hour: Hour) => void = () => {};
  onPrize: () => void = () => {};
  /** Começar a contar a história outra vez, ou passar para a outra que está guardada. */
  onTell: () => void = () => {};
  onSwitch: () => void = () => {};
  onSound: (name: FolioSound) => void = () => {};
  /** Onde se vê Lucius nesta página, em píxeis do ecrã, ou `null` se não se vê. */
  onPortrait: (at: { x: number; y: number; size: number } | null) => void = () => {};
  /** Que habilidade se está a ver, ou quem, e onde fica a janela. `null`: nada. */
  onRehearse: (show: (Shown & { x: number; y: number; size: number }) | null) => void = () => {};
  readonly #gear = new Gear();
  readonly #town = new Town();
  readonly #stall = new Stall();
  readonly #atlas = new Atlas();
  readonly #tabs: Record<FolioPage, Tab> = { gear: this.#gear, weave: new WeaveTab(), arts: new ArtsTab(), workshop: new Workshop(), atlas: this.#atlas, town: this.#town, journal: new Journal(), stall: this.#stall };
  #page: FolioPage = 'gear';
  #view: FolioView | null = null;

  constructor() {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Lucius’s folio');
    this.root.inert = true;
    window.addEventListener('keydown', (e) => this.#key(e));
    window.addEventListener('resize', () => this.#view && this.#look());
  }

  get open(): boolean {
    return this.#view !== null;
  }

  get page(): FolioPage {
    return this.#page;
  }

  /** `item` escolhe uma peça da mala; `who`, a casa de alguém, ou quem pediu para se abrir o mapa. */
  show(view: FolioView, page: FolioPage = this.#page, item: number | null = null, who: string | null = null): void {
    this.#view = view;
    this.#stall.info = view.stall ?? null;
    this.#page = page === 'stall' && !view.stall ? 'gear' : page;
    if (item !== null) this.#gear.choose(item);
    else this.#gear.rest();
    if (who !== null) this.#town.choose(who);
    this.root.inert = false;
    this.root.classList.add('open');
    this.onSound('page');
    this.#render();
    if (page === 'atlas' && who !== null) this.#atlas.tell();
  }

  close(): void {
    if (!this.#view) return;
    this.#view = null;
    this.root.inert = true;
    this.root.classList.remove('open');
    this.onPortrait(null);
    this.onRehearse(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** Abre no papel a janela por onde se vê Lucius, no meio do mostrador. */
  #look(): void {
    const window = this.root.querySelector('.glass')?.getBoundingClientRect();
    const glass = window?.width ? window : null;
    const shown = this.#tabs[this.#page].showing ?? null;
    if (!glass || !shown) this.onRehearse(null);
    if (!glass || shown) this.onPortrait(null);
    if (!glass) return;
    const at = { x: glass.left + glass.width / 2, y: glass.top + glass.height / 2 };
    const leaf = this.#tabs[this.#page].root.getBoundingClientRect();
    for (const [name, value] of Object.entries({ '--glass-x': at.x, '--glass-y': at.y, '--glass-r': glass.width / 2, '--leaf-x': at.x - leaf.left, '--leaf-y': at.y - leaf.top })) this.root.style.setProperty(name, `${value}px`);
    if (shown) this.onRehearse({ ...shown, ...at, size: glass.width });
    else this.onPortrait({ ...at, size: glass.height * 0.94 });
  }

  #turn(page: FolioPage): void {
    if (page === this.#page) return;
    this.#page = page;
    this.onSound('page');
    this.#render();
  }

  #render(): void {
    if (!this.#view) return;
    const { progress, settled, calm } = this.#view;
    const { hero } = progress;
    // Refazer a página não pode tirar o foco a quem anda com o teclado, nem voltar ao cimo da mala.
    const held = (document.activeElement as HTMLElement | null)?.dataset?.key;
    const scrolled = this.root.querySelector('.pieces')?.scrollTop ?? 0;
    const tab = this.#tabs[this.#page];
    const waiting: Partial<Record<FolioPage, number>> = { weave: pointsLeft(hero) + yearsLeft(hero.years), arts: lessonsLeft(hero) };
    const { stall } = this.#view;
    const pages: typeof PAGES = stall ? [['stall', stall.who], ...PAGES.filter(([id]) => id === 'gear' || id === 'weave' || id === 'arts')] : PAGES;
    const tabs = pages.map(([id, name]) => {
      const [, the = '', short = name] = /^(The )(.+)$/.exec(name) ?? [];
      const button = el('button', 'tab', el('span', '', ...(the ? [el('i', 'the', the)] : []), short));
      button.type = 'button';
      button.dataset.key = `tab-${id}`;
      button.setAttribute('aria-current', String(id === this.#page));
      if ((waiting[id] ?? 0) > 0) button.append(el('b', 'badge', String(waiting[id])));
      button.addEventListener('click', () => this.#turn(id));
      return button;
    });
    const close = el('button', 'shut', icon('previous'), el('span', '', 'Back to the road'));
    close.type = 'button';
    close.addEventListener('click', () => this.onClose());
    const next = nextCost(hero);
    const { lived } = hero.years;
    const share = lived >= LIFETIME ? 1 : hero.xp / next;
    const growth = el('div', 'growth', el('b', '', hero.level < MAX_LEVEL || !lived ? `Level ${hero.level}` : `${lived} ${lived === 1 ? 'year' : 'years'} on`), el('small', '', lived >= LIFETIME ? 'a whole life' : `${hero.xp.toLocaleString('en-US')} / ${next.toLocaleString('en-US')}`));
    growth.style.setProperty('--share', share.toFixed(3));
    tab.render({
      hero, progress, settled, calm,
      look: () => this.#look(),
      travel: (place, floor, paradoxes) => {
        this.onSound('page');
        this.onTravel(place, floor, paradoxes);
      },
      enter: (hour) => {
        this.onSound('page');
        this.onEnter(hour);
      },
      prize: () => this.onPrize(),
      tell: () => this.onTell(),
      swap: () => {
        this.onSound('page');
        this.onSwitch();
      },
      works: (who) => this.onWorks(who),
      changed: (sound) => {
        this.onSound(sound);
        this.onChange();
        this.#render();
      },
      refuse: () => this.onSound('denied'),
    });
    this.root.className = `folio open on-${this.#page}`;
    this.root.replaceChildren(el('header', 'top', el('nav', 'tabs', ...tabs), growth, close), tab.root);
    this.#look();
    if (held) this.root.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
    this.root.querySelector('.pieces')?.scrollTo(0, scrolled);
  }

  #key(e: KeyboardEvent): void {
    if (!this.#view || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Tab' || e.code === 'Escape') return;
    const digit = { Digit1: 'gear', Digit2: 'weave', Digit3: 'arts', Digit4: 'workshop', Digit5: 'atlas', Digit6: 'town', Digit7: 'journal' }[e.code] as FolioPage | undefined;
    if (digit && !(this.#view.stall && !['gear', 'weave', 'arts'].includes(digit))) this.#turn(digit);
    else if (!(e.code === 'Enter' && document.activeElement?.matches('button')) && this.#tabs[this.#page].key?.(e.code)) this.onSound('select');
    else if (!this.#walk(e.code)) return;
    e.preventDefault();
  }

  /** As setas passam ao botão mais próximo nessa direção. */
  #walk(code: string): boolean {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (!way) return false;
    const middle = (node: Element) => {
      const { left, top, width, height } = node.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    };
    const buttons = [...this.root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const now = buttons.find((button) => button === document.activeElement);
    if (!now) {
      buttons[0]?.focus();
      return true;
    }
    const from = middle(now);
    const [best] = buttons
      .filter((button) => button !== now)
      .map((button) => {
        const to = middle(button);
        const ahead = (to.x - from.x) * way[0]! + (to.y - from.y) * way[1]!;
        const aside = Math.abs((to.x - from.x) * way[1]!) + Math.abs((to.y - from.y) * way[0]!);
        return { button, ahead, cost: ahead + aside * 2.2 };
      })
      .filter(({ ahead }) => ahead > 6)
      .sort((a, b) => a.cost - b.cost);
    best?.button.focus();
    return true;
  }
}
