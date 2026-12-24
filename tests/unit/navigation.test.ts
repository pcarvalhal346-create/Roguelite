import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Capsule } from '../../src/config/index.ts';
import { vec } from '../../src/core/math.ts';
import { Terrain } from '../../src/world/collision.ts';
import { FlowField, NavGrid } from '../../src/world/navigation.ts';

const post = (x: number, z: number, radius: number): Capsule => ({ a: vec(x, z), b: vec(x, z), radius });
const wall = (ax: number, az: number, bx: number, bz: number): Capsule => ({ a: vec(ax, az), b: vec(bx, bz), radius: 0.1 });
/** Um recanto onde só cabe uma pessoa, entre três muros finos e uma arca à boca. */
const inside = vec(7.5, 0.25);
const nook = [wall(5.8, -0.55, 8.3, -0.55), wall(5.8, 1.05, 8.3, 1.05), wall(8.3, -0.55, 8.3, 1.05)];
const ground: Capsule[] = [{ a: vec(-10, 0), b: vec(10, 0), radius: 8 }];

test('de um recanto fechado por uma arca parte-se pela célula de fora, em vez de não haver caminho', () => {
  const chest = post(5.8, 0.25, 0.5);
  const field = new FlowField(new NavGrid(new Terrain(ground, nook, [chest])));
  field.setGoal(vec(-8, 0));
  assert.ok(field.reaches(inside), 'dentro do recanto');
  assert.ok(field.reaches(vec(4, 0)), 'cá fora');
  field.setGoal(inside);
  assert.ok(field.reaches(vec(-8, 0)), 'um clique lá para dentro leva até à arca');
});

test('um bocado de chão grande, do outro lado de um vão, continua sem caminho a pé', () => {
  const far: Capsule[] = [...ground, { a: vec(30, 0), b: vec(40, 0), radius: 6 }];
  const field = new FlowField(new NavGrid(new Terrain(far, [])));
  field.setGoal(vec(35, 0));
  assert.equal(field.reaches(vec(0, 0)), false);
});
