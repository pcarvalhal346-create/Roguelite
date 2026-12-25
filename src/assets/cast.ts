import type { Folk } from './folk.ts';
import { PALETTE } from './palette.ts';

const EMBER = PALETTE.ember;
const HOT = 0xff5a3c;
const BRASS = PALETTE.brass;
const PALE = 0xcfc4d6;
const ASH = 0x8b84a4;

/** O elenco de Evenfall. Laranja só em quem magoa; quem voltou à cidade tem outra luz. */
export const CAST = {
  // I · O bosque
  crier: { size: 0.78, frame: 'small', girth: 1.12, lower: 'legs', upper: 'smock', head: 'bell', right: 'baton', cloth: [0x4a2f5c, 0x8c4f86, 0xe8b070], skin: 0x8a6a58, trim: PALETTE.gold, glow: EMBER, gait: 'quick' },
  // II · O santuário partido
  scribe: { size: 1.05, lower: 'robe', upper: 'robe', head: 'scroll', right: 'quill', left: 'book', cloth: [0x2c2a52, 0x4b4a86, 0x7d80b8], skin: PALE, trim: BRASS, glow: EMBER },
  page: { size: 0.68, frame: 'small', lower: 'legs', upper: 'ribs', head: 'scroll', back: 'pages', cloth: [0x6d6480, 0xb3a68f, 0xe6d9bf], skin: 0xd9ccb2, trim: 0xf0e6d0, glow: EMBER, gait: 'quick' },
  sentry: { size: 1.14, girth: 1.18, lower: 'robe', upper: 'plates', head: 'helm', right: 'pike', left: 'shield', cloth: [0x2e2a5e, 0x5a54a0, 0xb8b2e8], skin: 0x4a4478, trim: 0xd8d2f4, glow: EMBER, gait: 'heavy' },
  chorister: { size: 0.94, lower: 'robe', upper: 'robe', head: 'candle', left: 'book', cloth: [0x4a3d7c, 0x9c90d8, 0xefe8ff], skin: PALE, trim: PALETTE.gold, glow: 0xffa04a },
  // III · O porto parado
  drowned: { size: 1.2, girth: 1.22, lower: 'legs', upper: 'coat', head: 'hood', back: 'net', right: 'anchor', cloth: [0x173848, 0x2b6370, 0x62a39b], skin: 0x7fa8a4, trim: 0xb8a070, glow: EMBER, gait: 'heavy' },
  lantern: { size: 0.86, girth: 0.9, lower: 'legs', upper: 'coat', head: 'lamp', cloth: [0x20304e, 0x3d5478, 0x7a93a8], skin: 0x4a4668, trim: 0xa9875a, glow: 0xffa04a, gait: 'quick' },
  tidewalker: { size: 1.02, girth: 0.94, lower: 'robe', upper: 'ribs', head: 'shell', cloth: [0x155066, 0x2f93aa, 0xb6f0ea], skin: 0x7fc4c8, trim: 0xf2e2c4, glow: EMBER, gait: 'quick' },
  harpooner: { size: 1.1, girth: 1.16, lower: 'legs', upper: 'coat', head: 'diver', right: 'hook', cloth: [0x3a3248, 0x9a6a3c, 0xe0b060], skin: 0x6a5a50, trim: BRASS, glow: 0xffa04a },
  // IV · A fundição
  smith: { size: 1.34, girth: 1.42, lower: 'legs', upper: 'apron', head: 'welder', right: 'hammer', cloth: [0x33262f, 0x5a3b3f, 0x8c5f4a], skin: 0x8a6a68, trim: 0xa3745a, glow: HOT, gait: 'heavy' },
  cinder: { size: 0.72, girth: 1.05, lower: 'legs', upper: 'ribs', head: 'welder', back: 'boiler', cloth: [0x2c2430, 0x4b3438, 0x7a5148], skin: 0x3a3040, trim: 0x8f6a50, glow: HOT, gait: 'quick' },
  stoker: { size: 1.04, girth: 1.14, lower: 'legs', upper: 'apron', head: 'chimney', back: 'boiler', right: 'ladle', cloth: [0x3a2c34, 0x7a4a3c, 0xc98a5a], skin: 0x7a5a5a, trim: 0xb8805a, glow: HOT },
  ironclad: { size: 1.2, girth: 1.5, lower: 'legs', upper: 'plates', head: 'helm', cloth: [0x2a2230, 0x54404a, 0x8a6a64], skin: 0x3a3038, trim: 0xc07850, glow: HOT, gait: 'heavy' },
  // V · O longo inverno
  reaper: { size: 1.16, lower: 'robe', upper: 'robe', head: 'wreath', right: 'scythe', cloth: [0x35456a, 0x6b83a8, 0xc3d4e2], skin: 0x8d7a86, trim: 0xb9c9d6, glow: EMBER },
  thorn: { size: 0.98, girth: 1.1, lower: 'legs', upper: 'ribs', head: 'wreath', back: 'branches', cloth: [0x2f3a56, 0x55658a, 0xa9bccf], skin: 0x6f6074, trim: 0x9fb6c0, glow: EMBER },
  skater: { size: 0.92, girth: 0.94, lower: 'legs', upper: 'smock', head: 'frost', cloth: [0x3a5a94, 0x7fb0e0, 0xf2faff], skin: 0xb8d8f0, trim: 0xe8f4ff, glow: EMBER, gait: 'quick' },
  shoveler: { size: 1.16, girth: 1.3, lower: 'legs', upper: 'coat', head: 'hood', right: 'shovel', cloth: [0x2f4468, 0x55749c, 0xd8e8f4], skin: 0x5a6a88, trim: 0xb8c8d8, glow: EMBER, gait: 'heavy' },
  // VI · O carnaval de papel
  juggler: { size: 0.98, girth: 0.92, lower: 'legs', upper: 'coat', head: 'jester', right: 'clubs', cloth: [0x4a1f5c, 0x8b3f86, 0xe0b45e], skin: PALE, trim: 0xf0c56a, glow: HOT, gait: 'quick' },
  stilt: { size: 1.06, lower: 'stilts', upper: 'coat', head: 'tophat', right: 'cane', cloth: [0x31204f, 0x6a4a9c, 0xc48a5a], skin: PALE, trim: 0xf0c56a, glow: HOT },
  usher: { size: 1.04, girth: 0.98, lower: 'legs', upper: 'coat', head: 'ticket', right: 'shears', cloth: [0x6a1f4a, 0xb8406a, 0xf6cfa0], skin: PALE, trim: PALETTE.gold, glow: HOT, gait: 'quick' },
  balloonist: { size: 1, girth: 1.24, lower: 'legs', upper: 'smock', head: 'jester', back: 'balloons', cloth: [0x2f3f86, 0x5a7fd0, 0xf6d070], skin: PALE, trim: 0xf27aa0, glow: HOT },
  // VII · O avesso
  hollow: { size: 1.08, lower: 'legs', upper: 'coat', head: 'faceless', back: 'cloak', right: 'hand', cloth: [0x15122c, 0x2f2858, 0x5a4f94], skin: 0x2a2452, trim: ASH, glow: EMBER, gait: 'quick' },
  halfway: { size: 1.1, girth: 1.05, lower: 'legs', upper: 'ribs', head: 'helm', back: 'cloak', right: 'pike', cloth: [0x241f4a, 0x4a3f8c, 0x9a8ae0], skin: 0x4a3f7c, trim: 0xb8a8ff, glow: EMBER },
  unsaid: { size: 0.98, girth: 0.9, lower: 'robe', upper: 'robe', head: 'faceless', back: 'pages', cloth: [0x2a2458, 0x6a5cc0, 0xd8d0ff], skin: 0x2a2452, trim: 0xd8d0ff, glow: EMBER },
  // VIII · Tudo o que Lucius levou para trás
  taken: { size: 1.04, girth: 0.96, lower: 'legs', upper: 'coat', head: 'dial', back: 'cloak', right: 'hand', cloth: [0x14204e, 0x2c46a0, 0xd8b45a], skin: PALE, trim: PALETTE.gold, glow: EMBER, gait: 'quick' },

  // Nos mapas: quem rouba minutos, e quem os vende
  thief: { size: 0.8, girth: 1.02, lower: 'legs', upper: 'coat', head: 'hood', back: 'sack', cloth: [0x2a2350, 0x5a4a9c, 0xa79be0], skin: 0x8a80b8, trim: PALETTE.gold, glow: PALETTE.goldBright, gait: 'quick' },
  nell: { size: 1, frame: 'slim', girth: 0.94, lower: 'legs', upper: 'coat', head: 'nell', back: 'wares', left: 'lantern', cloth: [0x4a3550, 0xc08a3a, 0xf2d089], skin: 0x8a5a46, trim: BRASS, glow: PALETTE.time, hair: 0x2c1c2c },

  // Guardiões
  oriel: { size: 2.05, girth: 1.05, lower: 'robe', upper: 'robe', head: 'scroll', back: 'pages', right: 'quill', left: 'book', cloth: [0x232046, 0x44407c, 0x8a86c4], skin: PALE, trim: PALETTE.gold, glow: EMBER },
  ferryman: { size: 2.1, girth: 1.2, lower: 'robe', upper: 'coat', head: 'hood', back: 'net', right: 'oar', left: 'lantern', cloth: [0x12303f, 0x24566a, 0x5f9fa6], skin: 0x6f9a98, trim: BRASS, glow: EMBER, gait: 'heavy' },
  halloran: { size: 2.2, girth: 1.55, lower: 'legs', upper: 'apron', head: 'welder', back: 'boiler', right: 'bell', cloth: [0x2c2029, 0x54343a, 0x99613f], skin: 0x9c7468, trim: PALETTE.gold, glow: HOT, gait: 'heavy' },
  gardener: { size: 2.15, girth: 1.1, lower: 'robe', upper: 'robe', head: 'wreath', back: 'branches', right: 'scythe', cloth: [0x2c3f66, 0x5f7fa6, 0xd3e2ec], skin: 0x7d6a70, trim: 0xdfe9f0, glow: HOT },
  barker: { size: 2, lower: 'legs', upper: 'coat', head: 'tophat', back: 'balloons', right: 'cane', cloth: [0x3a1238, 0x8a2f58, 0xf0b85a], skin: PALE, trim: PALETTE.gold, glow: HOT, gait: 'quick' },
  stranger: { size: 1.72, lower: 'robe', upper: 'robe', head: 'faceless', back: 'cloak', right: 'hand', cloth: [0x1b1637, 0x2f2860, 0x4a3f86], skin: 0x241e48, trim: BRASS, glow: 0xffb35a },

  // Fora da campanha: ecos que ficaram para trás
  understudy: { size: 1.75, lower: 'legs', upper: 'coat', head: 'jester', back: 'cloak', right: 'hand', cloth: [0x24305e, 0x4a5fa8, 0xb8c4e8], skin: PALE, trim: PALETTE.gold, glow: HOT, gait: 'quick' },
  eight: { size: 1.7, girth: 0.92, lower: 'legs', upper: 'coat', head: 'dial', right: 'hand', left: 'hand', cloth: [0x201c34, 0x47406a, 0x8f86b8], skin: PALE, trim: PALETTE.gold, glow: HOT, gait: 'quick' },
  uncast: { size: 2.3, girth: 1.6, lower: 'robe', upper: 'plates', head: 'bell', right: 'bell', cloth: [0x3a2a30, 0x6a4a40, 0xb0804a], skin: 0x6a4a40, trim: 0xd0954a, glow: HOT, gait: 'heavy' },
  astronomer: { size: 1.9, lower: 'robe', upper: 'robe', head: 'dial', back: 'gear', right: 'baton', left: 'book', cloth: [0x161a48, 0x2c3a86, 0x7f98e0], skin: PALE, trim: PALETTE.gold, glow: EMBER },
  quiet: { size: 2, girth: 1.15, lower: 'robe', upper: 'plates', head: 'bell', right: 'hammer', cloth: [0x20224a, 0x3a3f7a, 0x7a84c8], skin: 0x3a3f7a, trim: BRASS, glow: EMBER, gait: 'heavy' },
  tailor: { size: 1.85, girth: 0.9, lower: 'stilts', upper: 'coat', head: 'faceless', right: 'shears', left: 'shears', cloth: [0x2a1f3d, 0x5d3f70, 0xc89a7a], skin: 0x3a3050, trim: 0xe0d2c0, glow: HOT },
  runner: { size: 1.5, girth: 0.88, lower: 'legs', upper: 'ribs', head: 'jester', cloth: [0x5a2430, 0xb04a44, 0xf0c070], skin: PALE, trim: 0xf0e0c0, glow: HOT, gait: 'quick' },
  patient: { size: 1.95, girth: 1.3, lower: 'robe', upper: 'ribs', head: 'lamp', back: 'gear', cloth: [0x3a2030, 0x7a3a4c, 0xc88a80], skin: 0x8a6a78, trim: BRASS, glow: HOT, gait: 'heavy' },
  counter: { size: 1.8, lower: 'robe', upper: 'coat', head: 'dial', back: 'cloak', right: 'cane', left: 'lantern', cloth: [0x1c1a30, 0x3f3a60, 0xa89cc8], skin: PALE, trim: PALETTE.gold, glow: EMBER },

  // Quem volta a Evenfall
  tamsin: { size: 0.98, frame: 'slim', girth: 0.92, lower: 'legs', upper: 'apron', head: 'tamsin', right: 'hammer', cloth: [0x3d3354, 0x5a4a6a, 0xa8643c], skin: 0xb98468, trim: BRASS, glow: PALETTE.gold, hair: 0x3a2230, shirt: [0xb8a890, 0xf0e4cc] },
  almond: { size: 1, girth: 1.35, lower: 'legs', upper: 'apron', head: 'almond', left: 'basket', cloth: [0x4a4a6a, 0xd8cfe4, 0xfaf2e4], skin: 0xe0b090, trim: 0xe0a860, glow: PALETTE.gold, hair: 0x9a9aa8, shirt: [0x7f92c0, 0xc4d2f0] },
  oriole: { size: 1, frame: 'slim', girth: 0.95, lower: 'robe', upper: 'robe', head: 'oriole', left: 'book', cloth: [0x2c2a52, 0x5a5a9a, 0xb8bce8], skin: 0xd0a088, trim: PALETTE.gold, glow: PALETTE.time, hair: 0xc8c0d0 },
  finch: { size: 1.02, lower: 'legs', upper: 'coat', head: 'finch', right: 'lantern', cloth: [0x2a3a5a, 0x4a6a8a, 0x9ab8c0], skin: 0x9a6a54, trim: BRASS, glow: PALETTE.gold, hair: 0x2a2030 },
  june: { size: 0.95, frame: 'slim', girth: 0.92, lower: 'robe', upper: 'apron', head: 'june', left: 'basket', cloth: [0x3a5a5a, 0x6a9a7a, 0xe0e8c8], skin: 0xecc0a0, trim: 0xe05a7a, glow: PALETTE.gold, hair: 0xb0603a, shirt: [0xe8c890, 0xfff0cc] },
  pell: { size: 1.02, girth: 0.9, lower: 'legs', upper: 'coat', head: 'pell', right: 'broom', cloth: [0x4a2f4a, 0x7a4f6a, 0xc8a0a0], skin: 0xd8a888, trim: BRASS, glow: PALETTE.gold, hair: 0x5a3a2a },
  tick: { size: 0.66, frame: 'small', girth: 0.95, lower: 'legs', upper: 'coat', head: 'tick', cloth: [0x3a4a6a, 0x5a7ab0, 0xe0c88a], skin: 0xc89478, trim: BRASS, glow: PALETTE.gold, hair: 0x3a2a2a, gait: 'quick' },
  maren: { size: 1, frame: 'slim', girth: 0.9, lower: 'robe', upper: 'robe', head: 'maren', cloth: [0x2a2a5a, 0x4a5a9a, 0xe0c080], skin: 0xf0c4a4, trim: PALETTE.gold, glow: PALETTE.time, hair: 0x5a3430 },
  // Quem se encontra pelos mapas, e pode querer vir para casa
  postman: { size: 0.99, girth: 1.06, lower: 'legs', upper: 'coat', head: 'cap', back: 'sack', cloth: [0x25406e, 0x3f6cb0, 0xe0c88a], skin: 0xd9a684, trim: BRASS, glow: PALETTE.gold, hair: 0xb9b6c6 },
  teacher: { size: 0.97, frame: 'slim', girth: 0.92, lower: 'robe', upper: 'robe', head: 'bun', right: 'baton', cloth: [0x3a5f58, 0x5f9a88, 0xe8dcb8], skin: 0x8a5a46, trim: PALETTE.gold, glow: PALETTE.time, hair: 0x2a1c26 },
  reader: { size: 0.8, frame: 'slim', girth: 0.92, lower: 'robe', upper: 'smock', head: 'maren', left: 'book', cloth: [0x33305e, 0x5c56a0, 0xd6cdf0], skin: 0xc98f70, trim: BRASS, glow: PALETTE.time, hair: 0x2b2438 },
  nightkeeper: { size: 1, girth: 1.12, lower: 'robe', upper: 'coat', head: 'almond', right: 'lantern', cloth: [0x26264a, 0x4a4686, 0x9d95cc], skin: 0xd8a88c, trim: BRASS, glow: PALETTE.gold, hair: 0xd8d4e0 },
  pilot: { size: 1.02, girth: 1.08, lower: 'legs', upper: 'coat', head: 'tamsin', left: 'lantern', cloth: [0x1d3a52, 0x2f6a88, 0xe9e2cc], skin: 0x9a6a54, trim: PALETTE.gold, glow: PALETTE.gold, hair: 0x8a8898 },
  ticketgirl: { size: 0.9, frame: 'slim', girth: 0.9, lower: 'robe', upper: 'apron', head: 'june', cloth: [0x2f5f7a, 0x58a0b8, 0xf6ead0], skin: 0xf0c4a4, trim: 0xe8c060, glow: PALETTE.gold, hair: 0xd8a850, shirt: [0xb8d4e0, 0xeef8fc] },
  coatboy: { size: 0.68, frame: 'small', girth: 0.96, lower: 'legs', upper: 'smock', head: 'tick', cloth: [0x4a3a4a, 0x86645e, 0xd8b890], skin: 0x9a6a54, trim: BRASS, glow: PALETTE.gold, hair: 0x241a22, gait: 'quick' },
  foreman: { size: 1.08, girth: 1.18, lower: 'legs', upper: 'apron', head: 'cap', cloth: [0x4a3a4a, 0x86645e, 0xd8b890], skin: 0x9a6a54, trim: BRASS, glow: PALETTE.gold, hair: 0x241a22, shirt: [0x8a90a8, 0xd0d6e6] },
  bellows: { size: 0.99, frame: 'slim', girth: 0.96, lower: 'legs', upper: 'apron', head: 'bun', right: 'hammer', cloth: [0x3f3a5a, 0x6d5f86, 0xcfa080], skin: 0xe0b090, trim: BRASS, glow: PALETTE.gold, hair: 0xa8a4b4, shirt: [0x9a5a6a, 0xe0a8a8] },
  cups: { size: 0.96, frame: 'slim', girth: 0.94, lower: 'robe', upper: 'coat', head: 'oriole', left: 'basket', cloth: [0x4a3a66, 0x8a72b0, 0xf0e6f4], skin: 0xf0c8ac, trim: 0xd9c6a0, glow: PALETTE.gold, hair: 0xe8e4ee },
  rink: { size: 1, girth: 0.94, lower: 'legs', upper: 'coat', head: 'finch', right: 'broom', cloth: [0x2f4a78, 0x5c86bc, 0xf2f0ea], skin: 0xd8a888, trim: 0xe8e2d0, glow: PALETTE.time, hair: 0x8a6a4a },
  assistant: { size: 0.98, frame: 'slim', girth: 0.88, lower: 'robe', upper: 'apron', head: 'nell', cloth: [0x4a2468, 0x9048b0, 0xf0d890], skin: 0xf0c4a4, trim: PALETTE.gold, glow: PALETTE.goldBright, hair: 0x3a2030, shirt: [0x7a3a98, 0xc890e0] },
  magician: { size: 1.06, girth: 0.9, lower: 'legs', upper: 'coat', head: 'pell', right: 'cane', cloth: [0x2a1c46, 0x5a3a8c, 0xf0d890], skin: 0xe0b498, trim: PALETTE.gold, glow: PALETTE.time, hair: 0x2a2030 },
  carousel: { size: 1.02, girth: 1.3, lower: 'legs', upper: 'coat', head: 'almond', right: 'cane', cloth: [0x54306a, 0xa0589a, 0xf6d890], skin: 0xeab898, trim: PALETTE.gold, glow: PALETTE.gold, hair: 0xe8dcc8 },
  watchman: { size: 1.06, girth: 1.02, lower: 'legs', upper: 'coat', head: 'cap', right: 'lantern', cloth: [0x1f2348, 0x3c4488, 0xb8bce8], skin: 0x7a4c3c, trim: BRASS, glow: PALETTE.gold, hair: 0x9a98a8 },
  locksmith: { size: 0.96, girth: 1.1, lower: 'legs', upper: 'apron', head: 'pell', cloth: [0x2e3058, 0x585c98, 0xd8c08a], skin: 0xd09a78, trim: PALETTE.gold, glow: PALETTE.goldBright, hair: 0x9a94a4, shirt: [0x6a6a8a, 0xc0c4dc] },
  quarter: { size: 0.95, frame: 'slim', girth: 0.96, lower: 'robe', upper: 'apron', head: 'bun', left: 'basket', cloth: [0x4a3550, 0xb07a4a, 0xf4e2b8], skin: 0x8a5a46, trim: BRASS, glow: PALETTE.gold, hair: 0xb8b0bc, shirt: [0x5a78a8, 0xc4d4ee] },
  wren: { size: 0.62, frame: 'small', girth: 0.92, lower: 'legs', upper: 'smock', head: 'wren', cloth: [0x4a3a5c, 0xc23a4c, 0xf5cf8a], skin: 0xffd9bd, trim: 0xffe9b0, glow: PALETTE.gold, hair: 0x6a3c34, gait: 'quick' },
} as const satisfies Record<string, Folk>;
