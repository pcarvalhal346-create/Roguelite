import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

/** Funções que nunca devolvem um número negativo. */
const SAFE = /^(max\(0\.0, |clamp\(|abs\(|smoothstep\(|vec3\(max|max\([^;]*, (0\.0|vec3\(0\.0\))\))/;

test('nos shaders, a base de uma potência nunca é negativa', () => {
  // A potência de um negativo não existe: num iPhone é um píxel estragado, que o brilho espalha num retângulo branco.
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
  let seen = 0;
  for (const name of files) {
    for (const line of readFileSync(`src/${name}`, 'utf8').split('\n')) {
      for (const { index } of line.matchAll(/(?<![.\w])pow\(/g)) {
        seen++;
        const base = line.slice(index + 4);
        assert.match(base, SAFE, `${name}: ${line.trim()}`);
      }
    }
  }
  assert.ok(seen > 10, 'encontrou os shaders');
});
