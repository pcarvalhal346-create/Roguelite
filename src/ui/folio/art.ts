import { METALS } from '../../assets/palette.ts';
import { type Family, type Good, type Item, perkOf, RARITIES, type Slot } from '../../hero/items.ts';
import type { Form } from '../../hero/stats.ts';
import { engrave, rosette, ticks } from '../engraving.ts';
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

/** As tintas: o pano é da família, o metal é do tier, e o aro à volta é que diz a raridade. */
function inksOf(item: Item): string {
  const perk = perkOf(item);
  const [base, light] = METALS[item.tier - 1]!.map((color) => `#${color.toString(16).padStart(6, '0')}`);
  const [ink, trim, glow] = perk ? LEGEND_INK[perk]! : item.slot === 'weapon' ? [light, base, '#ffffff'] : [FAMILY_INK[item.kind as Family], light, '#ffffff'];
  return `--body: ${ink}; --trim: ${trim}; --glow: ${glow}`;
}

/** Um lugar do equipamento: esmalte com aro da cor da raridade. Vazio, só fica o molde. */
export function plate(item: Item | null, mould: ArtName): SVGSVGElement {
  const inner = item ? drawingOf(item) : GEAR[mould];
  const teeth = item && item.plus > 0 ? Array.from({ length: item.plus }, (_, i) => `<circle r="3" transform="rotate(${(i - (item.plus - 1) / 2) * 16}) translate(0 -44.500)" class="pip"/>`).join('') : '';
  return engrave(
    '-50 -50 100 100',
    `plate ${item ? RARITIES[item.rarity]!.id : 'empty'}${item?.crack ? ' cracked' : ''}`,
    `<circle r="47" fill="#0b0919" fill-opacity=".8"/>
    <circle r="41" fill="url(#enamel)"/>
    ${item ? `<path d="${rosette(29, 9, 18, 3)}" class="turned"/>` : ''}
    <circle r="44" class="rim"/><path d="${ticks(60, 42.200, 45.800)}" class="teeth"/>
    <g transform="translate(-28.300 -31) scale(1.180)" class="shape"${item ? ` style="${inksOf(item)}"` : ''}>${inner}</g>
    ${item ? `<path d="M-13 33h26l-4 13H-9Z" fill="#0b0919"/><text y="43.500" class="tier">${ROMAN[item.tier - 1]}</text>` : ''}${teeth}
    ${item?.crack ? '<path d="M-31 -31-19-17-24-8-8 1-13 10 2 17-1 26 9 33" class="crack"/>' : ''}`,
  );
}
