import type { Cutscene } from '../rendering/cutscene.ts';
import { el, replay } from './dom.ts';

/** Quem vinha a carregar em teclas no combate não quer saltar a cena sem a ver. */
const GRACE = 0.7;
const SKIP_KEYS = ['Space', 'Enter', 'NumpadEnter'];

/** O que se põe por cima de uma cutscene: faixas, legendas e saltar. */
export class Cinema {
  readonly root = el('div', 'cinema');
  onSkip: () => void = () => {};
  onLine: (who?: string) => void = () => {};
  readonly #who = el('span', 'who');
  readonly #text = el('span', 'said');
  readonly #line = el('p', 'caption', this.#who, this.#text);
  readonly #skip = el('button', 'skip');
  #scene: Cutscene | null = null;
  #shown: unknown = null;

  constructor() {
    this.#skip.type = 'button';
    this.#skip.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle class="spent" cx="12" cy="12" r="10" pathLength="1"/><path d="M9 7.5 15 12 9 16.5Z"/></svg>';
    this.#skip.append('Saltar', el('kbd', '', 'Esc'));
    this.#skip.addEventListener('click', () => this.onSkip());
    this.#line.setAttribute('aria-live', 'polite');
    this.root.append(el('div', 'bar'), el('div', 'bar'), this.#line, this.#skip);
    this.root.inert = true;
    // Um toque em qualquer outro sítio mostra onde se salta, mas não salta.
    this.root.addEventListener('pointerdown', (e) => !this.#skip.contains(e.target as Node) && replay(this.#skip, 'nudge'));
    window.addEventListener('keydown', (e) => {
      if (!this.#scene || e.repeat || !SKIP_KEYS.includes(e.code)) return;
      e.preventDefault();
      if (this.#scene.time > GRACE) this.onSkip();
    });
  }

  open(scene: Cutscene): void {
    this.#scene = scene;
    this.root.inert = false;
    this.root.classList.add('open');
    this.update();
  }

  close(): void {
    this.#scene = null;
    this.root.inert = true;
    this.root.classList.remove('open');
    this.#say(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  update(): void {
    if (!this.#scene) return;
    const { line, time, script } = this.#scene;
    this.#skip.style.setProperty('--spent', String(time / script.length));
    if (line !== this.#shown) this.#say(line);
  }

  #say(line: Cutscene['line']): void {
    this.#shown = line;
    this.#line.classList.toggle('on', line !== null);
    // A legenda que sai mantém o texto enquanto se apaga.
    if (!line) return;
    this.#who.textContent = line.who ?? '';
    this.#text.textContent = line.text;
    replay(this.#line, 'on');
    this.onLine(line.who);
  }
}
