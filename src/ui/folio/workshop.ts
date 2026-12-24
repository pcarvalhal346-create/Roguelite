import data from '../../data/items.json' with { type: 'json' };
import { affords, amount, BAG_SIZE, craft, equip } from '../../hero/hero.ts';
import { craftCost, type Family, FAMILIES, FORMS, type Item, MATERIALS, modsOf, nameOf, RARITIES, type Slot, SLOTS } from '../../hero/items.ts';
import type { Form } from '../../hero/stats.ts';
import { CLASSES } from '../../hero/weave.ts';
import { el } from '../dom.ts';
import { art, type ArtName, artOf, plate, ROMAN } from './art.ts';
import { costList, deed, type Desk, materialName, statLines, type Tab } from './shared.ts';

const TUNING = [
  { name: 'Quick', text: 'Whatever comes out, comes out.' },
  { name: 'Careful', text: 'Uncommon at the very least.' },
  { name: 'Masterful', text: 'Rare at the very least.' },
];

/** Fazer equipamento com o que se recolheu. */
export class Workshop implements Tab {
  readonly root = el('section', 'workshop');
  #slot: Slot = 'weapon';
  #kind: Form | Family = 'hourglass';
  #tier = 1;
  #tuned = 0;
  #made: Item | null = null;
  #seen = 0;
  #desk!: Desk;

  render(desk: Desk): void {
    this.#desk = desk;
    // Um tier novo aberto pela história passa a ser o escolhido.
    if (desk.hero.tier !== this.#seen) this.#tier = this.#seen = desk.hero.tier;
    this.root.replaceChildren(this.#order(), this.#bench());
  }

  #set(change: () => void): void {
    change();
    this.#made = null;
    this.render(this.#desk);
  }

  #option(key: string, on: boolean, run: () => void, ...content: (Node | string)[]): HTMLButtonElement {
    const button = el('button', 'pick', ...content);
    button.type = 'button';
    button.dataset.key = key;
    button.setAttribute('aria-pressed', String(on));
    button.addEventListener('click', () => this.#set(run));
    return button;
  }

  #order(): HTMLElement {
    const { hero } = this.#desk;
    const slots = SLOTS.map((slot) =>
      this.#option(`slot-${slot}`, slot === this.#slot, () => {
        this.#slot = slot;
        this.#kind = slot === 'weapon' ? 'hourglass' : FAMILIES.includes(this.#kind as Family) ? this.#kind : 'scholar';
      }, art((slot === 'weapon' ? 'hourglass' : slot) as ArtName), el('span', '', data.slots[slot].name)));
    const kinds = this.#slot === 'weapon'
      ? FORMS.map((form) => this.#option(`kind-${form}`, form === this.#kind, () => (this.#kind = form), art(form), el('span', '', data.forms[form].name), el('small', '', data.forms[form].text)))
      : FAMILIES.map((family) => this.#option(`kind-${family}`, family === this.#kind, () => (this.#kind = family), el('span', '', data.families[family].name), el('small', '', `For the ${CLASSES[data.families[family].cls as keyof typeof CLASSES].name}`)));
    const tiers = ROMAN.map((numeral, i) => {
      const button = this.#option(`tier-${i}`, i + 1 === this.#tier, () => (this.#tier = i + 1), numeral);
      button.disabled = i + 1 > hero.tier;
      button.title = button.disabled ? 'Your story hasn’t reached this metal yet.' : `${data.tiers[i]}`;
      return button;
    });
    const tuning = TUNING.map(({ name, text }, i) => this.#option(`tune-${i}`, i === this.#tuned, () => (this.#tuned = i), el('span', '', name), el('small', '', text)));
    return el(
      'div', 'order',
      el('div', 'row slots', ...slots),
      el('div', 'row kinds', ...kinds),
      el('div', 'row tiers', ...tiers),
      el('div', 'row tuning', ...tuning),
    );
  }

  #bench(): HTMLElement {
    const { hero, changed, refuse } = this.#desk;
    const cost = craftCost(this.#slot, this.#tier, this.#tuned);
    const sample: Item = this.#made ?? { id: 0, slot: this.#slot, kind: this.#kind, tier: this.#tier, rarity: this.#tuned, plus: 0, affixes: [] };
    const { own, extra } = modsOf(sample);
    const full = hero.bag.length >= BAG_SIZE;
    const rarity = RARITIES[sample.rarity]!;
    const make = deed('Craft', affords(hero, cost, this.#tier) && !full, () => {
      this.#made = craft(hero, { slot: this.#slot, kind: this.#kind, tier: this.#tier }, this.#tuned, Math.random);
      changed('craft');
    }, refuse, 'main');
    const wear = this.#made && hero.bag.includes(this.#made) ? [deed('Equip it', true, () => { equip(hero, this.#made!.id); changed('equip'); }, refuse)] : [];
    const stock = MATERIALS.map((name) =>
      el('li', '', art(name), el('span', '', materialName(name)), ...ROMAN.slice(0, hero.tier).map((numeral, i) => el('b', i + 1 === this.#tier ? 'now' : '', String(amount(hero, name, i + 1)), el('small', '', numeral)))));
    return el(
      'div', `bench ${rarity.id} ${this.#made ? 'made' : ''}`,
      el('div', 'result', plate(sample, artOf(sample)), el('div', '', el('h3', '', nameOf(sample)), el('p', 'kind', this.#made ? `${rarity.name} · Tier ${ROMAN[this.#tier - 1]}` : `Tier ${ROMAN[this.#tier - 1]} · ${rarity.name} or better`))),
      el('ul', 'lines', ...statLines(own), ...statLines(extra).map((line) => (line.classList.add('extra'), line))),
      costList(hero, cost, this.#tier),
      el('div', 'deeds', make, ...wear),
      ...(full ? [el('p', 'why', 'Your bag is full.')] : []),
      el('ul', 'stock', ...stock, el('li', '', art('dust'), el('span', '', 'Time Dust'), el('b', 'now', String(hero.dust)))),
    );
  }
}
