/**
 * Linguagem de cor do jogo: azul, violeta e dourado são o tempo e Lucius;
 * laranja e vermelho são sempre perigo.
 */
export const PALETTE = {
  mistDeep: 0x1b1840,
  mistLight: 0x6a58b4,

  grassDeep: 0x1f5a5c,
  grassMid: 0x3d8a63,
  grassLight: 0x86b85c,
  dirt: 0x8d6f66,
  dirtLight: 0xb08f78,
  rock: 0x6d6296,
  rockLight: 0xa294b8,

  stone: [0xcfc4c4, 0xb9adbb, 0xded5cc],
  stoneDark: 0x81769a,
  bark: 0x5d4560,
  leaves: [0x2c7a72, 0x3b9476, 0x246a70],
  leavesGold: [0xe3aa4a, 0xf0c566, 0xc98a45],
  roof: 0x5a55a8,
  plaster: 0xe0cdb8,
  iron: 0x3f3960,

  time: 0x6fc3ff,
  timeBright: 0xd8f3ff,
  violet: 0x9a78ff,
  gold: 0xffcf6b,

  danger: 0xff5a2e,
  dangerBright: 0xffd2a0,
  ember: 0xff7a3d,

  outline: 0x1e1640,
} as const;
