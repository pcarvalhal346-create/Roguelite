import view from '../data/view.json' with { type: 'json' };

export type QualityLevel = keyof typeof view.quality;
export type QualityChoice = QualityLevel | 'auto';

export const QUALITY_LEVELS = Object.keys(view.quality) as QualityLevel[];

/** Quantos segundos lentos seguidos convencem de que o aparelho não aguenta. */
const PATIENCE = 2.5;
/** Mais lento do que isto, em segundos por imagem, já se sente a arrastar. */
const SLOW_FRAME = 1 / 44;
/** Os primeiros instantes são sempre lentos: o browser ainda está a preparar os shaders. */
const WARM_UP = 3;

/**
 * Baixa a qualidade quando o aparelho não acompanha. Só desce: subir outra vez daria
 * saltos de nitidez a meio do jogo.
 */
export class AdaptiveQuality {
  level: QualityLevel;
  #choice: QualityChoice = 'auto';
  readonly #start: QualityLevel;
  #warm = 0;
  #slow = 0;

  constructor(start: QualityLevel) {
    this.level = this.#start = start;
  }

  get choice(): QualityChoice {
    return this.#choice;
  }

  set choice(choice: QualityChoice) {
    this.#choice = choice;
    this.level = choice === 'auto' ? this.#start : choice;
    this.#warm = this.#slow = 0;
  }

  /** Devolve `true` se o nível mudou. */
  measure(frame: number): boolean {
    // Um intervalo enorme é a página a voltar de segundo plano, não lentidão.
    if (this.#choice !== 'auto' || frame > 0.25) return false;
    this.#warm += frame;
    if (this.#warm < WARM_UP) return false;
    this.#slow = Math.max(0, this.#slow + (frame > SLOW_FRAME ? frame : -frame * 1.5));
    const next = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(this.level) + 1];
    if (this.#slow < PATIENCE || !next) return false;
    this.level = next;
    this.#warm = this.#slow = 0;
    return true;
  }
}
