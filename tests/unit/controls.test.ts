import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Controls } from '../../src/controls/controls.ts';
import { STEP } from '../../src/core/loop.ts';
import { vec } from '../../src/core/math.ts';
import { arena } from './helpers.ts';

/** Um píxel vale um metro, para os testes se lerem bem. */
const picker = { screenToGround: (x: number, y: number) => vec(x, y) };

function setup() {
  const page = new EventTarget();
  Object.assign(globalThis, { window: page });
  const surface = new EventTarget() as HTMLElement;
  const controls = new Controls(surface);
  controls.enabled = true;
  const fire = (target: EventTarget, type: string, data: object = {}) =>
    target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), data));
  return {
    controls,
    press: (button: number, clientX: number, clientY: number) => fire(surface, 'mousedown', { button, clientX, clientY }),
    lift: (button: number) => fire(page, 'mouseup', { button }),
    move: (clientX: number, clientY: number) => fire(page, 'mousemove', { clientX, clientY }),
    key: (code: string) => fire(page, 'keydown', { code, repeat: false }),
    blur: () => fire(page, 'blur'),
  };
}

test('o destino é onde se clicou, mesmo que o cursor já esteja noutro sítio', () => {
  const { controls, press, lift, move } = setup();
  press(2, 5, 6);
  lift(2);
  move(-9, -9);
  const intent = controls.read(picker, arena(), STEP);
  assert.deepEqual(intent.moveTo, vec(5, 6));
  assert.equal(controls.read(picker, arena(), STEP).moveTo, null, 'cada clique conta uma vez');
});

test('com o botão premido, o destino segue o cursor', () => {
  const { controls, press, move } = setup();
  press(2, 1, 1);
  controls.read(picker, arena(), STEP);
  move(7, 3);
  assert.deepEqual(controls.read(picker, arena(), STEP).moveTo, vec(7, 3));
});

test('a mira cola-se ao inimigo próximo do cursor e a mais nada', () => {
  const { controls, move } = setup();
  const world = arena({ enemies: [{ at: vec(4, -4) }] });
  move(4.8, -4);
  assert.deepEqual(controls.read(picker, world, STEP).aim, world.enemies[0]!.pos);
  move(8, -4);
  assert.deepEqual(controls.read(picker, world, STEP).aim, vec(8, -4));
});

test('um toque rápido em atacar não se perde e a esquiva só sai uma vez', () => {
  const { controls, press, lift, key } = setup();
  press(0, 1, 1);
  lift(0);
  key('Space');
  const first = controls.read(picker, arena(), STEP);
  assert.ok(first.attack && first.dodge);
  assert.equal(controls.read(picker, arena(), STEP).dodge, false);
});

test('perder o foco larga todos os botões', () => {
  const { controls, press, blur } = setup();
  press(0, 1, 1);
  press(2, 3, 3);
  blur();
  const intent = controls.read(picker, arena(), STEP);
  assert.ok(!intent.attack && !intent.moveTo && !intent.steering);
});
