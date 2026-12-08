/**
 * Teste headless: sobe o build (vite preview), percorre menu → hub → run → combate → chefe →
 * modais → resultados, com 300 inimigos para medir desempenho. Falha se houver qualquer erro
 * no console ou exceção na página.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// Playwright: dependência local, ou a instalação global da máquina
async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    const root = execSync('npm root -g').toString().trim();
    return createRequire(`${root}/`)('playwright');
  }
}
const { chromium } = await loadPlaywright();

const PORT = 4179;
const URL = `http://127.0.0.1:${PORT}/`;
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let ok = false;
try {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(URL);
      if (r.ok) break;
    } catch { /* aguardando */ }
    await sleep(250);
  }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}\n${e.stack ?? ''}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

  await page.goto(URL);
  const active = (key) => page.evaluate((k) => window.__game?.scene.isActive(k), key);
  const waitScene = async (key, ms = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (await active(key)) return;
      await sleep(200);
    }
    throw new Error(`cena ${key} não ficou ativa`);
  };
  const shot = (name) => page.screenshot({ path: `test-results/${name}.png` });
  const step = (name) => console.log(`· ${name}`);

  await waitScene('Menu');
  const renderer = await page.evaluate(() => window.__game.renderer.type);
  if (renderer !== 2) errors.push(`renderer não é WebGL (${renderer})`);
  await page.mouse.click(640, 600);
  await sleep(800);
  await shot('01-menu');
  step('menu ok');

  // hub
  await page.evaluate(() => window.__game.scene.getScene('Menu').scene.start('Game', { mode: 'hub' }));
  await waitScene('Hud');
  await sleep(1500);
  await page.evaluate(() => { window.__ossuario.Input.moveX = 1; });
  await sleep(600);
  await page.evaluate(() => { window.__ossuario.Input.moveX = 0; });
  await shot('02-hub');
  for (const m of ['Forge', 'Library']) {
    await page.evaluate((k) => window.__game.scene.getScene('Game').openModal(k), m);
    await sleep(700);
    await shot(`03-${m.toLowerCase()}`);
    await page.evaluate((k) => window.__game.scene.getScene(k).close(), m);
    await sleep(300);
  }
  step('hub + forja + biblioteca ok');

  // run: sala de combate
  const startRoom = async (index) => {
    await page.evaluate((i) => {
      const { Run } = window.__ossuario;
      if (i >= 0) Run.data.roomIndex = i;
      window.__game.scene.getScene('Game').scene.restart({ mode: 'run' });
    }, index);
    await sleep(1500);
    await waitScene('Hud');
  };
  await page.evaluate(() => {
    const { Run } = window.__ossuario;
    Run.start('sineira', 0);
    for (const id of ['lance', 'scythe', 'spikes', 'coldflame', 'wax', 'lightning']) Run.data.skills.push({ id, level: 5 });
    Run.data.passives.push({ id: 'quantidade', level: 2 }, { id: 'eco', level: 2 });
    Run.data.relics.push('cruz_rubra', 'camafeu_laranja', 'olho_magenta', 'anel_rubro');
    Run.recalc();
  });
  await startRoom(0);
  const wiggle = async (ms) => {
    const t0 = Date.now();
    let a = 0;
    while (Date.now() - t0 < ms) {
      a += 0.7;
      await page.evaluate((ang) => {
        const I = window.__ossuario.Input;
        I.moveX = Math.cos(ang);
        I.moveY = Math.sin(ang);
        if (Math.random() < 0.2) I.dash = true;
      }, a);
      await sleep(250);
    }
    await page.evaluate(() => { window.__ossuario.Input.moveX = 0; window.__ossuario.Input.moveY = 0; });
  };
  // tutorial da primeira partida: aparece no início e avança com a jogada
  await sleep(600);
  await shot('04a-tutorial');
  const tut0 = await page.evaluate(() => window.__ossuario.Save.meta.tutorial);
  await wiggle(12000);
  await shot('04-combate');
  const tut1 = await page.evaluate(() => window.__ossuario.Save.meta.tutorial);
  if (!(tut0 === 0 && tut1 >= 2)) errors.push(`tutorial não avançou (${tut0} → ${tut1})`);
  step(`combate ok (tutorial ${tut0} → ${tut1})`);

  // desempenho: 300 inimigos
  const perf = await page.evaluate(async () => {
    const g = window.__game.scene.getScene('Game');
    const w = g.w;
    const ids = ['acolito', 'rato', 'morcego', 'carnical', 'fiel'];
    for (let i = 0; i < 300; i++) {
      const a = (i / 300) * Math.PI * 2;
      const p = w.grid.nearestFree(w.player.x + Math.cos(a) * (180 + (i % 5) * 30), w.player.y + Math.sin(a) * (140 + (i % 5) * 20));
      const e = w.enemies.spawn(ids[i % ids.length], p.x, p.y, {});
      e.hp = e.maxHp = 1e6;
    }
    w.player.invuln = 999;
    const sys = g.sys;
    const orig = sys.sceneUpdate;
    const logic = [];
    sys.sceneUpdate = (t, d) => {
      const t0 = performance.now();
      orig.call(g, t, d);
      logic.push(performance.now() - t0);
    };
    const frames = [];
    let last = performance.now();
    await new Promise((res) => {
      const tick = () => {
        const now = performance.now();
        frames.push(now - last);
        last = now;
        if (frames.length < 240) requestAnimationFrame(tick);
        else res();
      };
      requestAnimationFrame(tick);
    });
    sys.sceneUpdate = orig;
    frames.sort((a, b) => a - b);
    const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
    const logicAvg = logic.reduce((a, b) => a + b, 0) / Math.max(1, logic.length);
    return { alive: w.enemies.alive, logicMs: +logicAvg.toFixed(2), avgMs: avg, p95: frames[Math.floor(frames.length * 0.95)], fx: w.fx.count, pickups: w.pickups.count };
  });
  console.log('  desempenho (300 inimigos, Chromium headless com SwiftShader/CPU):', JSON.stringify(perf));
  await shot('05-horda');
  await page.evaluate(() => window.__game.scene.getScene('Game').w.room.clear());
  await sleep(2500);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game');
    const it = g.w.room.interactables.find((q) => q.kind === 'chest');
    if (it) it.use();
  });
  await sleep(800);
  await shot('06-portas');
  // atravessa uma porta de verdade: a sala seguinte deve carregar
  {
    const before = await page.evaluate(() => window.__ossuario.Run.data.roomIndex);
    // zera os níveis pendentes antes de fechar: senão o próximo nível reabre o modal
    await page.evaluate(() => { window.__game.scene.getScene('Game').w.pickups.pendingLevels = 0; });
    for (let i = 0; i < 4 && (await active('LevelUp')); i++) {
      await page.evaluate(() => window.__game.scene.getScene('LevelUp').close());
      await sleep(300);
    }
    await page.evaluate(() => {
      const w = window.__game.scene.getScene('Game').w;
      w.pickups.pendingLevels = 0;
      const d = w.room.doors.find((q) => q.open);
      w.player.place(d.x, 3 * 32);
      window.__ossuario.Input.moveY = -1;
    });
    await sleep(2500);
    await page.evaluate(() => { window.__ossuario.Input.moveY = 0; });
    const after = await page.evaluate(() => window.__ossuario.Run.data.roomIndex);
    if (after !== before + 1) errors.push(`porta não levou à sala seguinte (${before} → ${after})`);
    const saved = await page.evaluate(() => window.__ossuario.Save.loadRun()?.roomIndex);
    if (saved !== after) errors.push('run não foi salva ao entrar na sala');
  }
  step('purificação + baú + portas + troca de sala + save ok');

  // modais
  await page.evaluate(() => window.__game.scene.getScene('Game').openModal('LevelUp'));
  await sleep(1000);
  await shot('07-levelup');
  {
    const lvl0 = await page.evaluate(() => JSON.stringify(window.__ossuario.Run.data.skills) + JSON.stringify(window.__ossuario.Run.data.passives) + window.__ossuario.Run.data.evolutions.length);
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
    await sleep(500);
    const lvl1 = await page.evaluate(() => JSON.stringify(window.__ossuario.Run.data.skills) + JSON.stringify(window.__ossuario.Run.data.passives) + window.__ossuario.Run.data.evolutions.length);
    if (lvl0 === lvl1) errors.push('toque na carta de nível não aplicou a escolha');
    if (await active('LevelUp')) await page.evaluate(() => window.__game.scene.getScene('LevelUp').close());
  }
  await sleep(300);
  for (const m of ['Pause', 'Shop', 'Event']) {
    await page.evaluate((k) => window.__game.scene.getScene('Game').openModal(k), m);
    await sleep(700);
    await shot(`08-${m.toLowerCase()}`);
    await page.evaluate((k) => window.__game.scene.getScene(k).close(), m);
    await sleep(300);
  }
  await page.evaluate(() => {
    window.__game.scene.getScene('Game').scene.pause();
    window.__game.scene.getScene('Game').scene.launch('Options', { from: 'Game' });
  });
  await sleep(700);
  await shot('09-options');
  await page.evaluate(() => {
    window.__game.scene.getScene('Options').scene.stop();
    window.__game.scene.getScene('Game').scene.resume();
  });
  step('modais ok');

  // salas especiais e todas as salas de combate de cada andar
  for (const floor of [1, 2, 3]) {
    await page.evaluate((f) => {
      const { Run } = window.__ossuario;
      Run.data.floor = f;
      Run.planFloor();
      Run.recalc();
    }, floor);
    for (let i = 0; i < 7; i++) {
      await startRoom(i);
      await wiggle(1200);
    }
    await shot(`10-andar${floor}`);
    // chefe
    await startRoom(7);
    await page.evaluate(() => { window.__game.scene.getScene('Game').w.player.invuln = 9999; });
    await sleep(2500);
    await wiggle(9000);
    await shot(`11-chefe${floor}`);
    await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game');
      const w = g.w;
      if (g.sys.isActive() && w.boss && !w.boss.dead) {
        w.boss.body.hp = 1;
        w.enemies.hit(w.boss.body, 50, { source: 'test', raw: true });
      }
    });
    await sleep(4000);
    step(`andar ${floor} + chefe ok`);
  }

  // resultados
  await page.evaluate(() => window.__game.scene.getScene('Game').finish(true));
  await waitScene('Results', 8000);
  await sleep(2500);
  await shot('12-resultados');
  step('resultados ok');

  await browser.close();
  ok = errors.length === 0;
} catch (e) {
  errors.push(`teste: ${e.stack ?? e}`);
} finally {
  server.kill();
}
if (errors.length) {
  console.error(`\n${errors.length} erro(s):`);
  for (const e of errors.slice(0, 30)) console.error(' -', e);
  process.exit(1);
}
console.log(ok ? '\nOK: zero erros.' : 'falhou');
