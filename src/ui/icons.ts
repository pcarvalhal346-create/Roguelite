import { engrave } from './engraving.ts';

/** Ícones do jogo, desenhados numa grelha de 48 em dois tons da mesma cor: talhados, não traçados. */
const ICONS = {
  /** Um estilhaço de tempo em voo, com as lascas que larga. */
  attack: `<path d="M42 6 31 30 24 24Z"/><path d="M42 6 24 24 17.5 16.5Z" opacity=".6"/><path d="M24 24 31 30 12 36Z" opacity=".8"/><path d="M24 24 12 36 17.5 16.5Z" opacity=".42"/>
    <path d="M10 25.5 13.6 20l.9 3.2ZM20 40.5l5.8-3-.4 3.2ZM5 43l5.6-6 .8 1.6Z" opacity=".7"/>`,
  /** Uma lâmina de luz que atravessa o rasgão e já vai do outro lado. */
  dodge: `<path d="M20 1c5 8-4 13 1 22s-5 14 1 24c2-11 8-14 4-25S28 10 20 1Z" opacity=".6"/><path d="M1 28l17-7.500.8 6.500Z" opacity=".5"/><path d="M27.500 16 47 10.500 32.500 28l-2.200-6.500Z"/><path d="M3 38l14.500-7.500 1 4.500Z" opacity=".35"/><path d="M29.500 27 43 31l-13 4.500Z" opacity=".8"/>`,
  /** Uma cabeça de veado de frente, com as hastes abertas. */
  ride: `<path d="M20.500 22.500C12 21.500 6.500 14.500 6 3.500l3.300 1.400c.2 3.200 1.200 5.900 3 8.100L12 4.500l3.200 1.300.2 9.700c1.600 1.200 3.500 2 5.700 2.500ZM27.500 22.500C36 21.500 41.500 14.500 42 3.500l-3.300 1.400c-.2 3.200-1.200 5.900-3 8.100L36 4.500l-3.200 1.300-.2 9.700c-1.600 1.200-3.500 2-5.700 2.500Z" opacity=".75"/><path d="M24 20.500c4.600 0 7.200 2.700 7.200 6.600 0 5.300-3.300 7.700-3.900 13.100-.3 3.100-1.200 5.300-3.300 5.300s-3-2.200-3.300-5.300c-.6-5.400-3.900-7.800-3.900-13.100 0-3.900 2.600-6.600 7.200-6.600Z"/><path d="M16.500 25.500 6.500 21.500c.9 4.900 5 7.700 10.300 7.200ZM31.500 25.500l10-4c-.9 4.900-5 7.700-10.300 7.200Z" opacity=".55"/>`,
  /** As ferramentas de quem recolhe. */
  mine: `<path d="M22.500 13.500 27 16 13.500 43.500 8.500 41Z" opacity=".6"/><path d="M4.500 17C12 7 24.500 3.500 36.500 7.500l6 11.500c-7.500-5.500-13-7.500-19.500-7.500-6.500 0-12 1.500-18.500 5.500Z"/>`,
  chop: `<path d="M25.500 10.500 30 13 14.500 44 9.500 41.500Z" opacity=".6"/><path d="M22 5.500 34 11.500c3.500-1.500 6.500-1.500 9.500-.5-.5 7-3.500 12.500-8.500 16.500-1.500-3-4-5-7-6l-11-5.500c-1-4 1.500-8.500 5-10.500Z"/>`,
  reap: `<path d="M12.500 30.500 17.500 35.500 10 45.500 3.500 39Z" opacity=".6"/><path d="M14 34c-1.500-3-1-5 1.500-7C27 18.500 33.500 13 34.500 3c9.500 9 10.500 21.500 3 30-6.500 7-15 7.500-20.500 3 9.500.5 16-4 18-12-5 6-12 8.500-21 10Z"/>`,
  shear: `<path d="M16.500 27.500 34.500 4.500c2.500 3.500 2.500 7 .5 10L22.500 31.500ZM31.500 27.500 13.500 4.500c-2.500 3.500-2.500 7-.5 10L25.500 31.500Z"/><path d="M14.500 28a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7ZM33.500 28a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7Z" fill-rule="evenodd" opacity=".65"/>`,
  /** O ponteiro a voltar para trás. */
  rewind: `<path d="M9.5 6.5 8 21.5l14-4.6-5-2.6A13.6 13.6 0 1 1 10.6 27l-4.4.6A18 18 0 1 0 14 10.6Z"/><path d="M22.6 13h2.8l.9 11.3L33 31l-2.2 2.2-8.6-7.6Z" opacity=".6"/>`,
  /** Quatro riscos na parede e um que os corta: o que se deve, contado. */
  debt: `<path d="M8 9l4-3.500 1 34-4.500 3ZM17.500 8l4-3 .5 35-4 3ZM27 7.500l4-3v35l-4 3.500ZM36.500 7l4-3-.8 35-4 3.500Z" opacity=".62"/><path d="M2 38.500 20 25l1.500 3.500L46 11 29 27.500l-1.800-3.300L3.500 42.500Z"/>`,
  /** Uma ampulheta com a areia suspensa a meio. */
  stasis: `<path d="M11 4h26v4.500H11ZM11 39.500h26V44H11Z"/><path d="M14 10h20c0 7-6.5 9.5-6.5 14S34 31 34 38H14c0-7 6.5-9.5 6.5-14S14 17 14 10Zm3.2 2.600c1.2 5 6.3 7 6.3 11.400s-5.1 6.4-6.3 11.400h13.600c-1.2-5-6.3-7-6.3-11.400s5.1-6.4 6.3-11.400Z" fill-rule="evenodd" opacity=".55"/><path d="M18 14.500h12l-6 6.500Z"/><path d="M24 23.200l1.8 1.8-1.8 1.8-1.8-1.800ZM24 28.500l1.5 1.5-1.5 1.5-1.5-1.500Z" opacity=".85"/>`,
  /** Quatro estilhaços a cair para o mesmo ponto. */
  collapse: `<path d="M24 16.500l7.500 7.500-7.500 7.500-7.500-7.500Z"/>${[45, 135, 225, 315].map((turn) => `<path transform="rotate(${turn} 24 24)" d="M24 13.500 18.800 1.500l5.200-3 5.200 3Z" opacity=".7"/><path transform="rotate(${turn + 45} 24 24)" d="M24 12.500l-2.200-8L24 2.500l2.200 2Z" opacity=".45"/>`).join('')}`,
  /** A mão que nunca largou: uma palma, e ponteiros em vez de dedos. */
  grasp: `<path d="M15.500 27.500 32.500 27 31 38.500c-.7 4.200-3.200 6-7 6s-6.300-1.800-7-6Z"/><path d="M16 26.500 11.600 18.500 9.500 6l5.300 10.500ZM22 25l-2.600-9.500L20 2.500l2.900 12.500ZM27.800 25l-1-10L30 3l.6 12.800ZM32.600 26.500l1-9.500L39.500 7.500l-2.400 11.300Z" opacity=".78"/><path d="M15.500 36 9 31.500 3 23l8.500 5.500 5 3Z" opacity=".55"/>`,
  /** Os ponteiros todos, cada um para seu lado. */
  hands: `${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 24 24)" d="M24 16.500 ${i % 3 ? '22.600 11 24 5.500 25.400 11' : '21.600 9 24 1 26.400 9'}Z"${i % 3 ? ' opacity=".55"' : ''}/>`).join('')}<circle cx="24" cy="24" r="4"/>`,
  /** Um risco de luz que passa por tudo. */
  lance: `<path d="M2 46 20.500 21 46 2 27.500 27Z"/><path d="M4 31 16.500 15.500 31 4 18.500 19.500Z" opacity=".5"/><path d="M17 44 29.500 28.500 44 17 31.500 32.500Z" opacity=".5"/>`,
  /** Já lá vai, e ainda vem a caminho. */
  quicken: `<path d="M22 6h8.500L45 24 30.500 42H22l13-18Z"/><path d="M11.500 10H18l10.500 14L18 38h-6.500l9.500-14Z" opacity=".6"/><path d="M3 14h4.500L15 24 7.500 34H3l6.500-10Z" opacity=".35"/>`,
  /** Uma porta fechada, e lá fora o resto. */
  room: `<path d="M7 45V22.500a17 17 0 0 1 34 0V45h-4.500V22.500a12.500 12.500 0 0 0-25 0V45Z"/><path d="M15 45V23a9 9 0 0 1 9-9v31Z" opacity=".6"/><path d="M26 45V14.200A9 9 0 0 1 33 23v22Z" opacity=".35"/><circle cx="21.200" cy="31" r="1.500"/>`,
  /** Um golpe que se parte contra o que não se mexe. */
  parry: `<path d="M27 2.500h7L36.500 9v30L34 45.500h-7L24.500 39V9Z"/><path d="M2 19.500 14 17l6 7-6 7L2 28.500 6 24Z" opacity=".6"/><path d="M21.500 13.500 13 6l6.500 1.500ZM21.500 34.500 13 42l6.500-1.500Z" opacity=".8"/><path d="M40 17l5-2.500V19ZM40 31l5 2.500V29Z" opacity=".5"/>`,
  /** Uma ferida cosida. */
  mend: `<path d="M4 43C8 24 24 8 44 4 40 24 24 40 4 43Z" opacity=".45"/><path d="M8 13.500 11.500 10 21.500 22 18 25.500ZM22.500 9.500 26 6l12 12-3.500 3.500ZM10.500 27 14 23.500 25 35l-3.500 3.500Z"/><path d="M4 43 44 4 27 25Z"/>`,
  /** Ele, e ele. */
  double: `<g opacity=".45"><circle cx="15" cy="12" r="5.500"/><path d="M15 19c5 0 8 3.500 8.500 9L26 43H4l2.500-15c.6-5.500 3.500-9 8.500-9Z"/></g><circle cx="30" cy="11" r="6.500"/><path d="M30 19.500c6 0 9 4 10 10L43.500 45h-27L20 29.500c1-6 4-10 10-10Z"/>`,
  /** Três atados pelo mesmo fio. */
  tangle: `<path d="M12 11.500c14-9 30 2 25 15-4 10-20 9-21-1-.6-7 9-9 11.500-3l-3 1.200c-1.500-3-5.300-2-5 1.500.6 6.600 11.500 7 14.300 0C37.500 15 24 7.500 14 14.500Z" opacity=".6"/><path d="M24 31.500 11 39l-1.800-3 13-7.500Z" opacity=".6"/><circle cx="11" cy="13" r="6.500"/><circle cx="9.500" cy="38" r="6.500"/><circle cx="38" cy="33.500" r="6.500"/>`,
  /** Uma folha que cai. */
  autumn: `<path d="M43 4C24 3 9 12 9 28c0 3 .8 5.600 2 8L30 17.500 14.500 38.800c2.200 1.500 5 2.200 8 2.200C38 41 44 22 43 4Z"/><path d="M11 36 4 45l3 1.500 7.500-7.700L30 17.500Z" opacity=".5"/><path d="M34 45c1.500-4.500 5-6.500 10-6-1.500 4.500-5 6.500-10 6Z" opacity=".55"/>`,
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
