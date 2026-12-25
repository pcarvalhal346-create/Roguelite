/** Os ficheiros de som, feitos por `tools/audio`. Um nome pode ter várias tomadas: `passo-pedra-1`, `passo-pedra-2`… */
const FILES = import.meta.glob<string>('./bank/*.mp3', { eager: true, query: '?url', import: 'default' });

/** A música não precisa de mais, e assim ocupa um terço menos de memória. */
const TRACK_RATE = 32000;
/** Quantos ficheiros se abrem ao mesmo tempo: mais do que isto e um telemóvel engasga-se. */
const LANES = 4;

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1, -4);
const URLS = new Map(Object.entries(FILES).map(([path, url]) => [nameOf(path), url]));

export class Bank {
  readonly #takes = new Map<string, AudioBuffer[]>();
  readonly #last = new Map<string, number>();
  readonly #tracks = new Map<string, AudioBuffer | null>();
  readonly #music: ReadonlySet<string>;

  constructor(music: Iterable<string>) {
    this.#music = new Set(music);
  }

  /** Abre todos os sons curtos. Enquanto não chegam, os efeitos soam só com a síntese. */
  async load(ctx: BaseAudioContext): Promise<void> {
    const names = [...URLS.keys()].filter((name) => !this.#music.has(name)).sort();
    const lane = async () => {
      for (let name = names.shift(); name; name = names.shift()) {
        const buffer = await decode(ctx, name);
        if (!buffer) continue;
        const group = name.replace(/-\d+$/, '');
        this.#takes.set(group, [...(this.#takes.get(group) ?? []), buffer]);
      }
    };
    await Promise.all(Array.from({ length: LANES }, lane));
  }

  /** Uma tomada ao calhas, mas nunca a mesma duas vezes seguidas. */
  pick(name: string, random: () => number): AudioBuffer | null {
    const takes = this.#takes.get(name);
    if (!takes) return null;
    const last = this.#last.get(name);
    let next = Math.floor(random() * (last === undefined || takes.length < 2 ? takes.length : takes.length - 1));
    if (takes.length > 1 && last !== undefined && next >= last) next++;
    this.#last.set(name, next);
    return takes[next]!;
  }

  /** Só ficam abertas as músicas da zona: cada uma são vários megabytes. */
  async keep(names: Iterable<string>): Promise<void> {
    const wanted = new Set(names);
    for (const name of this.#tracks.keys()) if (!wanted.has(name)) this.#tracks.delete(name);
    for (const name of wanted) {
      if (this.#tracks.has(name)) continue;
      this.#tracks.set(name, null);
      const buffer = await decode(new OfflineAudioContext(2, 1, TRACK_RATE), name);
      if (this.#tracks.has(name)) this.#tracks.set(name, buffer);
    }
  }

  track(name: string): AudioBuffer | null {
    return this.#tracks.get(name) ?? null;
  }
}

async function decode(ctx: BaseAudioContext, name: string): Promise<AudioBuffer | null> {
  try {
    return await ctx.decodeAudioData(await bytes(URLS.get(name)!));
  } catch {
    // Falta um som, não falta o jogo.
    return null;
  }
}

/** Na versão de uma página só, os ficheiros vêm dentro do próprio código. */
async function bytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  const text = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out.buffer;
}
