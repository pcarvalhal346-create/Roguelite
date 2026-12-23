import { engrave } from './engraving.ts';

/** Ícones do jogo, desenhados numa grelha de 48 em dois tons da mesma cor: talhados, não traçados. */
const ICONS = {
  /** Um estilhaço de tempo em voo, com as lascas que larga. */
  attack: `<path d="M42 6 31 30 24 24Z"/><path d="M42 6 24 24 17.5 16.5Z" opacity=".6"/><path d="M24 24 31 30 12 36Z" opacity=".8"/><path d="M24 24 12 36 17.5 16.5Z" opacity=".42"/>
    <path d="M10 25.5 13.6 20l.9 3.2ZM20 40.5l5.8-3-.4 3.2ZM5 43l5.6-6 .8 1.6Z" opacity=".7"/>`,
  /** Três fases de uma lua que foge: onde Lucius está, e onde já não está. */
  dodge: `<path d="M27 5a19 19 0 0 1 0 38 26 26 0 0 0 0-38Z"/><path d="M17.5 9.5a16 16 0 0 1 0 29 22 22 0 0 0 0-29Z" opacity=".55"/><path d="M9 14a13 13 0 0 1 0 20 17 17 0 0 0 0-20Z" opacity=".28"/>`,
  /** O ponteiro a voltar para trás. */
  rewind: `<path d="M9.5 6.5 8 21.5l14-4.6-5-2.6A13.6 13.6 0 1 1 10.6 27l-4.4.6A18 18 0 1 0 14 10.6Z"/><path d="M22.6 13h2.8l.9 11.3L33 31l-2.2 2.2-8.6-7.6Z" opacity=".6"/>`,
  move: `<path d="M24 3l5.5 8h-11ZM24 45l5.5-8h-11ZM3 24l8-5.5v11ZM45 24l-8-5.5v11Z" opacity=".55"/><circle cx="24" cy="24" r="8.5"/>`,
  pause: '<path d="M15 11l6-1.5v29L15 37ZM33 11l-6-1.5v29L33 37Z"/>',
  turn: '<path d="M8 21h32v18H8Zm3 3v12h26V24Z" fill-rule="evenodd"/><path d="M12 13a17 17 0 0 1 21-1.6L35.6 7l2.4 11-11-2 3.6-2.2A14 14 0 0 0 14 15.4Z" opacity=".6"/>',
  mouseLeft: '<path d="M24 4C15 4 10.5 10 10.5 19v10c0 9 5 15 13.5 15s13.5-6 13.5-15V19C37.5 10 33 4 24 4Zm0 3c7 0 10.5 5 10.5 12v10c0 7.4-3.9 12-10.5 12s-10.5-4.6-10.5-12V19c0-7 3.5-12 10.5-12Z" fill-rule="evenodd" opacity=".6"/><path d="M22.6 7v14h-9V19c0-6.500 3-11.500 9-12Z"/>',
  mouseRight: '<path d="M24 4C15 4 10.5 10 10.5 19v10c0 9 5 15 13.5 15s13.5-6 13.5-15V19C37.5 10 33 4 24 4Zm0 3c7 0 10.5 5 10.5 12v10c0 7.4-3.9 12-10.5 12s-10.5-4.6-10.5-12V19c0-7 3.5-12 10.5-12Z" fill-rule="evenodd" opacity=".6"/><path d="M25.4 7v14h9V19c0-6.500-3-11.500-9-12Z"/>',
  previous: '<path d="M31 9 14 24l17 15-6-15Z"/>',
  next: '<path d="M17 9l17 15-17 15 6-15Z"/>',
} as const;

export type IconName = keyof typeof ICONS;

export const icon = (name: IconName): SVGSVGElement => engrave('0 0 48 48', `icon ${name}`, ICONS[name]);
