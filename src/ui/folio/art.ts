import { METALS } from '../../assets/palette.ts';
import { type Family, type Good, type Item, type Material, perkOf, RARITIES, type Slot } from '../../hero/items.ts';
import type { Form } from '../../hero/stats.ts';
import { engrave } from '../engraving.ts';
import { FAMILY_ART, FAMILY_INK, FORM_ART, LEGEND_ART, LEGEND_INK } from './gear-art.ts';

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Silhuetas numa grelha de 48, talhadas em dois ou três tons da mesma cor. */
const GEAR: Record<Exclude<Slot, 'weapon'> | Form | Good | 'satchel', string> = {
  ...FORM_ART,
  // Sem dono ainda: o molde de cada lugar.
  hood: FAMILY_ART.hood.scholar,
  coat: FAMILY_ART.coat.scholar,
  boots: FAMILY_ART.boots.scholar,
  amulet: FAMILY_ART.amulet.scholar,
  ring: FAMILY_ART.ring.scholar,
  metal: '<circle cx="24" cy="24" r="19.500" fill="none" stroke="currentColor" stroke-width="6" stroke-dasharray="7.650 7.660"/><path d="M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34Zm0 10.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13Z" fill-rule="evenodd" opacity=".75"/>',
  cloth: '<path d="M10 4h28v6H10ZM10 38h28v6H10Z"/><path d="M14 11h20v26H14Z" opacity=".45"/><path d="M13 17l22-3.500v3L13 20ZM13 24l22-3.500v3L13 27ZM13 31l22-3.500v3L13 34Z"/>',
  glass: '<path d="M27 2 39 20 27 46 13 27Z" opacity=".4"/><path d="M27 2 21 23l6 23-14-19Z"/><path d="M27 2l12 18-18 3Z" opacity=".7"/>',
  spare: '<path d="M13 5h22v4c0 8-8 10-8 15s8 7 8 15v4H13v-4c0-8 8-10 8-15s-8-7-8-15Z" opacity=".55"/><path d="M17 40c0-5 7-6 7-10 0 4 7 5 7 10ZM19 11h10c-1 5-4 6-5 9-1-3-4-4-5-9Z"/>',
  dust: '<path d="M22 5l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/><path d="M36 26l1.800 6.200L44 34l-6.200 1.800L36 42l-1.800-6.200L28 34l6.200-1.800ZM13 30l1.500 5L20 36.500 14.500 38 13 43l-1.500-5L6 36.500l5.500-1.500Z" opacity=".6"/>',
  satchel: '<path d="M8 17h32l3 27H5Z" opacity=".55"/><path d="M8 17h32l1.600 13-12.100 4h-11l-12.100-4Z"/><path d="M15.500 17C15.500 8.500 18.500 4 24 4s8.500 4.500 8.500 13H29c0-6-1.600-9.500-5-9.500S19 11 19 17Z" opacity=".8"/>',
};

export type ArtName = keyof typeof GEAR;

export const art = (name: ArtName, className = ''): SVGSVGElement => engrave('0 0 48 48', `icon art-${name} ${className}`.trim(), `<g class="shape">${GEAR[name]}</g>`);

export const artOf = (item: Pick<Item, 'slot' | 'kind'>): ArtName => (item.slot === 'weapon' ? (item.kind as Form) : item.slot);

/** O desenho de uma peça: as lendárias têm cada uma o seu, as outras o da família ou da arma. */
export function drawingOf(item: Item): string {
  const perk = perkOf(item);
  if (perk) return LEGEND_ART[perk]!;
  return item.slot === 'weapon' ? FORM_ART[item.kind as Form] : FAMILY_ART[item.slot][item.kind as Family];
}

export const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** As tintas: o pano é da família, o metal é do tier, e o fundo é que diz a raridade. */
function inksOf(item: Item): string {
  const perk = perkOf(item);
  const [base, light] = METALS[item.tier - 1]!.map(css) as [string, string];
  const [ink, trim, glow] = perk ? LEGEND_INK[perk]! : item.slot === 'weapon' ? [light, base, '#ffffff'] : [FAMILY_INK[item.kind as Family], light, '#ffffff'];
  return `--body: ${ink}; --trim: ${trim}; --glow: ${glow}`;
}

/** Os quatro cantos cavados, como a chapa de um relógio de parede. */
const notched = (half: number, bite: number): string => {
  const side = (half - bite) * 2;
  const arc = (x: number, y: number) => `a${bite} ${bite} 0 0 0 ${x * bite} ${y * bite}`;
  return `M${bite - half} ${-half}h${side}${arc(1, 1)}v${side}${arc(-1, 1)}h${-side}${arc(-1, -1)}v${-side}${arc(1, -1)}Z`;
};
const FRAME = notched(43, 9);
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

/** A moldura de um quadrado: metal com luz de cima, e um parafuso em cada canto cavado. */
const FRAMED = `<path d="${FRAME}" class="edge"/><path d="${FRAME}" class="rim"/><path d="${notched(45.2, 9)}" class="gleam"/><path d="${notched(40, 9)}" class="seam"/>
  ${CORNERS.map(([x, y]) => `<circle cx="${x * 42.5}" cy="${y * 42.5}" r="5.2" class="screw"/><path d="M${x * 42.5 - 2.6} ${y * 42.5 + 2.6}l5.2-5.2" class="slit"/>`).join('')}`;
/** O fundo pintado: a cor da raridade, com luz ao centro e duas pinceladas. */
const PAINTED = `<path d="${FRAME}" class="ground"/><path d="${FRAME}" class="light"/><path d="M-41 12C-20 2 6-16 26-41H41V-14C22 8-8 26-41 34Z" class="stroke"/>`;

/** Uma pastilha escura num canto, com o que lá se lê. */
const corner = (x: number, y: number, text: string, className: string): string => {
  const wide = 9 + text.length * 6.4;
  return `<path d="M${x} ${y - 9.5}h${wide}l4 9.500-4 9.500h${-wide}l-4-9.500Z" transform="translate(${x < 0 ? 0 : -wide} 0)" class="tag"/><text x="${x + (x < 0 ? wide / 2 : -wide / 2)}" y="${y + 5.2}" class="${className}">${text}</text>`;
};

/** Um lugar do equipamento: um quadrado de metal do tier, com o fundo da cor da raridade. Vazio, só fica o molde. */
export function plate(item: Item | null, mould: ArtName): SVGSVGElement {
  const [base, light] = METALS[(item?.tier ?? 1) - 1]!.map(css);
  const svg = engrave(
    '-50 -50 100 100',
    `plate ${item ? RARITIES[item.rarity]!.id : 'empty'}${item?.crack ? ' cracked' : ''}`,
    `${PAINTED}
    <g transform="translate(-29.500 -28) scale(1.230)" class="shape"${item ? ` style="${inksOf(item)}"` : ''}>${item ? drawingOf(item) : GEAR[mould]}</g>
    ${item?.crack ? '<path d="M-31 -38-19-20-24-8-8 1-13 10 2 17-1 26 9 38" class="crack"/>' : ''}
    ${FRAMED}
    ${item ? corner(-38, -34, ROMAN[item.tier - 1]!, 'tier') : ''}${item && item.plus > 0 ? corner(38, 34, `+${item.plus}`, 'plus') : ''}`,
  );
  if (item) svg.setAttribute('style', `--rim: ${base}; --shine: ${light}`);
  return svg;
}

/** O que cada tier traz: o fio e o vidro vão mudando de cor, como o metal. */
const THREADS = ['#c9b793', '#b7a4dc', '#7fcfca', '#8ea6ff', '#d58fc0', '#cdd9f7', '#ffe09a', '#bfe8ff'];
const PANES = ['#a9cfc4', '#7fd2e0', '#8fb0ff', '#c39cf2', '#e6a8d8', '#dff0ff', '#ffe6a0', '#e4f6ff'];

/** Um monte de material: o mesmo quadrado, sem raridade, e quanto há. */
export function heap(good: Good, tier: number, count: number): SVGSVGElement {
  const [base, light] = METALS[tier - 1]!.map(css) as [string, string];
  const loose = good === 'dust' || good === 'spare';
  const ink = { metal: light, cloth: THREADS[tier - 1]!, glass: PANES[tier - 1]!, dust: '#bfe0ff', spare: '#ffe09a' }[good as Material | 'dust' | 'spare'];
  const shown = count < 10_000 ? String(count) : `${Math.floor(count / 1000)}k`;
  const svg = engrave(
    '-50 -50 100 100',
    'plate heap',
    `${PAINTED}<g transform="translate(-28 -29) scale(1.160)" class="shape" style="--body: ${ink}">${GEAR[good]}</g>${FRAMED}
    ${loose ? '' : corner(-38, -34, ROMAN[tier - 1]!, 'tier')}${corner(38, 34, shown, 'plus')}`,
  );
  svg.setAttribute('style', `--rim: ${loose ? '#8a7650' : base}; --shine: ${loose ? '#f3dca6' : light}`);
  return svg;
}
