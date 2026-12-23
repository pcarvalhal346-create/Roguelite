import { clamp } from '../core/math.ts';
import { el } from './dom.ts';
import { wheelFace, wheelHand } from './engraving.ts';

export interface Stop {
  node: HTMLElement;
  /** Falta nas linhas que só se leem, como a lista de comandos. */
  focus?: HTMLElement;
}

export interface WheelOptions {
  /** Distância entre opções, em píxeis, se houver espaço. */
  pitch: number;
  /** Altura do centro do mostrador, de 0 a 1. */
  at: number;
  selected?: number;
}

/** Ecrã baixo (telemóvel deitado) e ecrã estreito (telemóvel em pé). */
const SHORT = 480;
const NARROW = 600;
/** Distância do aro ao texto. */
const GAP = { wide: 34, tight: 22 };

/**
 * O menu do jogo: um mostrador meio fora do ecrã, com as opções à volta do aro e o ponteiro
 * na que está escolhida. Rato, teclado e dedos escolhem todos a mesma coisa.
 */
export class Wheel {
  readonly root: HTMLElement;
  onSelect: (index: number) => void = () => {};
  readonly #face = wheelFace();
  readonly #hand = wheelHand();
  readonly #list = el('div', 'stops');
  readonly #host: HTMLElement;
  #stops: Stop[] = [];
  #options: WheelOptions = { pitch: 56, at: 0.5 };
  #angles: number[] = [];
  #index = 0;

  constructor(host: HTMLElement) {
    this.#host = host;
    this.root = el('div', 'wheel', this.#face, this.#hand, this.#list);
    new ResizeObserver(() => this.layout()).observe(host);
  }

  get selected(): number {
    return this.#index;
  }

  show(stops: Stop[], options: WheelOptions): void {
    this.#stops = stops;
    this.#options = options;
    this.#list.replaceChildren(...stops.map(({ node }) => node));
    stops.forEach(({ node, focus }, i) => {
      node.classList.add('stop');
      node.style.setProperty('--order', String(i));
      if (!focus) return;
      focus.addEventListener('focus', () => this.#mark(i));
      node.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && this.#index !== i && this.select(i));
      node.addEventListener('pointerdown', () => this.#mark(i));
    });
    this.layout();
    this.select(options.selected ?? stops.findIndex(({ focus }) => focus), true);
  }

  select(index: number, quiet = false): void {
    if (quiet) this.#index = -1;
    // Dentro de outra página, o navegador recusa o foco enquanto ninguém lhe tocar.
    if (document.hasFocus()) this.#stops[index]?.focus?.focus({ preventScroll: true });
    this.#mark(index, quiet);
  }

  /** Setas, início, fim, e Enter quando o foco se perdeu com um clique no fundo. Devolve `true` se a tecla era para aqui. */
  key(code: string): boolean {
    const step = { ArrowUp: -1, ArrowDown: 1, KeyW: -1, KeyS: 1 }[code];
    const usable = this.#stops.flatMap(({ focus }, i) => (focus ? [i] : []));
    if (code === 'Home') this.select(usable[0]!);
    else if (code === 'End') this.select(usable.at(-1)!);
    else if (code === 'Enter' && document.activeElement === document.body) this.#stops[this.#index]?.focus?.click();
    else if (step) this.select(usable[(usable.indexOf(this.#index) + step + usable.length) % usable.length]!);
    else return false;
    return true;
  }

  layout(): void {
    const { clientWidth: width, clientHeight: height } = this.#host;
    if (!width || !this.#stops.length) return;
    const style = getComputedStyle(this.#host);
    const [top, right, bottom, left] = [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(parseFloat) as [number, number, number, number];
    const [short, narrow] = [height < SHORT, width < NARROW];
    const radius = narrow ? clamp(height * 0.5, 200, 440) : clamp(height * 0.48, 190, 430);
    // Num ecrã estreito só espreita o aro; o espaço é para o texto.
    const x = left + (narrow ? 14 - radius : short ? radius * -0.52 : radius * -0.3);
    const gap = narrow || short ? GAP.tight : GAP.wide;

    const count = this.#stops.length;
    const pitch = Math.min(this.#options.pitch, (height - top - bottom) / count);
    const half = ((count - 1) * pitch) / 2;
    const room = half + pitch / 2;
    const y = clamp(height * this.#options.at, top + room, height - bottom - room);

    this.root.style.setProperty('--radius', `${radius}px`);
    // Os títulos alinham-se com a coluna do texto.
    this.#host.style.setProperty('--column', `${Math.max(left, x + radius + gap - (narrow ? 6 : 0))}px`);
    this.root.style.translate = `${x}px ${y}px`;
    this.#angles = this.#stops.map(({ node }, i) => {
      const dy = i * pitch - half;
      const dx = Math.sqrt(Math.max(0, radius ** 2 - dy ** 2));
      // Com muitas opções a curva recua bastante, mas o texto nunca sai do ecrã.
      const start = Math.max(dx + gap, left + 4 - x);
      node.style.translate = `${start}px ${dy}px`;
      node.style.setProperty('--room', `${width - right - x - start}px`);
      // Quanto a linha recuou com a curva do aro: serve para acertar o que está à direita.
      node.style.setProperty('--recess', `${radius + gap - start}px`);
      node.style.height = `${pitch}px`;
      node.style.setProperty('--half', `${pitch / 2}px`);
      return Math.asin(clamp(dy / radius, -1, 1));
    });
    this.#point();
  }

  #mark(index: number, quiet = false): void {
    if (index === this.#index || !this.#stops[index]) return;
    this.#index = index;
    this.#stops.forEach(({ node }, i) => node.classList.toggle('selected', i === index));
    this.#point();
    if (!quiet) this.onSelect(index);
  }

  #point(): void {
    const angle = this.#angles[this.#index] ?? 0;
    this.#hand.style.rotate = `${angle}rad`;
    // O mostrador roda ao contrário, mais devagar, como se engrenasse no ponteiro.
    this.#face.style.rotate = `${-angle * 0.35}rad`;
  }
}
