import type { Family } from '../../hero/items.ts';
import type { Form, Perk } from '../../hero/stats.ts';

/**
 * As peças de Lucius, desenhadas numa grelha de 48. Cada desenho tem até quatro tintas, que o CSS escolhe:
 * o corpo (pano da família, ou metal da arma), `t` (o metal do tier), `g` (o que brilha) e `k` (o que se corta).
 * `s` e `d` são o corpo mais escuro e quase apagado.
 */
type Piece = 'hood' | 'coat' | 'boots' | 'amulet' | 'ring';

/** Metade de um desenho, e a outra metade ao espelho. */
const both = (half: string): string => `${half}<g transform="matrix(-1 0 0 1 48 0)">${half}</g>`;
const line = (d: string, width: number, className = '', extra = ''): string => `<path d="${d}" class="line ${className}" stroke-width="${width}" ${extra}/>`;
const star = (x: number, y: number, r: number, className = 'g'): string => {
  const q = r * 0.24;
  return `<path class="${className}" d="M${x} ${y - r}l${q} ${r - q} ${r - q} ${q}-${r - q} ${q}-${q} ${r - q}-${q}-${r - q}-${r - q}-${q} ${r - q}-${q}Z"/>`;
};

const COWL = 'M24 3C13 7 8.500 17 8 30c-.200 5 1 9 3 13.500l6.500-2.500c-2-4-3-8-2.500-13 .6-8 3.500-13.500 9-16 5.500 2.500 8.400 8 9 16 .5 5-.5 9-2.500 13l6.500 2.500c2-4.500 3.200-8.500 3-13.500C39.500 17 35 7 24 3Z';
const SHADE = '<path class="d" d="M24 12c-5.500 2.500-8.400 8-9 16-.5 5 .5 9 2.500 13 4 1.800 9 1.800 13 0 2-4 3-8 2.500-13-.6-8-3.500-13.500-9-16Z"/>';
const BOOT = 'M11 4h13.500v22c3.500 4.500 9 5 14 7.500 3 1.500 4 4 4 7.500H11Z';
const SOLE = '<path class="t" d="M11 41h31.500v3.500H11Z"/>';
const CHAIN = '<path class="s" d="M8 3c0 13 6 19.500 16 23C34 22.500 40 16 40 3h-3c0 11-5 16.500-13 19.500C16 19.500 11 14 11 3Z"/>';
const BAND = '<path class="s" d="M24 16.500a14.200 14.200 0 1 0 0 28.500 14.200 14.200 0 0 0 0-28.500Zm0 4.800a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19Z" fill-rule="evenodd"/>';
const HAND = '<path d="M24 1.500 28 11.500 24.900 14h-1.800L20 11.500Z"/><path class="t" d="M24 13a5.600 5.600 0 1 0 0 11.200A5.600 5.600 0 0 0 24 13Zm0 3a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200Z" fill-rule="evenodd"/><path class="s" d="M22.300 24h3.400l1.100 5.500-.8 3.500h-4l-.8-3.500Z"/><path d="M15 32.500l4.500 1.300h9l4.500-1.300-2.500 4.300h-13Z"/><path class="s" d="M22.300 37h3.400v5h-3.400Z"/><circle class="t" cx="24" cy="44.200" r="2.700"/>';
const DIAL = '<path d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40Zm0 3.800a16.200 16.200 0 1 1 0 32.400 16.200 16.200 0 0 1 0-32.400Z" fill-rule="evenodd"/>';
const VERDIGRIS = '#5fd6b8';

export const FORM_ART: Record<Form, string> = {
  hand: HAND,
  hands: '<path d="M24 26 20.500 10 24 2l3.500 8Z"/><path class="s" d="M22 23 38 33l5 8-9-3.500Z"/><path class="d" d="M26 23 11 34l-6 9 9-6Z"/><path class="t" d="M24 18.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11Zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z" fill-rule="evenodd"/>',
  pendulum: '<path class="t" d="M16 3h16v3.600H16Z"/><path class="s" d="M22.600 6h2.800v19h-2.800Z"/><path d="M24 22a11.500 11.500 0 1 0 0 23 11.500 11.500 0 0 0 0-23Zm0 3.600a7.900 7.900 0 1 1 0 15.800 7.900 7.900 0 0 1 0-15.800Z" fill-rule="evenodd"/><circle class="t" cx="24" cy="33.500" r="5"/>',
  astrolabe: `${DIAL}<path class="s" d="M24 14c9 0 15.500 4.500 15.500 10S33 34 24 34 8.500 29.500 8.500 24 15 14 24 14Zm0 2.800c-7.400 0-12.500 3.200-12.500 7.200s5.100 7.200 12.500 7.200S36.500 28 36.500 24 31.400 16.800 24 16.800Z" transform="rotate(-38 24 24)" fill-rule="evenodd"/>${star(24, 24, 7.5, 't')}`,
};

export const FAMILY_ART: Record<Piece, Record<Family, string>> = {
  hood: {
    // O capuz de quem estuda: bico alto e uma estrela na testa.
    scholar: `<path d="${COWL}"/>${SHADE}${both('<path class="t" d="M24 10c-6.800 3-9.800 9.500-10.400 17.900-.4 5 .4 9.300 2.300 13.600l1.600-.5c-2-4-3-8-2.500-13 .6-8 3.500-13.500 9-16Z"/>')}${star(24, 8, 6.500, 't')}`,
    // O de quem guarda: aba de ferro, protetor no nariz e gola.
    sentinel: `${both('<path d="M24 4C14 5 8 12 7.500 23L9 33l6 3V24.500c0-7 3.500-11.500 9-12.500Z"/><path class="t" d="M24 10c-8 .8-12.200 6-12.200 14.500l3.200 2c0-7.500 3-11.500 9-12.500Z"/><path class="s" d="M5.500 35 15 38.500l9 1.500v5.500L9 43Z"/>')}<path class="d" d="M24 14c-5.500 1-9 5-9 12v11.500l9 1.800 9-1.800V26c0-7-3.500-11-9-12Z"/><path class="t" d="M22.300 7h3.400v15.500L24 26l-1.700-3.500Z"/>`,
    // O de quem anda: descaído para o lado, com duas penas.
    wanderer: '<path d="M30 4C18 3 9 13 8.500 28c-.200 6 .8 10 3 15l7-2c-2.500-4.500-3.500-8-3-13.500.6-7.500 4-12.500 9.500-14 5 2.500 7.500 7.500 8 14.500.3 5-.5 8.500-2.500 12.500l6.500 3c2.500-5 3.200-9.500 2.800-15-.5-6.500-2.200-11.500-5-15.500L45 15c-3-6.500-8.500-10.500-15-11Z"/><path class="d" d="M25 13.500c-5.500 1.500-8.900 6.500-9.500 14-.5 5.500.5 9 3 13.500 4 1.200 8 1 12-.5 2-4 2.800-7.500 2.500-12.500-.5-7-3-12-8-14.500Z"/><path class="t" d="M11 21C5.500 16.500 3 10 3.500 3 9 6 12.500 11.500 13.500 17.500Z"/><path class="t s" d="M8.800 29C4 26.500 1 22 .5 16c5 1.500 8.600 5 10 9.500Z"/>',
  },
  coat: {
    scholar: both('<path d="M18 3.500 9 8 2.500 30l7.500 2 2.800-9L10 45h13.200V14Z"/><path class="t" d="M18 3.500 24 14v8l-3.200-3.500L15.500 5Z"/><path class="t" d="M20.700 22h1.800v23h-1.800Z"/><path class="t" d="M2.500 30l7.500 2-.9 3-7.500-2Z"/>'),
    sentinel: both('<path d="M18.500 5 12.500 9l1 14 1.300 8-3.300 14H24V11Z"/><path class="t" d="M14.500 4C7 5 2.800 10 2.300 17l9.200 1.800L14.500 9Z"/><path class="s" d="M2.700 19.500l8.600 1.600-.9 8-6.200-1.200Z"/><path class="t" d="M14.500 30H24v3.600h-9.800Z"/><path class="k" opacity=".45" d="M14.300 17H24v1.600h-9.600ZM14.600 23H24v1.600h-9.300Z"/>'),
    wanderer: '<path d="M16 5 7 11 4.500 27l6.200 1 1.800-7 1 11-4.500 13h12L24 27Z"/><path class="s" d="M32 5l9 6 2.500 16-6.200 1-1.800-7-1 9 5.500 9-9.500-1L24 27Z"/><path class="s" d="M24 27l1.500 18 6.500-5Z"/><path class="t" d="M15.500 3.500c3.500 5 13.500 5 17 0L37 11c-7.500 6-18.500 6-26 0Z"/><path class="t" d="M12.500 17.500 36 33l-1.300 2.800L12.700 21Z"/><circle class="g" cx="24.300" cy="26.500" r="2.300"/>',
  },
  boots: {
    scholar: `<path d="${BOOT}"/><path class="t" d="M8.500 3h18.500l-2.500 8.500h-13.500Z"/>${SOLE}<path class="g" opacity=".85" d="M20.500 16.500a5.200 5.200 0 1 0 1.800 8.300 4.300 4.300 0 0 1-1.800-8.300Z"/>`,
    sentinel: '<path d="M12 12h14v14.500l4.500 5L40 34.500c3 1 4 3 4 6.500v.500H12Z"/><path class="t" d="M12 41h32v3.500H12Z"/><path class="t" d="M19 1.500 28.500 7 27 15.500 19 20l-8-4.500L9.500 7Z"/><path class="k" opacity=".5" d="M19 5v11l-4-2.500L14 8.500ZM12 24h14v1.700H12ZM12 30h17.500l1.500 1.700H12ZM35.500 33.200l-2 7.800h1.800l2-7.200Z"/>',
    wanderer: '<path d="M18 9h12v15.500c3 4.500 6.500 5 11 7 2.500 1.200 3.500 3.500 3.500 7H18Z"/><path class="t" d="M18 38.500h26.500v3H18Z"/><path class="t" d="M18 36.500 4 41l2.800-5L1 34l4.800-4L1.500 24C8.500 24 15 26 18 30.500Z"/><path class="k" opacity=".5" d="M18 13.500l12 3v1.800l-12-3ZM18 19l12 3v1.800l-12-3ZM18 24.500l12.500 3 1.500 2.200-14-3.400Z"/>',
  },
  amulet: {
    scholar: `${CHAIN}<path d="M24 22l8.500 10L24 47l-8.500-15Z"/><path class="g" opacity=".55" d="M24 22l8.500 10H24Z"/>${both('<path class="t" d="M24 44.500C16.500 43 12 38.500 11 31l2.600-1.500C15 36 18.500 40 24 41.500Z"/>')}`,
    sentinel: `${CHAIN}<path d="M24 19l12 4v8.500C36 39 31 43.700 24 46.500 17 43.700 12 39 12 31.500V23Z"/><path class="t" d="M24 23.500l8 2.700v5.300c0 5.200-3.200 8.500-8 10.800Z"/><path class="t s" d="M24 23.500l-8 2.700v5.300c0 5.200 3.200 8.500 8 10.800Z"/>`,
    wanderer: `${CHAIN}<path d="M24 24l3.800 6L24 47.500 20.200 30Z"/>${both('<path class="s" d="M15 21.500l4.200 4.500-4.700 14.500-2.800-14Z"/>')}<path class="g" opacity=".5" d="M24 24l3.800 6H24Z"/><circle class="t" cx="24" cy="22.500" r="3"/>`,
  },
  ring: {
    scholar: `${BAND}<path d="M24 1.500l8.500 8L24 21l-8.500-11.500Z"/><path class="g" opacity=".5" d="M24 1.500l8.500 8H24Z"/><path class="t" d="M14.500 12.500 24 21l9.500-8.500 1 4L24 24.500 13.500 16.500Z"/>`,
    sentinel: `${BAND}<path d="M14 3h20l4 8.500L32 21H16l-6-9.500Z"/><path class="t" d="M16.500 6h15l2.500 5.500-4 6.500H18l-4-6.500Z"/><path class="k" opacity=".6" d="M22.700 7.500h2.600V11h4v2.500h-4v3.500h-2.600v-3.500h-4V11h4Z"/>`,
    wanderer: `${line('M34.500 15.500A14 14 0 1 1 14.500 21', 4.6, 's')}${line('M13.500 29C10 18 20 8 30 12.500', 3.2, 't')}<path d="M36.500 6l4 5.500-5 6-4-5.500Z"/><path class="g" d="M10 24l3.200 4-3.200 5-3.200-5Z"/>`,
  },
};

/** O pano de cada família, claro o bastante para se ver sobre o esmalte. */
export const FAMILY_INK: Record<Family, string> = { scholar: '#8ea6ff', sentinel: '#7fcfca', wanderer: '#c39cf2' };

/** Doze traços à volta de um centro; `which` escolhe os que brilham. */
const hours = (x: number, y: number, from: number, to: number, which = -1): string =>
  Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} ${x} ${y})" class="${i === which ? 'g' : 't'}" d="M${x - 0.9} ${y - to}h1.800v${to - from}h-1.800Z"/>`).join('');
/** Uma mola a desenrolar-se. */
const spring = (x: number, y: number, radius: number, turns: number): string => {
  const steps = turns * 14;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    return `${i ? 'L' : 'M'}${(x + Math.cos(angle) * radius * (i / steps)).toFixed(2)} ${(y + Math.sin(angle) * radius * (i / steps)).toFixed(2)}`;
  }).join('');
};

/** Cada lendária é uma só, e o desenho diz o que ela é. */
export const LEGEND_ART: Partial<Record<Perk, string>> = {
  // The Second Voice: o ponteiro, e ele outra vez, e outra.
  echoShots: `<g class="d" transform="translate(13 2)">${HAND}</g><g class="s" transform="translate(5 1)">${HAND}</g><g transform="translate(-4)">${HAND}</g>`,
  // Noon, Still Thirsty: meio-dia em ponto, e uma gota que nunca chega.
  sip: `${[-72, -48, -24, 24, 48, 72].map((turn) => `<path transform="rotate(${turn} 24 14)" class="t" d="M23.200 0h1.600l.6 6h-2.800Z"/>`).join('')}<path d="M24 1 31 17l-3.500 17h-7L17 17Z"/><path class="k" d="M24 11c3 4.700 4 7 4 9.300a4 4 0 0 1-8 0c0-2.300 1-4.600 4-9.300Z"/><path class="g" d="M24 17.500c1.600 2.400 2 3.300 2 4.200a2 2 0 0 1-4 0c0-.9.4-1.800 2-4.200Z"/><path class="t" d="M13 33.500l5 1.300h12l5-1.300-3 4.500H16Z"/><path class="s" d="M22 38h4v5h-4Z"/><circle class="t" cx="24" cy="45" r="2.600"/>`,
  // Eight O’Clock: os dois ponteiros parados às oito.
  splinter: `${hours(24, 24, 18, 22.5, 8)}<path d="M24 5l3 10-1.600 11h-2.800L21 15Z"/><path transform="rotate(240 24 24)" d="M24 9l3.800 7L25.500 26h-3L20.200 16Z"/><circle class="t" cx="24" cy="24" r="3.600"/><path class="g" d="M31 12l3 1.500-2 2.500ZM35 20l3.500 0-2 3ZM30.500 30l2.500 2.500-3.500.500Z"/>`,
  // Green at the Edges: duas lâminas que ficaram à chuva.
  verdigris: both(`<path d="M5 3l8.500 4.500L36 38.500l-4 4L8.500 13Z"/><path fill="${VERDIGRIS}" d="M5 3l3.500 10L32 42.500l-1.800.500L6 13.500ZM12 21l-2.500 4 4.500-1ZM19.500 30l-2.500 4.500 4.800-1.500Z"/>`) + `<circle class="t" cx="24" cy="26" r="4.200"/><path fill="${VERDIGRIS}" d="M24 23c2.500 2 2.500 4.500 0 7-2.500-2.500-2.500-5 0-7Z"/>`,
  // Halloran’s Regret: a coisa mais pesada que ele fundiu, e rachou.
  overflow: '<path class="t" d="M15 1.500h18v4H15Z"/><path class="s" d="M22.400 5.500h3.200V13h-3.200Z"/><path d="M24 12c7 0 9.300 5 9.800 12 .4 5.500 2 8.500 5.700 11.500v3.500h-31v-3.500c3.700-3 5.300-6 5.700-11.500C14.700 17 17 12 24 12Z"/><path class="t" d="M8.500 35.500h31V39h-31Z"/><path class="k" d="M29 39l-2.500-6 3.500-4.500-2.500-6 4.500 5.800-3.500 4.700 3 6Z"/><circle class="g" cx="24" cy="43" r="3.600"/>',
  // What the Tower Said: a torre, o pêndulo e a voz dela.
  toll: `<path d="M24 0l8 11v3H16v-3Z"/><path d="M17.500 15h13v18.500h-13Z"/><circle class="k" cx="24" cy="22" r="4.800"/><path class="g" d="M23.300 18.300h1.400v3l2.800 1.700-.8 1.200-3.400-2.100Z"/><path class="t" d="M23 33.500h2V38h-2Z"/><circle class="t" cx="24" cy="42" r="5"/>${both(line('M12.500 14.500a15 15 0 0 0 0 15', 2.2, 'g') + line('M7 10.500a23 23 0 0 0 0 23', 1.8, 'g s'))}`,
  // Maren’s Sky: o céu de Evenfall, com o caminho de volta traçado.
  pierce: `${DIAL}${line('M13 30l5.500-12L25 21l5-8 5 11-6 9', 1.300, 't')}${star(13, 30, 3.500)}${star(18.500, 18, 4.500)}${star(25, 21, 3)}${star(30, 13, 5)}${star(35, 24, 3)}${star(29, 33, 4)}`,
  // True North, Roughly: a agulha aponta para pessoas, não para o norte.
  compass: `${DIAL}<path class="t" d="M24 0l3.500 5.500h-7Z"/>${[45, 135, 225, 315].map((turn) => `<path class="d" transform="rotate(${turn} 24 24)" d="M24 11l2.500 13h-5Z"/>`).join('')}<g transform="rotate(27 24 24)"><path class="g" d="M24 9l4.500 15h-9Z"/><path class="s" d="M24 39l4.500-15h-9Z"/></g><circle class="t" cx="24" cy="24" r="2.800"/>`,

  // The Warden’s Quiet: doze silêncios à volta de um capuz sem boca.
  afterglow: `${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${-99 + i * 18} 24 27)" class="t" d="M23.100 1h1.800l-.3 6.500h-1.200Z"/>`).join('')}<g transform="translate(5.300 10) scale(.78)"><path d="${COWL}"/>${SHADE}</g><path class="g" d="M24 25.500a3.600 3.600 0 0 1 1.800 6.700l1.200 6.300h-6l1.200-6.300a3.600 3.600 0 0 1 1.800-6.700Z"/>`,
  // One Minute to Midnight.
  lateHour: `<path d="${COWL}"/><circle class="k" cx="24" cy="25.500" r="11.500"/><g transform="translate(24 25.500) scale(.5) translate(-24 -24)">${hours(24, 24, 17, 21, 0)}</g><path class="g" transform="rotate(-6 24 25.500)" d="M24 14.500l1.300 11h-2.600Z"/><path class="t" transform="rotate(-1 24 25.500)" d="M24 18.500l2 7h-4Z"/><circle class="t" cx="24" cy="25.500" r="1.700"/><path class="t" d="M15 39.500c6 2.600 12 2.600 18 0l-1.300 3.500c-5 1.700-10.400 1.700-15.400 0Z"/>`,
  // The Acrobat’s Good Eye: a máscara, com um olho que nunca olhou para a rede.
  nerve: `<path class="t" d="M24 15.500 14.500 3l9.500 4.500L33.500 3Z"/><circle class="g" cx="14" cy="3.500" r="2"/><circle class="g" cx="34" cy="3.500" r="2"/><path d="M3 17c6.500-4.500 15-5 21-1 6-4 14.500-3.500 21 1-.5 10-5.500 16.500-12 16.500-4 0-6.700-3-9-6.500-2.300 3.500-5 6.500-9 6.500C8.500 33.500 3.500 27 3 17Z"/><path class="k" d="M8.500 21.500c4-2 7.500-1.500 10.500 1.500-3.500 2-7.500 2-10.500-1.500Z"/><path class="k" d="M34 15.500l6 7.500-6 7.500-6-7.500Z"/>${star(34, 23, 6)}<path class="t" d="M34 34l2 3.500-2 5.500-2-5.500Z"/><path class="s" d="M3 20c-2 6-1.500 11 1.500 15-.5 4 .5 7.500 3 10.500l2-1.500c-2-3-2.500-6-1.500-9.500C5 30 4 25.500 5.500 21Z"/>`,

  // Father’s Coat: no bolso esquerdo há um pássaro de papel.
  lastSecond: `${both('<path d="M17 3.500 7 9.500 2.500 28l7 1.600 1.800-8L9.500 45H23.400V17Z"/><path class="t" d="M17 3.500 24 16l-5.500 1.500L14 5.500Z"/>')}<path class="k" d="M27 32.500h10v2H27Z"/><path class="g" d="M28.500 32.500 26.500 22l6 5 9-8.500-3 9.500 4 1.500-6 3Z"/><path class="k" opacity=".3" d="M32.500 27l4 5.500h-3Z"/>`,
  // The Coat with Elbows: feito para quem detestava multidões.
  answer: both('<path d="M19 4 11 8 2.500 21l9 10.500 3.200-3.300L9.500 21.500l4.300-5.500L12 45h11.400V13Z"/><path class="g" d="M5.500 16.500-1 21.500 6.500 26l1-4.500Z"/><path class="t" d="M19 4l5 9v7L15.500 6Z"/><path class="t" d="M13 28.500h10.400v3H12.800Z"/>'),
  // Harbor Weather: nove anos de chuva em cima.
  deepGlass: `${both('<path d="M24 5c-6 1-9 4.500-9 9.500L7 18 4 34l6 1 2.200-9L11 39.500c4 1.500 8 1.500 13 1.500Z"/><path class="k" d="M24 9.500c-3.500.7-5 3-5 6l5 3Z"/>')}${line('M4 43c3.300-3.500 6.700-3.500 10 0s6.700 3.500 10 0 6.700-3.500 10 0 6.700 3.500 10 0', 2.800, 't')}${line('M8 3l-2 6M17 0l-1.500 4.500M33 0l-2 5.500M42 5l-2.500 7M45 17l-1.800 5M3 18l-1.500 4.500', 1.800, 'g')}`,

  // Always Beaten to the Gate: alguém pequeno chegava sempre primeiro.
  doubleSkip: `<g transform="translate(-4 6) scale(.82)"><path d="${BOOT}"/>${SOLE}<path class="t" d="M9 4h17.500l-2 7H11Z"/></g><g transform="translate(26 25) scale(.46)"><path class="g" d="${BOOT}"/><path class="g" d="M11 41h31.500v3.500H11Z"/></g>${line('M25 9h13M29 14.500h13M27 20h8', 1.800, 't')}`,
  // Where You Were Standing: fica lá a forma, a acabar a conversa.
  standIn: `<g transform="translate(-6 -2) scale(.8)">${line(BOOT, 2.200, 'g', 'stroke-dasharray="3.600 2.800"')}</g><g transform="translate(13 9) scale(.8)"><path d="${BOOT}"/>${SOLE}<path class="t" d="M9 4h17.500l-2 7H11Z"/></g>`,
  // Running Start: quatro passos, um muro baixo, e o mundo do outro lado.
  certainty: `<g transform="translate(3 -1) rotate(-20 24 24) scale(.84)"><path d="${BOOT}"/><path class="t" d="M11 41h31.500v3.500H11Z"/><path class="t" d="M9 4h17.500l-2 7H11Z"/></g><path class="t" d="M33 39.500h14V47H33Z"/>${[0, 1, 2, 3].map((i) => `<path class="g" opacity="${0.4 + i * 0.2}" d="M${1 + i * 7.500} ${46 - i * 0.800}l1.200-3h4.300l-1.200 3Z"/>`).join('')}`,

  // The Unwound Heart: trabalha com o que se consegue largar.
  bloodclock: `<path d="M24 46C11 36 6 29.500 6 22.500 6 16.500 10 13 15 13c4 0 7.200 2.300 9 6 1.800-3.700 5-6 9-6 5 0 9 3.500 9 9.500C42 29.500 37 36 24 46Z"/>${line(spring(23, 27.500, 9, 3), 2.300, 'k')}${line('M32 27.500c4 6 9 7 14.500 3', 2.300, 'g')}<path class="t" d="M22.500 2h3v13L24 19l-1.500-4Z"/><path class="t" d="M17 2h14v3.500H17Z"/>`,
  // A Penny from the Fountain: o desejo gastou-se, o verde não.
  patina: `${CHAIN}<circle cx="24" cy="31" r="14"/><circle class="k" cx="24" cy="31" r="11" opacity=".35"/><path fill="${VERDIGRIS}" d="M11.500 36.500c2-3.500 5-3 7-1 2.500-3 6-2.500 7.500.500 2.500-1.500 5-1 6 1.500 2-1 4-.5 4.500 1A14 14 0 0 1 11.500 36.500Z"/><path class="t" d="M24 21l2 5 5 .500-4 3.200 1.300 5L24 32l-4.300 2.700 1.300-5-4-3.200 5-.500Z"/>${line('M7 45.500c3-1.500 5-1.500 8 0M33 45.500c3-1.500 5-1.500 8 0', 1.600, 'g')}`,
  // The Lamplighter’s Tip: um candeeiro aceso para quem vier a seguir.
  hourglass: `${line('M24 1.500a5 5 0 0 1 0 10', 2, 's')}<path class="t" d="M24 8l12 9H12Z"/><path class="d" d="M14 18h20l-3 21H17Z"/><path class="t" d="M12.500 17h23v2.800h-23ZM16 38.500h16V43H16Z"/><path d="M14 19.500h2.200L19 39h-2ZM34 19.500h-2.200L29 39h2Z"/><path class="g" d="M24 21c4 4.500 5.300 7.700 4 11.300-.8 2.300-2.200 3.700-4 3.700s-3.200-1.400-4-3.700C18.700 28.700 20 25.500 24 21Z"/><circle class="t" cx="24" cy="45" r="2.200"/>`,
  // The Small Print: ler o verso da página, e tornar a ler.
  compound: `<path d="M9 5h21l8 8v31H9Z"/><path class="k" opacity=".45" d="M30 5l8 8h-8Z"/>${line('M13 12h13M13 16.500h20M13 21h17M13 25.500h8M13 30h7M13 34.500h8M13 39h13', 1.400, 'k')}<circle class="k" cx="31" cy="30" r="9"/><circle class="line t" cx="31" cy="30" r="8.300" stroke-width="2.600"/><path class="t" d="M36.500 37.500l2.500-2.300 7 8-3 3Z"/><path class="g" d="M29.500 24.500h3v11h-3Z"/>`,

  // Four: um, dois, três.
  undertow: `${BAND}${[-54, -18, 18, 54].map((turn, i) => `<g transform="rotate(${turn} 24 30.700)"><path class="${i === 3 ? 'g' : ''}" d="M24 7l4 5-4 6.500L20 12Z"/><path class="t" d="M20 13l4 6.500 4-6.500 .5 4L24 21l-4.500-4Z"/></g>`).join('')}`,
  // Say It Again: o eco debaixo da ponte tinha sempre a última palavra.
  aftershock: `${line('M24 47a12 12 0 1 1 .01 0Z', 4.400, 's')}<path d="M24 14.500l6 5.500-6 7.500-6-7.500Z"/><path class="t" d="M17 21.500l7 6.500 7-6.500 .5 3.500-7.500 6-7.500-6Z"/>${line('M14 15.500a11.500 11.500 0 0 1 20 0', 2.400, 'g')}${line('M9.500 11a17.500 17.500 0 0 1 29 0', 2, 'g s')}${line('M5 6.500a24 24 0 0 1 38 0', 1.700, 'g d')}`,
  // The Last Inch: a lâmina e o fio que ela já cortou.
  guillotine: `${BAND}<path d="M9 2h30v8.500L9 20Z"/><path class="t" d="M9 2h30v3.500H9Z"/><path class="g" d="M9 20 39 10.500v2.200L9 22.500Z"/>${line('M0 27c4-2 7-1 9.500 1.500M48 24c-4-3-7-2.500-9.500 0', 2, 'g')}`,
  // Stay Close: a mão pequena que nunca largou a outra.
  entourage: `${line('M18.500 13a14 14 0 1 1-.01 0Z', 4.600)}${line('M34.500 25a8.500 8.500 0 1 1-.01 0Z', 3.600, 'g')}${line('M26.500 15.500A14 14 0 0 1 32.300 29', 4.600)}<path class="t" d="M18.500 4.500l4.500 4.800-4.500 6-4.500-6Z"/>`,
};

/** Corpo, metal e brilho de cada lendária. Nada de laranja nem de vermelho: esses são só do perigo. */
export const LEGEND_INK: Partial<Record<Perk, [ink: string, trim: string, glow: string]>> = {
  echoShots: ['#cfc3ff', '#8f7be0', '#ffffff'],
  sip: ['#ffe09a', '#c9973f', '#bfe8ff'],
  splinter: ['#cfc9ee', '#8d84c4', '#ffd873'],
  verdigris: ['#d9b27c', '#8a6a45', '#5fd6b8'],
  overflow: ['#9fd3c7', '#5b8f8c', '#ffd873'],
  toll: ['#c9bfa4', '#d9a94c', '#fff3cf'],
  pierce: ['#8fb0ff', '#5d7fd8', '#fff6d6'],
  compass: ['#e2c07c', '#9b7638', '#f4f8ff'],
  afterglow: ['#7e74b8', '#d7cff5', '#b9a7ff'],
  lateHour: ['#6f7fd6', '#e4bd68', '#fff3cf'],
  nerve: ['#c39cf2', '#f0c765', '#8ff0ff'],
  lastSecond: ['#b59a84', '#ffe9c4', '#ffffff'],
  answer: ['#7f8fc4', '#c9d3f0', '#d9b8ff'],
  deepGlass: ['#dcb95c', '#5fa9c4', '#a8e4ff'],
  doubleSkip: ['#c9a083', '#f0c765', '#bfe8ff'],
  standIn: ['#b7a4dc', '#f0c765', '#9fd0ff'],
  certainty: ['#a8b8f0', '#f0c765', '#fff3cf'],
  bloodclock: ['#d58fc0', '#f0c765', '#ffd9f0'],
  patina: ['#e0b070', '#8a5f35', '#bfe8ff'],
  hourglass: ['#c9a860', '#e8cc88', '#ffe38a'],
  compound: ['#efe6cf', '#c39a4c', '#4a3d8f'],
  undertow: ['#9db2ff', '#8a90b0', '#ffd873'],
  aftershock: ['#c39cf2', '#e4bd68', '#d9ccff'],
  guillotine: ['#c3cde8', '#7f8bb5', '#ffffff'],
  entourage: ['#e4bd68', '#fff3cf', '#bfe8ff'],
};
