/** Um Chromium verdadeiro a servir a build final. */
import { createRequire } from 'node:module';
import { build, preview } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
export const SHOTS = 'test-results';
/** Com `PORT` diferente podem correr dois grupos ao mesmo tempo, e com `DIST` experimenta-se outra build. */
const PORT = Number(process.env.PORT ?? 4199);
const DIST = process.env.DIST ?? 'dist';

const server = await preview({ build: { outDir: DIST }, preview: { port: PORT, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required'],
});

export async function close(): Promise<void> {
  await browser.close();
  await server.close();
}

/** Conta os nós de áudio que continuam ligados, para se dar por fugas. */
function watchAudio(): void {
  const audio = { nodes: new Set<unknown>(), context: null as AudioContext | null };
  Object.assign(window, { audio });
  const { connect, disconnect } = AudioNode.prototype;
  AudioNode.prototype.connect = function (this: AudioNode, ...args: any[]) {
    audio.nodes.add(this);
    audio.context = this.context as AudioContext;
    return (connect as any).apply(this, args);
  } as any;
  AudioNode.prototype.disconnect = function (this: AudioNode, ...args: any[]) {
    if (args.length === 0) audio.nodes.delete(this);
    return (disconnect as any).apply(this, args);
  } as any;
}

/** Começa uma partida. Com `story` fica no início do prólogo; sem ele, salta-o. */
export async function open(width: number, height: number, touch = false, story = false): Promise<{ page: any; problems: string[] }> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e: Error) => problems.push(e.message));
  page.on('console', (m: any) => {
    // Aviso do desenho por software ao tirar imagens; não vem do jogo.
    if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) problems.push(m.text());
  });
  await page.addInitScript(watchAudio);
  await page.goto(`http://localhost:${PORT}/?debug&quality=low`);
  const press = touch ? 'tap' : 'click';
  await page.getByRole('button', { name: 'Begin' })[press]();
  if (!story) await page.getByRole('button', { name: 'Skip' })[press]();
  return { page, problems };
}

/** Compila um ficheiro de testes e põe-no na página, com o nome dado. */
export async function inject(page: any, entry: string, name: string): Promise<void> {
  const { output } = [
    await build({ configFile: false, logLevel: 'error', build: { write: false, lib: { entry, formats: ['iife'], name } } }),
  ].flat()[0] as { output: { code: string }[] };
  await page.addScriptTag({ content: output[0]!.code });
}

export const state = (page: any): Promise<any> =>
  page.evaluate(() => {
    const { world, mode, progress } = (window as any).lucius;
    const { player, stats, phase, enemies } = world;
    const { nodes, context } = (window as any).audio;
    return {
      mode, phase, zone: world.zone.id, place: progress.place, story: progress.story, skills: [...player.skills], stats: { ...stats }, health: player.health, pos: { ...player.pos }, rewindCooldown: player.rewindCooldown,
      enemies: enemies.length, audio: context?.state ?? 'none', audioNodes: nodes.size,
    };
  });
