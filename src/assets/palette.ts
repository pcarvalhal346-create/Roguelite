/**
 * Linguagem de cor do jogo: azul, violeta e dourado são o tempo e Lucius;
 * laranja e vermelho são sempre perigo.
 */
export const PALETTE = {
  mistDeep: 0x231d55,
  mistLight: 0x5d50ad,
  mistWarm: 0xb583bd,

  grassDeep: 0x2b7a66,
  grassMid: 0x4a9e62,
  grassLight: 0x83bf5a,
  grassTip: 0xc5dd72,
  dirt: 0x8f7a80,
  dirtLight: 0xb09a92,
  /** Terra e plantas a que a Fratura roubou a cor. */
  faded: 0x6b5f9c,
  fadedLight: 0x9484c6,
  rockDark: 0x574b80,
  rock: 0x7a6d9e,
  rockLight: 0xa898ba,
  moss: 0x5f9e5a,

  stone: [0xd6cbca, 0xbcb0c0, 0xe3dad0],
  stoneDark: 0x857a9e,
  bark: 0x6b4c5c,
  barkLight: 0x94705f,
  roof: 0x4f5bb8,
  roofLight: 0x7480d8,
  plaster: 0xeadbc6,
  timber: 0x5c4150,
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
