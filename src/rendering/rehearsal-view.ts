import type { SkillId } from '../config/index.ts';
import { STEP } from '../core/loop.ts';
import type { Hero } from '../hero/hero.ts';
import { bestiary } from '../config/index.ts';
import { Exhibit, Rehearsal } from '../rehearsal.ts';
import { el } from '../ui/dom.ts';
import { WorldLabels } from '../ui/world-labels.ts';
import { GameView } from './game-view.ts';

/** O que mostrar — uma habilidade a ser usada, ou alguém que ele já conheceu — e em que janela redonda do ecrã: centro e diâmetro, em píxeis. */
export interface Showing {
  id?: SkillId;
  form?: string | null;
  foe?: string;
  x: number;
  y: number;
  size: number;
}

/** Metros à vista, de um lado ao outro da janela. */
const METRES = 11.4;
/** Mais escuro do que o jogo: aqui quem ilumina são as habilidades. */
const DIM = 0.62;
/** O diâmetro em que os números têm o tamanho que têm no jogo, em píxeis. */
const FULL = 400;
const CENTRE = { x: 0, z: 0 };
/** Quem está em exposição enche a janela: metros à vista por metro de altura, e quanto se sobe a mira para o ter ao meio. */
const CLOSE = { least: 3.6, span: 1.62, lift: 0.3 };

/** Um palco pequeno, com o mesmo desenho do jogo, onde Lucius ensaia uma habilidade sem parar. */
export class RehearsalView {
  readonly root: HTMLElement;
  readonly labels: WorldLabels;
  readonly view: GameView;
  #hero: Hero;
  #showing: Showing;
  #rehearsal: Rehearsal | Exhibit;
  #left = 0;
  #scale = 1;

  constructor(game: GameView, hero: Hero, showing: Showing) {
    this.#hero = hero;
    this.#showing = showing;
    this.#rehearsal = this.#staged();
    this.view = new GameView(game, this.#rehearsal.world, DIM);
    this.labels = new WorldLabels({
      worldToScreen: (pos, height) => {
        // Numa janela pequena os números encolhem com ela: a folha deles está à escala.
        const { x, y } = this.view.camera.worldToScreen(pos, height);
        return { x: x / this.#scale, y: y / this.#scale };
      },
      positionOf: (enemy) => this.view.positionOf(enemy),
    });
    this.root = el('div', 'rehearsal', this.labels.root, el('i', 'health'));
    this.root.setAttribute('aria-hidden', 'true');
    this.view.wake();
    this.#begin();
  }

  #staged(): Rehearsal | Exhibit {
    const { id, form, foe } = this.#showing;
    return foe !== undefined ? new Exhibit(this.#hero, foe) : new Rehearsal(this.#hero, id!, form ?? null);
  }

  /** Muda de habilidade, ou só de sítio no ecrã. */
  show(hero: Hero, showing: Showing): void {
    const { id, form, foe } = this.#showing;
    const other = hero !== this.#hero || showing.id !== id || showing.form !== form || showing.foe !== foe || this.root.hidden;
    this.#hero = hero;
    this.#showing = showing;
    this.#place();
    if (!other) return;
    if (this.root.hidden) {
      this.root.hidden = false;
      this.view.wake();
    }
    this.#rehearsal = this.#staged();
    this.#begin();
  }

  hide(): void {
    this.root.hidden = true;
  }

  get on(): boolean {
    return !this.root.hidden;
  }

  #place(): void {
    const { x, y, size, foe } = this.#showing;
    for (const [name, value] of Object.entries({ '--x': x, '--y': y, '--r': size / 2 })) this.root.style.setProperty(name, `${value}px`);
    this.#scale = Math.min(1, Math.max(0.5, size / FULL));
    this.root.style.setProperty('--scale', String(this.#scale));
    this.root.classList.toggle('exhibit', foe !== undefined);
    if (foe === undefined) this.view.camera.booth = { x, y, size, at: CENTRE, metres: METRES };
    else {
      const { height } = bestiary[foe]!;
      this.view.camera.booth = { x, y, size, at: { x: -height * CLOSE.lift, z: -height * CLOSE.lift }, metres: Math.max(CLOSE.least, height * CLOSE.span) };
    }
  }

  #begin(): void {
    this.#left = 0;
    this.view.dress(this.#hero.worn);
    this.view.attach(this.#rehearsal.world);
    this.labels.attach(this.#rehearsal.world);
    this.#place();
  }

  render(frameDt: number): void {
    if (this.#rehearsal.done) {
      this.#rehearsal = this.#staged();
      this.#begin();
    }
    // Um soluço da máquina não pode saltar por cima do que se veio ver.
    const dt = Math.min(frameDt, 0.1);
    this.#left += dt;
    for (; this.#left >= STEP; this.#left -= STEP) this.#rehearsal.step();
    const { world, light } = this.#rehearsal;
    this.view.render(this.#left / STEP, dt, dt, null);
    this.labels.update(world, dt);
    this.root.style.setProperty('--light', light.toFixed(2));
    this.root.style.setProperty('--health', (world.player.health / world.player.config.maxHealth).toFixed(3));
  }
}
