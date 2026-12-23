/**
 * Joga a build final num Chromium verdadeiro: `npm run build && npm run test:e2e`.
 * Precisa do Playwright (não é dependência do projeto): `npm i --no-save playwright && npx playwright install chromium`.
 * As imagens ficam em test-results/.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build, preview } from 'vite';
import { gameConfig } from '../../src/config/index.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = 'test-results';
mkdirSync(SHOTS, { recursive: true });

const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function open(width: number, height: number): Promise<{ page: any; problems: string[] }> {
  const page = await browser.newPage({ viewport: { width, height } });
  const problems: string[] = [];
  page.on('pageerror', (e: Error) => problems.push(e.message));
  page.on('console', (m: any) => {
    // Aviso do desenho por software ao tirar imagens; não vem do jogo.
    if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) problems.push(m.text());
  });
  await page.goto('http://localhost:4199/?debug');
  await page.getByRole('button', { name: 'Começar' }).click();
  return { page, problems };
}

const state = (page: any): Promise<any> =>
  page.evaluate(() => {
    const { world, mode } = (window as any).lucius;
    const { player, stats, phase, enemies } = world;
    return { mode, phase, stats: { ...stats }, health: player.health, pos: { ...player.pos }, enemies: enemies.length };
  });

/** Menus e controlos básicos, com o rato e o teclado do Playwright. */
async function menus(): Promise<void> {
  const { page, problems } = await open(640, 360);
  await page.keyboard.press('Escape');
  const paused = await state(page);
  assert.equal(paused.mode, 'paused');
  await page.waitForTimeout(300);
  assert.equal((await state(page)).stats.time, paused.stats.time, 'em pausa o tempo não anda');
  await page.screenshot({ path: `${SHOTS}/pausa.png` });
  await page.getByRole('button', { name: 'Continuar' }).click();
  assert.equal((await state(page)).mode, 'playing');

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal((await state(page)).mode, 'paused', 'perder o foco pausa o jogo');
  await page.keyboard.press('Escape');

  // Um clique direito leva Lucius ao ponto do chão que está debaixo do cursor.
  const goal = { x: 3, z: 0.5 };
  const { x, y } = await page.evaluate((g: any) => (window as any).lucius.view.camera.worldToScreen(g, 0), goal);
  await page.mouse.click(x, y, { button: 'right' });
  await page.waitForFunction(() => (window as any).lucius.world.player.moveTarget === null, null, { timeout: 8000 });
  const { pos } = await state(page);
  assert.ok(Math.hypot(pos.x - goal.x, pos.z - goal.z) < 0.7, `parou em ${JSON.stringify(pos)}`);

  await page.evaluate(() => (window as any).lucius.world.hurtPlayer(1e6));
  await page.getByRole('button', { name: 'Tentar de novo' }).waitFor();
  await page.screenshot({ path: `${SHOTS}/derrota.png` });
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  const fresh = await state(page);
  assert.equal(fresh.health, gameConfig.player.maxHealth);
  assert.equal(fresh.enemies, gameConfig.zone.enemies.length);
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ menus, pausa, foco, movimento por clique, derrota e recomeço');
}

/** Uma partida inteira, do título ao ecrã de vitória. */
async function fullRun(skill: string, seed: number): Promise<void> {
  const { output } = [
    await build({
      configFile: false,
      logLevel: 'error',
      build: { write: false, lib: { entry: 'tests/e2e/driver.ts', formats: ['iife'], name: 'driver' } },
    }),
  ].flat()[0] as { output: { code: string }[] };
  const { page, problems } = await open(800, 450);
  await page.addScriptTag({ content: output[0]!.code });
  await page.evaluate(
    ([s, n]: [string, number]) => void (window as any).driver.drive((window as any).lucius, s, n),
    [skill, seed],
  );
  let result = await state(page);
  for (let i = 0; result.phase === 'playing' && result.stats.time < 120; i++) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/jogo-${String(i).padStart(2, '0')}.png` });
    result = await state(page);
  }
  const { stats } = result;
  console.log(
    `  ${skill}: ${result.phase} em ${stats.time.toFixed(0)} s, dano sofrido ${stats.damageTaken}, ` +
      `${stats.hits}/${stats.shots} tiros certeiros, ${stats.evaded} golpes evitados`,
  );
  assert.equal(result.phase, 'won', 'um bom jogador acaba a zona com rato e teclado');
  await page.getByRole('button', { name: 'Jogar outra vez' }).waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/vitoria.png` });
  assert.deepEqual(problems, []);
  console.log('✓ zona completa jogada do início ao fim, sem erros na consola');
}

try {
  await menus();
  await fullRun('experiente', 3);
} finally {
  await browser.close();
  await server.close();
}
