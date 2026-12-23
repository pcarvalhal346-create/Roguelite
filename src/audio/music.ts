import data from '../data/audio.json' with { type: 'json' };
import { tick } from './effects.ts';
import { AMBIENT, type Mixer } from './mixer.ts';
import { hz } from './notes.ts';

/** Marca-se com esta folga, para um fotograma lento não deixar buracos na música. */
const LOOKAHEAD = 0.5;
const { calm, combat, chords, chordSeconds, wind, clock } = data.music;
/** Colcheias, agrupadas em 3 + 3 + 2: empurra para a frente sem precisar de melodia. */
const STEP = 60 / combat.bpm / 2;
const STEPS_PER_BAR = 8;
const ACCENTS = [0, 3, 6];
const BARS_PER_PHRASE = 4;

/**
 * Vento, um acorde grave que respira e um relógio partido ao longe. Em combate, o relógio acerta o
 * passo e traz o pulso consigo. Sorteia-se quase tudo, para não se decorar o que vem a seguir.
 */
export class Music {
  readonly #mixer: Mixer;
  readonly #calm: GainNode;
  readonly #fight: GainNode;
  readonly #pad: BiquadFilterNode;
  #chord = 0;
  #nextChord = 0;
  #nextTick = 2;
  #nextStep = 0;
  #step = 0;
  #low = false;
  #fighting = false;
  /** Até quando vale a pena marcar o pulso: ao sair de combate, ainda se ouve enquanto se apaga. */
  #pulseUntil = 0;

  constructor(mixer: Mixer) {
    this.#mixer = mixer;
    const { ctx } = mixer;
    this.#calm = ctx.createGain();
    this.#calm.gain.value = calm.volume;
    this.#calm.connect(mixer.buses.music);
    this.#fight = ctx.createGain();
    this.#fight.gain.value = 0;
    this.#fight.connect(mixer.buses.music);

    this.#pad = ctx.createBiquadFilter();
    this.#pad.frequency.value = 520;
    this.#pad.Q.value = 0.6;
    this.#pad.connect(this.#calm);
    this.#sway(this.#pad.frequency, 0.085, 230);

    this.#blow(330, 0.9, wind, 150, 0.071, 0.043);
    this.#blow(980, 6, wind * 0.3, 320, 0.113, 0.067);
  }

  /** Chama-se em cada fotograma; marca o que falta até `horizon` segundos à frente. */
  update(fighting: boolean, horizon = LOOKAHEAD): void {
    const now = this.#mixer.ctx.currentTime;
    const until = now + horizon;
    if (fighting !== this.#fighting) this.#change(fighting, now);
    if (fighting) this.#pulseUntil = until;

    while (this.#nextChord < until) this.#nextChord = this.#playChord(Math.max(this.#nextChord, now));
    while (this.#nextTick < until) this.#nextTick = this.#playClock(Math.max(this.#nextTick, now));
    while (this.#nextStep < Math.min(until, this.#pulseUntil)) {
      this.#playStep(Math.max(this.#nextStep, now), this.#step++);
      this.#nextStep = Math.max(this.#nextStep, now) + STEP;
    }
  }

  #change(fighting: boolean, now: number): void {
    this.#fighting = fighting;
    const time = fighting ? combat.fadeIn : combat.fadeOut;
    this.#fight.gain.setTargetAtTime(fighting ? combat.volume : 0, now, time);
    this.#calm.gain.setTargetAtTime(calm.volume * (fighting ? calm.underCombat : 1), now, time);
    this.#pulseUntil = now + time * 4;
    // Se o pulso anterior ainda não se apagou, continua de onde ia.
    if (fighting && this.#nextStep < now) {
      this.#step = 0;
      this.#nextStep = now + 0.05;
    }
  }

  #playChord(at: number): number {
    const { random } = this.#mixer;
    const [min, max] = chordSeconds as [number, number];
    const length = min + random() * (max - min);
    const notes = chords[this.#chord]!.map(hz);
    // Volta ao primeiro acorde, a casa, vez sim, vez não.
    this.#chord = this.#chord === 0 ? 1 + Math.floor(random() * (chords.length - 1)) : 0;

    const pad = this.#mixer.voice(this.#pad, AMBIENT, { at });
    const shape = { attack: length * 0.4, hold: length * 0.5, decay: 9 };
    notes.forEach((note, i) => {
      const gain = 0.2 / (1 + i * 0.25);
      pad?.tone({ ...shape, wave: 'sawtooth', from: note * 0.9975, gain: gain * 0.5 })
        .tone({ ...shape, wave: 'triangle', from: note * 1.0025, gain });
    });

    // De vez em quando, um sino longínquo repete uma nota do acorde.
    if (random() < 0.65) {
      const note = notes[2 + Math.floor(random() * 3)]! * 2;
      this.#mixer
        .voice(this.#calm, AMBIENT, { at: at + length * (0.35 + random() * 0.4), pan: random() * 1.2 - 0.6 })
        ?.tone({ from: note, attack: 0.012, decay: 4, gain: 0.07 })
        .tone({ from: note * 2.003, attack: 0.012, decay: 2.2, gain: 0.03 })
        .tone({ from: note * 2.4, attack: 0.012, decay: 1.3, gain: 0.014 });
    }
    return at + length;
  }

  /** Está partido: arrasta-se, falha, e às vezes tropeça em três tiques seguidos. */
  #playClock(at: number): number {
    const { random } = this.#mixer;
    const fate = random();
    if (this.#fighting) return at + 1;
    if (fate < 0.13) return at + 1.6 + random() * 2.2;
    const stutter = fate > 0.9 ? 3 : 1;
    for (let i = 0; i < stutter; i++) this.#distantTick(at + i * 0.13, (0.75 + random() * 0.25) / (1 + i * 0.5));
    return at + (stutter > 1 ? 1.5 : 1) * (0.9 + random() * 0.25);
  }

  #distantTick(at: number, gain: number): void {
    this.#low = !this.#low;
    const voice = this.#mixer.voice(this.#calm, AMBIENT, { at, volume: clock * gain, pan: 0.35, pitch: 0.72 });
    if (!voice) return;
    tick(voice, 0, 1, this.#low);
    // O eco nas fachadas é o que o põe longe.
    tick(voice, 0.21, 0.3, this.#low);
  }

  #playStep(at: number, index: number): void {
    const { random } = this.#mixer;
    const step = index % STEPS_PER_BAR;
    const bar = Math.floor(index / STEPS_PER_BAR);
    const accent = ACCENTS.indexOf(step);
    const voice = this.#mixer.voice(this.#fight, AMBIENT, { at });
    if (!voice) return;

    if (accent >= 0 || random() > 0.12) tick(voice, 0, accent >= 0 ? 0.24 : 0.1 + random() * 0.05, accent >= 0);
    if (step === 0 && bar % (BARS_PER_PHRASE * 2) === BARS_PER_PHRASE) this.#playStrings(at);
    // O último compasso da frase deixa cair um tempo, para se dar pela volta.
    const breath = bar % BARS_PER_PHRASE === BARS_PER_PHRASE - 1 && accent === 1;
    if (accent < 0 || breath) return;

    const weight = accent === 0 ? 1 : 0.68;
    voice
      .tone({ from: 128, to: 47, glide: 0.09, attack: 0.002, decay: 0.3, gain: 0.55 * weight })
      .noise({ filter: 'lowpass', from: 700, to: 200, decay: 0.05, gain: 0.3 * weight });
    const line = combat.bass[bar % combat.bass.length]!;
    const note = hz(line[accent]!);
    voice
      .tone({ wave: 'sawtooth', from: note, attack: 0.006, decay: 0.42, gain: 0.3 * weight, lowpass: [900, 170] })
      .tone({ wave: 'triangle', from: note * 2, attack: 0.006, decay: 0.3, gain: 0.16 * weight });
  }

  /** Cordas a tremer, quase sem altura definida: crescem durante uma frase e cortam-se na seguinte. */
  #playStrings(at: number): void {
    const { random } = this.#mixer;
    const length = STEP * STEPS_PER_BAR * BARS_PER_PHRASE;
    const pair = combat.strings[Math.floor(random() * combat.strings.length)]!;
    const voice = this.#mixer.voice(this.#fight, AMBIENT, { at, pan: random() < 0.5 ? -0.4 : 0.4 });
    for (const note of pair) {
      voice?.tone({
        wave: 'sawtooth', from: hz(note), attack: length * 0.8, decay: length * 0.35, gain: 0.07,
        lowpass: [420, 1500], tremble: [1 / STEP, 2 / STEP],
      });
    }
  }

  /** Vento: ruído contínuo com a cor e a força a variar devagar. */
  #blow(freq: number, q: number, volume: number, drift: number, colour: number, strength: number): void {
    const { ctx, noise } = this.#mixer;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    // Mais lento do que o original, para a repetição não coincidir com a dos efeitos.
    source.playbackRate.value = 0.61;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.#calm);
    source.start();
    this.#sway(filter.frequency, colour, drift);
    this.#sway(gain.gain, strength, volume * 0.6);
  }

  #sway(param: AudioParam, rate: number, depth: number): void {
    const { ctx } = this.#mixer;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rate;
    const amount = ctx.createGain();
    amount.gain.value = depth;
    lfo.connect(amount).connect(param);
    lfo.start();
  }
}
