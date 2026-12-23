const SEMITONES: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** Frequência de uma nota escrita à maneira inglesa: `D4`, `Bb3`. */
export function hz(note: string): number {
  const [, letter, flat, octave] = /^([A-G])(b?)(\d)$/.exec(note) ?? [];
  if (!letter) throw new Error(`nota desconhecida: "${note}"`);
  return 440 * 2 ** ((SEMITONES[letter]! - (flat ? 1 : 0)) / 12 + Number(octave) - 4);
}
