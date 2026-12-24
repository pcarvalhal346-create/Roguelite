import type { SkillId } from '../config/index.ts';
import { STEP } from '../core/loop.ts';
import type { Hero } from '../hero/hero.ts';
import { Rehearsal } from '../rehearsal.ts';
import { el } from '../ui/dom.ts';
import { WorldLabels } from '../ui/world-labels.ts';
import { GameView } from './game-view.ts';

/** O que ensaiar, e em que janela redonda do ecrã: centro e diâmetro, em píxeis. */
export interface Showing {
  id: SkillId;
  form: string | null;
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

/** Um palco pequeno, com o mesmo desenho do jogo, onde Lucius ensaia uma habilidade sem parar. */
export class RehearsalView {
  readonly root: HTMLElement;
  readonly labels: WorldLabels;
  readonly view: GameView;
  #hero: Hero;
  #showing: Showing;
  #rehearsal: Rehearsal;
  #left = 0;
  #scale = 1;

  constructor(game: GameView, hero: Hero, showing: Showing) {
    this.#hero = hero;
    this.#showing = showing;
    this.#rehearsal = new Rehearsal(hero, showing.id, showing.form);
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

  /** Muda de habilidade, ou só de sítio no ecrã. */
  show(hero: Hero, showing: Showing): void {
    const { id, form } = this.#showing;
    const other = hero !== this.#hero || showing.id !== id || showing.form !== form || this.root.hidden;
    this.#hero = hero;
    this.#showing = showing;
    this.#place();
    if (!other) return;
    if (this.root.hidden) {
      this.root.hidden = false;
      this.view.wake();
    }
    this.#rehearsal = new Rehearsal(hero, showing.id, showing.form);
    this.#begin();
  }

  hide(): void {
    this.root.hidden = true;
  }

  get on(): boolean {
    return !this.root.hidden;
  }

  #place(): void {
    const { x, y, size } = this.#showing;
    for (const [name, value] of Object.entries({ '--x': x, '--y': y, '--r': size / 2 })) this.root.style.setProperty(name, `${value}px`);
    this.#scale = Math.min(1, Math.max(0.5, size / FULL));
    this.root.style.setProperty('--scale', String(this.#scale));
    this.view.camera.booth = { x, y, size, at: CENTRE, metres: METRES };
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
      this.#rehearsal = new Rehearsal(this.#hero, this.#showing.id, this.#showing.form);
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
