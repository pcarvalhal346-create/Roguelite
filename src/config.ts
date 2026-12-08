/** Constantes globais do jogo. */
export const GAME_H = 540;
export const MIN_W = 960;
export const MAX_W = 1280;
export const TILE = 32;

export const COLORS = {
  ambient: 0x4a4458,
  ambientBoss: 0x3a3044,
  ambientDark: 0x0e0c14,
  torch: 0xffa050,
  spectral: 0x6ef3e6,
  gold: 0xe8c15a,
  fire: 0xff6a2a,
  xp: 0xc48bff,
  heal: 0x7aff8a,
  white: 0xffffff,
  red: 0xff3a2a,
};

export const DEPTH = {
  floor: 0,
  decal: 5,
  liquid: 2,
  telegraph: 8,
  zone: 9,
  shadow: 10,
  // entidades usam 100 + y
  entityBase: 100,
  overhead: 50_000,
  light: 60_000,
  vignette: 60_100,
  numbers: 60_200,
  fade: 70_000,
};

/** Largura lógica calculada no boot a partir do aspecto da tela (paisagem). */
export function computeGameWidth(): number {
  const w = Math.max(window.innerWidth, window.innerHeight);
  const h = Math.min(window.innerWidth, window.innerHeight);
  const ratio = w / Math.max(1, h);
  return Math.round(Math.min(MAX_W, Math.max(MIN_W, GAME_H * ratio)) / 2) * 2;
}
