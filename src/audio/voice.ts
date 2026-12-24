/** Contorno de um som. Tempos em segundos; `decay` é o tempo até deixar de se ouvir (-60 dB). */
export interface Shape {
  /** Atraso em relação ao início da voz. */
  at?: number;
  attack?: number;
  hold?: number;
  decay: number;
  gain: number;
  /** Cresce como um som gravado e tocado ao contrário: quase nada, e de repente tudo. */
  swell?: boolean;
  /** Oscilação do volume: ritmo inicial e final em Hz. */
  tremble?: [number, number];
}

export interface Tone extends Shape {
  wave?: OscillatorType;
  from: number;
  to?: number;
  /** Tempo que demora a ir de `from` a `to`. Por omissão, a duração inteira. */
  glide?: number;
  /** Passa-baixo por onde o tom sai, com deslize opcional. */
  lowpass?: [number, number];
}

export interface Noise extends Shape {
  filter?: BiquadFilterType;
  from: number;
  to?: number;
  glide?: number;
  q?: number;
}

/** Modo de vibração de um corpo: [razão da frequência, volume, duração], relativos ao golpe. */
export type Mode = readonly [ratio: number, gain: number, decay: number];

export interface Strike extends Omit<Shape, 'hold' | 'tremble'> {
  freq: number;
  body: readonly Mode[];
}

const SILENCE = 0.001;
/** Um corte seco faz um estalido; isto chega para não se ouvir. */
const CUT = 0.015;

export interface VoiceOptions {
  ctx: BaseAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  /** Desafinação comum em cents, somada à de cada oscilador. */
  bend: AudioNode | null;
  random: () => number;
  start: number;
  volume: number;
  pan: number;
  /** Multiplica todas as frequências. */
  pitch: number;
  priority: number;
}

/** Um som a tocar: cria os nós de que precisa e sabe quando acaba, para depois os soltar todos. */
export class Voice {
  readonly start: number;
  readonly priority: number;
  readonly random: () => number;
  end: number;
  /** Volume do que se sintetiza, quando há uma gravação por cima. */
  synth = 1;
  readonly #ctx: BaseAudioContext;
  readonly #noise: AudioBuffer;
  readonly #bend: AudioNode | null;
  readonly #pitch: number;
  readonly #out: GainNode;
  readonly #nodes: AudioNode[] = [];
  readonly #sources: AudioScheduledSourceNode[] = [];
  readonly #bent: AudioParam[] = [];

  constructor({ ctx, out, noise, bend, random, start, volume, pan, pitch, priority }: VoiceOptions) {
    this.#ctx = ctx;
    this.#noise = noise;
    this.#bend = bend;
    this.#pitch = pitch;
    this.start = start;
    this.end = start;
    this.priority = priority;
    this.random = random;
    this.#out = this.#keep(ctx.createGain());
    this.#out.gain.value = volume;
    if (pan) {
      const panner = this.#keep(ctx.createStereoPanner());
      panner.pan.value = pan;
      this.#out.connect(panner).connect(out);
    } else this.#out.connect(out);
  }

  /** Um oscilador que desliza. */
  tone({ wave = 'sine', from, to = from, glide, lowpass, ...shape }: Tone): this {
    const osc = this.#ctx.createOscillator();
    osc.type = wave;
    const { t0, t1, env } = this.#envelope(shape);
    this.#slide(osc.frequency, from, to, t0, glide ?? t1 - t0);
    if (this.#bend) {
      this.#bend.connect(osc.detune);
      this.#bent.push(osc.detune);
    }
    if (lowpass) {
      const filter = this.#keep(this.#ctx.createBiquadFilter());
      this.#slide(filter.frequency, lowpass[0], lowpass[1], t0, glide ?? t1 - t0);
      osc.connect(filter).connect(env);
    } else osc.connect(env);
    this.#run(osc, t0, t1);
    return this;
  }

  /** Ruído branco esculpido por um filtro que desliza. */
  noise({ filter = 'bandpass', from, to = from, glide, q = 1, ...shape }: Noise): this {
    const source = this.#ctx.createBufferSource();
    source.buffer = this.#noise;
    source.loop = true;
    const { t0, t1, env } = this.#envelope(shape);
    const biquad = this.#keep(this.#ctx.createBiquadFilter());
    biquad.type = filter;
    biquad.Q.value = q;
    this.#slide(biquad.frequency, from, to, t0, glide ?? t1 - t0);
    source.connect(biquad).connect(env);
    this.#run(source, t0, t1, this.random() * this.#noise.duration);
    return this;
  }

  /** Um golpe num corpo que ressoa: sino, ferro, pedra, cristal. */
  strike({ freq, body, gain, at = 0, attack = 0.002, decay, swell }: Strike): this {
    for (const [ratio, level, length] of body) {
      const mode = { from: freq * ratio, gain: gain * level, swell };
      if (swell) {
        // Ao contrário, o que se apagava primeiro é o que aparece por último.
        const rise = attack * Math.min(1, length);
        this.tone({ ...mode, at: at + attack - rise, attack: rise, decay });
      } else this.tone({ ...mode, at, attack, decay: decay * length });
    }
    return this;
  }

  /** Uma gravação, inteira. */
  sample(buffer: AudioBuffer, gain: number, at = 0): this {
    const source = this.#ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.#pitch;
    // Há browsers que não sabem desafinar gravações: nesses, o tempo lento só abafa.
    if (this.#bend && source.detune) {
      this.#bend.connect(source.detune);
      this.#bent.push(source.detune);
    }
    const level = this.#keep(this.#ctx.createGain());
    level.gain.value = gain;
    source.connect(level).connect(this.#out);
    this.#run(source, this.start + at, this.start + at + buffer.duration / this.#pitch);
    return this;
  }

  /** Cala-se já, sem estalido. */
  stop(at: number, fade = CUT): void {
    if (at + fade >= this.end) return;
    this.end = at + fade;
    const { gain } = this.#out;
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(0, this.end);
    for (const source of this.#sources) source.stop(this.end);
  }

  /** Desliga tudo do grafo. Sem isto, os nós acumulavam-se a cada golpe. */
  release(): void {
    for (const param of this.#bent) this.#bend?.disconnect(param);
    for (const node of this.#nodes) node.disconnect();
    this.#bent.length = this.#nodes.length = this.#sources.length = 0;
  }

  #envelope({ at = 0, attack = 0.002, hold = 0, decay, gain: asked, swell, tremble }: Shape) {
    const gain = asked * this.synth;
    const t0 = this.start + at;
    const peak = t0 + attack;
    const t1 = peak + hold + decay;
    const env = this.#keep(this.#ctx.createGain());
    env.gain.setValueAtTime(swell ? gain * SILENCE : 0, t0);
    if (swell) env.gain.exponentialRampToValueAtTime(gain, peak);
    else env.gain.linearRampToValueAtTime(gain, peak);
    if (hold) env.gain.setValueAtTime(gain, peak + hold);
    env.gain.exponentialRampToValueAtTime(gain * SILENCE, t1);
    if (tremble) {
      const chop = this.#keep(this.#ctx.createGain());
      const depth = this.#keep(this.#ctx.createGain());
      const lfo = this.#ctx.createOscillator();
      chop.gain.value = depth.gain.value = 0.5;
      lfo.frequency.setValueAtTime(tremble[0], t0);
      lfo.frequency.linearRampToValueAtTime(tremble[1], t1);
      lfo.connect(depth).connect(chop.gain);
      env.connect(chop).connect(this.#out);
      this.#run(lfo, t0, t1);
    } else env.connect(this.#out);
    return { t0, t1, env };
  }

  #slide(param: AudioParam, from: number, to: number, at: number, time: number): void {
    // Um som agudo tocado mais acima pode passar do que o browser aceita; lá em cima já ninguém ouve.
    const heard = (frequency: number) => Math.min(frequency * this.#pitch, param.maxValue);
    param.setValueAtTime(heard(from), at);
    if (to !== from) param.exponentialRampToValueAtTime(heard(to), at + time);
  }

  #run(source: AudioScheduledSourceNode, t0: number, t1: number, offset?: number): void {
    this.#keep(source);
    this.#sources.push(source);
    if (offset === undefined) source.start(t0);
    else (source as AudioBufferSourceNode).start(t0, offset);
    source.stop(t1);
    this.end = Math.max(this.end, t1);
  }

  #keep<N extends AudioNode>(node: N): N {
    this.#nodes.push(node);
    return node;
  }
}
