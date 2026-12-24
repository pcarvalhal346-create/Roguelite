import { type Good, type Item, RARITIES, type Slot } from '../../hero/items.ts';
import type { Form } from '../../hero/stats.ts';
import { engrave, rosette, ticks } from '../engraving.ts';

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

/** Silhuetas numa grelha de 48, talhadas em dois ou três tons da mesma cor. */
const GEAR: Record<Exclude<Slot, 'weapon'> | Form | Good | 'satchel', string> = {
  hand: '<path d="M24 1.500 28 11.500 24.900 14h-1.800L20 11.500Z"/><path d="M24 13a5.600 5.600 0 1 0 0 11.200A5.600 5.600 0 0 0 24 13Zm0 3a2.600 2.600 0 1 1 0 5.200 2.600 2.600 0 0 1 0-5.200Z" fill-rule="evenodd"/><path d="M22.300 24h3.400l1.100 5.500-.8 3.500h-4l-.8-3.500Z" opacity=".8"/><path d="M15 32.500l4.500 1.300h9l4.500-1.300-2.500 4.300h-13Z"/><path d="M22.300 37h3.400v5h-3.400Z" opacity=".55"/><circle cx="24" cy="44.200" r="2.700"/>',
  hands: '<path d="M24 26 20.500 10 24 2l3.500 8Z"/><path d="M22 23 38 33l5 8-9-3.500Z" opacity=".75"/><path d="M26 23 11 34l-6 9 9-6Z" opacity=".45"/><path d="M24 18.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11Zm0 3a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z" fill-rule="evenodd"/>',
  pendulum: '<path d="M16 3h16v3.600H16Z"/><path d="M22.600 6h2.800v19h-2.800Z" opacity=".6"/><path d="M24 22a11.500 11.500 0 1 0 0 23 11.500 11.500 0 0 0 0-23Zm0 3.600a7.900 7.900 0 1 1 0 15.800 7.900 7.900 0 0 1 0-15.800Z" fill-rule="evenodd"/><circle cx="24" cy="33.500" r="5" opacity=".65"/>',
  astrolabe: '<path d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40Zm0 3.800a16.200 16.200 0 1 1 0 32.400 16.200 16.200 0 0 1 0-32.400Z" fill-rule="evenodd"/><path d="M24 14c9 0 15.500 4.500 15.500 10S33 34 24 34 8.500 29.500 8.500 24 15 14 24 14Zm0 2.800c-7.400 0-12.500 3.200-12.500 7.200s5.100 7.200 12.500 7.200S36.500 28 36.500 24 31.400 16.800 24 16.800Z" transform="rotate(-38 24 24)" fill-rule="evenodd" opacity=".6"/><path d="M24 16.500l1.900 5.600 5.600 1.900-5.600 1.900L24 31.500l-1.900-5.600-5.600-1.900 5.600-1.900Z"/>',
  hood: '<path d="M24 3C13 7 8.500 17 8 30c-.200 5 1 9 3 13.500l6.500-2.500c-2-4-3-8-2.500-13 .6-8 3.500-13.500 9-16 5.500 2.500 8.400 8 9 16 .5 5-.5 9-2.500 13l6.500 2.500c2-4.500 3.200-8.500 3-13.500C39.500 17 35 7 24 3Z"/><path d="M24 12c-5.500 2.500-8.400 8-9 16-.5 5 .5 9 2.500 13 4 1.800 9 1.800 13 0 2-4 3-8 2.500-13-.6-8-3.500-13.500-9-16Z" opacity=".3"/>',
  coat: '<path d="M17 3.500 7 9.500 3 27l6.500 1.500 1.800-8L10 44.500h12.500V17Z"/><path d="M31 3.500l10 6L45 27l-6.500 1.500-1.800-8L38 44.500H25.500V17Z" opacity=".7"/><path d="M17 3.500 24 14l7-10.500-7 3Z" opacity=".45"/>',
  boots: '<path d="M11 4h13.500v22c3.500 4.500 9 5 14 7.500 3 1.500 4 4 4 7.500H11Z"/><path d="M11 42h31.500v3H11Z" opacity=".55"/><path d="M11 9h13.500v3.200H11ZM18 19h6.500v2.400H18ZM18 24h6.500v2.400H18Z" fill="#0b0919" opacity=".4"/>',
  amulet: '<path d="M8 3c0 13 6 19.500 16 23C34 22.500 40 16 40 3h-3c0 11-5 16.500-13 19.500C16 19.500 11 14 11 3Z" opacity=".5"/><path d="M24 23l8.500 9.500L24 46l-8.500-13.500Z"/><path d="M24 23l8.500 9.500H24Z" fill="#fff" opacity=".35"/>',
  ring: '<path d="M24 16.500a14.200 14.200 0 1 0 0 28.500 14.200 14.200 0 0 0 0-28.500Zm0 4.800a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19Z" fill-rule="evenodd" opacity=".75"/><path d="M24 2l8.500 7L24 18.500 15.500 9Z"/><path d="M24 2l8.500 7H24Z" fill="#fff" opacity=".35"/>',
  metal: '<circle cx="24" cy="24" r="19.500" fill="none" stroke="currentColor" stroke-width="6" stroke-dasharray="7.650 7.660"/><path d="M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34Zm0 10.500a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13Z" fill-rule="evenodd" opacity=".75"/>',
  cloth: '<path d="M10 4h28v6H10ZM10 38h28v6H10Z"/><path d="M14 11h20v26H14Z" opacity=".45"/><path d="M13 17l22-3.500v3L13 20ZM13 24l22-3.500v3L13 27ZM13 31l22-3.500v3L13 34Z"/>',
  glass: '<path d="M27 2 39 20 27 46 13 27Z" opacity=".4"/><path d="M27 2 21 23l6 23-14-19Z"/><path d="M27 2l12 18-18 3Z" opacity=".7"/>',
  spare: '<path d="M13 5h22v4c0 8-8 10-8 15s8 7 8 15v4H13v-4c0-8 8-10 8-15s-8-7-8-15Z" opacity=".55"/><path d="M17 40c0-5 7-6 7-10 0 4 7 5 7 10ZM19 11h10c-1 5-4 6-5 9-1-3-4-4-5-9Z"/>',
  dust: '<path d="M22 5l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/><path d="M36 26l1.800 6.200L44 34l-6.200 1.800L36 42l-1.800-6.200L28 34l6.200-1.800ZM13 30l1.500 5L20 36.500 14.500 38 13 43l-1.500-5L6 36.500l5.500-1.500Z" opacity=".6"/>',
  satchel: '<path d="M8 17h32l3 27H5Z" opacity=".55"/><path d="M8 17h32l1.600 13-12.100 4h-11l-12.100-4Z"/><path d="M15.500 17C15.500 8.500 18.500 4 24 4s8.500 4.500 8.500 13H29c0-6-1.600-9.500-5-9.500S19 11 19 17Z" opacity=".8"/>',
};

export type ArtName = keyof typeof GEAR;

export const art = (name: ArtName, className = ''): SVGSVGElement => engrave('0 0 48 48', `icon art-${name} ${className}`.trim(), GEAR[name]);

export const artOf = (item: Pick<Item, 'slot' | 'kind'>): ArtName => (item.slot === 'weapon' ? (item.kind as Form) : item.slot);

/** Um lugar do equipamento: esmalte com aro da cor da raridade. Vazio, só fica o molde. */
export function plate(item: Item | null, mould: ArtName): SVGSVGElement {
  const inner = item ? GEAR[artOf(item)] : GEAR[mould];
  const teeth = item && item.plus > 0 ? Array.from({ length: item.plus }, (_, i) => `<circle r="3" transform="rotate(${(i - (item.plus - 1) / 2) * 16}) translate(0 -44.500)" class="pip"/>`).join('') : '';
  return engrave(
    '-50 -50 100 100',
    `plate ${item ? RARITIES[item.rarity]!.id : 'empty'}${item?.crack ? ' cracked' : ''}`,
    `<circle r="47" fill="#0b0919" fill-opacity=".8"/>
    <circle r="41" fill="url(#enamel)"/>
    ${item ? `<path d="${rosette(29, 9, 18, 3)}" class="turned"/>` : ''}
    <circle r="44" class="rim"/><path d="${ticks(60, 42.200, 45.800)}" class="teeth"/>
    <g transform="translate(-25 -27) scale(1.040)" class="shape">${inner}</g>
    ${item ? `<path d="M-13 33h26l-4 13H-9Z" fill="#0b0919"/><text y="43.500" class="tier">${ROMAN[item.tier - 1]}</text>` : ''}${teeth}
    ${item?.crack ? '<path d="M-31 -31-19-17-24-8-8 1-13 10 2 17-1 26 9 33" class="crack"/>' : ''}`,
  );
}
