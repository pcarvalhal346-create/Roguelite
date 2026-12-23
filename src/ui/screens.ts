import type { RunStats } from '../world/world.ts';
import { el } from './dom.ts';

const CONTROLS: [string, string][] = [
  ['Botão direito', 'mover (clica ou mantém)'],
  ['Botão esquerdo', 'atacar'],
  ['Espaço', 'esquivar para o cursor; gasta mana'],
  ['Esc', 'pausa'],
  ['M', 'ligar e desligar o som'],
];

const TIPS = [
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
    const extra: Node[] = [controlsList()];
    if (matchMedia('(any-pointer: fine)').matches === false) {
      extra.push(el('p', 'notice', 'Este protótipo joga-se com rato e teclado. Abre-o num computador.'));
    }
    this.#show({
      kind: 'title',
      title: 'Lucius',
      lines: ['Echoes of Time', 'Ontem havia aqui uma cidade. Hoje só eu me lembro dela.'],
      extra,
      actions: [{ label: 'Começar', run: start }],
    });
  }

  pause(resume: () => void, restart: () => void): void {
    this.#show({
      kind: 'pause',
      title: 'Pausa',
      extra: [controlsList(), this.#nextTip()],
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
      el('h1', '', title),
      ...lines.map((line) => el('p', '', line)),
      el('div', 'actions', ...buttons),
      ...extra,
    );
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    this.root.replaceChildren(panel);
    buttons[0]?.focus({ preventScroll: true });
  }
}

const controlsList = (): HTMLElement => pairs('controls', CONTROLS);

function pairs(className: string, rows: [string, string][]): HTMLElement {
  return el('dl', className, ...rows.map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));
}
