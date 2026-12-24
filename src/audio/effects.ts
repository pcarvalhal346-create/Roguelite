import type { EffectName, PlayOptions } from './mixer.ts';
import { hz } from './notes.ts';
import type { Mode, Voice } from './voice.ts';

/*
 * Tal como nas cores, há duas famílias: o tempo e Lucius soam a cristal, sinos e relógio;
 * o perigo soa a ferro, madeira e ondas ásperas. Sem olhar, percebe-se de quem é o som.
 */
const CRYSTAL: readonly Mode[] = [[1, 1, 1], [2.32, 0.45, 0.7], [4.25, 0.22, 0.45], [6.63, 0.1, 0.3]];
/** O terceiro modo é uma terceira menor: é o que faz um sino soar triste. */
const BELL: readonly Mode[] = [
  [0.5, 0.45, 1.25], [1, 0.8, 1], [1.2, 0.4, 0.75], [1.5, 0.22, 0.6], [2, 0.6, 0.6], [2.67, 0.2, 0.35], [4.1, 0.12, 0.2],
];
const IRON: readonly Mode[] = [
  [1, 1, 1], [1.47, 0.75, 0.8], [2.09, 0.6, 0.65], [2.56, 0.45, 0.5], [3.39, 0.35, 0.35], [4.87, 0.25, 0.22],
];
const STONE: readonly Mode[] = [[1, 1, 1], [1.72, 0.6, 0.7], [2.63, 0.35, 0.5]];
const GEAR: readonly Mode[] = [[1, 1, 1], [1.53, 0.7, 0.7], [2.31, 0.4, 0.45]];

/** Notas de ré menor, a tonalidade da música: os sinos caem sempre dentro do acorde. */
const [D2, A2, D3, A3, D4, F4, A4] = [hz('D2'), hz('A2'), hz('D3'), hz('A3'), hz('D4'), hz('F4'), hz('A4')];
const [D5, F5, A5, D6, E6] = [hz('D5'), hz('F5'), hz('A5'), hz('D6'), hz('E6')];

/** O tique do relógio partido, a assinatura do jogo. O grave é o "taque". */
export function tick(voice: Voice, at: number, gain: number, low = false): Voice {
  return voice
    .strike({ at, freq: low ? 1650 : 2350, body: GEAR, attack: 0.0008, decay: low ? 0.055 : 0.038, gain: gain * 0.5 })
    .noise({ at, from: low ? 2600 : 4200, q: 0.9, attack: 0.0006, decay: 0.014, gain })
    .tone({ at, from: low ? 330 : 520, to: low ? 210 : 380, decay: 0.04, gain: gain * 0.3 });
}

type Recipe = (voice: Voice, options: PlayOptions) => void;

/** Os que faltam aqui só existem como gravação. */
export const effects: Partial<Record<EffectName, Recipe>> = {
  /** Tique, taque: atacar em cadência soa a um relógio a andar. */
  bolt(v, { take = 0 }) {
    const tock = take % 2 === 1;
    tick(v, 0, 0.55, tock);
    v.strike({ at: 0.06, freq: tock ? A5 : D6, body: CRYSTAL, attack: 0.004, decay: 0.24, gain: 0.3 })
      .tone({ at: 0.055, from: 620, to: 1750, glide: 0.07, attack: 0.02, decay: 0.12, gain: 0.3 })
      .noise({ at: 0.055, from: 6500, to: 1800, attack: 0.012, decay: 0.15, gain: 0.4 });
  },

  hit(v) {
    v.tone({ from: 210, to: 62, glide: 0.09, decay: 0.2, gain: 0.95 })
      .noise({ filter: 'lowpass', from: 1500, to: 300, decay: 0.07, gain: 0.7 })
      .noise({ filter: 'highpass', from: 3200, attack: 0.0006, decay: 0.022, gain: 0.45 })
      .strike({ freq: 640, body: IRON, attack: 0.001, decay: 0.17, gain: 0.3 })
      .strike({ at: 0.012, freq: D6 * 2, body: CRYSTAL, decay: 0.14, gain: 0.07 });
  },

  stone(v) {
    v.noise({ from: 1700, to: 480, q: 0.8, decay: 0.09, gain: 0.8 })
      .strike({ freq: 410, body: STONE, attack: 0.001, decay: 0.075, gain: 0.4 })
      .tone({ from: 150, to: 85, decay: 0.08, gain: 0.4 });
    pebbles(v, 4, 0.05, 0.22, 0.16);
  },

  fizzle(v) {
    v.noise({ from: 5200, to: 2400, q: 1.4, attack: 0.01, decay: 0.12, gain: 0.5 })
      .tone({ from: D6, to: A5, attack: 0.01, decay: 0.1, gain: 0.16 });
  },

  dodge(v) {
    v.noise({ from: 420, to: 2300, glide: 0.13, q: 1.1, attack: 0.045, decay: 0.24, gain: 0.95 })
      .noise({ filter: 'lowpass', from: 500, to: 180, attack: 0.02, decay: 0.18, gain: 0.5 })
      .tone({ from: 330, to: 700, glide: 0.12, attack: 0.05, decay: 0.12, gain: 0.1 });
  },

  /** O mundo afunda (ver `Mixer.sink`), um sino longo fica por cima, e no fim tudo volta a abrir. */
  perfect(v, { duration = 0.5 }) {
    v.noise({ from: 5000, to: 500, q: 1.2, attack: 0.004, decay: 0.2, gain: 0.32 })
      .tone({ from: 190, to: 40, glide: 0.32, attack: 0.004, decay: 0.6, gain: 0.75 })
      .strike({ at: 0.012, freq: D5, body: BELL, attack: 0.003, decay: 2.3, gain: 0.42 })
      .strike({ at: 0.012, freq: A5 * 1.003, body: BELL, attack: 0.003, decay: 1.5, gain: 0.15 })
      .strike({ at: 0.07, freq: D6 * 2, body: CRYSTAL, attack: 0.02, decay: 0.8, gain: 0.05 })
      .noise({ at: duration * 0.45, from: 700, to: 6500, q: 1.3, attack: duration * 0.55, decay: 0.12, gain: 0.26, swell: true })
      .strike({ at: duration * 0.45, freq: D6, body: CRYSTAL, attack: duration * 0.55, decay: 0.06, gain: 0.12, swell: true });
    tick(v, duration * 0.5, 0.4, true);
    tick(v, duration, 0.45);
  },

  /** Tudo ao contrário e a subir: notas que crescem e se cortam, com tiques virados do avesso, até rebentar. */
  rewind(v, { duration = 0.32 }) {
    tick(v, 0, 0.5);
    v.noise({ from: 7500, to: 900, glide: 0.08, q: 1.2, attack: 0.002, decay: 0.14, gain: 0.6 })
      .strike({ freq: D6, body: CRYSTAL, attack: 0.001, decay: 0.3, gain: 0.2 });
    [D4, F4, A4, D5, F5].forEach((note, i) => {
      const [at, cut] = [i * 0.024, duration * (0.45 + i * 0.137)];
      v.strike({ at, freq: note, body: BELL, attack: cut - at, decay: 0.02, gain: 0.24, swell: true });
    });
    v.noise({ from: 260, to: 6200, q: 1.6, attack: duration, decay: 0.03, gain: 0.7, swell: true })
      .tone({ from: 55, to: 420, attack: duration, decay: 0.03, gain: 0.35, swell: true });
    // Cada vez mais juntos: o ponteiro a correr para trás.
    for (const share of [0.12, 0.36, 0.56, 0.72, 0.85]) {
      v.strike({ at: share * duration, freq: 2350, body: GEAR, attack: 0.04, decay: 0.006, gain: 0.3, swell: true })
        .noise({ at: share * duration, from: 4200, attack: 0.035, decay: 0.005, gain: 0.4, swell: true });
    }
  },

  /** A chegada: três segundos inteiros a caírem todos ao mesmo tempo, em ré. */
  rewindBurst(v) {
    v.tone({ from: 190, to: 32, glide: 0.3, attack: 0.001, decay: 0.9, gain: 1 })
      .noise({ filter: 'lowpass', from: 7000, to: 240, glide: 0.45, attack: 0.001, decay: 0.6, gain: 0.85 })
      .noise({ filter: 'highpass', from: 3200, attack: 0.0008, decay: 0.07, gain: 0.45 })
      .strike({ freq: D3, body: BELL, attack: 0.001, decay: 1.8, gain: 0.3 });
    for (const [note, gain] of [[D4, 0.26], [A4, 0.18], [D5, 0.16], [F5, 0.1]] as const) v.strike({ freq: note, body: BELL, attack: 0.001, decay: 1.5, gain });
    v.strike({ at: 0.02, freq: D6, body: CRYSTAL, attack: 0.001, decay: 0.9, gain: 0.18 });
    tick(v, 0.06, 0.6, true);
    pebbles(v, 6, 0.05, 0.5, 0.18);
  },

  denied(v) {
    for (const [at, freq] of [[0, 235], [0.085, 185]] as const) {
      v.tone({ at, wave: 'triangle', from: freq, to: freq * 0.85, decay: 0.07, gain: 0.7 })
        .noise({ at, filter: 'lowpass', from: 900, decay: 0.03, gain: 0.5 });
    }
  },

  alert(v) {
    v.tone({ wave: 'sawtooth', from: 138, to: 147, glide: 0.06, attack: 0.012, hold: 0.07, decay: 0.26, gain: 0.5, lowpass: [2400, 500] })
      .tone({ wave: 'sawtooth', from: 148, to: 156, glide: 0.06, attack: 0.012, hold: 0.07, decay: 0.26, gain: 0.45, lowpass: [2400, 500] })
      .strike({ freq: 470, body: IRON, attack: 0.001, decay: 0.32, gain: 0.22 });
  },

  /** Lâmina a sair: agudo e a subir. O estalido marca o instante em que o golpe já não roda. */
  slashWindup(v, { duration = 0.62, lock = 0.28 }) {
    v.noise({ from: 1500, to: 4600, glide: duration, q: 7, attack: lock, hold: duration - lock - 0.05, decay: 0.07, gain: 1 })
      .strike({ freq: 890, body: IRON, attack: lock, decay: 0.3, gain: 0.05, swell: true })
      .strike({ at: lock, freq: 1980, body: IRON, attack: 0.001, decay: 0.16, gain: 0.16 });
  },

  /** Rosnar grave que acelera, com o pé a bater no chão: sem nada em comum com a espada. */
  lungeWindup(v, { duration = 0.75, lock = 0.49 }) {
    v.tone({ wave: 'sawtooth', from: 62, to: 124, attack: duration * 0.85, decay: duration * 0.15, gain: 0.95, lowpass: [380, 1300], tremble: [13, 30] })
      .tone({ wave: 'sawtooth', from: 65.5, to: 131, attack: duration * 0.85, decay: duration * 0.15, gain: 0.6, lowpass: [380, 1300] });
    for (const at of [0, lock]) {
      v.tone({ at, from: 135, to: 55, decay: 0.15, gain: 0.7 })
        .noise({ at, filter: 'lowpass', from: 1100, to: 250, decay: 0.08, gain: 0.6 });
    }
    v.strike({ at: lock, freq: 300, body: IRON, attack: 0.001, decay: 0.24, gain: 0.2 });
  },

  /** Um dente de serra muito lento é uma série de estalidos: madeira a ranger, cada vez mais depressa. */
  bowDraw(v, { duration = 0.8, lock = 0.5 }) {
    v.tone({ wave: 'sawtooth', from: 15, to: 52, glide: lock, attack: 0.04, hold: lock - 0.08, decay: 0.08, gain: 0.9, lowpass: [1400, 2600] })
      .noise({ from: 700, to: 1500, glide: lock, q: 9, attack: lock * 0.8, decay: lock * 0.3, gain: 0.45 })
      .tone({ wave: 'triangle', from: 165, to: 330, glide: lock, attack: lock, hold: duration - lock - 0.05, decay: 0.06, gain: 0.3, tremble: [9, 17] })
      .strike({ at: lock, freq: 1240, body: STONE, attack: 0.001, decay: 0.05, gain: 0.3 });
  },

  slash(v) {
    v.noise({ from: 3600, to: 520, glide: 0.2, q: 1.2, attack: 0.018, decay: 0.24, gain: 1 })
      .tone({ from: 170, to: 65, attack: 0.01, decay: 0.2, gain: 0.45 })
      .strike({ at: 0.015, freq: 1310, body: IRON, attack: 0.002, decay: 0.34, gain: 0.1 });
  },

  lunge(v, { duration = 0.45 }) {
    v.noise({ filter: 'lowpass', from: 420, to: 1700, glide: duration * 0.7, attack: 0.03, hold: duration * 0.45, decay: duration * 0.7, gain: 0.8 })
      .tone({ wave: 'sawtooth', from: 118, to: 70, attack: 0.012, hold: 0.08, decay: duration, gain: 0.5, lowpass: [1700, 350] });
    for (const at of [0, 0.13, 0.25]) {
      v.tone({ at, from: 125, to: 52, decay: 0.12, gain: 0.6 })
        .noise({ at, from: 900, to: 300, decay: 0.05, gain: 0.35 });
    }
  },

  shot(v) {
    v.tone({ wave: 'triangle', from: 262, to: 196, glide: 0.06, attack: 0.001, decay: 0.24, gain: 0.7, tremble: [46, 30] })
      .tone({ wave: 'sawtooth', from: 392, to: 294, glide: 0.05, attack: 0.001, decay: 0.12, gain: 0.35, lowpass: [3200, 600] })
      .strike({ freq: 980, body: STONE, attack: 0.0008, decay: 0.045, gain: 0.45 })
      .noise({ at: 0.02, from: 5200, to: 1900, q: 1.4, attack: 0.02, decay: 0.26, gain: 0.55 });
  },

  /** Contra o pilar: pancada, armadura a chocalhar e a cabeça a andar à roda. */
  crash(v) {
    v.tone({ from: 165, to: 36, glide: 0.22, decay: 0.5, gain: 1 })
      .noise({ filter: 'lowpass', from: 3400, to: 160, glide: 0.3, decay: 0.42, gain: 0.95 })
      .strike({ freq: 305, body: IRON, attack: 0.001, decay: 0.55, gain: 0.3 })
      .strike({ at: 0.13, freq: 430, body: IRON, attack: 0.001, decay: 0.25, gain: 0.12 })
      .strike({ at: 0.24, freq: 520, body: IRON, attack: 0.001, decay: 0.2, gain: 0.07 })
      .tone({ at: 0.22, from: 466, to: 415, attack: 0.12, decay: 1.2, gain: 0.13, tremble: [7, 3] })
      .tone({ at: 0.22, from: 494, to: 440, attack: 0.12, decay: 1.1, gain: 0.1, tremble: [6, 2.5] });
    pebbles(v, 6, 0.08, 0.55, 0.2);
  },

  /** Desfaz-se em areia, e dois sinos ao contrário levam-no de volta. */
  death(v) {
    v.strike({ freq: 262, body: IRON, attack: 0.001, decay: 0.3, gain: 0.26 })
      .tone({ from: 150, to: 45, glide: 0.15, decay: 0.26, gain: 0.75 })
      .noise({ at: 0.03, from: 5200, to: 900, q: 0.7, attack: 0.09, decay: 1.05, gain: 0.6, tremble: [38, 13] })
      .noise({ at: 0.03, filter: 'highpass', from: 6500, attack: 0.2, decay: 0.7, gain: 0.16 })
      .strike({ at: 0.05, freq: D5, body: BELL, attack: 0.52, decay: 0.04, gain: 0.26, swell: true })
      .strike({ at: 0.2, freq: A4, body: BELL, attack: 0.68, decay: 0.05, gain: 0.26, swell: true });
  },

  /** O som mais desagradável do jogo, de propósito: cristal a estalar num meio-tom. */
  hurt(v) {
    v.tone({ wave: 'triangle', from: 185, to: 48, glide: 0.14, decay: 0.34, gain: 1 })
      .noise({ from: 1500, to: 420, q: 0.7, decay: 0.13, gain: 0.95 })
      .tone({ wave: 'sawtooth', from: 311, to: 220, glide: 0.2, attack: 0.003, decay: 0.26, gain: 0.3, lowpass: [2600, 400] })
      .strike({ at: 0.008, freq: D5, body: CRYSTAL, decay: 0.42, gain: 0.24 })
      .strike({ at: 0.008, freq: D5 * 1.06, body: CRYSTAL, decay: 0.38, gain: 0.22 });
  },

  /** O relógio de Lucius a parar, enquanto um sino escorrega para o fundo. */
  fallen(v) {
    v.strike({ freq: D4, body: BELL, attack: 0.003, decay: 2.4, gain: 0.42 })
      .strike({ freq: D4 * 1.06, body: BELL, attack: 0.003, decay: 1.1, gain: 0.16 })
      .tone({ wave: 'triangle', from: D4, to: D2, glide: 1.7, attack: 0.02, decay: 2.1, gain: 0.34 })
      .tone({ from: 140, to: 34, glide: 0.5, decay: 1, gain: 0.7 })
      .noise({ from: 2600, to: 180, glide: 1.5, q: 0.8, attack: 0.02, decay: 1.7, gain: 0.4 });
    [0.18, 0.4, 0.7, 1.12, 1.72].forEach((at, i) => tick(v, at, 0.6 - i * 0.07, i % 2 === 1 || i === 4));
  },

  /** A Fratura abre: um acorde que cresce, chega, e fica a ressoar. */
  fracture(v) {
    const swell = 0.95;
    for (const [note, gain] of [[D3, 0.3], [A3, 0.26], [D4, 0.2], [A4, 0.14]] as const) {
      v.tone({ wave: 'triangle', from: note * 0.5, to: note, glide: swell, attack: swell, decay: 1.9, gain })
        .tone({ from: note * 1.004, attack: swell, decay: 2.2, gain: gain * 0.6 });
    }
    v.noise({ from: 300, to: 6000, glide: swell, q: 1.4, attack: swell, decay: 0.3, gain: 0.32, swell: true })
      .strike({ at: swell, freq: D5, body: BELL, attack: 0.004, decay: 2.4, gain: 0.3 })
      .strike({ at: swell + 0.16, freq: A5, body: BELL, attack: 0.004, decay: 1.9, gain: 0.15 })
      .tone({ at: swell, from: 95, to: 38, decay: 0.9, gain: 0.6 });
  },

  /** O relógio volta a acertar: quatro tiques certos e um acorde aberto, sem terceira, por decidir. */
  crossed(v) {
    for (let i = 0; i < 6; i++) tick(v, i * 0.5, 0.42 - i * 0.04, i % 2 === 1);
    [D4, A4, D5, A5, E6].forEach((note, i) => {
      v.strike({ at: i * 0.25, freq: note, body: BELL, attack: 0.004, decay: 2.8 - i * 0.2, gain: 0.32 - i * 0.045 });
    });
    for (const note of [D2, A2, D3, A3]) {
      v.tone({ wave: 'triangle', from: note, attack: 0.5, hold: 0.8, decay: 2.2, gain: 0.2 });
    }
  },

  /** Um rasgão que puxa o ar para dentro e o larga do outro lado, uma quinta acima. */
  shift(v) {
    v.noise({ from: 900, to: 7200, glide: 0.09, q: 1.6, attack: 0.09, decay: 0.02, gain: 0.7, swell: true })
      .tone({ from: 140, to: 760, glide: 0.09, attack: 0.085, decay: 0.03, gain: 0.35, swell: true })
      .strike({ freq: D5, body: CRYSTAL, attack: 0.085, decay: 0.02, gain: 0.22, swell: true })
      .tone({ at: 0.1, from: 230, to: 52, glide: 0.14, decay: 0.3, gain: 0.95 })
      .noise({ at: 0.1, from: 4200, to: 420, glide: 0.2, q: 0.9, attack: 0.002, decay: 0.26, gain: 0.75 })
      .strike({ at: 0.1, freq: A5, body: CRYSTAL, attack: 0.002, decay: 0.6, gain: 0.26 })
      .strike({ at: 0.115, freq: D6, body: CRYSTAL, attack: 0.002, decay: 0.5, gain: 0.14 });
    tick(v, 0.1, 0.45, true);
  },

  /** O relógio engasga-se e para. O que fica é um copo a cantar, até o tempo voltar com um estalo. */
  stasis(v, { duration = 2.6 }) {
    for (const [i, at] of [0, 0.07, 0.17].entries()) tick(v, at, 0.55 - i * 0.12, i % 2 === 1);
    v.noise({ from: 5200, to: 260, glide: 0.3, q: 1.2, attack: 0.004, decay: 0.34, gain: 0.6 })
      .tone({ from: 310, to: 46, glide: 0.34, attack: 0.004, decay: 0.5, gain: 0.7 })
      .strike({ at: 0.16, freq: D5, body: BELL, attack: 0.003, decay: 1.4, gain: 0.24 });
    for (const [note, gain] of [[D5, 0.12], [A5, 0.09], [E6, 0.05]] as const) {
      v.tone({ at: 0.18, from: note, attack: 0.35, hold: duration - 0.95, decay: 0.4, gain, tremble: [3.5, 5] });
    }
    v.strike({ at: duration, freq: D6, body: CRYSTAL, attack: 0.001, decay: 0.5, gain: 0.26 })
      .strike({ at: duration + 0.02, freq: A5 * 1.03, body: CRYSTAL, attack: 0.001, decay: 0.4, gain: 0.2 })
      .noise({ at: duration, filter: 'highpass', from: 3600, attack: 0.001, decay: 0.16, gain: 0.35 });
    pebbles(v, 7, duration + 0.02, duration + 0.3, 0.16);
    tick(v, duration + 0.08, 0.5);
  },

  /** A puxada: tudo a escorregar para dentro, cada vez mais depressa. */
  collapse(v, { duration = 0.75 }) {
    v.noise({ from: 240, to: 4200, glide: duration, q: 1.1, attack: duration, decay: 0.02, gain: 0.7, swell: true })
      .tone({ from: 220, to: 38, glide: duration, attack: 0.05, hold: duration - 0.08, decay: 0.03, gain: 0.7, tremble: [7, 34] })
      .tone({ wave: 'sawtooth', from: D3, to: D2 * 0.94, glide: duration, attack: duration * 0.6, decay: duration * 0.4, gain: 0.3, lowpass: [900, 220] });
    let at = 0;
    for (let i = 0; at < duration; i++) {
      tick(v, at, 0.3 + i * 0.03, i % 2 === 1);
      at += Math.max(0.035, 0.15 - i * 0.016);
    }
  },

  /** O sino grande da torre, partido, e o chão a responder. */
  collapseBurst(v) {
    v.tone({ from: 150, to: 26, glide: 0.5, attack: 0.001, decay: 1.5, gain: 1 })
      .noise({ filter: 'lowpass', from: 8000, to: 130, glide: 0.7, attack: 0.001, decay: 1.1, gain: 1 })
      .noise({ filter: 'highpass', from: 2800, attack: 0.0008, decay: 0.09, gain: 0.5 })
      .strike({ freq: D4, body: BELL, attack: 0.001, decay: 2.6, gain: 0.42 })
      .strike({ at: 0.012, freq: A4 * 1.004, body: BELL, attack: 0.001, decay: 1.9, gain: 0.2 })
      .strike({ at: 0.03, freq: D6, body: CRYSTAL, attack: 0.001, decay: 1, gain: 0.18 });
    pebbles(v, 9, 0.12, 0.8, 0.2);
  },

  /** A mão está pronta: duas notas a meio-tom uma da outra, muito baixo. */
  handReady(v) {
    v.tone({ from: D5, attack: 0.5, hold: 0.3, decay: 1.1, gain: 0.22, tremble: [5, 6] })
      .tone({ from: D5 * 1.059, attack: 0.7, hold: 0.2, decay: 0.9, gain: 0.12, tremble: [4, 6] })
      .strike({ at: 0.55, freq: D6, body: CRYSTAL, attack: 0.002, decay: 1.2, gain: 0.14 });
    tick(v, 0.55, 0.4, true);
  },

  /** Ele aceita: o ar é sugado para a palma, o relógio parte-se, e por baixo fica um ré que não acaba. */
  handTaken(v) {
    v.noise({ from: 300, to: 7200, glide: 0.34, q: 1.1, attack: 0.33, decay: 0.02, gain: 0.5, swell: true })
      .tone({ at: 0.34, from: 240, to: 24, glide: 0.7, attack: 0.001, decay: 1.9, gain: 1 })
      .noise({ at: 0.34, filter: 'lowpass', from: 9000, to: 160, glide: 0.8, attack: 0.001, decay: 1.2, gain: 0.8 })
      .noise({ at: 0.34, filter: 'highpass', from: 4200, attack: 0.0008, decay: 0.24, gain: 0.5 })
      .strike({ at: 0.34, freq: D3 * 0.944, body: BELL, attack: 0.001, decay: 3.4, gain: 0.4 })
      .strike({ at: 0.35, freq: D4 * 1.006, body: BELL, attack: 0.001, decay: 2.6, gain: 0.24 });
    for (const [note, gain] of [[D2, 0.42], [D2 * 1.012, 0.34], [A2, 0.16], [F4 * 0.997, 0.05]] as const) v.tone({ at: 0.4, wave: 'sawtooth', from: note, attack: 0.5, hold: 0.7, decay: 2, gain, lowpass: [900, 160], tremble: [5.5, 8] });
    pebbles(v, 14, 0.36, 1.5, 0.22);
    for (const at of [0.5, 0.92, 1.24]) tick(v, at, 0.5, true);
  },

  /** Larga-a: tudo se parte de uma vez, e fica só um sino inteiro. */
  handLet(v) {
    v.noise({ filter: 'highpass', from: 3000, attack: 0.0008, decay: 0.3, gain: 0.5 })
      .tone({ from: 90, to: 210, glide: 0.5, attack: 0.02, decay: 0.5, gain: 0.45 })
      .strike({ at: 0.1, freq: D4, body: BELL, attack: 0.002, decay: 2.6, gain: 0.34 })
      .strike({ at: 0.12, freq: A4, body: BELL, attack: 0.002, decay: 2, gain: 0.2 });
    pebbles(v, 12, 0.02, 0.9, 0.24);
  },

  handStruck(v) {
    v.noise({ from: 7000, to: 1300, glide: 0.1, q: 1.2, attack: 0.003, decay: 0.13, gain: 0.5 })
      .strike({ at: 0.02, freq: D6 * 0.944, body: CRYSTAL, attack: 0.001, decay: 0.3, gain: 0.22 })
      .tone({ from: 260, to: 70, glide: 0.08, decay: 0.12, gain: 0.35 });
  },

  stasisBroke(v) {
    v.tone({ from: 170, to: 38, glide: 0.3, attack: 0.001, decay: 0.7, gain: 0.8 })
      .noise({ filter: 'highpass', from: 2600, attack: 0.0008, decay: 0.2, gain: 0.6 })
      .strike({ freq: E6, body: CRYSTAL, attack: 0.001, decay: 0.8, gain: 0.24 });
    pebbles(v, 12, 0.02, 0.6, 0.26);
  },

  /** Uma memória: três notas que ele já conhecia. */
  memory(v) {
    v.noise({ from: 700, to: 5200, glide: 0.9, q: 1.4, attack: 0.9, decay: 0.05, gain: 0.25, swell: true });
    for (const [i, note] of [A4, D5, F5, A5].entries()) {
      v.strike({ at: 0.15 + i * 0.24, freq: note, body: BELL, attack: 0.004, decay: 2.4 - i * 0.2, gain: 0.26 })
        .strike({ at: 0.15 + i * 0.24, freq: note * 2, body: CRYSTAL, attack: 0.004, decay: 1, gain: 0.08 });
    }
    for (const note of [D3, A3, D4]) v.tone({ wave: 'triangle', from: note, attack: 0.6, hold: 0.6, decay: 1.8, gain: 0.16 });
  },

  /** Alguém a deixar de estar ali. Sobe e some-se, com madeira a ranger. */
  blinkOut(v, { duration = 0.45 }) {
    v.noise({ from: 380, to: 3400, glide: duration, q: 4, attack: duration, decay: 0.05, gain: 0.8, swell: true })
      .tone({ wave: 'sawtooth', from: 92, to: 210, glide: duration, attack: duration * 0.9, decay: 0.06, gain: 0.5, lowpass: [420, 1700], tremble: [16, 40] })
      .strike({ at: duration, freq: 520, body: STONE, attack: 0.001, decay: 0.08, gain: 0.35 });
  },

  /** Garras no chão. */
  blinkIn(v) {
    v.tone({ from: 175, to: 44, glide: 0.12, decay: 0.32, gain: 1 })
      .noise({ from: 2600, to: 340, glide: 0.12, q: 0.8, attack: 0.001, decay: 0.2, gain: 0.95 })
      .tone({ wave: 'sawtooth', from: 240, to: 96, glide: 0.18, attack: 0.004, decay: 0.24, gain: 0.32, lowpass: [2300, 380] });
    for (const at of [0.02, 0.05, 0.09]) v.noise({ at, from: 3600, q: 3, attack: 0.0008, decay: 0.05, gain: 0.35 });
  },

  /** O guardião levanta o martelo: corrente, ferro e um sino a balançar. */
  chimeCall(v, { duration = 0.8 }) {
    v.tone({ wave: 'sawtooth', from: 58, to: 87, attack: duration * 0.8, decay: duration * 0.3, gain: 0.8, lowpass: [260, 900] })
      .strike({ freq: D3, body: BELL, attack: duration * 0.9, decay: 0.05, gain: 0.4, swell: true });
    for (let i = 0; i < 5; i++) v.strike({ at: i * duration * 0.17, freq: 700 + v.random() * 500, body: IRON, attack: 0.001, decay: 0.09, gain: 0.14 });
  },

  /** Uma badalada: ferro contra pedra, com o sino por cima. */
  chime(v, { take = 0 }) {
    const note = [D3, F4 / 2, A3, D4][take % 4]!;
    v.strike({ freq: note, body: BELL, attack: 0.001, decay: 1.5, gain: 0.5 })
      .tone({ from: 140, to: 36, glide: 0.16, decay: 0.4, gain: 0.95 })
      .noise({ filter: 'lowpass', from: 4200, to: 220, glide: 0.2, attack: 0.001, decay: 0.28, gain: 0.8 });
    pebbles(v, 3, 0.05, 0.24, 0.14);
  },

  /** O martelo do guardião. */
  hammer(v) {
    v.noise({ from: 380, to: 1500, glide: 0.07, q: 1, attack: 0.06, decay: 0.05, gain: 0.8 })
      .tone({ at: 0.06, from: 120, to: 28, glide: 0.24, attack: 0.001, decay: 0.7, gain: 1 })
      .noise({ at: 0.06, filter: 'lowpass', from: 5200, to: 150, glide: 0.32, attack: 0.001, decay: 0.5, gain: 1 })
      .strike({ at: 0.06, freq: 196, body: IRON, attack: 0.001, decay: 0.9, gain: 0.35 });
    pebbles(v, 6, 0.1, 0.5, 0.2);
  },

  /** O guardião volta o relógio atrás: o Rewind de Lucius, mas em ferro. */
  turnBack(v) {
    const length = 1.5;
    v.noise({ from: 160, to: 3800, glide: length, q: 1.3, attack: length, decay: 0.05, gain: 0.75, swell: true })
      .tone({ wave: 'sawtooth', from: D2, to: D3, glide: length, attack: length, decay: 0.05, gain: 0.4, lowpass: [200, 1600], swell: true });
    [D4, D4 * 1.06, A3, F4 / 2, D3].forEach((note, i) => v.strike({ at: i * 0.2, freq: note, body: BELL, attack: 0.3 + i * 0.1, decay: 0.04, gain: 0.26, swell: true }));
    for (let i = 0, at = 0; at < length; i++, at += Math.max(0.05, 0.22 - i * 0.018)) tick(v, at, 0.5, i % 2 === 1);
    v.strike({ at: length, freq: D3, body: BELL, attack: 0.001, decay: 3, gain: 0.55 })
      .tone({ at: length, from: 130, to: 27, glide: 0.6, attack: 0.001, decay: 1.6, gain: 1 });
  },

  /** Um tique do relógio grande da torre, com a rua por baixo. */
  tock(v, { take = 0 }) {
    tick(v, 0, 0.8, take % 2 === 1);
    v.strike({ freq: take % 2 ? 196 : 233, body: GEAR, attack: 0.002, decay: 0.24, gain: 0.3 });
  },

  /** O tempo a rasgar-se: o ar é puxado para dentro, estala, e o chão responde. */
  tear(v) {
    const pull = 0.5;
    v.noise({ from: 200, to: 5200, glide: pull, q: 1.1, attack: pull, decay: 0.03, gain: 0.7, swell: true })
      .strike({ freq: D5, body: BELL, attack: pull, decay: 0.03, gain: 0.2, swell: true })
      .tone({ at: pull, from: 120, to: 27, glide: 0.9, attack: 0.002, decay: 2.2, gain: 1 })
      .noise({ at: pull, filter: 'lowpass', from: 6500, to: 110, glide: 1.3, attack: 0.002, decay: 1.9, gain: 0.95 })
      .strike({ at: pull, freq: D5, body: CRYSTAL, attack: 0.001, decay: 1.4, gain: 0.3 })
      .strike({ at: pull + 0.03, freq: D5 * 1.06, body: CRYSTAL, attack: 0.001, decay: 1.2, gain: 0.25 })
      .strike({ at: pull + 0.09, freq: A5 * 1.03, body: CRYSTAL, attack: 0.001, decay: 0.9, gain: 0.16 })
      .tone({ at: pull, wave: 'sawtooth', from: D2, to: D2 * 0.94, attack: 0.3, hold: 1.2, decay: 1.6, gain: 0.3, lowpass: [240, 700], tremble: [5, 11] });
  },

  /** Uma rua inteira a deixar de ter existido: areia e sinos cada vez mais longe. */
  erase(v) {
    v.noise({ from: 5600, to: 700, glide: 5, q: 0.6, attack: 0.9, hold: 2.2, decay: 3, gain: 0.55, tremble: [24, 7] })
      .noise({ filter: 'highpass', from: 7000, attack: 1.4, hold: 1.4, decay: 2.8, gain: 0.12 });
    [A5, F5, D5, A4, F4, D4].forEach((note, i) => {
      v.strike({ at: 0.35 + i * 0.95, freq: note, body: BELL, attack: 0.006, decay: 2.2, gain: 0.26 - i * 0.034 });
    });
    v.tone({ wave: 'triangle', from: D3, to: D2, glide: 5.5, attack: 0.8, hold: 2, decay: 3.4, gain: 0.3 });
  },

  /** Lucius pega no tempo: os sinos da Fratura, mas afinados e a subir. */
  gather(v) {
    v.noise({ from: 320, to: 5400, glide: 2.6, q: 1.3, attack: 2.6, decay: 0.05, gain: 0.4, swell: true })
      .tone({ from: 55, to: 146, glide: 2.6, attack: 2.5, decay: 0.12, gain: 0.5, swell: true });
    [D4, F4, A4, D5, F5, A5, D6].forEach((note, i) => v.strike({ at: i * 0.36, freq: note, body: CRYSTAL, attack: 0.02, decay: 1.5, gain: 0.16 + i * 0.012 }));
  },

  /** Chegar: tudo se junta num ponto e assenta. */
  arrive(v) {
    v.strike({ freq: D4, body: BELL, attack: 0.002, decay: 3, gain: 0.42 })
      .strike({ freq: A4, body: BELL, attack: 0.002, decay: 2.4, gain: 0.26 })
      .strike({ at: 0.02, freq: D6, body: CRYSTAL, attack: 0.002, decay: 1.5, gain: 0.18 })
      .tone({ from: 160, to: 36, glide: 0.4, decay: 1, gain: 0.95 })
      .noise({ filter: 'lowpass', from: 3800, to: 140, glide: 0.5, decay: 0.7, gain: 0.8 });
    pebbles(v, 7, 0.12, 0.7, 0.16);
  },

  /** O ponteiro do menu a passar por uma opção. */
  select(v) {
    tick(v, 0, 0.5, true);
  },

  click(v) {
    tick(v, 0, 0.7);
    v.tone({ at: 0.004, from: A5, decay: 0.07, gain: 0.16 });
  },
};

/** Lascas a cair, em instantes e tons ao acaso. */
function pebbles(v: Voice, count: number, from: number, to: number, gain: number): void {
  for (let i = 0; i < count; i++) {
    const at = from + ((i + v.random()) / count) * (to - from);
    v.noise({ at, from: 1400 + v.random() * 2200, q: 5, attack: 0.0008, decay: 0.02 + v.random() * 0.02, gain: gain * (1.4 - i / count) });
  }
}
