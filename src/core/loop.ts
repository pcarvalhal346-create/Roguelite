export const STEP = 1 / 60;

/** Um separador em segundo plano não deve voltar com segundos de simulação acumulada. */
const MAX_FRAME = 0.1;

export interface LoopHandlers {
  /** Avança a simulação um passo fixo. */
  update(dt: number): void;
  /** Desenha. `alpha` é a fração entre o passo anterior e o atual. */
  render(alpha: number, frameDt: number): void;
}

/** Loop de passo fixo com interpolação: a lógica corre a 60 Hz em qualquer monitor. */
export class FixedLoop {
  #handlers: LoopHandlers;
  #accumulator = 0;
  #last = 0;
  /** A que passo anda o jogo: abaixo de 1, tudo abranda. */
  pace = 1;

  constructor(handlers: LoopHandlers) {
    this.#handlers = handlers;
  }

  start(): void {
    this.#last = performance.now();
    const frame = (now: number) => {
      this.advance((now - this.#last) / 1000);
      this.#last = now;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  advance(elapsed: number): void {
    const dt = Math.min(Math.max(elapsed, 0), MAX_FRAME);
    this.#accumulator += dt * this.pace;
    while (this.#accumulator >= STEP) {
      this.#handlers.update(STEP);
      this.#accumulator -= STEP;
    }
    this.#handlers.render(this.#accumulator / STEP, dt);
  }
}
