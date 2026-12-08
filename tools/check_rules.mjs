/**
 * Verifica as regras OBRIGATÓRIAS do DIRETRIZES_DO_PROJETO.md no código do jogo:
 * nada de canvas/gráficos desenhados por código, WebGL forçado, sem TODO/placeholder,
 * todo asset referenciado existe no manifesto, i18n completo e créditos presentes.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|tsx|js|mjs|html)$/.test(f)) files.push(p);
  }
};
walk(join(ROOT, 'src'));
files.push(join(ROOT, 'index.html'));

const BANNED = [
  [/\.add\.graphics\b|new\s+Phaser\.GameObjects\.Graphics|\bGraphics\(/, 'Graphics (desenho por código)'],
  [/\.add\.(rectangle|circle|ellipse|triangle|polygon|arc|star|line|grid|isobox|isotriangle|curve)\(/, 'formas geométricas desenhadas por código'],
  [/generateTexture\(/, 'generateTexture'],
  [/getContext\(\s*['"]2d['"]/, 'canvas 2D'],
  [/Phaser\.CANVAS\b|Phaser\.AUTO\b/, 'renderizador que não é WebGL forçado'],
  [/\.add\.text\(/, 'Text (fonte do sistema) — use BitmapText'],
  [/\.add\.particles\(/, 'partículas geradas (use flipbooks)'],
  [/\bTODO\b|\bFIXME\b|\bXXX\b|placeholder/i, 'TODO/placeholder'],
];
const problems = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  src.split('\n').forEach((line, i) => {
    for (const [re, why] of BANNED) if (re.test(line)) problems.push(`${f.replace(ROOT, '')}:${i + 1}  ${why}`);
  });
}

const main = readFileSync(join(ROOT, 'src/main.ts'), 'utf8');
if (!/type:\s*Phaser\.WEBGL/.test(main)) problems.push('src/main.ts: renderizador deve ser Phaser.WEBGL');
if (!/pixelArt:\s*true/.test(main)) problems.push('src/main.ts: pixelArt deve estar ligado');

// assets referenciados existem
const manifestPath = join(ROOT, 'public/assets/manifest.json');
if (!existsSync(manifestPath)) problems.push('manifest.json ausente: rode npm run assets');
else {
  const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const keys = new Set([...Object.keys(m.sheets), ...Object.keys(m.images), ...Object.keys(m.audio), ...Object.keys(m.fonts)]);
  const icons = new Set(Object.keys(m.sheets.icons?.index ?? {}));
  const all = [m.sheets, m.images].flatMap((o) => Object.values(o).map((v) => (typeof v === 'string' ? v : v.file)));
  for (const f of all) if (!existsSync(join(ROOT, 'public', f))) problems.push(`asset ausente: ${f}`);
  for (const files_ of Object.values(m.audio)) for (const f of files_) if (!existsSync(join(ROOT, 'public', f))) problems.push(`áudio ausente: ${f}`);
  const src = files.map((f) => readFileSync(f, 'utf8')).join('\n') + readFileSync(join(ROOT, 'src/data/enemies.ts'), 'utf8');
  const used = new Set();
  for (const re of [/AudioBus\.play(?:Music)?\(\s*'([a-z0-9_]+)'/g, /\.(?:sprite|image|play)\(\s*[^,]+,\s*[^,]+,\s*'([a-z0-9_]+)'/g, /sprite:\s*'([a-z0-9_]+)'/g, /'(fx_[a-z0-9_]+|pr_[a-z0-9_]+|p_[a-z0-9_]+|mus_[a-z0-9_]+)'/g]) {
    for (const mm of src.matchAll(re)) used.add(mm[1]);
  }
  for (const k of used) if (!keys.has(k) && !icons.has(k)) problems.push(`chave de asset desconhecida no código: ${k}`);
  for (const mm of src.matchAll(/icon\([^,]+,[^,]+,[^,]+,\s*'([a-z0-9_]+)'/g)) if (!icons.has(mm[1])) problems.push(`ícone desconhecido: ${mm[1]}`);
}

// i18n: mesmas chaves nas duas línguas
const keysOf = (f) => new Set([...readFileSync(join(ROOT, f), 'utf8').matchAll(/'([a-z0-9_.]+)':/g)].map((m) => m[1]));
const pt = keysOf('src/i18n/pt-BR.ts'), en = keysOf('src/i18n/en.ts');
for (const k of pt) if (!en.has(k)) problems.push(`i18n: falta em en: ${k}`);
for (const k of en) if (!pt.has(k)) problems.push(`i18n: falta em pt-BR: ${k}`);
const allSrc = files.map((f) => readFileSync(f, 'utf8')).join('\n');
for (const mm of allSrc.matchAll(/\bt\('([a-z0-9_.]+)'/g)) if (!pt.has(mm[1])) problems.push(`i18n: chave usada e inexistente: ${mm[1]}`);

if (!existsSync(join(ROOT, 'CREDITS.md'))) problems.push('CREDITS.md ausente');

if (problems.length) {
  console.error(`${problems.length} violação(ões):`);
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
console.log(`OK: ${files.length} arquivos verificados, nenhuma regra violada.`);
