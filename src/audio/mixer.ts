import { clamp } from '../core/math.ts';
import data from '../data/audio.json' with { type: 'json' };
import type { Bank } from './bank.ts';
import { effects } from './effects.ts';
import { Voice } from './voice.ts';

export type Bus = 'music' | 'world' | 'player' | 'ui';
export type EffectName = keyof typeof data.effects;

export interface PlayOptions {
  /** -1 esquerda, 1 direita. */
  pan?: number;
  volume?: number;
  /** Duração do gesto que o som acompanha, para os que têm de acabar com ele. */
  duration?: number;
  /** Instante, dentro da preparação, em que a direção do ataque fica presa. */
  lock?: number;
  /** Gravação a usar em vez da habitual: cada inimigo tem a sua voz. */
  clip?: string;
  /** Tom, para a mesma gravação servir a mais do que uma pessoa. */
  pitch?: number;
  /** Quantas vezes este som já tocou. */
  take?: number;
}

interface EffectConfig {
  bus: string;
  volume: number;
  vary: number;
  gap: number;
  priority: number;
  /** Gravação que toca com a síntese, a que volume, e quanto fica desta. */
  clip?: string;
  gain?: number;
  synth?: number;
}

/** Prioridade da música: nunca cede o lugar a um efeito, nem acaba com a tentativa. */
export const AMBIENT = Infinity;

const OPEN = 18000;
/** Atraso e velocidade com que tudo se cala ou volta, sem estalidos. */
const FADE = 0.03;

/**
 * Barramentos, espaço e limite de vozes. Só precisa de um contexto de áudio, por isso
 * também corre num `OfflineAudioContext`, onde os sons se medem sem ouvidos.
 *
 *   mundo, música ─► filtro do tempo ─┐
 *   jogador ──────────────────────────┴─► jogo ─► saída ─► compressor
 *   interface ────────────────────────────────────┘
 */
export class Mixer {
  readonly ctx: BaseAudioContext;
  readonly random: () => number;
  readonly buses: Record<Bus, GainNode>;
  readonly #game: GainNode;
  /** O que se passa no mundo. Nos menus cala-se, e a música fica. */
  readonly #stages: readonly [world: GainNode, player: GainNode];
  readonly #master: GainNode;
  /** Quanto de cada mesa vai à sala, e quanto é o normal. */
  readonly #rooms: [send: GainNode, amount: number][];
  readonly #time: BiquadFilterNode;
  readonly #bend: ConstantSourceNode;
  readonly #noise: AudioBuffer;
  readonly #played = new Map<EffectName, { at: number; take: number }>();
  readonly #bank: Bank | null;
  #voices: Voice[] = [];
  /** Vozes cortadas a meio, à espera de se calarem. */
  #leaving: Voice[] = [];

  constructor(ctx: BaseAudioContext, bank: Bank | null = null, random: () => number = Math.random) {
    this.ctx = ctx;
    this.#bank = bank;
    this.random = random;
    const { limiter, buses, space } = data;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = limiter.threshold;
    compressor.knee.value = limiter.knee;
    compressor.ratio.value = limiter.ratio;
    compressor.attack.value = limiter.attack;
    compressor.release.value = limiter.release;
    // O compressor dos browsers sobe o volume por conta própria; isto repõe-no.
    compressor.connect(this.#gain(limiter.output, ctx.destination));
    this.#master = this.#gain(1, compressor);
    this.#game = this.#gain(1, this.#master);

    this.#time = ctx.createBiquadFilter();
    this.#time.frequency.value = OPEN;
    this.#time.connect(this.#game);
    this.#bend = ctx.createConstantSource();
    this.#bend.offset.value = 0;
    this.#bend.start();

    this.#stages = [this.#gain(1, this.#time), this.#gain(1, this.#game)];
    this.buses = {
      music: this.#gain(buses.music, this.#time),
      world: this.#gain(buses.world, this.#stages[0]),
      player: this.#gain(buses.player, this.#stages[1]),
      ui: this.#gain(buses.ui, this.#master),
    };

    const reverb = ctx.createConvolver();
    reverb.buffer = this.#echoes(space.seconds);
    reverb.connect(this.#game);
    // A música já traz a sua sala.
    this.#rooms = [[this.#gain(space.world, reverb), space.world], [this.#gain(space.player, reverb), space.player]];
    this.#stages.forEach((stage, i) => stage.connect(this.#rooms[i]![0]));

    this.#noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.#noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  }

  /** Debaixo de terra tudo volta das paredes. */
  set below(below: boolean) {
    for (const [send, amount] of this.#rooms) send.gain.setTargetAtTime(amount * (below ? data.space.below : 1), this.ctx.currentTime, 0.3);
  }

  get noise(): AudioBuffer {
    return this.#noise;
  }

  get voiceCount(): number {
    return this.#voices.length + this.#leaving.length;
  }

  /** Devolve `null` se o som não chegou a tocar: repetido, ou sem lugar para ele. */
  play(name: EffectName, options: PlayOptions = {}): Voice | null {
    const { bus, volume, vary, gap, priority, clip, gain = 1, synth = 1 }: EffectConfig = data.effects[name];
    const now = this.ctx.currentTime;
    const last = this.#played.get(name) ?? { at: -Infinity, take: -1 };
    // Dois sons iguais no mesmo instante só se somam em volume.
    if (now - last.at < gap) return null;
    const cents = (this.random() * 2 - 1) * vary;
    const voice = this.voice(this.buses[bus as Bus], priority, {
      volume: volume * (options.volume ?? 1) * (1 - this.random() * 0.12),
      pan: options.pan,
      pitch: 2 ** (cents / 1200) * (options.pitch ?? 1),
      bends: bus === 'world',
    });
    if (!voice) return null;
    const take = last.take + 1;
    this.#played.set(name, { at: now, take });
    const wanted = options.clip ?? clip;
    const buffer = wanted ? this.#bank?.pick(wanted, this.random) : null;
    if (buffer) {
      // As gravações já vêm com o volume certo; o `volume` é só para a síntese.
      voice.sample(buffer, gain / volume);
      voice.synth = synth;
    }
    if (voice.synth) effects[name]?.(voice, { take, ...options });
    return voice;
  }

  /** Uma voz vazia, se houver lugar. Cheio, sai a menos importante; entre iguais, a mais velha. */
  voice(
    out: AudioNode,
    priority: number,
    { at = this.ctx.currentTime, volume = 1, pan = 0, pitch = 1, bends = true }:
      { at?: number; volume?: number; pan?: number; pitch?: number; bends?: boolean } = {},
  ): Voice | null {
    this.sweep();
    if (this.#voices.length >= data.maxVoices) {
      const weakest = this.#voices.reduce((a, b) => (b.priority < a.priority ? b : a));
      if (weakest.priority > priority) return null;
      this.#voices.splice(this.#voices.indexOf(weakest), 1);
      this.#dismiss(weakest);
    }
    const voice = new Voice({
      ctx: this.ctx,
      out,
      noise: this.#noise,
      bend: bends ? this.#bend : null,
      random: this.random,
      start: at,
      volume,
      pan: clamp(pan, -1, 1),
      pitch,
      priority,
    });
    this.#voices.push(voice);
    return voice;
  }

  /** Solta as vozes que já acabaram. */
  sweep(): void {
    const now = this.ctx.currentTime;
    const sounding = (voice: Voice): boolean => {
      if (voice.end > now) return true;
      voice.release();
      return false;
    };
    this.#voices = this.#voices.filter(sounding);
    this.#leaving = this.#leaving.filter(sounding);
  }

  /** O som de tudo o que não é Lucius afunda durante `seconds` e volta a abrir. */
  sink(seconds: number): void {
    const { cutoff, cents, fall, rise } = data.slow;
    const now = this.ctx.currentTime;
    const { frequency } = this.#time;
    settle(frequency, now);
    frequency.exponentialRampToValueAtTime(cutoff, now + fall);
    frequency.setValueAtTime(cutoff, now + Math.max(fall, seconds));
    frequency.exponentialRampToValueAtTime(OPEN, now + Math.max(fall, seconds) + rise);
    const { offset } = this.#bend;
    settle(offset, now);
    offset.linearRampToValueAtTime(cents, now + fall);
    offset.setValueAtTime(cents, now + Math.max(fall, seconds));
    offset.linearRampToValueAtTime(0, now + Math.max(fall, seconds) + rise);
  }

  /** Outra tentativa: nada do que estava a soar passa para a seguinte. */
  reset(): void {
    const now = this.ctx.currentTime;
    for (const voice of this.#voices) if (voice.priority < AMBIENT) this.#dismiss(voice, 0.12);
    this.#voices = this.#voices.filter((voice) => voice.priority === AMBIENT);
    settle(this.#time.frequency, now);
    this.#time.frequency.exponentialRampToValueAtTime(OPEN, now + FADE);
    settle(this.#bend.offset, now);
    this.#bend.offset.linearRampToValueAtTime(0, now + FADE);
  }

  /** Abre ou fecha o mundo (nos menus só se ouvem a música e a interface) e a saída inteira. */
  open(world: boolean, master: boolean): void {
    for (const { gain } of this.#stages) gain.setTargetAtTime(world ? 1 : 0, this.ctx.currentTime, FADE);
    this.#master.gain.setTargetAtTime(master ? 1 : 0, this.ctx.currentTime, FADE);
  }

  /** Volumes escolhidos pelo jogador, por cima da mistura. */
  setVolumes(music: number, effects: number, time = FADE): void {
    // Ao quadrado: a meio da escala deve soar a metade.
    const share: Record<Bus, number> = { music: music ** 2, world: effects ** 2, player: effects ** 2, ui: effects ** 2 };
    for (const bus of Object.keys(share) as Bus[]) {
      this.buses[bus].gain.setTargetAtTime(data.buses[bus] * share[bus], this.ctx.currentTime, bus === 'music' ? time : FADE);
    }
  }

  #dismiss(voice: Voice, fade?: number): void {
    voice.stop(this.ctx.currentTime, fade);
    this.#leaving.push(voice);
  }

  #gain(value: number, to: AudioNode): GainNode {
    const node = this.ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  }

  /** Resposta de uma praça vazia: ruído que se apaga, com os agudos a morrer primeiro. */
  #echoes(seconds: number): AudioBuffer {
    const { ctx, random } = this;
    const length = Math.round(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < length; i++) {
        const age = i / length;
        smooth += (random() * 2 - 1 - smooth) * (0.75 * (1 - age) ** 2 + 0.05);
        samples[i] = smooth * 10 ** (-3 * age) * Math.min(1, i / 200);
      }
    }
    return buffer;
  }
}

/** Fixa um parâmetro onde está agora, para lhe dar outro destino sem saltos. */
function settle(param: AudioParam, now: number): void {
  const { value } = param;
  param.cancelScheduledValues(now);
  param.setValueAtTime(value, now);
}
