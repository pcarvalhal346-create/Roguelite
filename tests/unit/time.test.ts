import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock } from '../../src/ui/time.ts';

test('o tempo lê-se em minutos, e em horas quando a história já vai longa', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(65.9), '1:05');
  assert.equal(clock(3599), '59:59');
  assert.equal(clock(43210), '12:00:10');
});
