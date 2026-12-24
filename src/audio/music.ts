import data from '../data/audio.json' with { type: 'json' };
import { bestiary, type ZoneConfig } from '../config/index.ts';
import type { Bank } from './bank.ts';
import { tick } from './effects.ts';
import { AMBIENT, type Mixer } from './mixer.ts';
import type { Voice } from './voice.ts';

/** Marca-se com esta folga, para um fotograma lento não deixar buracos na música. */
const LOOKAHEAD = 0.5;
const { volumes, loops, looks, wind, clock } = data.music;

/** `hush` é o silêncio de propósito: quando o Guardião vira o dia, e quando Lucius cai. */
export type Mood = 'calm' | 'fight' | 'second' | 'after' | 'hush';

export interface ZoneSound {
  calm?: string;
  fight?: string;
  second?: string;
  /** Depois de vencido o guardião. */
  after?: string;
  wind: number;
  /** O relógio partido, ao longe. */
  clock: number;
  /** O que se ouve de vez em quando: [som, espera mínima, espera máxima]. */
  around: [string, number, number][];
}

const LOOKS = looks as unknown as Record<string, ZoneSound>;
const BOSSES = data.music.bosses as Record<string, Partial<ZoneSound>>;
export const TRACKS = Object.keys(loops);

/** O que se ouve numa zona: o som do lugar, com a música do guardião por cima, se lá houver um. */
export function soundOf({ look, enemies, below }: Pick<ZoneConfig, 'look' | 'enemies' | 'below'>): ZoneSound {
  // A música é a do capítulo; o que se ouve à volta é a caverna.
  const place = { ...(LOOKS[look] ?? LOOKS.street!), ...(below ? (data.music.below as unknown as Partial<ZoneSound>) : {}) };
  const boss = enemies.find(({ type, optional }) => !optional && bestiary[type]?.boss);
  if (!boss) return place;
  // Diante de um guardião não se passeia: até ao primeiro golpe só há o vento.
  const { calm: _, ...quiet } = place;
  return { ...quiet, ...(BOSSES[boss.type] ?? BOSSES.any) };
}

/** As músicas de que uma zona precisa. */
export const tracksOf = ({ calm, fight, second, after }: ZoneSound): string[] => {
  return [calm, fight, second, after].filter((name) => name !== undefined);
};

/**
 * Uma peça a repetir. O ficheiro traz a cauda do último acorde, e a volta seguinte começa por cima dela:
 * por isso não se ouve a costura.
 */
class Track {
  readonly name: string;
  readonly #mixer: Mixer;
  readonly #out: AudioNode;
  readonly #buffer: AudioBuffer;
  #next: number;
  #voices: Voice[] = [];

  constructor(mixer: Mixer, out: AudioNode, name: string, buffer: AudioBuffer, at: number) {
    this.name = name;
    this.#mixer = mixer;
    this.#out = out;
    this.#buffer = buffer;
    this.#next = at;
  }

  update(until: number): void {
    while (this.#next < until) {
      const voice = this.#mixer.voice(this.#out, AMBIENT, { at: this.#next })?.sample(this.#buffer, 1);
      if (voice) this.#voices = [...this.#voices.slice(-1), voice];
      this.#next += loops[this.name as keyof typeof loops];
    }
  }

  stop(at: number, fade: number): void {
    for (const voice of this.#voices) voice.stop(at, fade);
  }
}

/** Cada zona tem uma peça de passeio e uma de combate, e à volta delas o vento, um relógio partido e o que por lá anda. */
export class Music {
  readonly #mixer: Mixer;
  readonly #bank: Bank;
  readonly #air: GainNode;
  readonly #wind: GainNode;
  readonly #calm: GainNode;
  readonly #fight: GainNode;
  #zone: ZoneSound = LOOKS.street!;
  #mood: Mood = 'calm';
  #stroll: Track | null = null;
  #battle: Track | null = null;
  #nextTick = 2;
  #low = false;
  /** A peça que uma cena pediu: cala a do lugar enquanto durar. */
  #lead: string | null = null;
  #around: { clip: string; min: number; max: number; at: number }[] = [];

  constructor(mixer: Mixer, bank: Bank) {
    this.#mixer = mixer;
    this.#bank = bank;
    const { ctx, buses } = mixer;
    const gain = (value: number, to: AudioNode) => {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    this.#air = gain(volumes.air, buses.music);
    this.#wind = gain(1, this.#air);
    this.#calm = gain(volumes.calm, buses.music);
    this.#fight = gain(volumes.fight, buses.music);
    this.#blow(330, 0.9, wind, 150, 0.071, 0.043);
    this.#blow(980, 6, wind * 0.3, 320, 0.113, 0.067);
  }

  /** Outra zona: a peça antiga apaga-se devagar, a não ser que seja a mesma. */
  enter(sound: ZoneSound): void {
    const now = this.#mixer.ctx.currentTime;
    this.#zone = sound;
    this.#lead = null;
    this.#battle?.stop(now, 1.2);
    this.#battle = null;
    if (this.#stroll && this.#stroll.name !== this.#zone.calm) {
      this.#stroll.stop(now, 2);
      this.#stroll = null;
    }
    this.#wind.gain.setTargetAtTime(this.#zone.wind, now, 0.8);
    this.#around = this.#zone.around.map(([clip, min, max]) => ({ clip, min, max, at: now + this.#between(min, max) }));
    void this.#bank.keep(tracksOf(sound));
  }

  /** Uma cena traz a sua própria peça; sem nome, volta a do lugar. */
  lead(name: string | null): void {
    if (name === this.#lead) return;
    this.#lead = name;
    void this.#bank.keep([...tracksOf(this.#zone), ...(name ? [name] : [])]);
  }

  /** Chama-se em cada fotograma; marca o que falta até `horizon` segundos à frente. */
  update(mood: Mood, horizon = LOOKAHEAD): void {
    const now = this.#mixer.ctx.currentTime;
    const until = now + horizon;
    if (this.#lead) mood = 'calm';
    if (mood !== this.#mood) this.#change(mood, now);
    this.#stroll = this.#start(this.#stroll, this.#lead ?? (mood === 'after' ? this.#zone.after : this.#zone.calm), this.#calm, now);
    if (mood === 'fight' || mood === 'second') {
      const piece = mood === 'second' ? (this.#zone.second ?? this.#zone.fight) : this.#zone.fight;
      this.#battle = this.#start(this.#battle, piece, this.#fight, now);
    }
    this.#stroll?.update(until);
    this.#battle?.update(until);
    while (this.#nextTick < until) this.#nextTick = this.#playClock(Math.max(this.#nextTick, now));
    for (const thing of this.#around) {
      if (thing.at > until) continue;
      this.#playAround(thing.clip, Math.max(thing.at, now));
      thing.at = until + this.#between(thing.min, thing.max);
    }
  }

  #start(current: Track | null, name: string | undefined, out: AudioNode, now: number): Track | null {
    if (current?.name === name) return current;
    const buffer = name && this.#bank.track(name);
    // Enquanto a nova não está aberta, fica a que lá estava.
    if (name && !buffer) return current;
    current?.stop(now, 1.5);
    return buffer ? new Track(this.#mixer, out, name!, buffer, now + 0.05) : null;
  }

  #change(mood: Mood, now: number): void {
    const was = this.#mood;
    this.#mood = mood;
    const fighting = mood === 'fight' || mood === 'second';
    if (!fighting || (mood === 'second' && this.#zone.second)) {
      this.#battle?.stop(now, mood === 'hush' ? 0.35 : 2.6);
      this.#battle = null;
    }
    const quiet = fighting || mood === 'hush';
    this.#calm.gain.setTargetAtTime(quiet ? 0 : volumes.calm, now, quiet ? 0.18 : 1.4);
    this.#air.gain.setTargetAtTime(volumes.air * (fighting ? 0.4 : 1), now, 0.8);
    // Quem volta de um combate recomeça a peça, em vez de a apanhar a meio de uma frase.
    if (!quiet && was !== 'calm') {
      this.#stroll?.stop(now, 0.05);
      this.#stroll = null;
    }
  }

  /** Está partido: arrasta-se, falha, e às vezes tropeça em três tiques seguidos. */
  #playClock(at: number): number {
    const { random } = this.#mixer;
    const fate = random();
    if (!this.#zone.clock || this.#mood === 'fight' || this.#mood === 'second') return at + 1;
    if (fate < 0.13) return at + 1.6 + random() * 2.2;
    const stutter = fate > 0.9 ? 3 : 1;
    for (let i = 0; i < stutter; i++) this.#distantTick(at + i * 0.13, (0.75 + random() * 0.25) / (1 + i * 0.5));
    return at + (stutter > 1 ? 1.5 : 1) * (0.9 + random() * 0.25);
  }

  #distantTick(at: number, gain: number): void {
    this.#low = !this.#low;
    const voice = this.#mixer.voice(this.#air, AMBIENT, { at, volume: clock * this.#zone.clock * gain, pan: 0.35, pitch: 0.72 });
    if (!voice) return;
    tick(voice, 0, 1, this.#low);
    // O eco nas fachadas é o que o põe longe.
    tick(voice, 0.21, 0.3, this.#low);
  }

  #playAround(clip: string, at: number): void {
    const { random } = this.#mixer;
    const buffer = this.#bank.pick(clip, random);
    if (!buffer) return;
    const placed = { at, volume: volumes.around * (0.6 + random() * 0.4), pan: random() * 1.6 - 0.8, pitch: 0.92 + random() * 0.16 };
    this.#mixer.voice(this.#mixer.buses.music, 0, placed)?.sample(buffer, 1);
  }

  #between(min: number, max: number): number {
    return min + this.#mixer.random() * (max - min);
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
    source.connect(filter).connect(gain).connect(this.#wind);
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
