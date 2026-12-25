import { METALS } from '../../assets/palette.ts';
import data from '../../data/items.json' with { type: 'json' };
import { affords, amount, BAG_SIZE, craft, equip, recall } from '../../hero/hero.ts';
import { craftCost, type Family, FAMILIES, FORMS, type Item, type Legend, legendsFor, MATERIALS, modsOf, nameOf, RARITIES, recallCost, type Slot, SLOTS, TOP_TIER } from '../../hero/items.ts';
import { type Form, PERKS } from '../../hero/stats.ts';
import { noteLegend } from '../../memoir.ts';
import { CLASSES } from '../../hero/weave.ts';
import { el } from '../dom.ts';
import { art, artOf, css, plate, ROMAN } from './art.ts';
import { costList, deed, type Desk, materialName, statLines, type Tab } from './shared.ts';

const TUNING = [
  { name: 'Quick', text: 'Whatever comes out, comes out.' },
  { name: 'Careful', text: 'Uncommon at the very least.' },
  { name: 'Masterful', text: 'Rare at the very least.' },
];
/** Depois do fim, há uma quarta maneira: voltar a fazer uma lendária que já se teve. */
const MEMORY = { name: 'From Memory', text: 'A legendary you’ve held before.' };

/** Fazer equipamento com o que se recolheu. */
export class Workshop implements Tab {
  readonly root = el('section', 'workshop');
  #slot: Slot = 'weapon';
  #kind: Form | Family = 'hand';
  #tier = 1;
  #tuned = 0;
  #legend = 0;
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

  /** As lendárias deste lugar, e quais já lhe passaram pelas mãos. */
  get #legends(): { legend: Legend; known: boolean }[] {
    const { legends } = this.#desk.progress.memoir;
    return legendsFor(this.#slot, this.#kind).map((legend) => ({ legend, known: legends.includes(legend.name) }));
  }

  /** Como ficaria a peça, feita agora e com o cuidado escolhido. */
  #model(slot: Slot, kind: Form | Family): SVGSVGElement {
    const rarity = this.#recalling ? 0 : this.#tuned;
    return plate({ id: 0, slot, kind, tier: this.#tier, rarity, plus: 0, affixes: [] }, 'hand');
  }

  #order(): HTMLElement {
    const { hero, progress } = this.#desk;
    const slots = SLOTS.map((slot) =>
      this.#option(`slot-${slot}`, slot === this.#slot, () => {
        this.#slot = slot;
        this.#kind = slot === 'weapon' ? 'hand' : FAMILIES.includes(this.#kind as Family) ? this.#kind : 'scholar';
      }, this.#model(slot, slot === 'weapon' ? 'hand' : FAMILIES.includes(this.#kind as Family) ? this.#kind : 'scholar'), el('span', '', data.slots[slot].name)));
    const kinds = this.#slot === 'weapon'
      ? FORMS.map((form) => this.#option(`kind-${form}`, form === this.#kind, () => (this.#kind = form), this.#model('weapon', form), el('span', '', data.forms[form].name), el('small', '', data.forms[form].text)))
      : FAMILIES.map((family) => this.#option(`kind-${family}`, family === this.#kind, () => (this.#kind = family), this.#model(this.#slot, family), el('span', '', data.families[family].name), el('small', '', `Path of the ${CLASSES[data.families[family].cls as keyof typeof CLASSES].name}`)));
    const tiers = ROMAN.slice(0, TOP_TIER).map((numeral, i) => {
      const button = this.#option(`tier-${i}`, i + 1 === this.#tier, () => (this.#tier = i + 1), numeral);
      button.disabled = i + 1 > hero.tier;
      const [base, light] = METALS[i]!;
      button.style.cssText = `--rim: ${css(base)}; --shine: ${css(light)}`;
      button.title = button.disabled ? 'Your story hasn’t reached this metal yet.' : `${data.tiers[i]}`;
      return button;
    });
    const tuning = (progress.hours.told ? [...TUNING, MEMORY] : TUNING).map(({ name, text }, i) => this.#option(`tune-${i}`, i === this.#tuned, () => (this.#tuned = i), el('span', '', name), el('small', '', text)));
    return el(
      'div', 'order',
      el('div', 'row slots', ...slots),
      el('div', 'row kinds', ...kinds),
      el('div', 'row tiers', ...tiers),
      el('div', 'row tuning', ...tuning),
      ...(this.#recalling ? [el('div', 'row recalled', ...this.#legends.map(({ legend, known }, i) => {
        const button = this.#option(`legend-${i}`, i === this.#legend, () => (this.#legend = i), known ? legend.name : 'Not yet found');
        button.disabled = !known;
        return button;
      }))] : []),
    );
  }

  get #recalling(): boolean {
    return this.#tuned === TUNING.length;
  }

  #bench(): HTMLElement {
    const { hero, progress, changed, refuse } = this.#desk;
    const known = this.#legends;
    if (!known[this.#legend]?.known) this.#legend = Math.max(0, known.findIndex((each) => each.known));
    const wanted = this.#recalling && known[this.#legend]?.known ? known[this.#legend]!.legend : null;
    const cost = this.#recalling ? recallCost(this.#slot, this.#tier) : craftCost(this.#slot, this.#tier, this.#tuned);
    const sample: Item = this.#made ?? { id: 0, slot: this.#slot, kind: this.#kind, tier: this.#tier, rarity: this.#recalling ? (wanted ? RARITIES.length - 1 : 0) : this.#tuned, plus: 0, affixes: [], ...(wanted ? { legend: wanted.perk } : {}) };
    const { own, extra } = modsOf(sample);
    const full = hero.bag.length >= BAG_SIZE;
    const rarity = RARITIES[sample.rarity]!;
    const make = deed('Craft', affords(hero, cost, this.#tier) && !full && (!this.#recalling || wanted !== null), () => {
      this.#made = wanted ? recall(hero, { slot: this.#slot, kind: this.#kind, tier: this.#tier, legend: wanted.perk }, Math.random) : craft(hero, { slot: this.#slot, kind: this.#kind, tier: this.#tier }, this.#tuned, Math.random);
      if (this.#made) noteLegend(progress.memoir, this.#made);
      changed('craft');
    }, refuse, 'main');
    const wear = this.#made && hero.bag.includes(this.#made) ? [deed('Equip it', true, () => { equip(hero, this.#made!.id); changed('equip'); }, refuse)] : [];
    const stock = MATERIALS.map((name) =>
      el('li', '', art(name), el('span', '', materialName(name)), ...ROMAN.slice(0, hero.tier).map((numeral, i) => el('b', i + 1 === this.#tier ? 'now' : '', String(amount(hero, name, i + 1)), el('small', '', numeral)))));
    return el(
      'div', `bench ${rarity.id} ${this.#made ? 'made' : ''}`,
      el('div', 'result', plate(sample, artOf(sample)), el('div', '', el('h3', '', nameOf(sample)), el('p', 'kind', this.#made ? `${rarity.name} · Tier ${ROMAN[this.#tier - 1]}` : `Tier ${ROMAN[this.#tier - 1]} · ${rarity.name}${wanted ? '' : ' or better'}`))),
      el('ul', 'lines', ...statLines(own), ...statLines(extra).map((line) => (line.classList.add('extra'), line))),
      costList(hero, cost, this.#tier),
      el('div', 'deeds', make, ...wear),
      ...(wanted ? [el('p', 'perk', PERKS[wanted.perk])] : []),
      ...(full ? [el('p', 'why', 'Your bag is full.')] : []),
      el('ul', 'stock', ...stock, el('li', '', art('dust'), el('span', '', 'Time Dust'), el('b', 'now', String(hero.dust))), ...(progress.hours.told ? [el('li', '', art('spare'), el('span', '', 'Spare Seconds'), el('b', 'now', String(hero.spare)))] : [])),
    );
  }
}
