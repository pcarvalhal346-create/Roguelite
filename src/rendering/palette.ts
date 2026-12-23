/**
 * Linguagem de cor do jogo: azul, violeta e dourado são o tempo e Lucius;
 * laranja e vermelho são sempre perigo.
 */
export const PALETTE = {
  mistDeep: 0x17152f,
  mistLight: 0x5a4c94,

  grass: [0x3f7566, 0x4a8268, 0x376659, 0x568a63],
  dirt: [0x7d6c68, 0x8a7770, 0x716168],
  rock: [0x6a6288, 0x5b5479, 0x787098],
  stone: [0xb9afb6, 0xa79eac, 0xcabfbd],
  stoneDark: 0x7f7690,
  bark: 0x574459,
  leaves: [0x2f6a68, 0x3b7a70, 0x2a5a63],
  leavesGold: [0xc9a254, 0xb98d49],
  roof: 0x4d4a86,
  plaster: 0xc9b8a8,

  time: 0x6fc3ff,
  timeBright: 0xd8f3ff,
  violet: 0x9a78ff,
  gold: 0xffcf6b,

  danger: 0xff5a2e,
  dangerBright: 0xffd2a0,
  ember: 0xff7a3d,
} as const;
