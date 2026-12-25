/**
 * Linguagem de cor do jogo: azul, violeta e dourado são o tempo e Lucius;
 * laranja e vermelho são sempre perigo.
 */
export const PALETTE = {
  mistDeep: 0x1f2850,
  mistLight: 0x5b70a0,
  mistWarm: 0xb0b2cc,

  grassDeep: 0x33624c,
  grassMid: 0x5e8248,
  grassLight: 0x98a452,
  grassTip: 0xd2cc74,
  dirt: 0x7e6654,
  dirtLight: 0xa88c6c,
  /** Terra e plantas a que a Fratura roubou a cor. */
  faded: 0x625c8e,
  fadedLight: 0x8c84ba,
  rockDark: 0x4a4866,
  rock: 0x777080,
  rockLight: 0xb8aa98,
  moss: 0x72884a,

  stone: [0xd4c8b4, 0xb6aca4, 0xe4dac6],
  stoneDark: 0x7c7484,
  bark: 0x644639,
  barkLight: 0xa27c58,
  roof: 0x4f5bb8,
  roofLight: 0x7480d8,
  plaster: 0xeadbc6,
  timber: 0x5e4238,
  iron: 0x39345c,

  time: 0x6fc3ff,
  timeBright: 0xd8f3ff,
  violet: 0x9a78ff,
  gold: 0xffcf6b,
  goldBright: 0xffe7a8,
  brass: 0xd9a24a,

  danger: 0xff5a2e,
  dangerBright: 0xffd2a0,
  ember: 0xff7a3d,

  outline: 0x1e1640,
} as const;

/** O metal de cada tier, do estanho à luz das estrelas: base e brilho. */
export const METALS: readonly [base: number, light: number][] = [
  [0x8d93a8, 0xc3c9d8], [0xb0705a, 0xe0a88c], [0xa98146, 0xe2bd7c], [0xd19a3c, 0xffdf92],
  [0x7f8fb5, 0xd3def5], [0xb9c4de, 0xf6f9ff], [0xf0b73c, 0xfff0b0], [0x7fa8ff, 0xf0f8ff],
];
