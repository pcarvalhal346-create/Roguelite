import type { SkillId } from '../config/index.ts';
import type { Settings } from '../settings.ts';
import type { RunStats } from '../world/world.ts';
import { el } from './dom.ts';
import { crown, logo, rule } from './engraving.ts';
import { icon, type IconName } from './icons.ts';
import { settingRows } from './settings-rows.ts';
import { type Stop, Wheel, type WheelOptions } from './wheel.ts';

const TIPS = [
  'Esquivar no último instante abranda o mundo.',
  'O holograma repete o que fizeste há três segundos. O Rewind leva-te até ele, com a vida que tinhas, e rebenta à chegada.',
  'Se o aro à volta do holograma se acender, há alguém ao alcance do Rewind.',
  'A marca azul na barra de vida mostra a vida que o Rewind te devolve.',
  'Quando o contorno do ataque fica claro, a direção já não muda. É a altura de sair.',
  'Se um guarda investir contra um pilar, fica atordoado.',
  'Disparar abranda-te. Alterna entre atacar e andar.',
  'Acertar recupera mana. Esquivar gasta-a.',
  'Fora de combate, a vida volta sozinha.',
];

/** Estas só fazem sentido depois de recordar a habilidade. */
const SKILL_TIPS: Record<SkillId, string> = {
  shift: 'O Time Shift atravessa golpes, inimigos e abismos. Usado no último instante, conta como esquiva perfeita.',
  stasis: 'O que atirares para dentro da Stasis fica à espera. Quando o tempo volta, acerta tudo ao mesmo tempo.',
  collapse: 'O Time Collapse puxa os inimigos para o mesmo sítio. Prende-os primeiro com a Stasis.',
};

interface Command {
  name: string;
  skill?: SkillId;
  text: string;
  /** Teclas ou ícones, no computador e no telemóvel. */
  keys: (string | IconName)[];
  touch?: IconName;
}

const ICON_KEYS = new Set<string>(['mouseLeft', 'mouseRight']);

const COMMANDS: Command[] = [
  { name: 'Mover', text: 'Clica no chão, ou mantém premido.', keys: ['mouseRight'], touch: 'move' },
  { name: 'Atacar', text: 'Lança estilhaços para o cursor.', keys: ['mouseLeft'], touch: 'attack' },
  { name: 'Esquivar', text: 'No último instante, abranda o mundo.', keys: ['Espaço'], touch: 'dodge' },
  { name: 'Rewind', text: 'Volta ao holograma e rebenta à chegada.', keys: ['E'], touch: 'rewind' },
  { name: 'Time Shift', text: 'Atravessa o espaço, e os vãos, até ao cursor.', keys: ['Q'], touch: 'shift', skill: 'shift' },
  { name: 'Stasis', text: 'Para o tempo onde apontares.', keys: ['W'], touch: 'stasis', skill: 'stasis' },
  { name: 'Time Collapse', text: 'Puxa tudo para um ponto, e rebenta.', keys: ['R'], touch: 'collapse', skill: 'collapse' },
  { name: 'Pausa', text: 'O tempo para, literalmente.', keys: ['Esc'] },
  { name: 'Som', text: 'Liga e desliga em qualquer altura.', keys: ['M'] },
];
const TOUCH_TEXT: Record<string, string> = {
  Mover: 'Pousa o polegar à esquerda e arrasta.',
  Atacar: 'Mantém premido, ou arrasta para mirar.',
  Esquivar: 'No último instante, abranda o mundo.',
  'Time Shift': 'Salta para onde apontas o manípulo, mesmo sobre vãos.',
  Stasis: 'Para o tempo onde houver mais inimigos.',
  'Time Collapse': 'Puxa os inimigos mais juntos, e rebenta.',
};

/** Como se usa uma habilidade acabada de recordar. */
export function skillHint(id: SkillId, touch: boolean): string {
  const { name, text, keys } = COMMANDS.find((command) => command.skill === id)!;
  return touch ? `Tens um botão novo. ${TOUCH_TEXT[name]}` : `Tecla ${keys[0]}. ${text}`;
}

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
}

export interface TitleInfo {
  start(): void;
  saved: { place: string; chapter: string; resume(): void } | null;
  record: number | null;
}

/** Tudo o que cobre o jogo: título, pausa, comandos, definições e fim. Só há uma página de cada vez. */
export class Screens {
  readonly root = el('div', 'screens');
  onSound: (name: 'select' | 'click') => void = () => {};
  /** Habilidades que Lucius já recordou: só essas aparecem nos comandos e nas dicas. */
  known: ReadonlySet<SkillId> = new Set();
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

  /** Volta uma página atrás. Devolve `false` se já está na primeira. */
  back(): boolean {
    if (!this.#current?.back) return false;
    this.onSound('click');
    this.#current.back();
    return true;
  }

  title(info: TitleInfo, selected = 0): void {
    const { start, saved, record } = info;
    const again = (index: number) => () => this.title(info, index);
    const play = saved ? [option('Continuar', saved.resume), option('Nova história', () => this.#beginAgain(start, again(1)))] : [option('Começar', start)];
    const epigraph = saved ? `${saved.chapter} · ${saved.place}` : record ? `Melhor tempo: ${clock(record)}` : 'Ontem havia aqui uma cidade. Hoje só eu me lembro dela.';
    this.#show({
      kind: 'title',
      label: 'Lucius — Echoes of Time',
      stops: [
        ...play,
        option('Comandos', () => this.#commands(again(play.length))),
        option('Definições', () => this.#options(again(play.length + 1))),
      ],
      wheel: { pitch: 62, at: 0.66, selected },
      around: [
        el('header', 'brand', logo(), el('p', 'subtitle', 'Echoes of Time')),
        el('p', 'epigraph', epigraph),
      ],
      hints: [[['↑', '↓'], 'Escolher'], [['Enter'], 'Confirmar']],
    });
  }

  pause(info: PauseInfo, actions: { resume(): void; restart(): void; leave(): void }, selected = 0): void {
    const again = (index: number) => () => this.pause(info, actions, index);
    this.#show({
      kind: 'pause',
      label: 'Pausa',
      stops: [
        option('Continuar', actions.resume),
        option('Comandos', () => this.#commands(again(1))),
        option('Definições', () => this.#options(again(2))),
        option(info.remembered ? 'Voltar à memória' : 'Recomeçar', actions.restart),
        option('Sair para o título', actions.leave),
      ],
      wheel: { pitch: 58, at: 0.54, selected },
      around: [
        heading('Pausa'),
        el(
          'aside',
          'journal',
          el('p', 'chapter', info.chapter),
          el('h2', '', info.zone),
          rule(),
          el('p', 'figures', el('span', '', `${info.fallen} de ${info.total} inimigos derrotados`), el('span', '', clock(info.time))),
          el('p', 'tip', this.#nextTip()),
        ),
      ],
      hints: [[['↑', '↓'], 'Escolher'], [['Enter'], 'Confirmar'], [['Esc'], 'Continuar']],
    });
  }

  defeat(actions: { restart(): void; leave(): void }): void {
    this.#end('defeat', 'O tempo recua', 'Ninguém se vai lembrar desta tentativa, exceto tu.', [el('p', 'tip', this.#nextTip())], [
      option('Tentar de novo', actions.restart),
      option('Sair para o título', actions.leave),
    ]);
  }

  victory(chapter: string, stats: RunStats, record: boolean, actions: { restart(): void; leave(): void }): void {
    const accuracy = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    const figure = (name: string, value: string, note = '') => el('div', '', el('dt', '', name), el('dd', '', value), note && el('small', '', note));
    const results = el(
      'dl',
      'results',
      figure('Tempo', clock(stats.time), record ? 'Novo recorde' : ''),
      figure('Dano sofrido', String(stats.damageTaken)),
      figure('Golpes evitados', String(stats.evaded)),
      figure('Pontaria', `${accuracy}%`),
    );
    this.#end('victory', 'O dia acabou', `Fim do ${chapter.replace(' · ', ', ')}. Ainda faltam os outros dias.`, [results], [
      option('Jogar outra vez', actions.restart),
      option('Sair para o título', actions.leave),
    ]);
  }

  #end(kind: string, title: string, line: string, extra: Node[], stops: Stop[]): void {
    const list = el('div', 'choices', ...stops.map(({ node }) => node));
    this.#show({
      kind: `end ${kind}`,
      label: title,
      // Sem mostrador ao lado: aqui o mostrador é a moldura.
      stops: [],
      wheel: { pitch: 0, at: 0.5 },
      around: [el('section', 'finale', el('div', 'medal', crown(), el('h1', '', title)), el('p', 'line', line), ...extra, list)],
      hints: [[['←', '→'], 'Escolher'], [['Enter'], 'Confirmar']],
    });
    stops.forEach(({ focus }) => focus!.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && document.activeElement !== focus && focus!.focus()));
    stops.forEach(({ focus }) => focus!.addEventListener('focus', () => this.onSound('select')));
    if (!this.#touch) (stops[0]!.focus as HTMLElement).focus({ preventScroll: true });
  }

  /** Começar de novo apaga o caminho feito, por isso pergunta-se. */
  #beginAgain(start: () => void, back: () => void): void {
    this.#show({
      kind: 'options',
      label: 'Nova história',
      stops: [option('Voltar', back), option('Esquecer tudo', start)],
      wheel: { pitch: 58, at: 0.55 },
      around: [heading('Nova história'), el('p', 'help', 'Recomeças na Rua dos Relojoeiros, e o caminho que já fizeste perde-se.')],
      hints: [[['Esc'], 'Voltar']],
      back,
    });
  }

  #commands(back: () => void): void {
    const touch = this.#touch;
    const rows = COMMANDS.filter((command) => (!touch || command.touch) && (!command.skill || this.known.has(command.skill))).map(({ name, text, keys, touch: glyph }) => {
      const marks = touch ? [icon(glyph!)] : keys.map((key) => (ICON_KEYS.has(key) ? icon(key as IconName) : el('kbd', '', key)));
      return { node: el('div', 'command', el('span', 'keys', ...marks), el('span', 'name', name), el('span', 'text', (touch && TOUCH_TEXT[name]) || text)) };
    });
    this.#show({
      kind: 'commands',
      label: 'Comandos',
      stops: [...rows, option('Voltar', back)],
      wheel: { pitch: rows.length > 7 ? 52 : 62, at: 0.55 },
      around: [heading('Comandos'), el('p', 'help turn-hint', icon('turn'), 'Deitado vês mais do campo de batalha.')],
      hints: [[['Esc'], 'Voltar']],
      back,
    });
  }

  #options(back: () => void): void {
    const rows = settingRows(this.#settings, this.#touch);
    const help = el('p', 'help');
    const explain = (index: number) => (help.textContent = rows[index]?.help ?? '');
    this.#show({
      kind: 'options',
      label: 'Definições',
      stops: [...rows, option('Voltar', back)],
      wheel: { pitch: 58, at: 0.55 },
      around: [heading('Definições'), help],
      hints: [[['↑', '↓'], 'Escolher'], [['←', '→'], 'Alterar'], [['Esc'], 'Voltar']],
      back,
      onSelect: explain,
      sideways: (direction) => {
        rows[this.#wheel.selected]?.step(direction);
        this.onSound('select');
      },
    });
    explain(0);
  }

  get #touch(): boolean {
    return this.root.closest('.touch') !== null;
  }

  #nextTip(): string {
    // As das habilidades mais recentes primeiro: são as que ainda ninguém sabe usar.
    const tips = [...[...this.known].reverse().map((id) => SKILL_TIPS[id]), ...TIPS];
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

export function clock(time: number): string {
  const seconds = Math.floor(time);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
