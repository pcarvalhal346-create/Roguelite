import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

/** O jogo fala inglês americano. O código e os documentos, português. */
const PORTUGUESE = /[ãõçáàâéêíóôúÃÕÇÁÀÂÉÊÍÓÔÚ]|\b(não|que|uma|para|com|dos|das|esta|este|vida|tempo|inimigo|voltar|sair|jogar)\b/i;
const BRITISH = /\b(colour|armour|defence|centre|grey|favourite|honour|travell|realis|organis|recognis|theatre|catalogue)\w*/i;
const files = (dir: string, ending: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith(ending)).map((name) => `${dir}/${name}`);

/** Moradas, e o nome de quem fez as letras: ficam como são. */
const NAMES = /https?:\/\/[^\s)]+|Huerta Tipográfica/g;

/** Campos que chegam ao ecrã. */
const SHOWN = new Set(['name', 'title', 'chapter', 'objective', 'text', 'who', 'line', 'flavor', 'epigraph', 'ask', 'thanks', 'track', 'clues', 'device', 'fourth', 'lines', 'trade', 'home', 'gone', 'meetings', 'after', 'homebound', 'said', 'label']);

function* shown(value: unknown, key = ''): Generator<string> {
  if (typeof value === 'string') {
    if (SHOWN.has(key)) yield value;
  } else if (Array.isArray(value)) for (const item of value) yield* shown(item, key);
  else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) yield* shown(item, name);
}

test('tudo o que se lê no jogo está em inglês americano', () => {
  const texts: [string, string][] = [];
  for (const file of files('src/data', '.json')) {
    // Em audio.json os nomes são ficheiros.
    if (file.endsWith('audio.json')) continue;
    for (const text of shown(JSON.parse(readFileSync(file, 'utf8')))) texts.push([file, text]);
  }
  for (const file of [...files('src/ui', '.ts'), 'src/game.ts', 'src/main.ts']) {
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
    // Texto para ler: tem maiúscula, ou espaço, ou acento. O resto são classes e nomes internos.
    for (const [, text] of code.matchAll(/['`"]((?:[^'`"\\\n]|\\.)*)['`"]/g)) if (/[A-ZÀ-Ú]|\s/.test(text!) && !text!.includes('<')) texts.push([file, text!]);
  }
  assert.ok(texts.length > 150, `só encontrou ${texts.length} textos`);
  const wrong = texts.map(([file, text]) => [file, text.replace(NAMES, '')] as const).filter(([, text]) => PORTUGUESE.test(text) || BRITISH.test(text)).map(([file, text]) => `${file}: ${text}`);
  assert.deepEqual(wrong, []);
});
