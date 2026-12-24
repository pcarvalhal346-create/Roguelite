import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recall, remember } from '../../src/core/storage.ts';

test('sem a memória do browser, o que se guarda vale até se fechar a página', () => {
  assert.equal(recall('x'), null);
  remember('x', { a: 1 });
  assert.deepEqual(recall('x'), { a: 1 });
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
  try {
    assert.deepEqual(recall('x'), { a: 1 }, 'se a memória cheia voltar a ter lugar, vale o mais recente');
    remember('x', { a: 2 });
    assert.deepEqual([recall('x'), store.size], [{ a: 2 }, 1]);
    store.set('lucius.estragado', '{');
    assert.equal(recall('estragado'), null);
  } finally {
    delete (globalThis as any).localStorage;
  }
});
