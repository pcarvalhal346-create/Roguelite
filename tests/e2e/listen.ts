/** Corre dentro da página: toca cada som para um ficheiro em memória e mede-o. */
import { type EffectName, Mixer, type PlayOptions } from '../../src/audio/mixer.ts';
import { Music } from '../../src/audio/music.ts';
import data from '../../src/data/audio.json' with { type: 'json' };

const RATE = 44100;

export interface Level {
  /** Pico, de 0 a 1. Acima de 1 distorce. */
  peak: number;
  /** Volume dos 0,4 s mais fortes, em decibéis, com os graves a pesar menos, como no ouvido (ITU-R BS.1770). */
  loud: number;
  /** Segundos até ficar abaixo de um centésimo do pico. */
  length: number;
  broken: boolean;
}

async function measure(seconds: number, play: (mixer: Mixer, ctx: OfflineAudioContext) => void): Promise<Level> {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE);
  let seed = 1;
  play(new Mixer(ctx, () => (seed = (seed * 16807) % 2147483647) / 2147483647), ctx);
  const audio = await ctx.startRendering();
  const [left, right] = [audio.getChannelData(0), audio.getChannelData(1)];
  const heard = await asHeard(audio);
  const [earLeft, earRight] = [heard.getChannelData(0), heard.getChannelData(1)];
  let [peak, last, best, sum, broken] = [0, 0, 0, 0, false];
  const span = Math.round(RATE * 0.4);
  const energy = (i: number) => earLeft[i]! ** 2 + earRight[i]! ** 2;
  for (let i = 0; i < left.length; i++) {
    const loudest = Math.max(Math.abs(left[i]!), Math.abs(right[i]!));
    if (!Number.isFinite(loudest)) broken = true;
    peak = Math.max(peak, loudest);
    sum += energy(i) - (i >= span ? energy(i - span) : 0);
    best = Math.max(best, sum);
  }
  for (let i = 0; i < left.length; i++) if (Math.abs(left[i]!) > peak / 100) last = i;
  return { peak, loud: 10 * Math.log10(best / span + 1e-12), length: last / RATE, broken };
}

/** O ouvido quase não liga aos graves mais fundos e é mais sensível aos agudos. */
function asHeard(audio: AudioBuffer): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, audio.length, RATE);
  const source = ctx.createBufferSource();
  source.buffer = audio;
  const shelf = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1680, gain: 4 });
  const floor = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 38, Q: -6 });
  source.connect(shelf).connect(floor).connect(ctx.destination);
  source.start();
  return ctx.startRendering();
}

export async function listen(): Promise<Record<string, Level>> {
  const levels: Record<string, Level> = {};
  const names = Object.keys(data.effects) as EffectName[];
  await Promise.all(names.map(async (name) => {
    levels[name] = await measure(5, (mixer) => mixer.play(name));
  }));
  /** O pior momento possível: tudo a acontecer ao mesmo tempo. */
  levels.tudo = await measure(3, (mixer) => {
    const all: PlayOptions[] = [{ pan: -0.5 }, { pan: 0.5 }];
    names.forEach((name, i) => mixer.play(name, all[i % 2]));
  });
  for (const fighting of [false, true]) {
    // Fora do tempo real, a música marca-se toda de uma vez.
    levels[fighting ? 'música em combate' : 'música'] = await measure(30, (mixer) => new Music(mixer).update(fighting, 30));
  }
  return levels;
}
