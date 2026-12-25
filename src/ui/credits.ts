import fluid from '../../docs/licencas/FluidR3.txt?raw';
import three from '../../docs/licencas/three.txt?raw';
import { el } from './dom.ts';
import ofl from './fonts/LICENSE-Grenze.txt?raw';

/** Quem assina o jogo. Aparece no título, no fim da história e à cabeça dos créditos. */
export const byline = (): HTMLElement => el('p', 'byline', 'A game by ', el('b', '', 'KarVa'));

/** Quem fez o que não foi feito aqui. As licenças pedem que os nomes e os textos vão em cada cópia do jogo. */
const CREDITS: readonly [work: string, name: string, by: string][] = [
  ['Orchestra', 'VSCO 2: Community Edition', 'Versilian Studios, Sam Gossner, Ivy Audio and Simon Dalzell'],
  ['Choir, celesta and music box', 'FluidR3 GM', 'Frank Wen and contributors'],
  ['Sound effects', 'SFX Kit', 'Wyzowl'],
  ['Clockwork, blades and glass', 'Oculus Audio Pack 01', 'Oculus VR, LLC'],
  ['Tape, bells and singing glasses', 'Sonic Pi samples', 'EcoDTR, kaligari, ani_music, AlaskaRobotics, il112, TasmanianPower and hello_flowers, from Freesound'],
  ['Lettering', 'Grenze and Grenze Gotisch', 'Omnibus-Type'],
  ['Text', 'Alegreya Sans', 'Huerta Tipográfica'],
  ['3D engine', 'three.js', 'The three.js authors'],
];

const FONTS = [
  'Copyright 2019 The Grenze Project Authors (https://github.com/Omnibus-Type/Grenze)',
  'Copyright 2020 The Grenze Gotisch Project Authors (https://github.com/Omnibus-Type/Grenze-Gotisch)',
  'Copyright 2013 The Alegreya Sans Project Authors (https://github.com/huertatipografica/Alegreya-Sans)',
];

export function credits(): HTMLElement {
  return el(
    'div', 'credits',
    byline(),
    el('dl', '', ...CREDITS.map(([work, name, by]) => el('div', '', el('dt', '', work), el('dd', '', el('b', '', name), el('span', '', by))))),
    el('p', '', 'Everything else was drawn, written and scored for this game. Thank you for counting to four.'),
  );
}

export function licenses(): HTMLElement {
  const text = (title: string, ...paragraphs: string[]) => el('section', '', el('h2', '', title), ...paragraphs.map((paragraph) => el('pre', '', paragraph.trim())));
  // O texto da OFL é o mesmo para as três: só muda a primeira linha, de quem é.
  const terms = ofl.slice(ofl.indexOf('This Font Software'));
  // O que está no fim é sobre o pacote da Debian, que o jogo não leva.
  const soundfont = fluid.split('The Debian packaging')[0]!;
  const box = el(
    'div', 'credits licenses',
    text('Grenze, Grenze Gotisch, Alegreya Sans', FONTS.join('\n'), terms),
    text('three.js', three),
    text('FluidR3 GM', soundfont),
    text(
      'Oculus Audio Pack 01',
      '“Oculus Audio Pack 01” by Oculus VR, LLC (https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under CC BY 4.0. Files renamed to the UCS naming convention; OGG previews transcoded from the original WAVs.\n\nThe sounds were cut, retuned, reversed and mixed with others for this game.\n\nThe full license: https://creativecommons.org/licenses/by/4.0/',
    ),
    text('VSCO 2: Community Edition, SFX Kit, Sonic Pi samples', 'Released under CC0 1.0 Universal. No rights reserved.\nhttps://creativecommons.org/publicdomain/zero/1.0/'),
  );
  box.tabIndex = 0;
  return box;
}
