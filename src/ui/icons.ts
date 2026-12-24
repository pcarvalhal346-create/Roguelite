import { engrave } from './engraving.ts';

/** Ícones do jogo, desenhados numa grelha de 48 em dois tons da mesma cor: talhados, não traçados. */
const ICONS = {
  /** Um estilhaço de tempo em voo, com as lascas que larga. */
  attack: `<path d="M42 6 31 30 24 24Z"/><path d="M42 6 24 24 17.5 16.5Z" opacity=".6"/><path d="M24 24 31 30 12 36Z" opacity=".8"/><path d="M24 24 12 36 17.5 16.5Z" opacity=".42"/>
    <path d="M10 25.5 13.6 20l.9 3.2ZM20 40.5l5.8-3-.4 3.2ZM5 43l5.6-6 .8 1.6Z" opacity=".7"/>`,
  /** Uma lâmina de luz que atravessa o rasgão e já vai do outro lado. */
  dodge: `<path d="M22 3c4 7-3 11 1 18s-4 12 1 24c1-9 6-12 3-22S28 11 22 3Z" opacity=".55"/><path d="M3 27l15-5.5.5 4.200Z" opacity=".45"/><path d="M29 17.5 46 13 33 26.500l-1.5-5Z"/><path d="M4 35l13-6 .8 3Z" opacity=".25"/><path d="M31 24.5 41 27l-9.5 3Z" opacity=".6"/>`,
  /** O ponteiro a voltar para trás. */
  rewind: `<path d="M9.5 6.5 8 21.5l14-4.6-5-2.6A13.6 13.6 0 1 1 10.6 27l-4.4.6A18 18 0 1 0 14 10.6Z"/><path d="M22.6 13h2.8l.9 11.3L33 31l-2.2 2.2-8.6-7.6Z" opacity=".6"/>`,
  /** Um mostrador, a parte da volta que o ponteiro já deu, e o ponteiro. */
  sweep: `<path d="M24 3a21 21 0 1 1 0 42 21 21 0 0 1 0-42Zm0 3a18 18 0 1 0 0 36 18 18 0 0 0 0-36Z" fill-rule="evenodd" opacity=".55"/><path d="M24 24V8.500A15.500 15.500 0 1 1 9 28Z" opacity=".32"/><path d="M23 6h2v5h-2ZM37 23h5v2h-5ZM23 37h2v5h-2Z" opacity=".85"/><path d="M26.500 21 4 29.600l14.500-1.800 7.500-1Z"/><circle cx="25.500" cy="23.500" r="3.6"/>`,
  /** Uma ampulheta com a areia suspensa a meio. */
  stasis: `<path d="M11 4h26v4.500H11ZM11 39.500h26V44H11Z"/><path d="M14 10h20c0 7-6.5 9.5-6.5 14S34 31 34 38H14c0-7 6.5-9.5 6.5-14S14 17 14 10Zm3.2 2.600c1.2 5 6.3 7 6.3 11.400s-5.1 6.4-6.3 11.400h13.600c-1.2-5-6.3-7-6.3-11.400s5.1-6.4 6.3-11.400Z" fill-rule="evenodd" opacity=".55"/><path d="M18 14.500h12l-6 6.500Z"/><path d="M24 23.200l1.8 1.8-1.8 1.8-1.8-1.800ZM24 28.500l1.5 1.5-1.5 1.5-1.5-1.500Z" opacity=".85"/>`,
  /** Tudo a cair em espiral para o mesmo ponto. */
  collapse: `<circle cx="24" cy="24" r="5.5"/><path d="M24 3a21 21 0 0 1 20 14.500l-4.3 1.300A17 17 0 0 0 24 8.500a14 14 0 0 1-3.6-.6Z"/><path d="M45 26a21 21 0 0 1-22.5 19l.6-4.500A17 17 0 0 0 39 29.500a14 14 0 0 1 2.4-2.700Z" opacity=".75"/><path d="M12.5 41.500A21 21 0 0 1 7.5 11.500L11 14.300A17 17 0 0 0 13.5 36a14 14 0 0 1 1.2 3.500Z" opacity=".5"/><path d="M24 12.500l1.7 4.2-3.2.2ZM34.5 30l-4.5.2 1.5-2.900ZM13.8 30.500l2.7-3.6 1.8 2.700Z" opacity=".85"/>`,
  /** A mão que nunca largou: uma palma, e ponteiros em vez de dedos. */
  grasp: `<path d="M15.500 27.500 32.500 27 31 38.500c-.7 4.200-3.200 6-7 6s-6.300-1.800-7-6Z"/><path d="M16 26.500 11.600 18.500 9.500 6l5.300 10.500ZM22 25l-2.600-9.500L20 2.500l2.900 12.500ZM27.800 25l-1-10L30 3l.6 12.800ZM32.600 26.500l1-9.500L39.500 7.500l-2.400 11.300Z" opacity=".78"/><path d="M15.500 36 9 31.500 3 23l8.500 5.500 5 3Z" opacity=".55"/>`,
  move: `<path d="M24 3l5.5 8h-11ZM24 45l5.5-8h-11ZM3 24l8-5.5v11ZM45 24l-8-5.5v11Z" opacity=".55"/><circle cx="24" cy="24" r="8.5"/>`,
  /** A bolsa de Lucius: equipamento, grelha e oficina. */
  satchel: '<path d="M8 17h32l3 27H5Z" opacity=".55"/><path d="M8 17h32l1.6 13-12.1 4h-11l-12.1-4Z"/><path d="M15.5 17C15.5 8.5 18.5 4 24 4s8.5 4.5 8.5 13H29c0-6-1.6-9.5-5-9.5S19 11 19 17Z" opacity=".8"/>',
  pause: '<path d="M15 11l6-1.5v29L15 37ZM33 11l-6-1.5v29L33 37Z"/>',
  turn: '<path d="M8 21h32v18H8Zm3 3v12h26V24Z" fill-rule="evenodd"/><path d="M12 13a17 17 0 0 1 21-1.6L35.6 7l2.4 11-11-2 3.6-2.2A14 14 0 0 0 14 15.4Z" opacity=".6"/>',
  mouseLeft: '<path d="M24 4C15 4 10.5 10 10.5 19v10c0 9 5 15 13.5 15s13.5-6 13.5-15V19C37.5 10 33 4 24 4Zm0 3c7 0 10.5 5 10.5 12v10c0 7.4-3.9 12-10.5 12s-10.5-4.6-10.5-12V19c0-7 3.5-12 10.5-12Z" fill-rule="evenodd" opacity=".6"/><path d="M22.6 7v14h-9V19c0-6.5 3-11.5 9-12Z"/>',
  mouseRight: '<path d="M24 4C15 4 10.5 10 10.5 19v10c0 9 5 15 13.5 15s13.5-6 13.5-15V19C37.5 10 33 4 24 4Zm0 3c7 0 10.5 5 10.5 12v10c0 7.4-3.9 12-10.5 12s-10.5-4.6-10.5-12V19c0-7 3.5-12 10.5-12Z" fill-rule="evenodd" opacity=".6"/><path d="M25.4 7v14h9V19c0-6.5-3-11.5-9-12Z"/>',
  previous: '<path d="M31 9 14 24l17 15-6-15Z"/>',
  next: '<path d="M17 9l17 15-17 15 6-15Z"/>',
} as const;

export type IconName = keyof typeof ICONS;

/** Só o desenho, para o pôr dentro de outro. */
export const glyph = (name: IconName): string => ICONS[name];
export const icon = (name: IconName): SVGSVGElement => engrave('0 0 48 48', `icon ${name}`, ICONS[name]);
