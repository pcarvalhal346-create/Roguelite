import type { Loadout, SkillId } from '../config/index.ts';
import { ARTS, SLOT_KEYS } from '../hero/arts.ts';
import { pagePar, type SignedPage, type Stamp } from '../campaign/calendar.ts';
import { type Borrowed, type Closing, FOCUS, type Hour, type Hours, hourName, nightsLeft, piecesFor } from '../campaign/hours.ts';
import type { Settings } from '../settings.ts';
import type { RunStats } from '../world/world.ts';
import { type Item, nameOf, RARITIES, ratingOf, type Slot } from '../hero/items.ts';
import type { Mods } from '../hero/stats.ts';
import { byline, credits, licenses } from './credits.ts';
import { el } from './dom.ts';
import { crown, logo, rule } from './engraving.ts';
import { artOf, plate } from './folio/art.ts';
import { stampRow } from './folio/calendar.ts';
import { itemLines, statLines } from './folio/shared.ts';
import { tellingName } from './folio/telling.ts';
import { icon, type IconName } from './icons.ts';
import { settingRows } from './settings-rows.ts';
import { clock } from './time.ts';
import { type Stop, Wheel, type WheelOptions } from './wheel.ts';

const TIPS = [
  'Time Skip at the last instant and the world slows down.',
  'Time Skip doesn’t cross the space in between. Arrows, walls, and chasms don’t get a say.',
  'The hologram repeats what you did three seconds ago. Rewind takes you back to it, with the health you had, and bursts on arrival.',
  'When the ring around the hologram lights up, Rewind will hit someone.',
  'The blue mark on your health shows how much Rewind would give back.',
  'When an attack’s outline turns bright, its direction is locked. That’s when to move.',
  'A guard who charges into a pillar is stunned.',
  'Shooting slows you down. Mix shots with steps.',
  'Landing hits restores mana. Skipping spends it.',
  'Out of combat, your health comes back on its own.',
  'Every third or fourth hit of a combo lands harder. Don’t stop halfway.',
  'If you fall, you start over from the last room you made quiet.',
  'Stuck? Pick another difficulty in Settings. The story doesn’t change.',
  'Look past the side paths. Somebody small left something there.',
  'The best things in Evenfall aren’t on the road. Check the Atlas for places off it.'
];

/** O que se diz a quem caiu, quando se sabe o que lhe faltou. Um principiante que não usa habilidades leva quatro vezes mais tempo a derrubar um guardião. */
const LESSONS = {
  skills: 'You didn’t use a skill that time. They come back on their own, so spend them early and often.',
  rewind: 'You never used Rewind. It takes you back three seconds, and gives back the health you had then.',
  softened: 'On Gentle, every fall makes the next try easier. Keep going.',
  softer: 'Stuck here? A softer difficulty is one tap away. The story stays the same, and you can switch back in Settings.',
} as const;
export type Lesson = keyof typeof LESSONS;

const HAND_TIP = 'Let go of the cold hand before it lets go of you, and Rewind comes back at once.';

interface Command {
  name: string;
  /** Só depois de a aceitar. */
  hand?: boolean;
  text: string;
  /** Teclas ou ícones, no computador e no telemóvel. */
  keys: (string | IconName)[];
  touch?: IconName;
}

const ICON_KEYS = new Set<string>(['mouseLeft', 'mouseRight']);

const COMMANDS: Command[] = [
  { name: 'Move', text: 'Click the ground, or hold.', keys: ['mouseRight'], touch: 'move' },
  { name: 'Attack', text: 'Hurl shards of time at the cursor.', keys: ['mouseLeft'], touch: 'attack' },
  { name: 'Time Skip', text: 'Vanish, and be farther ahead. Even across chasms.', keys: ['Space'], touch: 'dodge' },
  { name: 'Rewind', text: 'Return to your hologram and burst on arrival.', keys: ['E'], touch: 'rewind' },
  { name: 'The Cold Hand', text: 'Fill it by fighting, then take it. Again to let go.', keys: ['T'], touch: 'grasp', hand: true },
  { name: 'Tock', text: 'Call your stag, out in the open. Attack or call again to get off.', keys: ['H'], touch: 'ride' },
  { name: 'Folio', text: 'Gear, skills, workshop, map, and town.', keys: ['I'], touch: 'satchel' },
  { name: 'Map', text: 'The whole area, and what’s left to see.', keys: ['Tab'] },
  { name: 'Pause', text: 'Time stops. Literally.', keys: ['Esc'] },
  { name: 'Sound', text: 'Turn it on or off at any time.', keys: ['M'] },
];
/** As que tem desde o princípio; as habilidades vêm logo a seguir. */
const OWN = 4;
const TOUCH_TEXT: Record<string, string> = {
  Move: 'Rest your thumb on the left and drag.',
  Attack: 'Hold, or drag to aim.',
  'Time Skip': 'Vanish where the stick points, even across chasms.',
  Rewind: 'Back to your hologram, with a burst.',
};

/** Como se dá a mão, quando ela está pronta. */
export const handHint = (touch: boolean): string => `${touch ? 'Tap the hand.' : 'Press T.'} Stronger, faster, and no way back until you let go.`;

/** Como se chama o veado. */
export const rideHint = (touch: boolean): string => `${touch ? 'Tap the stag' : 'Press H'}, and he’ll come. Attack to get off.`;

/** Como se usa uma habilidade acabada de recordar. */
export function skillHint(id: SkillId, slot: number, touch: boolean): string {
  const { text, touch: thumb = text } = ARTS[id];
  if (slot < 0) return `Open the folio to use it. ${text}`;
  return touch ? `You have a new button. ${thumb}` : `Press ${SLOT_KEYS[slot]}. ${text}`;
}

/** Os comandos das habilidades que leva agora. */
const skillCommands = (slots: Loadout, known: ReadonlySet<SkillId>): Command[] =>
  slots.flatMap((id, slot) => (id && known.has(id) ? [{ name: ARTS[id].name, text: ARTS[id].text, keys: [SLOT_KEYS[slot]!], touch: id }] : []));

interface Page {
  kind: string;
  /** Nome para quem ouve o ecrã em vez de o ver. */
  label: string;
  stops: Stop[];
  wheel: WheelOptions;
  /** O que fica fora do mostrador. */
  around?: Node[];
  hints?: [keys: string[], text: string][];
  back?: () => void;
  sideways?: (direction: number) => void;
  onSelect?: (index: number) => void;
}

export interface PauseInfo {
  zone: string;
  chapter: string;
  fallen: number;
  total: number;
  time: number;
  /** Já há uma memória para onde voltar? */
  remembered: boolean;
  /** Está a meio de uma descida a uma masmorra? */
  dive: boolean;
  /** Está a meio de uma noite por acabar? */
  night: boolean;
  haven: boolean;
}

/** O fundo de um andar. */
export interface LandingInfo {
  place: string;
  floor: number;
  /** Quantos andares a história ainda pede. */
  needed: number;
  /** Este andar abriu o caminho da história. */
  advanced: boolean;
  items: Item[];
  dust: number;
}

/** Levar a gravação num ficheiro, e trazê-la de outro sítio. */
export interface Copies {
  /** O browser guarda mesmo o que se joga? */
  kept: boolean;
  /** Só há se houver alguma coisa para copiar. */
  make?: (() => Promise<boolean>) | undefined;
  /** Devolve `false` se o ficheiro não servir. */
  load(): Promise<boolean>;
}

export interface TitleInfo {
  copies: Copies;
  start(): void;
  /** As histórias guardadas, com a que se jogou por último à frente. `telling`: 0 é a vida dele, o resto é contado. */
  saves: readonly { place: string; chapter: string; called: string; telling: number; resume(): void }[];
  record: number | null;
}

/** Tudo o que cobre o jogo: título, pausa, comandos, definições e fim. Só há uma página de cada vez. */
export class Screens {
  readonly root = el('div', 'screens');
  onSound: (name: 'select' | 'click') => void = () => {};
  /** Lucius: só as habilidades que leva aparecem nos comandos e nas dicas. */
  hero: { readonly slots: Loadout; readonly skills: ReadonlySet<SkillId> } = { slots: [], skills: new Set() };
  /** Já aceitou a mão fria? */
  handed = false;
  readonly #settings: Settings;
  readonly #wheel: Wheel;
  readonly #page = el('div', 'page');
  #current: Page | null = null;
  #tip = 0;

  constructor(settings: Settings) {
    this.#settings = settings;
    this.#wheel = new Wheel(this.root);
    this.#wheel.onSelect = (index) => {
      this.onSound('select');
      this.#current?.onSelect?.(index);
    };
    this.root.append(el('div', 'shade'), this.#wheel.root, this.#page);
    this.root.setAttribute('role', 'dialog');
    this.root.addEventListener('click', (e) => (e.target as Element).closest('button') && this.onSound('click'));
    window.addEventListener('keydown', (e) => this.#key(e));
  }

  get open(): boolean {
    return this.#current !== null;
  }

  close(): void {
    this.#current = null;
    this.root.classList.remove('open');
    // Fica até desaparecer, mas já não se pode usar.
    this.root.inert = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /** Está-se à espera de uma resposta: não se fecha sem escolher. */
  get firm(): boolean {
    return this.#current?.kind.startsWith('end ') ?? false;
  }

  /** Volta uma página atrás. Devolve `false` se já está na primeira. */
  back(): boolean {
    if (!this.#current?.back) return false;
    this.onSound('click');
    this.#current.back();
    return true;
  }

  title(info: TitleInfo, selected = 0): void {
    const { start, saves: [saved, other], record } = info;
    const again = (index: number) => () => this.title(info, index);
    // A outra história guardada fica logo a seguir: nunca é preciso ir procurá-la.
    const second = other ? [option(other.telling ? 'The Telling' : 'The First Time', other.resume)] : [];
    const play = saved ? [option('Continue', saved.resume), ...second, option('New Story', () => this.#beginAgain(start, again(1 + second.length)))] : [option('Begin', start)];
    const epigraph = saved ? `${saved.called === 'Lucius' ? '' : `${saved.called} · `}${saved.telling ? `${tellingName(saved.telling)} · ` : ''}${saved.chapter} · ${saved.place}` : record ? `Best time: ${clock(record)}` : 'Yesterday there was a city here. Today I’m the only one who remembers it.';
    this.#show({
      kind: 'title',
      label: 'Count to Four',
      stops: [
        ...play,
        option('Controls', () => this.#commands(again(play.length))),
        option('Settings', () => this.#options(again(play.length + 1), info.copies)),
      ],
      // Com duas histórias guardadas há mais uma opção: apertam-se, para não subirem para cima do nome do jogo.
      wheel: { pitch: second.length ? Math.min(62, innerHeight * 0.128) : 62, at: second.length ? 0.7 : 0.66, selected },
      around: [
        el('header', 'brand', logo(), byline()),
        el('p', 'epigraph', epigraph),
        ...(info.copies.kept ? [] : [el('p', 'unkept', 'This browser won’t keep your progress. Before you close it, make a copy in Settings, under Save File.')]),
      ],
      hints: [[['↑', '↓'], 'Select'], [['Enter'], 'Confirm']],
    });
  }

  pause(info: PauseInfo, actions: { resume(): void; restart(): void; leave(): void }, selected = 0): void {
    const again = (index: number) => () => this.pause(info, actions, index);
    this.#show({
      kind: 'pause',
      label: 'Paused',
      stops: [
        option('Continue', actions.resume),
        option('Controls', () => this.#commands(again(1))),
        option('Settings', () => this.#options(again(2))),
        ...(info.haven ? [] : [option(info.night ? 'Leave This Night' : info.dive ? 'Give Up the Dive' : info.remembered ? 'Return to Last Memory' : 'Restart', info.dive || info.night ? () => this.#surrender(actions.restart, again(3), info.night) : actions.restart)]),
        option('Quit to Title', actions.leave),
      ],
      wheel: { pitch: 58, at: 0.54, selected },
      around: [
        heading('Paused'),
        el(
          'aside',
          'journal',
          el('p', 'chapter', info.chapter),
          el('h2', '', info.zone),
          rule(),
          el('p', 'figures', ...(info.haven || !info.total ? [] : [el('span', '', `${info.fallen} of ${info.total} enemies defeated`)]), el('span', '', clock(info.time))),
          el('p', 'tip', this.#nextTip()),
        ),
      ],
      hints: [[['↑', '↓'], 'Select'], [['Enter'], 'Confirm'], [['Esc'], 'Continue']],
    });
  }

  /** `lost`: quantas peças ficaram lá em baixo, se foi numa masmorra. `ease`: a quem cai sempre no mesmo sítio, uma dificuldade mais branda à mão. */
  defeat(actions: { restart(): void; ease?: { name: string; pick(): void }; lesson?: Lesson; home?(): void; leave(): void }, lost: number | null = null, late = false): void {
    const line = late ? 'So close. Run it again.' : lost === null ? 'No one will remember this attempt but you.' : lost ? `You left ${lost} ${lost === 1 ? 'piece' : 'pieces'} and half your haul down there.` : 'You left half your haul down there.';
    const { ease, lesson } = actions;
    const tip = lesson ? LESSONS[lesson] : this.#nextTip();
    this.#end('defeat', 'Time Pulls Back', line, [el('p', 'tip', tip)], [
      option('Try Again', actions.restart),
      ...(ease ? [option(`Try Again on ${ease.name}`, ease.pick)] : []),
      ...(actions.home ? [option('Back to Evenfall', actions.home)] : []),
      option(lost === null ? 'Quit to Title' : 'Climb Out', actions.leave),
    ]);
  }

  /** O fundo de um andar: o que se traz, e a escolha de o arriscar. */
  landing({ place, floor, needed, advanced, items, dust }: LandingInfo, actions: { deeper(): void; leave(): void }): void {
    const best = [...items].sort((a, b) => b.rarity - a.rarity || ratingOf(b) - ratingOf(a)).slice(0, 6);
    const haul = el('div', 'haul', ...best.map((item) => {
      const piece = plate(item, artOf(item));
      const cell = el('span', '', piece);
      cell.title = nameOf(item);
      return cell;
    }));
    const line = advanced ? 'The way through is open. Whatever’s below is only for you.' : needed ? `${needed} more ${needed === 1 ? 'floor' : 'floors'} to the way through.` : 'It goes on. It always goes on.';
    const carried = items.length || dust ? `You’re carrying ${items.length} ${items.length === 1 ? 'piece' : 'pieces'} and ${dust} Time Dust. Fall down there and half of it stays.` : 'You’re not carrying anything yet.';
    this.#end('landing', `Floor ${floor} Cleared`, line, [...(best.length ? [haul] : []), el('p', 'tip', carried)], [
      option('Go Deeper', actions.deeper),
      option(advanced ? 'Move On' : 'Leave', actions.leave),
    ], place);
  }

  /** Num patamar: três coisas que alguém deixou, e só se leva uma. Servem até ao fundo. */
  lent(offers: readonly Borrowed[], hour: Hour, floor: number, take: (one: Borrowed) => void): void {
    this.#end('parting lent', 'Take One With You', 'Yours until the bottom of the stairs.', [], offers.map((one) => this.#way(one.name, '', statLines(one.mods), () => take(one))), `${hourName(hour)} · Floor ${floor + 1} cleared`);
  }

  /** Uma noite que chegou ao fim, e o que lá estava para trazer. Fica-se com uma peça só. */
  award(items: readonly Item[], closing: Closing | null, { hours, rewinds, worn, page, stamps }: { hours: Hours; rewinds: number; worn: Partial<Record<Slot, Item>>; page: SignedPage | null; stamps: readonly Stamp[] | null }, take: (item: Item | null) => void): void {
    const figure = (name: string, value: string, note = '') => el('div', '', el('dt', '', name), el('dd', '', value), note && el('small', '', note));
    // Uma página do calendário só paga uma vez: depois disso, joga-se pelos carimbos.
    const summary = closing && items.length > 0 && el(
      'dl', 'results',
      figure('Nights closed', String(closing.nights), closing.opened ? `You opened ${closing.opened}` : 'You opened none'),
      figure('Still open', nightsLeft(hours, rewinds).toLocaleString('en-US')),
      figure('Spare Seconds', `+${closing.spare}`, closing.early ? 'Beat the bell' : ''),
      figure('Time Dust', `+${closing.dust}`),
    );
    const line = closing?.deeper ? `Depth ${closing.deeper} is open.` : '';
    const marks = page && closing && stampRow(page.stamps, pagePar(closing.hour), stamps ?? []);
    const above = closing ? `${hourName(closing.hour)} · Depth ${closing.hour.depth}` : 'From your last night';
    if (items.length === 0) {
      const time = `${clock(closing!.hour.time)}. ${page && page.time < closing!.hour.time ? `Your best is ${clock(page.time)}.` : 'That’s your best.'}`;
      return this.#end('parting award', 'The Bell Rang', time, marks ? [marks] : [], [option('Go Home', () => take(null))], above);
    }
    this.#end('parting award', closing ? 'The Bell Rang' : 'Pick One', line, [...(marks ? [marks] : []), ...(summary ? [summary] : [])], items.map((item) => {
      const stop = this.#way(nameOf(item), '', itemLines(item, worn[item.slot]), () => take(item));
      stop.node.classList.add(RARITIES[item.rarity]!.name.toLowerCase());
      stop.node.prepend(plate(item, artOf(item)));
      return stop;
    }), above);
  }

  /** Caiu numa noite por acabar: ainda lá está, mas com menos para trazer. */
  fell(hour: Hour, actions: { restart(): void; leave(): void }): void {
    const left = piecesFor(hour);
    const kept = left < 2 ? 'One piece left to bring home. That one stays.' : `${left} pieces left to choose from.`;
    this.#end('defeat', 'Time Pulls Back', 'No one will remember this attempt but you.', [el('p', 'tip', `${kept} ${FOCUS[hour.focus].name}.`)], [option('Try Again', actions.restart), option('Leave This Night', actions.leave)]);
  }

  /** Um cartão para escolher: um nome, o que se diz dele, e o que dá. */
  #way(title: string, text: string, gains: HTMLElement[], run: () => void): Stop {
    const stop = option(title, run);
    stop.node.classList.add('way');
    const list = gains.every((node) => node.tagName === 'LI') ? [el('ul', 'lines', ...gains)] : gains;
    stop.node.append(...(text ? [el('p', '', text)] : []), ...list);
    return stop;
  }

  /** O que se decide por alguém que Lucius ajudou. Não há resposta errada, e cada uma diz o que dá. */
  parting({ who, said, trade, mods }: { who: string; said: readonly string[]; trade: string; mods: Mods }, actions: { home(): void; gone(): void; later(): void }): void {
    this.#end('parting', 'Where to Now?', '', [el('blockquote', 'told', ...said.map((text) => el('p', '', text)))], [
      this.#way('Come Home', `Evenfall gets a ${trade.toLowerCase()}. The company does you good.`, statLines(mods), actions.home),
      this.#way('Rest Now', 'They let go, and leave you the best thing they had.', [el('li', 'epic', el('b', '', 'Epic'), ' gear, or better')], actions.gone),
      option('Not Yet', actions.later),
    ], who, actions.later);
  }

  /** Desistir de uma descida custa o mesmo que cair; largar uma noite deixa-a por acabar. */
  #surrender(give: () => void, back: () => void, night = false): void {
    this.#show({
      kind: 'options',
      label: night ? 'Leave This Night' : 'Give Up the Dive',
      stops: [option('Back', back), option(night ? 'Leave It Open' : 'Drop It and Climb', give)],
      wheel: { pitch: 58, at: 0.55 },
      around: [heading(night ? 'Leave?' : 'Give Up?'), el('p', 'help', night ? 'You go home, and this night stays unfinished. You keep what you picked up, but there’s no prize.' : 'You climb out now, and half of what you found on this dive stays behind.')],
      hints: [[['Esc'], 'Back']],
      back,
    });
  }

  victory(stats: RunStats, record: boolean, [found, birds]: [number, number], actions: { home(): void; leave(): void }): void {
    const accuracy = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    const figure = (name: string, value: string, note = '') => el('div', '', el('dt', '', name), el('dd', '', value), note && el('small', '', note));
    const results = el(
      'dl',
      'results',
      figure('Time', clock(stats.time), record ? 'New record' : ''),
      figure('Damage taken', String(stats.damageTaken)),
      figure('Hits evaded', String(stats.evaded)),
      figure('Accuracy', `${accuracy}%`),
      figure('Paper birds', `${found} of ${birds}`, found < birds ? 'She left more' : 'Every one'),
    );
    this.#end('victory', 'Four', 'The city is awake. It’s eight o’clock, and then it’s one second past.', [results, byline()], [
      option('Walk Home', actions.home),
      option('Quit to Title', actions.leave),
    ]);
  }

  #end(kind: string, title: string, line: string, extra: Node[], stops: Stop[], above = '', back?: () => void): void {
    const list = el('div', 'choices', ...stops.map(({ node }) => node));
    this.#show({
      kind: `end ${kind}`,
      label: title,
      // Sem mostrador ao lado: aqui o mostrador é a moldura.
      stops: [],
      wheel: { pitch: 0, at: 0.5 },
      around: [el('section', 'finale', ...(above ? [el('p', 'above', above)] : []), el('div', 'medal', crown(), el('h1', '', title)), ...(line ? [el('p', 'line', line)] : []), ...extra, list)],
      hints: [[['←', '→'], 'Select'], [['Enter'], 'Confirm'], ...(back ? [[['Esc'], 'Back'] as [string[], string]] : [])],
      ...(back ? { back } : {}),
    });
    stops.forEach(({ focus }) => focus!.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && document.activeElement !== focus && focus!.focus()));
    stops.forEach(({ focus }) => focus!.addEventListener('focus', () => this.onSound('select')));
    if (!this.#touch) (stops[0]!.focus as HTMLElement).focus({ preventScroll: true });
  }

  /** Começar de novo apaga o caminho feito, por isso pergunta-se. */
  #beginAgain(start: () => void, back: () => void): void {
    this.#show({
      kind: 'options',
      label: 'New Story',
      stops: [option('Back', back), option('Forget Everything', start)],
      wheel: { pitch: 58, at: 0.55 },
      around: [heading('New Story'), el('p', 'help', 'You start over on Clockmakers’ Row, and the road you’ve walked is lost.')],
      hints: [[['Esc'], 'Back']],
      back,
    });
  }

  #commands(back: () => void): void {
    const touch = this.#touch;
    const { slots, skills } = this.hero;
    const listed = [...COMMANDS.slice(0, OWN), ...skillCommands(slots, skills), ...COMMANDS.slice(OWN)];
    const rows = listed.filter((command) => (!touch || command.touch) && (!command.hand || this.handed)).map(({ name, text, keys, touch: glyph }) => {
      const marks = touch ? [icon(glyph!)] : keys.map((key) => (ICON_KEYS.has(key) ? icon(key as IconName) : el('kbd', '', key)));
      return { node: el('div', 'command', el('span', 'keys', ...marks), el('span', 'name', name), el('span', 'text', (touch && (TOUCH_TEXT[name] ?? (glyph! in ARTS ? ARTS[glyph as SkillId].touch : undefined))) || text)) };
    });
    this.#show({
      kind: 'commands',
      label: 'Controls',
      stops: [...rows, option('Back', back)],
      wheel: { pitch: rows.length > 7 ? 52 : 62, at: 0.55 },
      around: [heading('Controls'), el('p', 'help turn-hint', icon('turn'), 'Turn your phone sideways to see more of the battlefield.')],
      hints: [[['Esc'], 'Back']],
      back,
    });
  }

  #options(back: () => void, copies?: Copies): void {
    const rows = settingRows(this.#settings, this.#touch);
    const help = el('p', 'help');
    const explain = (index: number) => (help.textContent = rows[index]?.help ?? '');
    this.#show({
      kind: 'options',
      label: 'Settings',
      stops: [
        ...rows,
        ...(copies ? [option('Save File', () => this.#copies(() => this.#options(back, copies), copies))] : []),
        option('Credits', () => this.#credits(() => this.#options(back, copies))), option('Back', back),
      ],
      // Num telemóvel em pé a lista cabe toda entre o título e a ajuda.
      wheel: innerWidth < 600 ? innerHeight < 620 ? { pitch: (innerHeight - 124) / 9.6, at: 0.42 } : { pitch: Math.min(58, (innerHeight - 170) / 9.6), at: 0.51 } : { pitch: Math.min(58, innerHeight * 0.135), at: 0.55 },
      around: [heading('Settings'), help],
      hints: [[['↑', '↓'], 'Select'], [['←', '→'], 'Change'], [['Esc'], 'Back']],
      back,
      onSelect: explain,
      sideways: (direction) => {
        rows[this.#wheel.selected]?.step(direction);
        this.onSound('select');
      },
    });
    explain(0);
  }

  /** Levar a história para outro sítio, ou trazê-la de lá. */
  #copies(back: () => void, copies: Copies, said = copies.kept ? 'Your progress lives in this browser. A copy keeps it safe, and lets you move it to another device.' : 'This browser forgets everything when you close it. A copy won’t.'): void {
    const again = (text: string) => this.#copies(back, copies, text);
    this.#show({
      kind: 'options',
      label: 'Save File',
      stops: [
        ...(copies.make ? [option('Make a Copy', () => void copies.make!().then((made) => again(made ? 'Done. Look in your downloads.' : 'No copy was made. Your progress is still here.')))] : []),
        option('Load a Copy', () => void copies.load().then((loaded) => loaded || again('That file isn’t a Count to Four save. Nothing changed.'))),
        option('Back', back),
      ],
      wheel: { pitch: 62, at: 0.55 },
      around: [heading('Save File'), el('p', 'help', `${said}${copies.make ? ' Loading one replaces the story that’s here now.' : ''}`)],
      hints: [[['↑', '↓'], 'Select'], [['Enter'], 'Confirm'], [['Esc'], 'Back']],
      back,
    });
  }

  #credits(back: () => void, full = false): void {
    this.#show({
      kind: 'options',
      label: 'Credits',
      stops: [option(full ? 'Credits' : 'Licenses', () => this.#credits(back, !full)), option('Back', back)],
      wheel: { pitch: 58, at: 0.55 },
      around: [heading('Credits'), full ? licenses() : credits()],
      hints: [[['Esc'], 'Back']],
      back,
    });
  }

  get #touch(): boolean {
    return this.root.closest('.touch') !== null;
  }

  #nextTip(): string {
    // As das habilidades mais recentes primeiro: são as que ainda ninguém sabe usar.
    const tips = [...(this.handed ? [HAND_TIP] : []), ...[...this.hero.skills].reverse().map((id) => ARTS[id].tip), ...TIPS];
    return tips[this.#tip++ % tips.length]!;
  }

  #show(page: Page): void {
    this.#current = page;
    this.root.inert = false;
    this.root.className = `screens open ${page.kind}`;
    this.root.setAttribute('aria-label', page.label);
    const hints = el('footer', 'hints', ...(page.hints ?? []).map(([keys, text]) => el('span', '', ...keys.map((key) => el('kbd', '', key)), text)));
    this.#page.replaceChildren(...(page.around ?? []), hints);
    this.#wheel.show(page.stops, page.wheel);
  }

  #key(e: KeyboardEvent): void {
    if (!this.#current || e.ctrlKey || e.metaKey || e.altKey) return;
    const sideways = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 }[e.code];
    if (this.#current.stops.length === 0) {
      // Nos ecrãs de fim as opções estão lado a lado.
      const buttons = [...this.#page.querySelectorAll('button')];
      const step = sideways ?? { ArrowUp: -1, ArrowDown: 1 }[e.code];
      if (!step) return;
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(at + step + buttons.length) % buttons.length]!.focus();
    } else if (sideways && this.#current.sideways) this.#current.sideways(sideways);
    else if (!this.#wheel.key(e.code)) return;
    e.preventDefault();
  }
}

function option(label: string, run: () => void): Stop {
  const button = el('button', 'option', el('span', '', label));
  button.type = 'button';
  button.addEventListener('click', run);
  return { node: button, focus: button };
}

const heading = (text: string): HTMLElement => el('h1', 'heading', text);
