import type { Whisper } from '../config/index.ts';
import lines from '../data/cold.json' with { type: 'json' };

export const COLD_VOICE = 'A Cold Voice';

type Said = string | Whisper;
const LINES = lines as unknown as { taken: Record<string, Said[]>; let: Record<string, Said[]>; gone: Said[]; back: Said[]; fed: Said[] };

/** O que se ouve de mão dada. Cada frase só se diz uma vez por partida: repetida, perdia o frio. */
export class ColdVoice {
  readonly #next = new Map<Said[], number>();

  /** `done`: quantos capítulos já acabaram. */
  taken(done: number): Whisper | null {
    return this.#say(LINES.taken[done]);
  }

  /** `chosen`: foi Lucius que largou, ou foi o tempo que acabou. */
  let(done: number, chosen: boolean): Whisper | null {
    return this.#say(chosen || done > 7 ? LINES.let[done] : LINES.gone);
  }

  back(): Whisper | null {
    return this.#say(LINES.back);
  }

  fed(): Whisper | null {
    return this.#say(LINES.fed);
  }

  #say(list: Said[] | undefined): Whisper | null {
    if (!list) return null;
    const at = this.#next.get(list) ?? 0;
    this.#next.set(list, at + 1);
    const said = list[at];
    return typeof said === 'string' ? { who: COLD_VOICE, text: said } : (said ?? null);
  }
}

/** Tudo o que se pode ouvir, para os testes. */
export const COLD_LINES: Whisper[] = [...Object.values(LINES.taken), ...Object.values(LINES.let), LINES.gone, LINES.back, LINES.fed].flat().map((said) => (typeof said === 'string' ? { who: COLD_VOICE, text: said } : said));
