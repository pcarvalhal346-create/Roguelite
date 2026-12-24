import { baseLucius } from '../../config/index.ts';
import { affords, BAG_SIZE, equip, itemOf, outfitOf, reforge, salvage, unequip, upgrade } from '../../hero/hero.ts';
import {
  flavorOf, type Item, MAX_UPGRADE, modsOf, nameOf, perkOf, powerOf, RARITIES, ratingOf, reforgeCost, salvageOf, type Slot, SLOTS, upgradeCost,
} from '../../hero/items.ts';
import { addMods, type Form, type Mods, PERKS } from '../../hero/stats.ts';
import { CLASSES, classOf } from '../../hero/weave.ts';
import data from '../../data/items.json' with { type: 'json' };
import { el } from '../dom.ts';
import { crown } from '../engraving.ts';
import { type ArtName, plate, ROMAN } from './art.ts';
import { costList, deed, type Desk, statLines, type Tab } from './shared.ts';

/** As horas do mostrador onde fica cada peça. */
const HOURS: Record<Slot, number> = { hood: 0, amulet: 2, ring: 4, boots: 6, weapon: 8, coat: 10 };

const total = (item: Item): Mods => {
  const { own, extra } = modsOf(item);
  return addMods(addMods({}, own), extra);
};

/** O que Lucius tem vestido, o que traz na mala, e a peça que se está a ver. */
export class Gear implements Tab {
  readonly root = el('section', 'gear');
  #chosen: number | null = null;
  /** Desfazer uma peça boa pede uma segunda confirmação. */
  #sure: number | null = null;
  #desk!: Desk;

  /** Abre logo nesta peça. */
  choose(id: number | null): void {
    this.#chosen = id;
    this.#sure = null;
  }

  render(desk: Desk): void {
    this.#desk = desk;
    const { hero } = desk;
    if (this.#chosen === null || !itemOf(hero, this.#chosen)) this.#chosen = hero.worn.weapon!.id;
    this.root.replaceChildren(this.#dial(), this.#bag(), this.#detail(itemOf(hero, this.#chosen)!));
  }

  #pick(item: Item, className: string, content: Node, label: string): HTMLButtonElement {
    const button = el('button', className, content);
    button.type = 'button';
    button.dataset.key = `item-${item.id}`;
    button.classList.toggle('chosen', item.id === this.#chosen);
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => {
      this.choose(item.id);
      this.render(this.#desk);
    });
    return button;
  }

  #dial(): HTMLElement {
    const { hero } = this.#desk;
    const places = SLOTS.map((slot) => {
      const item = hero.worn[slot] ?? null;
      const art = plate(item, (slot === 'weapon' ? 'hand' : slot) as ArtName);
      const name = data.slots[slot].name;
      const place = item ? this.#pick(item, 'place', art, `${name}: ${nameOf(item)}`) : el('div', 'place', art);
      place.title = item ? nameOf(item) : `${name}: empty`;
      place.style.setProperty('--hour', String(HOURS[slot]));
      return place;
    });
    return el('div', 'dial-set', crown(), el('div', 'glass'), ...places);
  }

  /** Os números que mais contam, à vista de quem troca de peça. */
  #figures(): HTMLElement {
    const { hero } = this.#desk;
    const { player, abilities, traits } = outfitOf(hero, baseLucius);
    const { projectile, cut, cooldown, count } = abilities.temporalBolt;
    const cls = classOf(hero.weave);
    const figure = (name: string, value: string) => el('div', '', el('dt', '', name), el('dd', '', value));
    // O que um golpe de perto tira por segundo, com a sorte dos críticos já contada.
    const blow = projectile.damage * (count + cut.share) * (1 + traits.crit * (traits.critPower - 1));
    return el(
      'div', 'figures',
      el('h2', '', cls ? CLASSES[cls].name : 'Time Mage'),
      el(
        'dl', '',
        figure('Health', String(player.maxHealth)),
        figure('Armor', String(Math.round(traits.armor))),
        figure('Damage / s', String(Math.round(blow / cooldown))),
        figure('Critical', `${Math.round(traits.crit * 100)}%`),
      ),
    );
  }

  #bag(): HTMLElement {
    const { hero } = this.#desk;
    const items = [...hero.bag].sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || ratingOf(b) - ratingOf(a));
    const rows = items.map((item) => {
      const worn = hero.worn[item.slot];
      const button = this.#pick(item, 'piece', plate(item, 'coat'), nameOf(item));
      if (!worn || ratingOf(item) > ratingOf(worn)) button.append(el('i', 'better', '▲'));
      return button;
    });
    const plain = items.filter((item) => item.rarity === 0 && hero.worn[item.slot] && ratingOf(item) <= ratingOf(hero.worn[item.slot]!));
    const clear = deed(`Salvage ${plain.length} common`, plain.length > 0, () => {
      for (const { id } of plain) salvage(hero, id);
      this.#desk.changed('craft');
    }, this.#desk.refuse, 'quiet');
    clear.title = 'Breaks down common pieces that are worse than what you wear.';
    return el(
      'div', 'bag',
      this.#figures(),
      el('header', '', el('h3', '', 'Bag'), el('small', '', `${hero.bag.length} / ${BAG_SIZE}`)),
      items.length > 0 ? el('div', 'pieces', ...rows) : el('p', 'nothing', 'Nothing yet. Enemies, chests, and your own two hands will fill it.'),
      ...(plain.length > 1 ? [clear] : []),
    );
  }

  #detail(item: Item): HTMLElement {
    const { hero, changed, refuse } = this.#desk;
    const worn = hero.worn[item.slot];
    const wearing = worn?.id === item.id;
    const rarity = RARITIES[item.rarity]!;
    const versus = wearing ? undefined : worn;
    const { own, extra } = modsOf(item);
    const against = wearing ? undefined : versus ? total(versus) : {};
    const lines: HTMLElement[] = [];
    if (item.slot === 'weapon') {
      const might = Math.round(powerOf(item) * 100);
      const line = el('li', 'might', el('b', '', String(might)), ' Might');
      if (versus) {
        const change = might - Math.round(powerOf(versus) * 100);
        if (change) line.append(el('i', change > 0 ? 'better' : 'worse', `${change > 0 ? '+' : '−'}${Math.abs(change)}`));
      }
      lines.push(line, el('li', 'form', data.forms[item.kind as Form].text));
    }
    lines.push(...statLines(own, against), ...statLines(extra, against).map((line) => (line.classList.add('extra'), line)));
    // O que se perde ao trocar também conta.
    if (versus) {
      const mine = total(item);
      const lost = Object.fromEntries(Object.entries(total(versus)).filter(([stat]) => !(stat in mine)));
      for (const line of statLines(lost)) {
        line.classList.add('lost');
        lines.push(line);
      }
    }
    const perk = perkOf(item);
    const deeds: HTMLElement[] = [];
    // O que mais se faz fica ao alcance, sem ter de descer a página.
    const wear = wearing ? null : deed('Equip', true, () => { equip(hero, item.id); changed('equip'); }, refuse, 'main');
    if (wearing && item.slot !== 'weapon') deeds.push(deed('Take off', hero.bag.length < BAG_SIZE, () => { unequip(hero, item.slot); changed('equip'); }, refuse));
    const work = (label: string, cost: ReturnType<typeof upgradeCost>, tier: number, run: () => void) =>
      el('div', 'work', deed(label, affords(hero, cost, tier), () => { run(); changed('craft'); }, refuse), costList(hero, cost, tier));
    if (item.plus < MAX_UPGRADE) deeds.push(work(`Improve to +${item.plus + 1}`, upgradeCost(item), item.tier, () => upgrade(hero, item.id)));
    if (item.tier < hero.tier) deeds.push(work(`Reforge to tier ${ROMAN[item.tier]}`, reforgeCost(item), item.tier + 1, () => reforge(hero, item.id)));
    if (!wearing) {
      const precious = item.rarity >= 2 && this.#sure !== item.id;
      const { dust = 0 } = salvageOf(item);
      deeds.push(deed(precious ? `Salvage for ${dust} dust` : item.rarity >= 2 ? 'Yes, break it down' : `Salvage for ${dust} dust`, true, () => {
        if (precious) {
          this.#sure = item.id;
          this.render(this.#desk);
          return;
        }
        salvage(hero, item.id);
        this.choose(null);
        changed('craft');
      }, refuse, 'quiet'));
    }
    return el(
      'div', `detail ${rarity.id}`,
      el('h3', '', nameOf(item)),
      el('p', 'kind', `${rarity.name} · Tier ${ROMAN[item.tier - 1]}${item.plus ? ` · +${item.plus}` : ''}${wearing ? ' · Equipped' : ''}`),
      ...(wear ? [wear] : []),
      el('ul', 'lines', ...lines),
      ...(perk ? [el('p', 'perk', PERKS[perk])] : []),
      ...(flavorOf(item) ? [el('p', 'flavor', flavorOf(item))] : []),
      el('div', 'deeds', ...deeds),
    );
  }
}
