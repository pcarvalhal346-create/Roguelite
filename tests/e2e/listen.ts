/** Corre dentro da página: toca cada som para um ficheiro em memória e mede-o. */
import { Bank } from '../../src/audio/bank.ts';
import { type EffectName, Mixer } from '../../src/audio/mixer.ts';
import { Music, TRACKS, soundOf, tracksOf } from '../../src/audio/music.ts';
import { bestiary } from '../../src/config/index.ts';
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

const bank = new Bank(TRACKS);

async function measure(seconds: number, play: (mixer: Mixer, ctx: OfflineAudioContext) => void): Promise<Level> {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE);
  let seed = 1;
  play(new Mixer(ctx, bank, () => (seed = (seed * 16807) % 2147483647) / 2147483647), ctx);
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

/** `only`: mede só estes efeitos, e as armas. */
export async function listen(only?: string[]): Promise<Record<string, Level>> {
  const levels: Record<string, Level> = {};
  // Estes não têm som próprio: dependem de quem os faz, e medem-se à parte.
  const borrowed = ['step', 'tread', 'impact', 'speak'];
  const names = (Object.keys(data.effects) as EffectName[]).filter((name) => !borrowed.includes(name) && (!only || only.includes(name)));
  await bank.load(new OfflineAudioContext(1, 1, RATE));
  // Aos poucos: cada medida abre a sua mesa de mistura, e todas juntas enchiam a memória.
  const waiting = [...names];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let name = waiting.shift(); name; name = waiting.shift()) {
      const effect = name;
      levels[effect] = await measure(5, (mixer) => mixer.play(effect));
    }
  }));
  /** Cada golpe de cada arma. */
  for (const [arm, blows] of Object.entries(data.blows)) {
    for (const [step, clip] of blows.entries()) levels[`${arm} ${step + 1}`] = await measure(3, (mixer) => mixer.play(step === blows.length - 1 ? 'finisher' : 'bolt', { clip }));
  }
  for (const [name, clip] of [['hands', 'doze-a-roda'], ['collapse', 'colapso-longo'], ['handStruck', 'mao-golpe-fecha']] as const) levels[clip] = await measure(5, (mixer) => mixer.play(name, { clip }));
  if (only) return levels;
  /** Cada inimigo com a sua voz, e cada um com o seu passo. */
  const event = { hit: 'impact', alert: 'alert', windup: 'slashWindup', rush: 'lungeWindup', death: 'death', step: 'tread' } as const;
  for (const [who, clips] of Object.entries(data.cast)) {
    for (const [what, clip] of Object.entries(clips)) levels[`${who} ${what}`] = await measure(5, (mixer) => mixer.play(event[what as keyof typeof event], { clip }));
  }
  for (const clip of ['passo-pedra', 'passo-erva']) levels[clip] = await measure(2, (mixer) => mixer.play('step', { clip }));
  for (const [who, voice] of Object.entries(data.speakers)) levels[who] = await measure(4, (mixer) => mixer.play('speak', { clip: typeof voice === 'string' ? voice : String(voice[0]) }));
  /** O pior momento possível: tudo a acontecer ao mesmo tempo. */
  const chaos = names.filter((name) => data.effects[name].bus !== 'ui' && !['rest', 'defeat', 'memory', 'levelUp', 'relic'].includes(name));
  levels.tudo = await measure(3, (mixer) => chaos.forEach((name, i) => mixer.play(name, { pan: i % 2 ? 0.5 : -0.5 })));
  // Um ambiente por cada música, e cada guardião com a dele por cima do adro.
  const places = [
    ...Object.keys(data.music.looks).map((look) => [look, soundOf({ look, enemies: [] })] as const),
    ...Object.keys(bestiary).filter((id) => bestiary[id]!.boss).map((id) => [id, soundOf({ look: 'court', enemies: [{ type: id, group: 1, at: { x: 0, z: 0 }, patrol: [] }] })] as const),
  ];
  const heard = new Set<string>();
  for (const [zone, sound] of places) {
    const { second } = sound;
    if (heard.has(tracksOf(sound).join())) continue;
    heard.add(tracksOf(sound).join());
    await bank.keep(tracksOf(sound));
    // Fora do tempo real, a música marca-se toda de uma vez.
    for (const mood of ['calm', 'fight', 'second'] as const) {
      if (mood === 'second' && !second) continue;
      levels[`música ${zone} ${mood}`] = await measure(20, (mixer) => {
        const music = new Music(mixer, bank);
        music.enter(sound);
        music.update(mood, 20);
      });
    }
  }
  return levels;
}
