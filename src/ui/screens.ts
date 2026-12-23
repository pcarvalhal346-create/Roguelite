import type { RunStats } from '../world/world.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';

type Row = [string | Node, string];

const MOUSE_CONTROLS: Row[] = [
  ['Botão direito', 'mover (clica ou mantém)'],
  ['Botão esquerdo', 'atacar'],
  ['Espaço', 'esquivar para o cursor; gasta mana'],
  ['E', 'Rewind: voltar três segundos atrás; gasta mana'],
  ['Esc', 'pausa'],
  ['M', 'ligar e desligar o som'],
];

const touchControls = (): Row[] => [
  [icon('move'), 'andar: pousa o polegar à esquerda e arrasta'],
  [icon('attack'), 'atacar: mantém premido, ou arrasta para mirar'],
  [icon('dodge'), 'esquivar para onde andas; gasta mana'],
  [icon('rewind'), 'Rewind: voltar três segundos atrás; gasta mana'],
];

const TIPS = [
  'Esquivar no último instante abranda o mundo.',
  'O Rewind devolve-te o lugar e a vida de há três segundos. A mana não volta.',
  'Quando o contorno do ataque fica claro, a direção já não muda. É a altura de sair.',
  'Se um guarda investir contra um pilar, fica atordoado.',
  'Disparar abranda-te. Alterna entre atacar e andar.',
  'Acertar recupera mana. Esquivar gasta-a.',
  'Fora de combate, a vida volta sozinha.',
];

interface ScreenOptions {
  kind: string;
  title: string;
  lines?: string[];
  extra?: Node[];
  actions: { label: string; run: () => void }[];
}

/** O que o botão do som precisa de saber. */
interface SoundSwitch {
  readonly muted: boolean;
  onMuted: () => void;
  toggle(): void;
}

/** Ecrãs que param o jogo: título, pausa e fim. Só existe um de cada vez. */
export class Screens {
  readonly root = el('div', 'screens');
  readonly #sound = el('button', 'sound');
  #tip = 0;

  get open(): boolean {
    return this.root.childElementCount > 0;
  }

  /** O botão é um só, e passa de ecrã em ecrã. */
  offerSound(sound: SoundSwitch): void {
    const label = () => (this.#sound.textContent = sound.muted ? 'Som desligado' : 'Som ligado');
    this.#sound.type = 'button';
    this.#sound.addEventListener('click', () => sound.toggle());
    sound.onMuted = label;
    label();
  }

  close(): void {
    this.root.replaceChildren();
  }

  title(start: () => void): void {
    this.#show({
      kind: 'title',
      title: 'Lucius',
      lines: ['Echoes of Time', 'Ontem havia aqui uma cidade. Hoje só eu me lembro dela.'],
      extra: [controlsList(), turnHint()],
      actions: [{ label: 'Começar', run: start }],
    });
  }

  pause(resume: () => void, restart: () => void): void {
    this.#show({
      kind: 'pause',
      title: 'Pausa',
      extra: [controlsList(), turnHint(), this.#nextTip()],
      actions: [{ label: 'Continuar', run: resume }, { label: 'Recomeçar', run: restart }],
    });
  }

  defeat(restart: () => void): void {
    this.#show({
      kind: 'end',
      title: 'O tempo recua',
      lines: ['Ninguém se vai lembrar desta tentativa, exceto tu.'],
      extra: [this.#nextTip()],
      actions: [{ label: 'Tentar de novo', run: restart }],
    });
  }

  victory(stats: RunStats, restart: () => void): void {
    const minutes = Math.floor(stats.time / 60);
    const seconds = Math.floor(stats.time % 60);
    const accuracy = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    this.#show({
      kind: 'end',
      title: 'Atravessas a Fratura',
      lines: ['Do outro lado, a cidade ainda tem nome.'],
      extra: [
        pairs('stats', [
          ['Tempo', `${minutes}:${String(seconds).padStart(2, '0')}`],
          ['Dano sofrido', String(stats.damageTaken)],
          ['Golpes evitados', String(stats.evaded)],
          ['Pontaria', `${accuracy}%`],
        ]),
      ],
      actions: [{ label: 'Jogar outra vez', run: restart }],
    });
  }

  #nextTip(): HTMLElement {
    const tip = el('p', 'tip', TIPS[this.#tip % TIPS.length]!);
    this.#tip++;
    return tip;
  }

  #show({ kind, title, lines = [], extra = [], actions }: ScreenOptions): void {
    const buttons = actions.map(({ label, run }) => {
      const button = el('button', '', label);
      button.type = 'button';
      button.addEventListener('click', run);
      return button;
    });
    buttons.push(this.#sound);
    const panel = el(
      'section',
      `screen ${kind}`,
      // Num ecrã baixo as duas partes ficam lado a lado; num alto, uma por baixo da outra.
      el(
        'div',
        'sheet',
        el('div', '', el('h1', '', title), ...lines.map((line) => el('p', '', line)), el('div', 'actions', ...buttons)),
        el('div', '', ...extra),
      ),
    );
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    this.root.replaceChildren(panel);
    // Com os dedos não há foco para mostrar, e o contorno só confundia.
    if (!panel.closest('.touch')) buttons[0]?.focus({ preventScroll: true });
  }
}

/** Vão as duas listas: o CSS mostra a do aparelho em uso, que pode mudar com o ecrã aberto. */
const controlsList = (): HTMLElement =>
  el('div', '', pairs('controls for-mouse', MOUSE_CONTROLS), pairs('controls for-touch', touchControls()));

/** Só aparece num telemóvel em pé. É um conselho: em pé também se joga. */
const turnHint = (): HTMLElement => el('p', 'turn-hint', icon('turn'), 'Deitado vês mais do campo de batalha.');

function pairs(className: string, rows: Row[]): HTMLElement {
  return el('dl', className, ...rows.map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));
}
