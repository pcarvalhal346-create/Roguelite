import { type Ware } from '../../hero/stall.ts';
import { nameOf, RARITIES, ratingOf } from '../../hero/items.ts';
import { affords } from '../../hero/hero.ts';
import { el } from '../dom.ts';
import { icon } from '../icons.ts';
import { plate, ROMAN } from './art.ts';
import { costList, deed, type Desk, itemLines, type Tab } from './shared.ts';

/** O que se passa na banca de quem vende. */
export interface StallInfo {
  who: string;
  line: string;
  wares: readonly Ware[];
  /** Índices do que já se vendeu. */
  sold: readonly number[];
  buy(index: number): void;
}

/** A banca: quatro coisas pousadas num pano, e o que cada uma muda em Lucius. */
export class Stall implements Tab {
  readonly root = el('section', 'stall');
  info: StallInfo | null = null;
  #chosen = 0;

  render(desk: Desk): void {
    const { who, line, wares, sold, buy } = this.info!;
    const { hero } = desk;
    const shelf = wares.map(({ item, price, sealed }, i) => {
      const gone = sold.includes(i);
      const rarity = RARITIES[item.rarity]!;
      const worn = hero.worn[item.slot];
      const face = sealed && !gone ? icon('satchel') : plate(item, 'coat');
      const button = el('button', `ware ${sealed && !gone ? 'sealed' : rarity.id}${gone ? ' gone' : ''}`, face, el('b', '', sealed && !gone ? 'Sealed Box' : nameOf(item)), el('small', '', gone ? 'Sold' : `${price} dust`));
      button.type = 'button';
      button.dataset.key = `ware-${i}`;
      button.setAttribute('aria-pressed', String(i === this.#chosen));
      if (!sealed && !gone && (!worn || ratingOf(item) > ratingOf(worn))) button.append(el('i', 'better', '▲'));
      button.addEventListener('click', () => {
        this.#chosen = i;
        desk.changed('select');
      });
      return button;
    });
    const { item, price, sealed } = wares[this.#chosen]!;
    const gone = sold.includes(this.#chosen);
    const hidden = sealed && !gone;
    const rarity = RARITIES[item.rarity]!;
    this.root.replaceChildren(
      el('div', 'counter', el('blockquote', 'said', el('p', '', line), el('cite', '', who)), el('div', 'cloth', ...shelf)),
      el(
        'div', `detail ${hidden ? 'rare' : rarity.id}`,
        el('h3', '', hidden ? 'Sealed Box' : nameOf(item)),
        el('p', 'kind', hidden ? `Tier ${ROMAN[item.tier - 1]} · Rare or better` : `${rarity.name} · Tier ${ROMAN[item.tier - 1]}`),
        ...(gone ? [el('p', 'why', 'It’s yours. It’s in your bag.')] : [
          el('div', 'work', deed('Buy', affords(hero, { dust: price }), () => {
            buy(this.#chosen);
            desk.changed('equip');
          }, desk.refuse, 'main'), costList(hero, { dust: price }, item.tier)),
        ]),
        ...(hidden ? [el('p', 'flavor', '“No, I haven’t looked. That’s why it’s cheap.”')] : itemLines(item, hero.worn[item.slot])),
      ),
    );
  }
}
