/**
 * Joga a build final num Chromium verdadeiro: `npm run build && npm run test:e2e`.
 * Precisa do Playwright (não é dependência do projeto): `npm i --no-save playwright && npx playwright install chromium`.
 * As imagens ficam em test-results/.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { story } from '../../src/campaign/atlas.ts';
import { campaign, gameConfig } from '../../src/config/index.ts';
import { STORY } from '../../src/story/index.ts';
import { close, inject, open, SHOTS, state } from './browser.ts';
import type { Level } from './listen.ts';

mkdirSync(SHOTS, { recursive: true });

/** Menus e controlos básicos, com o rato e o teclado do Playwright. */
async function menus(): Promise<void> {
  const { page, problems } = await open(640, 360);
  await page.keyboard.press('Escape');
  const paused = await state(page);
  assert.equal(paused.mode, 'paused');
  await page.waitForTimeout(300);
  assert.equal((await state(page)).stats.time, paused.stats.time, 'em pausa o tempo não anda');
  await page.screenshot({ path: `${SHOTS}/pausa.png` });
  // Só com o teclado: definições, tremor desligado, voltar, continuar.
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
  const shake = page.getByRole('spinbutton', { name: 'Camera Shake' });
  const difficulty = page.getByRole('spinbutton', { name: 'Difficulty' });
  await page.keyboard.press('ArrowRight');
  assert.equal(await difficulty.getAttribute('aria-valuetext'), 'Merciless');
  assert.equal(await page.evaluate(() => (window as any).lucius.world.trial.name), 'Merciless', 'a dificuldade muda a meio do jogo');
  await page.keyboard.press('ArrowLeft');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await shake.getAttribute('aria-valuetext'), 'Off');
  assert.equal(await page.evaluate(() => (window as any).lucius.view.camera.shakeScale), 0, 'a definição chega à câmara');
  await page.screenshot({ path: `${SHOTS}/definicoes.png` });
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'paused', 'Esc nas definições volta à pausa, e não ao jogo');
  await page.getByRole('button', { name: 'Continue' }).click();
  assert.equal((await state(page)).mode, 'playing');

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal((await state(page)).mode, 'paused', 'perder o foco pausa o jogo');
  // Um clique no fundo tira o foco ao menu; o Enter continua a valer.
  await page.mouse.click(600, 60);
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).mode, 'playing', 'Enter escolhe o que o ponteiro marca');

  // Um clique no mapa pequeno abre a zona inteira: o jogo espera, e não sai tiro nenhum.
  const { shots } = (await state(page)).stats;
  const sheet = page.locator('.chart-sheet.on');
  await page.locator('.chart-face').click();
  await sheet.waitFor();
  assert.equal((await state(page)).mode, 'paused', 'lê-se o mapa com o jogo parado');
  assert.match(await page.locator('.chart-sheet .walked').innerText(), /^\d+% explored$/);
  await page.screenshot({ path: `${SHOTS}/mapa.png` });
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'detached' });
  await page.keyboard.press('Tab');
  await sheet.waitFor();
  await page.getByRole('button', { name: 'Close' }).click();
  assert.equal((await state(page)).mode, 'playing', 'fechar o mapa volta ao jogo');
  assert.equal((await state(page)).stats.shots, shots, 'mexer no mapa não ataca');

  // Um clique direito leva Lucius ao ponto do chão que está debaixo do cursor.
  const goal = { x: 3, z: 0.5 };
  const { x, y } = await page.evaluate((g: any) => (window as any).lucius.view.camera.worldToScreen(g, 0), goal);
  await page.mouse.click(x, y, { button: 'right' });
  await page.waitForFunction(
    (g: any) => {
      const { player } = (window as any).lucius.world;
      return player.moveTarget === null && Math.hypot(player.pos.x - g.x, player.pos.z - g.z) < 0.7;
    },
    goal,
    { timeout: 40000 },
  );

  await page.keyboard.press('e');
  await page.waitForFunction(() => (window as any).lucius.world.player.rewindCooldown > 0, null, { timeout: 20000 });

  // O Rewind protege enquanto dura e mais uns instantes; este golpe é para acertar.
  await page.waitForFunction(() => (window as any).lucius.world.hurtPlayer(1e6), null, { timeout: 40000 });
  await page.getByRole('button', { name: 'Try Again' }).waitFor();
  await page.screenshot({ path: `${SHOTS}/derrota.png` });
  await page.getByRole('button', { name: 'Try Again' }).click();
  const fresh = await state(page);
  assert.equal(fresh.health, gameConfig.player.maxHealth);
  assert.equal(fresh.enemies, gameConfig.zone.enemies.length);

  // À terceira queda seguida no mesmo sítio, a dificuldade abaixo está ali à mão.
  const softer = page.getByRole('button', { name: 'Try Again on Gentle' });
  for (const offered of [0, 1]) {
    await page.waitForFunction(() => (window as any).lucius.world.hurtPlayer(1e6), null, { timeout: 40000 });
    await page.getByRole('button', { name: 'Try Again', exact: true }).waitFor();
    assert.equal(await softer.count(), offered);
    if (!offered) await page.getByRole('button', { name: 'Try Again', exact: true }).click();
  }
  await page.screenshot({ path: `${SHOTS}/derrota-tres.png` });
  await softer.click();
  assert.equal((await state(page)).health, gameConfig.player.maxHealth);
  assert.ok(await page.evaluate(() => (window as any).lucius.world.trial.damage < 1), 'a dificuldade não mudou');
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ menus, pausa, foco, movimento por clique, Rewind, derrota, recomeço e a saída para quem cai três vezes');
}

/** Toques verdadeiros, pelo sistema de entrada do browser, com vários dedos ao mesmo tempo. */
async function phone(width: number, height: number): Promise<void> {
  const { page, problems } = await open(width, height, true);
  const session = await page.context().newCDPSession(page);
  const touch = (type: string, ...points: [id: number, x: number, y: number][]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const centre = async (role: string): Promise<[number, number]> => {
    const box = await page.locator(`[data-touch=${role}]`).boundingBox();
    assert.ok(Math.min(box.width, box.height) >= 56, `${role} é pequeno demais para um dedo`);
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, `${role} fora do ecrã`);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  // O que Lucius ainda não recordou não pode aparecer como botão.
  for (const [role, learnt] of [['debt', false], ['stasis', false], ['collapse', false], ['grasp', false], ['dodge', true]] as const)
    assert.equal(await page.locator(`[data-touch=${role}]`).isVisible(), learnt, `botão ${role}`);
  const stick: [number, number, number] = [1, width * 0.2, height * 0.72 - 50];
  const start = await state(page);
  await touch('touchStart', [1, width * 0.2, height * 0.72]);
  await touch('touchMove', stick);
  await page.waitForFunction(
    (from: any) => {
      const { pos } = (window as any).lucius.world.player;
      return Math.hypot(pos.x - from.x, pos.z - from.z) > 1;
    },
    start.pos,
    { timeout: 40000 },
  );

  await touch('touchStart', stick, [2, ...(await centre('attack'))]);
  await page.waitForFunction(() => (window as any).lucius.world.stats.shots > 0, null, { timeout: 40000 });
  await page.screenshot({ path: `${SHOTS}/telemovel-${width}x${height}.png` });
  await touch('touchEnd', stick);
  await touch('touchStart', stick, [3, ...(await centre('rewind'))]);
  await page.waitForFunction(() => (window as any).lucius.world.player.rewindCooldown > 0, null, { timeout: 40000 });
  await touch('touchEnd');
  // O mapa pequeno abre-se com o dedo, e a folha cabe no ecrã.
  await page.locator('.chart-face').tap();
  const folha = await page.locator('.chart-sheet.on section').boundingBox();
  assert.ok(folha.x >= 0 && folha.y >= 0 && folha.x + folha.width <= width && folha.y + folha.height <= height, 'o mapa cabe no ecrã');
  await page.screenshot({ path: `${SHOTS}/telemovel-mapa-${width}x${height}.png` });
  await page.getByRole('button', { name: 'Close' }).tap();
  assert.equal((await state(page)).mode, 'playing');
  await touch('touchStart', [4, ...(await centre('pause'))]);
  await touch('touchEnd');
  assert.equal((await state(page)).mode, 'paused');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/telemovel-pausa-${width}x${height}.png` });
  // Nada fica fora do ecrã nem precisa de deslocar a página para se chegar aos botões.
  for (const button of await page.getByRole('button').all()) {
    const box = await button.boundingBox();
    if (box) assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height);
  }
  await page.getByRole('button', { name: 'Settings' }).tap();
  await page.waitForTimeout(500);
  for (const control of await page.locator('.stop button, .stop input, .stop [role=spinbutton]').all()) {
    const box = await control.boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, 'as definições cabem no ecrã');
    assert.ok(box.height >= 40, 'as definições usam-se com o dedo');
  }
  await page.getByRole('button', { name: 'Back' }).tap();
  await page.getByRole('button', { name: 'Continue' }).tap();
  assert.equal((await state(page)).mode, 'playing');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ telemóvel de ${width}×${height}: manípulo, ataque, Rewind e pausa com vários dedos`);
}

/** A página das habilidades: aprende-se, escolhe-se onde fica, e o ensaio ao lado joga-se de verdade. */
async function skillsPage(width: number, height: number, touch = false): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  const press = async (key: string): Promise<void> => {
    const button = page.locator(`[data-key="${key}"]`);
    // O lugar que pede para ser escolhido está sempre a pulsar: não se espera que pare.
    await button.evaluate((node: HTMLElement) => node.scrollIntoView({ block: 'center' }));
    await button[touch ? 'tap' : 'click']({ force: true });
  };
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'i-1', story: 3, recalled: 0, trail: null, cleared: { fratura: 1, 'i-1': 1 }, hero: { ...game.hero, level: 6, arts: { known: ['debt', 'stasis', 'collapse'], slots: ['debt', 'stasis', 'collapse'], forms: {}, lessons: 1 } } });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  if (touch) {
    await page.locator('.folio-button').tap();
    await press('tab-arts');
  } else await page.keyboard.press('k');
  await page.locator('.arts').waitFor();
  for (const tab of await page.locator('.folio .tab').all()) {
    const box = await tab.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width, 'os separadores cabem todos');
  }
  await press('art-hands');
  // O ensaio é o próprio jogo: há inimigos, e a certa altura levam com ela.
  await page.waitForSelector('.rehearsal .enemy-bar.on', { state: 'attached', timeout: 40000 });
  await page.screenshot({ path: `${SHOTS}/habilidades-${width}x${height}.png` });
  const act = async (): Promise<void> => {
    const button = page.locator('.about .deed.main');
    await button.evaluate((node: HTMLElement) => node.scrollIntoView({ block: 'center' }));
    await button[touch ? 'tap' : 'click']({ force: true });
  };
  await act();
  await press('slot-0');
  const slots = () => page.evaluate(() => [...(window as any).lucius.hero.arts.slots]);
  assert.equal((await slots())[0], 'hands');
  if (!touch) {
    await page.keyboard.press('r');
    assert.equal((await slots())[2], 'hands', 'as teclas do combate também escolhem o lugar');
  }
  await press('way-fan');
  await act();
  assert.equal(await page.evaluate(() => (window as any).lucius.hero.arts.forms.hands), 'fan');
  await page.keyboard.press('Escape');
  assert.equal((await state(page)).mode, 'playing');
  assert.ok((await state(page)).skills.includes('hands'), 'e já a tem na mão');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ habilidades em ${width}×${height}: aprender, escolher o lugar, variante e ensaio`);
}

/** O equipamento veste-se com dois toques, e em cada página do caderno o que se carrega está à vista. */
async function gearPage(width: number, height: number, touch = true): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'i-1', story: 3, recalled: 0, trail: null, cleared: { fratura: 1, 'i-1': 1 } });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
    const { hero } = game;
    const item = (slot: string, kind: string, rarity: number, ...stats: string[]) => ({ id: hero.nextId++, slot, kind, tier: 1, rarity, plus: 0, affixes: stats.map((stat) => ({ stat, roll: 0.5 })) });
    Object.assign(hero, { level: 6, dust: 90, stock: { metal1: 9, cloth1: 9, glass1: 9 }, arts: { known: ['debt', 'stasis', 'collapse'], slots: ['debt', 'stasis', 'collapse'], forms: {}, lessons: 4 } });
    hero.worn.hood = item('hood', 'scholar', 3, 'mana', 'luck');
    hero.bag = [item('hood', 'sentinel', 0), ...Array.from({ length: 11 }, (_, i) => item(['boots', 'coat', 'ring'][i % 3]!, 'wanderer', i % 3, 'health'))];
  });
  /** Está inteiro no ecrã, sem nada por cima e com tamanho de dedo? */
  const reach = async (selector: string, name: string): Promise<void> => {
    const seen = await page.locator(selector).first().evaluate((node: HTMLElement) => {
      const { left, top, right, bottom, width, height } = node.getBoundingClientRect();
      const mine = ([x, y]: [number, number]) => node.contains(document.elementFromPoint(x, y));
      const corners: [number, number][] = [[left + 6, top + 6], [right - 6, top + 6], [left + 6, bottom - 6], [right - 6, bottom - 6]];
      return { whole: corners.every(mine), least: Math.min(width, height) };
    });
    assert.ok(seen.whole, `${name}: cortado ou tapado em ${width}×${height}`);
    assert.ok(seen.least >= 36, `${name}: pequeno demais para um dedo em ${width}×${height} (${seen.least.toFixed(0)} px)`);
  };
  const press = (selector: string) => page.locator(selector).first()[touch ? 'tap' : 'click']();
  await press('.folio-button');
  await page.locator('.gear').waitFor();
  await page.waitForTimeout(300);
  for (const i of [0, 1, 2]) await reach(`.piece >> nth=${i}`, `peça ${i + 1} da mala`);
  await page.screenshot({ path: `${SHOTS}/equipamento-${width}x${height}.png` });
  const hood = () => page.evaluate(() => (window as any).lucius.hero.worn.hood.kind);
  const at = await page.evaluate(() => [...document.querySelectorAll('.piece')].findIndex((node) => node.getAttribute('aria-label')!.includes('Hood')));
  await press(`.piece >> nth=${at}`);
  await reach('.gear .detail > .deed.main', 'Equip');
  await press('.gear .detail > .deed.main');
  assert.equal(await hood(), 'sentinel', 'a peça ficou vestida');
  await press('[data-key="tab-arts"]');
  await press('[data-key="art-hands"]');
  await reach('.about .deed.main', 'Learn');
  await press('[data-key="tab-workshop"]');
  await reach('.bench .deed.main', 'Craft');
  await page.keyboard.press('Escape');
  // Uma peça melhor apanhada do chão veste-se logo ali, sem parar o jogo.
  await page.evaluate(() => {
    const { world, hero } = (window as any).lucius;
    world.enemies.length = 0;
    const at = world.player.pos;
    world.drops.push({ item: { id: hero.nextId++, slot: 'amulet', kind: 'scholar', tier: 1, rarity: 2, plus: 0, affixes: [] }, from: at, at, age: 9 });
  });
  await page.locator('.find.offered button').waitFor();
  await page.waitForTimeout(700);
  if (touch) {
    const box = await page.locator('.find.offered button').boundingBox();
    assert.ok(box.height >= 40 && box.x >= 0 && box.x + box.width <= width, 'o botão de vestir cabe e tem tamanho de dedo');
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else await page.keyboard.press('g');
  await page.waitForFunction(() => (window as any).lucius.hero.worn.amulet?.kind === 'scholar');
  assert.equal((await state(page)).mode, 'playing', 'o jogo não parou');
  await page.evaluate(() => {
    const { world } = (window as any).lucius;
    world.events.emit('traded', { tale: { kind: 'caravan', at: world.player.pos } });
  });
  await page.locator('.ware').first().waitFor();
  await page.waitForTimeout(300);
  await reach('.stall .deed.main', 'Buy');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ equipamento em ${width}×${height}: a mala vê-se, uma peça veste-se com dois toques, e os botões das outras páginas estão à mão`);
}

/** Com tudo o que se ganha pelo caminho no ecrã, nenhum botão tapa outro, seja qual for o feitio do telemóvel. */
async function thumbRoom(): Promise<void> {
  const { page, problems } = await open(402, 770, true);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    Object.assign(game.hero, { level: 40, arts: { known: ['debt', 'stasis', 'collapse'], slots: ['debt', 'stasis', 'collapse'], forms: {}, lessons: 4 } });
    game.play({ ...game.progress, place: 'vii-3', story: 200, trail: null });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing');
  // Três peças por vestir, que aqui não se vão embora.
  await page.addStyleTag({ content: '.find { animation: none !important; }' });
  await page.evaluate(() => {
    const { world, hero } = (window as any).lucius;
    world.enemies.length = 0;
    hero.worn = { weapon: hero.worn.weapon };
    const at = world.player.pos;
    ['hood', 'ring', 'boots'].forEach((slot, i) => world.drops.push({ item: { id: hero.nextId++, slot, kind: 'scholar', tier: 2, rarity: i, plus: 0, affixes: [] }, from: at, at, age: 9 }));
  });
  await page.waitForFunction(() => document.querySelectorAll('.find.offered').length === 3);
  const wrong: string[] = [];
  for (const [width, height] of [[402, 770], [375, 560], [844, 330], [667, 330], [667, 375], [932, 430]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/dedos-${width}x${height}.png` });
    const found: string[] = await page.evaluate(() => {
      const seen = [...document.querySelectorAll('.pad .dial, .stick-base, .chart-face, .chart .where, .pause-button, .folio-button, .find.offered')]
        .map((node) => ({ name: node.getAttribute('class')!, box: node.getBoundingClientRect(), round: !node.matches('.where, .find') }))
        .filter(({ box }) => box.width > 0);
      const middle = ({ left, top, width, height }: DOMRect) => [left + width / 2, top + height / 2] as const;
      const touching = (a: (typeof seen)[number], b: (typeof seen)[number]) => {
        const [[ax, ay], [bx, by]] = [middle(a.box), middle(b.box)];
        if (a.round && b.round) return Math.hypot(ax - bx, ay - by) < (a.box.width + b.box.width) / 2 - 2;
        if (!a.round && !b.round) return a.box.left < b.box.right && b.box.left < a.box.right && a.box.top < b.box.bottom && b.box.top < a.box.bottom;
        const [ring, plate] = a.round ? [a, b] : [b, a];
        const [x, y] = middle(ring.box);
        return Math.hypot(x - Math.min(plate.box.right, Math.max(plate.box.left, x)), y - Math.min(plate.box.bottom, Math.max(plate.box.top, y))) < ring.box.width / 2 - 2;
      };
      for (const needed of ['grasp', 'offered', 'stick-base']) if (!seen.some(({ name }) => name.includes(needed))) return [`falta ${needed}`];
      return [
        ...seen.filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight).map(({ name }) => `${name} sai do ecrã`),
        ...seen.flatMap((a, i) => seen.slice(i + 1).filter((b) => !(a.name.includes('chart-face') && b.name.includes('where')) && touching(a, b)).map((b) => `${a.name} e ${b.name}`)),
      ];
    });
    wrong.push(...found.map((what) => `${width}×${height}: ${what}`));
  }
  await page.close();
  assert.deepEqual(wrong, []);
  assert.deepEqual(problems, []);
  console.log('✓ dedos: com três habilidades, a mão, o mapa e peças por vestir, nenhum botão tapa outro em seis feitios de telemóvel');
}

/** Cumpre um pedido longe de quem o fez, e vai lá e volta pela passagem, com o polegar. */
async function foldedWay(width: number, height: number): Promise<void> {
  const { page, problems } = await open(width, height, true);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'iv-1', story: 30, trail: null });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing');
  await page.evaluate(() => {
    const { world, view } = (window as any).lucius;
    world.enemies.length = world.waiting.length = 0;
    const { errand } = world.zone;
    for (const pos of [world.player.pos, world.player.prevPos]) Object.assign(pos, errand.target);
    world.chart.state.errand = 'asked';
    world.errands.fulfil();
    view.camera.snapTo(world.player.pos);
  });
  const away = () => page.evaluate(() => {
    const { world: { player: { pos }, zone: { errand: { at } } } } = (window as any).lucius;
    return Math.hypot(pos.x - at.x, pos.z - at.z);
  });
  const tap = async (label: string) => {
    const button = page.locator('.prompt button', { hasText: label }).first();
    await button.waitFor();
    await page.waitForTimeout(400);
    const box = await button.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.height >= 40, `“${label}” cabe no ecrã`);
    await page.screenshot({ path: `${SHOTS}/passagem-${label.replace(/\W/g, '')}-${width}x${height}.png` });
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  assert.ok((await away()) > 38, 'quem pediu está longe');
  await tap('Step Through');
  await page.waitForFunction(() => (window as any).lucius.world.atHand?.kind === 'errand');
  assert.ok((await away()) < 3, 'sai ao pé de quem pediu');
  await tap('It’s Done');
  await page.waitForFunction(() => (window as any).lucius.world.chart.state.errand === 'kept');
  await tap('Step Through');
  await page.waitForFunction(() => (window as any).lucius.world.folds.all.length === 0);
  assert.ok((await away()) > 38, 'e volta para onde estava');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ passagem em ${width}×${height}: entrega-se um pedido longe, e volta-se, com três toques`);
}

/** O mundo é um só: sai-se de Evenfall a pé, atravessa-se o campo, entra-se numa região, e volta-se pela mesma estrada. */
async function openRoads(width: number, height: number): Promise<void> {
  const { page, problems } = await open(width, height);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'evenfall', story: 40, trail: null, cleared: { 'i-1': 1 }, hero: { ...game.hero, level: 20 } });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  const walk = async (by: string, to: string): Promise<void> => {
    await page.waitForFunction(() => (window as any).lucius.mode === 'playing' && !(window as any).lucius.world.walkingIn);
    await page.waitForTimeout(600);
    // Põe-se a seis metros do portão, e o resto anda-se.
    const gate = await page.evaluate((name: string) => {
      const { world, view } = (window as any).lucius;
      world.enemies.length = world.waiting.length = 0;
      const { zone, player } = world;
      const side = name === 'back' ? zone.back : name === 'way' ? zone.way : zone.sides.find((one: any) => one.place === name);
      const inside = { x: side.at.x - Math.sin(side.facing) * 5, z: side.at.z - Math.cos(side.facing) * 5 };
      for (const pos of [player.pos, player.prevPos]) Object.assign(pos, inside);
      view.camera.snapTo(player.pos);
      return side.at;
    }, by);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/estrada-${to}.png` });
    const { x, y } = await page.evaluate((g: any) => (window as any).lucius.view.camera.worldToScreen(g, 0), gate);
    await page.mouse.click(x, y, { button: 'right' });
    await page.waitForFunction((id: string) => (window as any).lucius.progress.place === id, to, { timeout: 40000 });
  };
  const beside = (name: string) => page.evaluate((by: string) => {
    const { zone, player: { pos } } = (window as any).lucius.world;
    const { at } = by === 'back' ? zone.back : by === 'way' ? zone.way : zone.sides.find((one: any) => one.place === by);
    return Math.hypot(pos.x - at.x, pos.z - at.z);
  }, name);
  await walk('long-green', 'long-green');
  assert.ok((await beside('way')) < 6, 'chega-se ao campo pela porta da cidade');
  await walk('i-1', 'i-1');
  assert.ok((await beside('back')) < 6, 'entra-se na região pela estrada do campo');
  await walk('back', 'long-green');
  assert.ok((await beside('i-1')) < 6, 'volta-se ao campo pela mesma estrada');
  await walk('way', 'evenfall');
  assert.ok((await beside('long-green')) < 6, 'entra-se em casa pela porta da cidade');
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ o mundo é um só: Evenfall, o campo, uma região, e tudo de volta a pé');
}

/** Tock: chama-se com o botão ou com a tecla, atravessa-se a estrada em cima dele, e o primeiro golpe apeia. */
async function rideOut(width: number, height: number, touch: boolean): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'long-green', story: 40, trail: null, rides: 0, cleared: { 'i-1': 1, 'long-green': 1 }, hero: { ...game.hero, level: 20 } });
  });
  await page.waitForFunction(() => { (document.querySelector('.skip') as HTMLElement | null)?.click(); return (window as any).lucius.mode === 'playing' && !(window as any).lucius.world.walkingIn; });
  const riding = (on: boolean) => page.waitForFunction((want: boolean) => (window as any).lucius.world.player.mount.riding === want, on);
  const call = () => touch ? page.locator('.pad .dial.ride').tap() : page.keyboard.press('KeyH');
  await call();
  await riding(true);
  assert.equal(await page.evaluate(() => (window as any).lucius.progress.rides), 1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/montado-${width}x${height}.png` });
  // Atravessa para a região sem descer.
  await page.evaluate(() => {
    const { world, view } = (window as any).lucius;
    const { at, facing } = world.zone.sides.find((one: any) => one.place === 'i-1');
    const inside = { x: at.x - Math.sin(facing) * 5, z: at.z - Math.cos(facing) * 5 };
    for (const pos of [world.player.pos, world.player.prevPos]) Object.assign(pos, inside);
    view.camera.snapTo(world.player.pos);
    world.player.moveTarget = { ...at };
    const step = world.step.bind(world);
    world.step = (dt: number, intent: any) => step(dt, { ...intent, moveTo: at });
  });
  await page.waitForFunction(() => (window as any).lucius.progress.place === 'i-1', undefined, { timeout: 40000 });
  assert.ok(await page.evaluate(() => (window as any).lucius.world.player.mount.riding), 'quem atravessa montado chega montado');
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing' && !(window as any).lucius.world.walkingIn);
  if (touch) await page.locator('.pad .dial.attack').tap();
  else await page.mouse.click(width * 0.7, height * 0.5);
  await riding(false);
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ Tock em ${width}×${height}: vem, leva-o de um mapa ao outro, e apeia-o ao primeiro golpe`);
}

/** Recolher: a barra diz o que é, enche a cada golpe, e o que se ganhou aparece. Uma ovelha foge, para com o Stasis, e tosquia-se. */
async function gathering(width: number, height: number, touch: boolean): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'long-green', story: 40, trail: null, rides: 1, cleared: { 'i-1': 1, 'long-green': 1 }, hero: { ...game.hero, level: 20, trades: {} } });
  });
  await page.waitForFunction(() => { (document.querySelector('.skip') as HTMLElement | null)?.click(); return (window as any).lucius.mode === 'playing' && !(window as any).lucius.world.walkingIn; });
  const beside = (source: string) => page.evaluate((from: string) => {
    const { world, view } = (window as any).lucius;
    const node = world.nodes.find((one: any) => one.source === from && one.progress < 1);
    for (const pos of [world.player.pos, world.player.prevPos]) Object.assign(pos, { x: node.config.at.x - 0.9, z: node.config.at.z + 0.9 });
    world.player.halt();
    view.camera.snapTo(world.player.pos);
  }, source);
  const held = (material: string) => page.evaluate((of: string) => Object.entries((window as any).lucius.hero.stock).reduce((sum, [key, n]) => sum + (key.startsWith(of) ? Number(n) : 0), 0), material);
  for (const [source, name, material] of [['tree', 'Glasswood', 'glass'], ['vein', 'Clockwork Vein', 'metal'], ['bloom', 'Threadbloom', 'cloth']] as const) {
    const before = await held(material);
    await beside(source);
    const bar = page.locator('.work-bar.on');
    await bar.waitFor();
    assert.equal(await bar.locator('b').textContent(), name);
    const box = (await bar.boundingBox())!;
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y > 0 && box.y + box.height <= height, `a barra sai do ecrã: ${JSON.stringify(box)}`);
    await page.screenshot({ path: `${SHOTS}/recolha-${source}-${width}x${height}.png` });
    await page.waitForFunction(() => !(window as any).lucius.world.work);
    assert.ok((await held(material)) >= before + 2, `${name} não deu nada`);
  }
  // Uma ovelha parada no tempo deixa-se tosquiar.
  await beside('woolback');
  await page.waitForFunction(() => (window as any).lucius.world.work?.grazer);
  await page.waitForFunction(() => (window as any).lucius.world.nodes.some((one: any) => one.grazer?.tame && one.progress === 1));
  assert.deepEqual(await page.evaluate(() => (window as any).lucius.hero.trades), { chop: 1, mine: 1, reap: 1, shear: 1 });
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ recolha em ${width}×${height}: machado, picareta, foice e tesoura, com a barra à vista`);
}

/** O mapa do mundo: vê-se inteiro, aproxima-se uma região, escolhe-se um sítio, e vai-se. */
async function worldMap(width: number, height: number, touch: boolean): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'iii-4', story: 30, trail: null, cleared: {}, hero: { ...game.hero, level: 14 } });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing');
  await page.evaluate(() => ((window as any).lucius.world.enemies.length = 0));
  const press = (selector: string) => page.locator(selector).first()[touch ? 'tap' : 'click']();
  if (touch) {
    await press('.folio-button');
    await press('[data-key="tab-atlas"]');
  } else await page.keyboard.press('n');
  const map = page.locator('.world');
  await map.waitFor();
  const frame = await map.boundingBox();
  assert.ok(frame.x >= 0 && frame.x + frame.width <= width && frame.width >= Math.min(width * 0.36, 300), `o mapa vê-se bem: ${frame.width}`);
  for (const mark of await page.locator('.world .hour').all()) {
    const box = await mark.boundingBox();
    assert.ok(box.x >= frame.x && box.y >= frame.y && box.x + box.width <= frame.x + frame.width && box.y + box.height <= frame.y + frame.height, 'uma hora fora do mapa');
  }
  assert.equal(await page.locator('[data-key="hour-4"]').isDisabled(), true, 'ainda lá não chegou');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mundo-${width}x${height}.png` });
  await press('[data-key="hour-2"]');
  await page.waitForTimeout(700);
  await press('[data-key="at-ii-4"]');
  assert.equal(await page.locator('.atlas .detail h3').innerText(), story.find(({ id }) => id === 'ii-4')!.name);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/mundo-regiao-${width}x${height}.png` });
  await press('[data-key="whole"]');
  await page.waitForTimeout(700);
  await press('[data-key="home"]');
  await press('[data-key="spot-long-green"]');
  await page.getByRole('button', { name: 'Go for a Walk' })[touch ? 'tap' : 'click']();
  await page.waitForFunction(() => (window as any).lucius.progress.place === 'long-green' && (window as any).lucius.mode === 'playing', null, { timeout: 40000 });
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ mapa do mundo em ${width}×${height}: inteiro, uma região de perto, um sítio, e vai-se`);
}

/** De uma gruta sai-se por um botão em baixo, e ele só aparece quando já não há lá nada por fazer. */
async function caveWay(width: number, height: number, touch: boolean): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'ii-4', story: 16, trail: null });
    (document.querySelector('.skip') as HTMLElement | null)?.click();
  });
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing');
  const outside = await page.evaluate(() => {
    const { world } = (window as any).lucius;
    world.events.emit('caveEntered', { cave: world.zone.caves[0] });
    return world.zone.name;
  });
  await page.waitForFunction(() => (window as any).lucius.world.zone.hollow);
  const leave = page.getByRole('button', { name: `${touch ? 'Tap' : 'Click'} Here to Leave the Dungeon` });
  await page.evaluate(() => {
    const { world, view } = (window as any).lucius;
    world.waiting.length = world.keepsakes.length = 0;
    for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e9, { x: 0, z: 1 }, 0);
    for (const pos of [world.player.pos, world.player.prevPos]) Object.assign(pos, world.zone.exit);
    view.camera.snapTo(world.player.pos);
  });
  await page.waitForTimeout(3500);
  assert.equal(await leave.count(), 0, 'com uma arca fechada ainda não se sai');
  await page.locator('.tasks').getByText(/chest/).waitFor();
  for (let left = await page.evaluate(() => (window as any).lucius.world.chests.length); left > 0; left--) {
    await page.evaluate(() => {
      const { world, view } = (window as any).lucius;
      const { at } = world.chests[0];
      for (const pos of [world.player.pos, world.player.prevPos]) Object.assign(pos, { x: at.x + 1.2, z: at.z + 0.6 });
      view.camera.snapTo(world.player.pos);
    });
    await page.waitForFunction(() => (window as any).lucius.world.atHand?.kind === 'chest');
    if (touch) await page.locator('.prompt button').first().tap();
    else await page.keyboard.press('f');
    await page.waitForFunction((n: number) => (window as any).lucius.world.chests.length < n, left);
  }
  await leave.waitFor();
  await page.waitForTimeout(500);
  const box = (await leave.boundingBox())!;
  assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height && box.height >= 40, 'o botão cabe no ecrã');
  if (touch) {
    const covered: string[] = await page.evaluate(({ x, y, width: w, height: h }: any) => [...document.querySelectorAll('.pad .dial, .stick-base')].filter((dial) => {
      const o = dial.getBoundingClientRect();
      const [cx, cy] = [o.left + o.width / 2, o.top + o.height / 2];
      return o.width > 0 && Math.hypot(cx - Math.min(x + w, Math.max(x, cx)), cy - Math.min(y + h, Math.max(y, cy))) < o.width / 2 - 2;
    }).map((dial) => dial.getAttribute('class')), box);
    assert.deepEqual(covered, [], 'e não tapa nenhum outro');
  }
  await page.screenshot({ path: `${SHOTS}/sair-da-gruta-${width}x${height}.png` });
  if (touch) await leave.tap();
  else await leave.click();
  await page.waitForFunction((name: string) => (window as any).lucius.world.zone.name === name, outside);
  assert.ok(await page.evaluate(() => (window as any).lucius.world.chart.state.hollow), 'a gruta fica feita');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ gruta em ${width}×${height}: sem saída no mapa, e um botão para sair só depois do último inimigo e da última arca`);
}

/** Passa depressa por uma cutscene, sem a desenhar. */
const skim = (page: any, to: number): Promise<void> =>
  page.evaluate((t: number) => {
    const { cutscene } = (window as any).lucius.view;
    while (cutscene.time < t) cutscene.update(1 / 30);
  }, to);

/** Carrega num botão pelo seletor, venha o dedo ou o rato. */
const presser = (page: any, touch: boolean) => async (selector: string): Promise<void> => {
  const button = page.locator(selector).first();
  await button.waitFor();
  await button.evaluate((node: HTMLElement) => node.scrollIntoView({ block: 'center' }));
  await button[touch ? 'tap' : 'click']({ force: true });
};

/** Depois do fim: uma gravação antiga, Maren, e uma noite do princípio ao prémio. */
async function nights(width: number, height: number, touch = false): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  const press = presser(page, touch);
  const hours = () => page.evaluate(() => structuredClone((window as any).lucius.progress.hours));
  const place = () => page.evaluate(() => (window as any).lucius.progress.place);
  const atlas = async (): Promise<void> => {
    if (touch) {
      await page.locator('.folio-button').tap();
      await press('[data-key="tab-atlas"]');
    } else await page.keyboard.press('n');
    await page.locator('.unwritten').waitFor();
  };
  // Uma gravação de quem acabou o jogo antes de haver isto.
  await page.evaluate((over: number) => {
    const game = (window as any).lucius;
    const { hours: _, version: __, ...old } = game.progress;
    const [key] = Object.keys(localStorage).filter((name) => name.endsWith('campanha'));
    localStorage.setItem(key!, JSON.stringify({ ...old, place: 'evenfall', story: over, trail: null, hero: { ...old.hero, level: 40, tier: 8 } }));
  }, story.length);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForFunction(() => (window as any).lucius.mode === 'story', null, { timeout: 30000 });
  await press('.skip');
  await page.waitForFunction(() => (window as any).lucius.progress.hours.told, null, { timeout: 30000 });
  await atlas();
  await page.screenshot({ path: `${SHOTS}/noites-${width}x${height}.png` });
  // Entra-se numa, larga-se a meio, e aparecem outras.
  await press('.unwritten + .detail .deed.main');
  assert.equal(await place(), 'unwritten');
  const { now } = await hours();
  assert.equal(now.depth, 1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.getByRole('button', { name: 'Leave This Night' }).click();
  await page.getByRole('button', { name: 'Leave It Open' }).click();
  assert.deepEqual([await place(), (await hours()).turn], ['evenfall', 1]);
  await atlas();
  await press('.unwritten + .detail .deed.main');
  // Cai-se: fica menos para escolher. Depois acaba-se.
  await page.waitForFunction(() => (window as any).lucius.world.hurtPlayer(1e6), null, { timeout: 40000 });
  await page.getByRole('button', { name: 'Try Again' }).click({ timeout: 40000 });
  assert.equal((await hours()).now.falls, 1);
  for (let floor = 0; floor < 3 && (await place()) === 'unwritten'; floor++) {
    await page.evaluate(() => (window as any).lucius.world.events.emit('zoneCompleted', undefined));
    if (await page.locator('.lent').count()) await press('.lent .way');
  }
  await page.locator('.award').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.award .way').count(), 2, 'não se sai sem escolher');
  await page.screenshot({ path: `${SHOTS}/premio-${width}x${height}.png` });
  // Quem fecha o jogo a meio da escolha encontra tudo na mesma.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await atlas();
  await press('.unwritten + .detail .deed.main');
  assert.equal(await page.locator('.award .way').count(), 2);
  const bag = () => page.evaluate(() => (window as any).lucius.hero.bag.length);
  const before = await bag();
  await press('.award .way');
  assert.deepEqual([await bag(), (await hours()).prize.length, (await hours()).depth, (await state(page)).mode], [before + 1, 0, 2, 'playing']);

  // O quadro da praça: um papel feito paga-se, e o boato leva a quem anda à solta.
  const board = () => page.evaluate(() => structuredClone((window as any).lucius.progress.board));
  await page.evaluate(() => {
    const { notes } = (window as any).lucius.progress.board;
    notes[1].have = notes[1].need;
  });
  await atlas();
  await press('[data-key="hour-tenth"]');
  await press('[data-key="note-1"]');
  await page.screenshot({ path: `${SHOTS}/quadro-${width}x${height}.png` });
  await press('.detail .deed.main');
  await page.locator('.thanked').waitFor();
  const { done, notes } = await board();
  assert.deepEqual([done, notes.length], [1, 3]);
  // Os anos: depois do último nível há uma segunda página na grelha.
  await page.evaluate(() => ((window as any).lucius.hero.years.lived = 3));
  await press('[data-key="tab-weave"]');
  await press('[data-key="weave-years"]');
  await press('[data-key="virtue-study"]');
  await press('.about .deed.main');
  assert.deepEqual(await page.evaluate(() => (window as any).lucius.hero.years.spent), { study: 1 });
  await page.screenshot({ path: `${SHOTS}/anos-${width}x${height}.png` });
  await press('[data-key="tab-atlas"]');
  await press('[data-key="note-0"]');
  await press('.detail .deed.main');
  assert.equal(await place(), notes[0].place);
  assert.equal(await page.evaluate(() => (window as any).lucius.world.enemies.filter((enemy: any) => enemy.spawn.stray).length), 1, 'quem se viu está lá');
  // Uma porta num mapa de quem já lá esteve dá para uma noite que não se escolheu.
  await page.evaluate(() => {
    const game = (window as any).lucius;
    game.play({ ...game.progress, place: 'iii-2', trail: null, cleared: { 'iii-2': 1 }, board: { ...game.progress.board, notes: [] } });
    const { world } = game;
    // Quem volta atrás levantava-se outra vez: aqui, vão-se todos embora.
    world.waiting = [];
    for (const enemy of [...world.enemies]) world.dismiss(enemy);
    const { at } = world.zone.happenings.find(({ kind }: any) => kind === 'door');
    Object.assign(world.player.pos, { x: at.x - 1, z: at.z + 1 });
  });
  await page.locator('.prompt.on').getByText('Step In').waitFor({ timeout: 40000 });
  await page.screenshot({ path: `${SHOTS}/porta-${width}x${height}.png` });
  if (touch) await page.locator('.prompt button').tap();
  else await page.keyboard.press('f');
  await page.waitForFunction(() => (window as any).lucius.progress.place === 'unwritten', null, { timeout: 40000 });
  assert.equal((await hours()).now.found, true);
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ ${width}×${height}: noites por acabar — a conversa, entrar, largar, cair, acabar e escolher; o quadro, os anos e uma porta`);
}

/** O resto do que há depois do fim: a folha de hoje, o diário, e a história contada numa gravação à parte. */
async function later(width: number, height: number, touch = false): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  const size = `${width}x${height}`;
  const press = presser(page, touch);
  const progress = () => page.evaluate(() => structuredClone((window as any).lucius.progress));
  const turnTo = async (tab: string): Promise<void> => {
    await page.waitForFunction(() => ['playing', 'paused'].includes((window as any).lucius.mode), null, { timeout: 30000 });
    if (!(await page.locator('.folio.open').count())) {
      if (touch) await page.locator('.folio-button').tap();
      else await page.keyboard.press('i');
    }
    await press(`[data-key="tab-${tab}"]`);
  };
  await page.evaluate((over: number) => {
    const game = (window as any).lucius;
    const { progress } = game;
    game.play({ ...progress, story: over, place: 'evenfall', trail: null, hero: { ...progress.hero, level: 40, tier: 8 }, hours: { ...progress.hours, told: true, depth: 2 } });
  }, story.length);
  // A folha de hoje assina-se ao acabar, e só paga uma vez.
  for (const paid of [true, false]) {
    await turnTo('atlas');
    await press('[data-key="hour-eleventh"]');
    await page.locator('.month .today').waitFor();
    if (paid) await page.screenshot({ path: `${SHOTS}/calendario-${size}.png` });
    await press('.unwritten + .detail .deed.main');
    assert.equal((await progress()).place, 'unwritten');
    for (let floor = 0; floor < 3 && (await progress()).place === 'unwritten'; floor++) {
      await page.evaluate(() => (window as any).lucius.world.events.emit('zoneCompleted', undefined));
      if ((await state(page)).mode === 'paused' && (await progress()).place === 'unwritten') await press('.lent .way');
    }
    await page.locator('.award .stamps').waitFor();
    assert.equal(await page.locator('.award .way').count(), paid ? 3 : 0);
    if (paid) await press('.award .way');
    else await page.getByRole('button', { name: 'Go Home' }).click();
  }
  const { calendar, hours } = await progress();
  assert.deepEqual([calendar.total, calendar.clean, Object.values<any>(calendar.pages)[0].stamps.length], [1, 1, 3]);
  // Um feito dá-lhe um nome e uma capa, e quem ele conheceu vê-se pela janela.
  await page.evaluate(() => {
    const { memoir, honors } = (window as any).lucius.progress;
    memoir.foes.warrior = 12;
    honors.push('birds');
  });
  await turnTo('journal');
  await press('[data-key="entry-birds"]');
  for (const _ of [0, 1]) await press('.honor .deed.main');
  assert.deepEqual([(await progress()).title, (await progress()).dye], ['birds', 'paper']);
  await press('[data-key="section-foes"]');
  await press('[data-key="entry-warrior"]');
  await page.locator('.rehearsal.exhibit:not([hidden])').waitFor({ timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/diario-${size}.png` });
  // Contar outra vez começa do princípio, e a vida dele fica onde estava.
  await turnTo('atlas');
  await press('[data-key="hour-0"]');
  await press('[data-key="spot-evenfall-telling"]');
  await page.screenshot({ path: `${SHOTS}/contar-${size}.png` });
  await press('.detail .deed.main');
  for (let i = 0; i < 2; i++) await press('.skip');
  await page.waitForFunction(() => (window as any).lucius.progress.telling === 1 && (window as any).lucius.mode === 'playing', null, { timeout: 40000 });
  const told = await progress();
  assert.deepEqual([told.place, told.story, told.hero.level, told.title], ['fratura', 0, 40, 'birds']);
  assert.ok(await page.evaluate(() => (window as any).lucius.world.zone.level > 40));
  await page.reload();
  await page.getByRole('button', { name: 'The First Time' }).waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/duas-historias-${size}.png` });
  await page.getByRole('button', { name: 'The First Time' }).click();
  const life = await progress();
  assert.deepEqual([life.place, life.telling, life.hours.closed], ['evenfall', 0, hours.closed]);
  await turnTo('atlas');
  await press('[data-key="hour-0"]');
  await press('[data-key="spot-evenfall-telling"]');
  await press('.detail .deed:not(.main)');
  assert.deepEqual([(await progress()).telling, (await progress()).place], [1, 'fratura'], 'e volta-se à que se estava a contar');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ ${size}: o calendário, o diário e contar outra vez`);
}

/** As cutscenes tocam até ao fim, saltam-se, e não se repetem a cada tentativa. */
async function scenes(): Promise<void> {
  const { page, problems } = await open(640, 360, false, true);
  const mode = async (expected: string, timeout = 20000) =>
    page.waitForFunction((m: string) => (window as any).lucius.mode === m, expected, { timeout });
  await page.keyboard.press('Space');
  await page.mouse.click(200, 150);
  assert.equal((await state(page)).mode, 'story', 'um toque à pressa não salta o prólogo');
  await page.getByText("This was Clockmakers' Row.").waitFor();
  await skim(page, 20);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/prologo.png` });
  await skim(page, 44.5);
  await mode('playing');
  const begun = await state(page);
  const { x, z } = gameConfig.zone.playerStart;
  assert.deepEqual(begun.pos, { x, z }, 'o prólogo entrega Lucius no início da rua');
  assert.equal(begun.enemies, gameConfig.zone.enemies.length);
  assert.ok(begun.stats.time < 1, 'a história não conta para o tempo');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Restart' }).click();
  assert.equal((await state(page)).mode, 'playing', 'recomeçar não repete o prólogo');

  const clear = () =>
    page.evaluate(() => {
      const { world } = (window as any).lucius;
      for (const enemy of [...world.enemies]) world.hurtEnemy(enemy, 1e6, { x: 0, z: 1 }, 0);
      return world.stats.time;
    });
  const cleared = await clear();
  assert.equal((await state(page)).mode, 'story');
  await page.getByText('It knows me.').waitFor();
  await page.screenshot({ path: `${SHOTS}/fratura.png` });
  await mode('playing');
  assert.ok((await state(page)).stats.time - cleared < 1, 'ver a Fratura abrir não conta para o tempo');

  await page.evaluate(() => {
    const { player, zone } = (window as any).lucius.world;
    Object.assign(player.pos, { x: zone.exit.x, z: zone.exit.z });
  });
  await mode('story');
  await skim(page, 11);
  await page.getByText("You weren't supposed to remember.").waitFor();
  await page.screenshot({ path: `${SHOTS}/travessia.png` });
  await page.keyboard.press('Escape');
  await page.getByText("The Fracture didn't take me home.").waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual([(await state(page)).mode, (await state(page)).zone], ['playing', campaign[1]!.id], 'a rua dá para o bosque');

  // A primeira memória ensina o Borrowed Time e passa a ser o sítio onde se recomeça.
  const [memory] = campaign[1]!.memories;
  await page.evaluate(({ at, after }: any) => {
    const { world } = (window as any).lucius;
    for (const enemy of [...world.enemies]) if (enemy.group <= after) world.hurtEnemy(enemy, 1e6, { x: 0, z: 1 }, 0);
    Object.assign(world.player.pos, at);
  }, memory);
  await page.getByText('“Five more minutes.” Someone used to beg me for that.').waitFor();
  await page.screenshot({ path: `${SHOTS}/memoria.png` });
  await page.keyboard.press('Escape');
  await page.locator('.banner').getByText('Borrowed Time').waitFor();
  assert.deepEqual((await state(page)).skills, ['debt']);

  // Fechar o separador não perde o caminho feito.
  const left = await page.evaluate(() => (window as any).lucius.world.trail.at);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).waitFor();
  assert.match(await page.locator('.epigraph').textContent(), new RegExp(campaign[1]!.name));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/continuar.png` });
  await page.getByRole('button', { name: 'Continue' }).click();
  const resumed = await state(page);
  assert.deepEqual([resumed.mode, resumed.zone, resumed.skills], ['playing', campaign[1]!.id, ['debt']], 'continua na última memória');
  assert.ok(Math.hypot(resumed.pos.x - left.x, resumed.pos.z - left.z) < 3, 'e no sítio onde a última sala ficou em paz');
  assert.ok(resumed.enemies < campaign[1]!.enemies.length, 'os que já caíram ficam caídos');

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Return to Last Memory' }).waitFor();
  await page.getByRole('button', { name: 'Quit to Title' }).click();
  await page.getByRole('button', { name: 'New Story' }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nova-historia.png` });
  await page.getByRole('button', { name: 'Forget Everything' }).click();
  await page.getByText("This was Clockmakers' Row.").waitFor();
  assert.equal((await state(page)).zone, campaign[0]!.id);
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ história: cutscenes, passagem de zona, memória, guardar, continuar e começar de novo');
}

/** O som começa com o primeiro clique, cala-se quando deve e lembra-se da escolha. */
async function soundSwitch(): Promise<void> {
  const { page, problems } = await open(640, 360);
  const audio = async (expected: string) =>
    page.waitForFunction((s: string) => (window as any).audio.context?.state === s, expected, { timeout: 40000 });
  await audio('running');
  // Nos menus o mundo cala-se, mas a música não.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(6000);
  await audio('running');
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await audio('suspended');
  await page.reload();
  await page.getByRole('button', { name: 'Settings' }).click();
  const sound = page.getByRole('spinbutton', { name: 'Sound' });
  assert.equal(await sound.getAttribute('aria-valuetext'), 'Off', 'lembra-se de que o som estava desligado');
  await sound.click();
  await audio('running');
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ som: começa com um clique, continua nos menus, cala-se com M, e lembra-se da escolha');
}

/** Mede todos os sons: têm de se ouvir, de não distorcer e de respeitar a mistura. `--som=bolt,hurt` mostra só esses, e depressa. */
async function soundLevels(): Promise<void> {
  const { page, problems } = await open(320, 180);
  await inject(page, 'tests/e2e/listen.ts', 'listen');
  const asked = process.argv.find((arg) => arg.startsWith('--som'));
  const only = asked?.split('=')[1]?.split(',');
  const levels: Record<string, Level> = await page.evaluate((names: string[] | undefined) => (window as any).listen.listen(names), only);
  if (asked) {
    console.table(
      Object.fromEntries(
        Object.entries(levels).map(([name, l]) => [
          name,
          { pico: l.peak.toFixed(2), 'volume (dB)': l.loud.toFixed(1), 'duração (s)': l.length.toFixed(2) },
        ]),
      ),
    );
  }
  if (only) return page.close();
  const wrong: string[] = [];
  for (const [name, { peak, loud, broken }] of Object.entries(levels)) {
    if (broken) wrong.push(`${name}: valores impossíveis`);
    if (peak >= 0.9) wrong.push(`${name} quase distorce: ${peak.toFixed(2)}`);
    if (loud < -40 || loud > (name === 'tudo' ? -12 : -14)) wrong.push(`${name} fora da mistura: ${loud.toFixed(1)} dB`);
  }
  const music = Math.max(...Object.entries(levels).flatMap(([name, { loud }]) => (/^música .* (fight|second)$/.test(name) ? [loud] : [])));
  for (const warning of ['warrior windup', 'guardian windup', 'bowDraw', 'blinkOut', 'chimeCall', 'hurt']) {
    if (levels[warning]!.loud <= music + 3) wrong.push(`${warning} perde-se na música: ${levels[warning]!.loud.toFixed(1)} contra ${music.toFixed(1)} dB`);
  }
  assert.deepEqual(wrong, []);
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ ${Object.keys(levels).length} sons medidos, sem distorção e com os avisos por cima da música`);
}

/** Um sítio inteiro, da chegada até à paragem seguinte, com o herói que lá se costuma ter. */
async function fullRun(name: string, skill: string, seed: number, width: number, height: number, touch = false): Promise<void> {
  const { page, problems } = await open(width, height, touch);
  const at = story.findIndex((place) => place.id === name);
  const place = story[at]!;
  // De uma masmorra joga-se o último andar: tem guardião, a cena do fim e a saída.
  const below = place.kind === 'dungeon';
  const floor = below ? place.floors - 1 : 0;
  const level = place.zone(floor).level ?? 1;
  await inject(page, 'tests/e2e/driver.ts', 'driver');
  if (at > 0) {
    await page.evaluate(
      ({ name, at, level, seed, floor, run }: any) => {
        const { lucius: game, driver } = window as any;
        game.play({ ...game.progress, place: name, story: at, floor, run, hero: driver.seasoned(level, seed) });
      },
      { name, at, level, seed, floor, run: below ? { paradoxes: [], haul: { items: [], stock: {}, dust: 0, xp: 0 } } : null },
    );
  }
  await page.evaluate(
    ([s, n]: [string, number]) => void (window as any).driver.drive((window as any).lucius, s, n),
    [skill, seed],
  );
  const folder = `${SHOTS}/${touch ? 'toque' : 'rato'}-${name}`;
  mkdirSync(folder, { recursive: true });
  let result = await state(page);
  let now = result;
  let mostNodes = 0;
  for (let i = 0; now.place === name && now.mode !== 'ended' && now.stats.time < 260; i++) {
    result = now;
    await page.waitForTimeout(1500);
    // Entre andares o jogo pergunta se se desce mais; a história já está servida.
    const leave = page.getByRole('button', { name: 'Move On' });
    if (await leave.isVisible()) await leave[touch ? 'tap' : 'click']();
    if (i % 4 === 0) await page.screenshot({ path: `${folder}/jogo-${String(i / 4).padStart(2, '0')}.png` });
    now = await state(page);
    mostNodes = Math.max(mostNodes, now.audioNodes);
  }
  const { stats } = result;
  console.log(
    `  ${name}, ${skill}: ${now.phase} em ${stats.time.toFixed(0)} s, dano sofrido ${stats.damageTaken}, ` +
      `${stats.hits}/${stats.shots} tiros certeiros, ${stats.evaded} golpes evitados, no máximo ${mostNodes} nós de áudio`,
  );
  // Depois do último sítio já não há para onde ir: basta que a história tenha andado.
  assert.ok(now.story > at, 'um bom jogador acaba, e a história anda');
  await page.close();
  assert.deepEqual(problems, []);
  console.log(`✓ ${place.name}: jogado com ${touch ? 'os dedos' : 'rato e teclado'}, sem erros na consola`);
}

/** O fim da história fica guardado no próprio ecrã do fim; e uma noite com guardião continua depois de ele cair. */
async function afterTheEnd(): Promise<void> {
  const { page, problems } = await open(402, 770, true);
  await page.evaluate((last: number) => {
    const { lucius: game } = window as any;
    game.play({ ...game.progress, place: 'father', floor: 1, story: last, hero: { ...game.progress.hero, level: 40, tier: 8 } });
  }, story.length - 1);
  await page.evaluate(() => (window as any).lucius.world.events.emit('zoneCompleted', undefined));
  for (let i = 0; i < 6 && !(await page.locator('.screens.victory, .screens.end.victory').count()); i++) {
    if (await page.locator('.cinema .skip').isVisible()) await page.locator('.cinema .skip').tap();
    await page.waitForTimeout(1500);
  }
  // Fecha-se o jogo aqui, sem carregar em nada.
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).tap();
  await page.waitForFunction(() => (window as any).lucius.progress.place === 'evenfall', null, { timeout: 20000 });
  assert.equal(await page.evaluate(() => (window as any).lucius.progress.story), story.length, 'quem fecha o jogo no ecrã do fim já o acabou');

  await page.evaluate(() => {
    const { lucius: game } = window as any;
    const now = { attempt: 77, depth: 2, mode: 'descent', look: 'woods', guests: null, modifiers: [], boss: 'tailor', focus: 'glass', seed: 65243, falls: 0, time: 0, rewinds: 0 };
    game.play({ ...game.progress, place: 'unwritten', floor: 2, trail: null, hours: { ...game.progress.hours, told: true, now } });
  });
  await page.waitForFunction(() => (window as any).lucius.mode === 'playing' && (window as any).lucius.world.boss, null, { timeout: 20000 });
  await page.evaluate(() => {
    const { world } = (window as any).lucius;
    world.waiting.length = 0;
    for (let i = 0; i < 4; i++) for (const enemy of [...world.enemies]) if (enemy.alive) world.hurtEnemy(enemy, 1e9, { x: 0, z: 1 }, 0);
  });
  const clock = () => page.evaluate(() => (window as any).lucius.world.stats.time);
  await page.waitForTimeout(6000);
  const before = await clock();
  await page.waitForTimeout(1500);
  assert.ok((await clock()) > before, 'o guardião caiu, e o jogo continua');
  await page.evaluate(() => (window as any).lucius.world.events.emit('zoneCompleted', undefined));
  await page.locator('.award').waitFor();
  await page.close();
  assert.deepEqual(problems, []);
  console.log('✓ depois do fim: a vitória fica guardada, e as noites com guardião acabam');
}

/** Uma cena pode apanhar Lucius a correr. Em nenhuma ele mexe as pernas sem sair do sítio, nem desliza sem as mexer. */
async function stillness(): Promise<void> {
  const { page, problems } = await open(640, 360);
  const wrong = await page.evaluate((scripts: [string, any][]) => {
    const { view, world } = (window as any).lucius;
    const { player } = world;
    const wrong: string[] = [];
    for (const [name, script] of scripts) {
      Object.assign(player.velocity, { x: 4, z: -4 });
      for (const enemy of world.enemies) Object.assign(enemy.velocity, { x: 3, z: 0 });
      player.moveTarget = { x: 20, z: 20 };
      view.play(script);
      const { cutscene } = view;
      let [running, sliding] = [0, 0];
      while (!cutscene.finished) {
        const from = { ...player.pos };
        cutscene.update(1 / 30);
        const speed = Math.hypot(player.velocity.x, player.velocity.z);
        const gone = Math.hypot(player.pos.x - from.x, player.pos.z - from.z) * 30;
        running = Math.max(speed > 0.1 && gone < 0.03 ? running + 1 : 0, running > 4 ? running : 0);
        sliding = Math.max(speed < 0.1 && gone > 0.2 && gone < 9 ? sliding + 1 : 0, sliding > 4 ? sliding : 0);
      }
      if (running > 4) wrong.push(`${name}: corre no mesmo sítio`);
      if (sliding > 4) wrong.push(`${name}: desliza sem dar um passo`);
      if (world.enemies.some((e: any) => Math.hypot(e.velocity.x, e.velocity.z) > 0)) wrong.push(`${name}: há inimigos a correr parados`);
      view.cut();
    }
    return wrong;
  }, Object.entries(STORY));
  await page.close();
  assert.deepEqual(wrong, []);
  assert.deepEqual(problems, []);
  console.log(`✓ ${Object.keys(STORY).length} cenas: Lucius só mexe as pernas quando anda`);
}

/** Uma amostra da campanha: o começo, um caminho, uma descida, e guardiões com e sem a mão fria. */
const ROUTE = ['fratura', 'i-1', 'oriel', 'harbor-below', 'gardener', 'vi-2', 'father'];

/** Uma página de cada vez: sem placa gráfica, com mais do que isso o jogo passa a câmara lenta. */
const GROUPS: Record<string, (() => Promise<void>)[]> = {
  menus: [menus, () => phone(667, 375), () => phone(390, 844)],
  habilidades: [() => skillsPage(1024, 576), () => skillsPage(667, 375, true), () => skillsPage(390, 844, true)],
  'equipamento-em-pe': [() => gearPage(402, 770), () => gearPage(375, 560)],
  'equipamento-deitado': [() => gearPage(844, 330), () => gearPage(1280, 720, false)],
  noites: [() => nights(1024, 576), () => nights(667, 375, true)],
  depois: [() => later(1024, 576), () => later(667, 375, true)],
  cenas: [scenes, soundSwitch],
  fim: [afterTheEnd],
  quieto: [stillness],
  dedos: [thumbRoom],
  passagem: [() => foldedWay(402, 770), () => foldedWay(844, 330)],
  gruta: [() => caveWay(402, 770, true), () => caveWay(844, 330, true), () => caveWay(1024, 576, false)],
  estradas: [() => openRoads(640, 360)],
  recolha: [() => gathering(402, 770, true), () => gathering(844, 330, true), () => gathering(640, 360, false)],
  montada: [() => rideOut(402, 770, true), () => rideOut(844, 330, true), () => rideOut(640, 360, false)],
  mundo: [() => worldMap(402, 770, true), () => worldMap(844, 330, true), () => worldMap(1024, 576, false)],
  sons: [soundLevels],
  ...Object.fromEntries(ROUTE.flatMap((name) => [
    [`partida-${name}`, [() => fullRun(name, 'experiente', 3, 640, 360)]],
    [`toque-${name}`, [() => fullRun(name, 'telemóvel', 5, 568, 320, true)]],
  ])),
};

/** `npm run test:e2e cenas` corre só um grupo; `partida` corre todas as partidas. */
const only = Object.keys(GROUPS).filter((group) => process.argv.slice(2).some((name) => group.startsWith(name)));
try {
  for (const [name, checks] of Object.entries(GROUPS)) {
    if (only.length === 0 || only.includes(name)) for (const check of checks) await check();
  }
} finally {
  await close();
}
