import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Controls } from '../../src/controls/controls.ts';
import { STICK_RADIUS, stickHeading, trailBase } from '../../src/controls/stick.ts';
import { chooseTarget, clearShot, escapeDirection, leadShot } from '../../src/controls/targeting.ts';
import type { TouchRole } from '../../src/controls/touch.ts';
import { STEP } from '../../src/core/loop.ts';
import { distance, dot, length, normalize, scale, sub, vec } from '../../src/core/math.ts';
import { arena, run, windup } from './helpers.ts';

/** Um píxel vale um metro e o ecrã está alinhado com o chão. */
const picker = { screenToGround: (x: number, y: number) => vec(x, y) };

function setup() {
  const page = new EventTarget();
  Object.assign(globalThis, { window: page });
  let role: TouchRole = 'stick';
  const pad = Object.assign(new EventTarget(), { closest: () => ({ dataset: { touch: role } }) });
  const controls = new Controls(new EventTarget() as HTMLElement, pad);
  controls.enabled = true;
  controls.useTouch(true);
  let fingers = 0;
  const fire = (target: EventTarget, type: string, pointerId: number, clientX: number, clientY: number) =>
    target.dispatchEvent(
      Object.assign(new Event(type), { pointerId, clientX, clientY, pointerType: 'touch', isPrimary: type === 'pointerdown' && fingers === 1 }),
    );
  return {
    controls,
    down(on: TouchRole, id: number, x: number, y: number) {
      role = on;
      fingers++;
      fire(pad, 'pointerdown', id, x, y);
    },
    move: (id: number, x: number, y: number) => fire(page, 'pointermove', id, x, y),
    up(id: number, type = 'pointerup') {
      fingers--;
      fire(page, type, id, 0, 0);
    },
  };
}

test('o manípulo: zona morta no meio, força a crescer e velocidade máxima antes do limite', () => {
  const base = { x: 100, y: 100 };
  const push = (dx: number, dy = 0) => stickHeading(picker, base, { x: 100 + dx, y: 100 + dy });
  assert.equal(push(4, 4), null);
  assert.ok(length(push(20)!) > 0.2 && length(push(20)!) < 0.6);
  assert.ok(Math.abs(length(push(STICK_RADIUS)!) - 1) < 1e-9);
  assert.ok(Math.abs(length(push(400, 300)!) - 1) < 1e-9);
  assert.ok(dot(normalize(push(0, -50)!), vec(0, -1)) > 0.999);
});

test('a base do manípulo vai atrás do dedo, sem saltar', () => {
  const base = { x: 0, y: 0 };
  trailBase(base, { x: STICK_RADIUS, y: 0 });
  assert.deepEqual(base, { x: 0, y: 0 });
  trailBase(base, { x: 300, y: 0 });
  assert.ok(base.x > 200 && base.x < 300 - STICK_RADIUS);
});

test('andar com um polegar e atacar, esquivar e recuar com o outro, tudo ao mesmo tempo', () => {
  const { controls, down, move, up } = setup();
  const world = arena({ enemies: [{ at: vec(0, -6) }] });
  down('stick', 1, 50, 300);
  move(1, 100, 300);
  down('attack', 2, 700, 300);
  let intent = controls.read(picker, world, STEP);
  assert.ok(intent.attack && !intent.dodge && !intent.rewind);
  assert.ok(intent.heading!.x > 0.99);
  assert.deepEqual(intent.aim, world.enemies[0]!.pos, 'a mira automática aponta ao inimigo');
  up(2);
  down('dodge', 3, 650, 320);
  down('rewind', 4, 700, 200);
  intent = controls.read(picker, world, STEP);
  assert.ok(intent.dodge && intent.rewind);
  assert.ok(intent.dodgeDir!.x > 0.99, 'esquiva para onde anda');
  intent = controls.read(picker, world, STEP);
  assert.ok(!intent.dodge && !intent.rewind, 'cada toque conta uma vez, mesmo com o dedo pousado');
  assert.ok(intent.heading!.x > 0.99, 'o manípulo não se perdeu');
});

test('um toque muito curto em atacar ainda dispara', () => {
  const { controls, down, up } = setup();
  down('attack', 1, 700, 300);
  up(1);
  assert.ok(controls.read(picker, arena(), STEP).attack);
  for (let i = 0; i < 15; i++) controls.read(picker, arena(), STEP);
  assert.equal(controls.read(picker, arena(), STEP).attack, false);
});

test('se o sistema ficar com o toque, ou o jogo pausar, ninguém fica a andar sozinho', () => {
  for (const type of ['pointercancel', 'lostpointercapture']) {
    const { controls, down, move, up } = setup();
    down('stick', 1, 50, 300);
    move(1, 120, 300);
    assert.ok(controls.read(picker, arena(), STEP).heading);
    up(1, type);
    assert.equal(controls.read(picker, arena(), STEP).heading, null, type);
  }
  const { controls, down } = setup();
  down('attack', 1, 700, 300);
  controls.release();
  assert.equal(controls.read(picker, arena(), STEP).attack, false);
});

test('arrastar o botão de ataque mira à mão, e voltar ao centro devolve a mira automática', () => {
  const { controls, down, move } = setup();
  const world = arena({ enemies: [{ at: vec(0, -5) }, { at: vec(8, 0) }] });
  down('attack', 1, 700, 300);
  assert.deepEqual(controls.read(picker, world, STEP).aim, world.enemies[0]!.pos);
  move(1, 760, 302);
  assert.deepEqual(controls.read(picker, world, STEP).aim, world.enemies[1]!.pos, 'cola-se a quem está quase na linha');
  assert.ok(controls.touch.aiming);
  move(1, 640, 300);
  const { aim } = controls.read(picker, world, STEP);
  assert.ok(aim.x < -5 && Math.abs(aim.z) < 0.01, 'sem ninguém na linha, vai para onde o dedo aponta');
  move(1, 702, 300);
  controls.read(picker, world, STEP);
  assert.equal(controls.touch.aiming, false);
});

test('a mira automática prefere quem se pode atingir, e não salta entre dois iguais', () => {
  const blocked = arena({ enemies: [{ at: vec(0, -5) }, { at: vec(7, 0) }], pillars: [{ at: vec(0, -2.5) }] });
  assert.equal(clearShot(blocked, vec(), blocked.enemies[0]!.pos), false);
  assert.equal(chooseTarget(blocked, null, null), blocked.enemies[1]);

  const even = arena({ enemies: [{ at: vec(-5, 0) }, { at: vec(5.4, 0) }] });
  const [left, right] = even.enemies;
  assert.equal(chooseTarget(even, null, null), left);
  assert.equal(chooseTarget(even, null, right!), right, 'mantém o alvo');
  assert.equal(chooseTarget(even, vec(1, 0), null), right, 'prefere quem está à frente');
  for (const enemy of even.enemies) enemy.enter('dead');
  assert.equal(chooseTarget(even, null, right!), null, 'larga os mortos');
});

test('a mira automática acerta em quem corre de lado', () => {
  const world = arena({ enemies: [{ at: vec(0, -8) }] });
  const [enemy] = world.enemies;
  enemy!.enter('chase');
  Object.assign(enemy!.velocity, vec(4, 0));
  assert.ok(leadShot(world, enemy!).x > 1);
  Object.assign(enemy!.velocity, vec(0, 5));
  assert.ok(distance(leadShot(world, enemy!), enemy!.pos) < 1e-9);
});

test('sem direção pedida, a esquiva foge do golpe e nunca para o vazio', () => {
  const world = arena({ enemies: [{ at: vec(0, -4) }] });
  const [enemy] = world.enemies;
  assert.ok(dot(escapeDirection(world), vec(0, 1)) > 0.9, 'afasta-se');
  windup(world, enemy!, 'lunge', 0.2);
  assert.ok(Math.abs(escapeDirection(world).x) > 0.9, 'da investida sai para o lado');
  // Encostado à borda, com o inimigo do lado de dentro.
  Object.assign(world.player.pos, vec(0, 19));
  Object.assign(enemy!.pos, vec(0, 15));
  enemy!.attack = null;
  const dir = escapeDirection(world);
  const landing = sub(world.player.pos, scale(dir, -world.player.config.dodge.distance));
  assert.ok(length(landing) < 20, JSON.stringify(landing));
});

test('quem usa o rato num portátil tátil volta ao rato, e o dedo não fica preso', () => {
  const { controls, down } = setup();
  const changes: boolean[] = [];
  controls.onDeviceChange = (touch) => changes.push(touch);
  down('attack', 1, 700, 300);
  controls.useTouch(false);
  const intent = controls.read(picker, arena(), STEP);
  assert.deepEqual([intent.attack, intent.dodgeDir, changes], [false, null, [false]]);
});

test('uma luta inteira só com o manípulo e a mira automática derruba o guarda', () => {
  const { controls, down } = setup();
  const world = arena({ enemies: [{ at: vec(0, -8) }] });
  world.player.health = 1e9;
  down('attack', 1, 700, 300);
  for (let i = 0; i < 60 * 12 && world.enemiesLeft; i++) world.step(STEP, controls.read(picker, world, STEP));
  assert.equal(world.enemiesLeft, 0);
  assert.ok(world.stats.hits / world.stats.shots > 0.8);
  run(world, 0.1);
});
