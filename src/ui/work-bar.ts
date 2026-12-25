import type { Vec2 } from '../core/math.ts';
import { clamp } from '../core/math.ts';
import { levelOf, SOURCES, type Trade, TRADES } from '../world/harvest.ts';
import type { World } from '../world/world.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';

/** Quanto fica na folga do ecrã, e a que distância dos pés de Lucius. */
const MARGIN = 128;
const BELOW = 34;

/** A barra do trabalho: o que é, com que ferramenta, e um traço por cada golpe. Fica aos pés de Lucius, onde já se está a olhar. */
export class WorkBar {
  readonly root = el('div', 'work-bar');
  readonly #tool = el('div', 'tool');
  readonly #name = el('b');
  readonly #doing = el('small');
  readonly #track = el('i');
  /** Quantas vezes já fez este trabalho. */
  practice: (trade: Trade) => number = () => 0;
  #shown = '';

  constructor() {
    this.root.append(this.#tool, el('div', 'text', this.#name, this.#doing), el('div', 'track', this.#track));
  }

  update({ work, player }: World, project: (at: Vec2, height: number) => { x: number; y: number }): void {
    this.root.classList.toggle('on', work !== null);
    if (!work) return;
    const { name, trade, swings } = SOURCES[work.source];
    const level = levelOf(this.practice(trade));
    const now = `${name}${level}`;
    if (now !== this.#shown) {
      this.#shown = now;
      this.#tool.replaceChildren(icon(trade));
      this.#name.textContent = name;
      this.#doing.textContent = level ? `${TRADES[trade].doing} ${level}` : TRADES[trade].doing;
      this.root.style.setProperty('--swings', String(swings));
    }
    this.#track.style.scale = `${work.progress.toFixed(3)} 1`;
    const { x, y } = project(player.pos, 0);
    this.root.style.transform = `translate(${clamp(x, MARGIN, innerWidth - MARGIN).toFixed(1)}px, ${(y + BELOW).toFixed(1)}px)`;
  }
}
