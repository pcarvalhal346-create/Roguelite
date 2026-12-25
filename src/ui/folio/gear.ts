import { baseLucius } from '../../config/index.ts';
import { affords, amount, BAG_SIZE, draft, equip, itemOf, mend, outfitOf, reforge, rewrite, salvage, unequip, upgrade } from '../../hero/hero.ts';
import { type Affix, affixValue, type Good, type Item, type Material, MATERIALS, MAX_UPGRADE, mendCost, nameOf, RARITIES, ratingOf, reforgeCost, rewriteCost, salvageOf, SLOTS, upgradeCost } from '../../hero/items.ts';
import { CLASSES, classOf } from '../../hero/weave.ts';
import data from '../../data/items.json' with { type: 'json' };
import { el } from '../dom.ts';
import { crown } from '../engraving.ts';
import { type ArtName, heap, plate, ROMAN } from './art.ts';
import { costList, deed, type Desk, itemLines, materialName, setLines, statLine, type Tab } from './shared.ts';

/** Até que raridade se desfaz ao apanhar o que for pior do que o que traz vestido; ver `scrap`. */
const SIFTS = ['Off', 'Common', 'Uncommon', 'Rare'];

/** Um monte de material na mala: o que é, e de que tier. */
interface Heap {
  good: Good;
  tier: number;
}

/** O que Lucius tem vestido, o que traz na mala, e a peça que se está a ver. O resto do ecrã é ele, ali mesmo onde está. */
export class Gear implements Tab {
  readonly root = el('section', 'gear');
  #chosen: number | null = null;
  /** Num telemóvel ao alto só cabe ou Lucius, ou a peça que se está a ver: esta abre-se no lugar dele. */
  #holding = false;
  /** Em vez de uma peça, um monte de material. */
  #heap: Heap | null = null;
  /** Desfazer uma peça boa pede uma segunda confirmação. */
  #sure: number | null = null;
  /** A reescrever: qual dos atributos, e o que podia lá estar em vez dele. */
  #page: { index: number; draft: Affix | null } | null = null;
  #desk!: Desk;

  /** Abre logo nesta peça. */
  choose(id: number | null): void {
    this.#chosen = id;
    this.#holding = id !== null;
    this.#heap = null;
    this.#sure = null;
    this.#page = null;
  }

  /** Larga a peça, e volta a ver-se Lucius. */
  rest(): void {
    this.#holding = false;
  }

  render(desk: Desk): void {
    this.#desk = desk;
    const { hero } = desk;
    if (this.#chosen === null || !itemOf(hero, this.#chosen)) this.#chosen = hero.worn.weapon!.id;
    const detail = this.#heap ? this.#pile(this.#heap) : this.#detail(itemOf(hero, this.#chosen)!);
    const close = el('button', 'lay', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.#show(() => this.rest()));
    detail.prepend(close);
    this.root.classList.toggle('holding', this.#holding);
    this.root.replaceChildren(
      el('div', 'glass open'),
      detail,
      el('div', 'inventory', el('div', 'body', this.#worn(), this.#figures()), this.#bag()),
    );
  }

  /** Redesenha sem mudar nada em Lucius. */
  #show(change: () => void): void {
    change();
    this.render(this.#desk);
    this.#desk.look();
  }

  #pick(item: Item, className: string, content: Node, label: string): HTMLButtonElement {
    const button = el('button', className, content);
    button.type = 'button';
    button.dataset.key = `item-${item.id}`;
    button.classList.toggle('chosen', !this.#heap && item.id === this.#chosen);
    button.setAttribute('aria-label', label);
    // Tocar outra vez na mesma peça larga-a.
    const again = this.#holding && !this.#heap && item.id === this.#chosen;
    button.addEventListener('click', () => this.#show(() => (again ? this.rest() : this.choose(item.id))));
    return button;
  }

  /** Os seis lugares, cada um onde fica no corpo. */
  #worn(): HTMLElement {
    const { hero } = this.#desk;
    const places = SLOTS.map((slot) => {
      const item = hero.worn[slot] ?? null;
      const art = plate(item, (slot === 'weapon' ? 'hand' : slot) as ArtName);
      const name = data.slots[slot].name;
      const place = item ? this.#pick(item, 'place', art, `${name}: ${nameOf(item)}`) : el('div', 'place', art);
      place.title = item ? nameOf(item) : `${name}: empty`;
      place.dataset.slot = slot;
      return place;
    });
    return el('div', 'worn', crown(), ...places);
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
    const heaps = this.#heaps().map(({ good, tier }) => {
      const name = `${materialName(good)}${good === 'dust' || good === 'spare' ? '' : ` ${ROMAN[tier - 1]}`}`;
      const button = el('button', 'piece', heap(good, tier, amount(hero, good, tier)));
      button.type = 'button';
      button.dataset.key = `heap-${good}${tier}`;
      button.title = name;
      button.setAttribute('aria-label', `${name}: ${amount(hero, good, tier)}`);
      button.classList.toggle('chosen', this.#heap?.good === good && this.#heap.tier === tier);
      button.addEventListener('click', () => this.#show(() => {
        this.#holding = !(this.#holding && button.classList.contains('chosen'));
        this.#heap = { good, tier };
        this.#page = null;
      }));
      return button;
    });
    const limit = Math.max(1, hero.sift);
    const plain = items.filter((item) => item.rarity < limit && hero.worn[item.slot] && ratingOf(item) <= ratingOf(hero.worn[item.slot]!));
    const clear = deed(`Salvage ${plain.length} ${limit === 1 ? 'common' : 'lesser'}`, plain.length > 0, () => {
      for (const { id } of plain) salvage(hero, id);
      this.#desk.changed('craft');
    }, this.#desk.refuse, 'quiet');
    clear.title = 'Breaks down pieces that are worse than what you wear.';
    // De raridade em raridade, e de volta ao princípio.
    const sift = deed(`Auto-salvage: ${SIFTS[hero.sift]}`, true, () => {
      hero.sift = (hero.sift + 1) % SIFTS.length;
      this.#desk.changed('select');
    }, this.#desk.refuse, 'quiet');
    sift.title = 'What you pick up turns to dust on its own if it is worse than what you wear, up to this rarity.';
    return el(
      'div', 'bag',
      el('header', '', el('h3', '', 'Bag'), el('small', '', `${hero.bag.length} / ${BAG_SIZE}`)),
      rows.length + heaps.length > 0 ? el('div', 'pieces', ...rows, ...heaps) : el('p', 'nothing', 'Nothing yet. Enemies, chests, and your own two hands will fill it.'),
      el('div', 'sifting', sift, ...(plain.length > 1 ? [clear] : [])),
    );
  }

  /** Os materiais que há, do melhor tier para o pior. Ao pó e aos Segundos não se lhes conhece tier. */
  #heaps(): Heap[] {
    const { hero } = this.#desk;
    const tiers = Array.from({ length: hero.tier }, (_, i) => hero.tier - i);
    const all: Heap[] = [{ good: 'dust', tier: 1 }, { good: 'spare', tier: 1 }, ...tiers.flatMap((tier) => MATERIALS.map((good) => ({ good, tier })))];
    return all.filter(({ good, tier }) => amount(hero, good, tier) > 0);
  }

  /** De que serve um material, e onde se arranja mais. */
  #pile({ good, tier }: Heap): HTMLElement {
    const { hero } = this.#desk;
    const loose = good === 'dust' || good === 'spare';
    const uses = SLOTS.filter((slot) => good in data.slots[slot].cost).map((slot) => data.slots[slot].name.toLowerCase());
    const [use, from] = good === 'dust' ? ['Crafting, improving, and reforging all take some.', 'Salvage gear you don’t need to get more.']
      : good === 'spare' ? ['It rewrites a line, mends a crack, or brings back a legendary you once held.', 'You only find it in the Unwritten Hours.']
        : [`It goes into ${new Intl.ListFormat('en-US').format(uses)} work.`, `Look for a ${data.materials[good as Material].node}, or salvage gear.`];
    return el(
      'div', 'detail',
      el('div', 'shown', heap(good, tier, amount(hero, good, tier)), el('div', '', el('h3', '', materialName(good)), el('p', 'kind', loose ? 'Material' : `Material · Tier ${ROMAN[tier - 1]}`))),
      el('p', 'use', use),
      el('p', 'why', from),
    );
  }

  /** Reescrever um atributo: escolhe-se qual, paga-se para ver outro, e só então se decide com qual se fica. */
  #rewriting(item: Item, page: { index: number; draft: Affix | null }): HTMLElement {
    const { hero, changed, refuse } = this.#desk;
    const again = () => this.render(this.#desk);
    const locked = item.rewritten !== undefined;
    const lines = item.affixes.map((affix, i) => {
      const button = el('button', 'verse', ...statLine(affix.stat, affixValue(item, affix)).childNodes);
      button.type = 'button';
      button.dataset.key = `verse-${i}`;
      button.disabled = locked && item.rewritten!.index !== i;
      button.setAttribute('aria-pressed', String(i === page.index));
      button.addEventListener('click', () => {
        this.#page = { index: i, draft: null };
        again();
      });
      return button;
    });
    const cost = rewriteCost(item);
    const old = item.affixes[page.index]!;
    const back = () => { this.#page = null; again(); };
    const see = (label: string, kind = '') => el('div', 'work', deed(label, affords(hero, cost, item.tier), () => {
      const next = draft(hero, item.id, page.index, Math.random);
      if (next) this.#page = { index: page.index, draft: next };
      changed('page');
    }, refuse, kind), costList(hero, cost, item.tier));
    // Com outra linha à vista, só interessam as duas: a que está e a que podia estar.
    const body = page.draft ? [
      el('p', 'kind', 'It says'), el('ul', 'lines', statLine(old.stat, affixValue(item, old))),
      el('p', 'kind', 'It could say'), el('ul', 'lines draft', statLine(page.draft.stat, affixValue(item, page.draft), page.draft.stat === old.stat ? affixValue(item, old) : undefined)),
      el('div', 'deeds', deed('Write It In', true, () => { rewrite(hero, item.id, page.draft!); this.#page = null; changed('craft'); }, refuse, 'main'),
        deed('Keep the Old One', true, () => { this.#page = { index: page.index, draft: null }; again(); }, refuse), see('Try Another')),
    ] : [
      el('p', 'kind', locked ? 'You’ve started on one line. The others are set.' : 'Pick one line. The others will be set for good.'),
      el('div', 'verses', ...lines),
      el('div', 'deeds', see('See Another', 'main'), deed('Back', true, back, refuse, 'quiet')),
      el('p', 'why', 'The old line stays until you say so.'),
    ];
    return el('div', `detail ${RARITIES[item.rarity]!.id}`, el('h3', '', nameOf(item)), ...body);
  }

  #detail(item: Item): HTMLElement {
    const { hero, progress, changed, refuse } = this.#desk;
    if (this.#page && item.affixes[this.#page.index]) return this.#rewriting(item, this.#page);
    const worn = hero.worn[item.slot];
    const wearing = worn?.id === item.id;
    const rarity = RARITIES[item.rarity]!;
    const deeds: HTMLElement[] = [];
    // O que mais se faz fica ao alcance, sem ter de descer a página.
    const wear = wearing ? null : deed('Equip', true, () => { equip(hero, item.id); this.rest(); changed('equip'); }, refuse, 'main');
    if (wearing && item.slot !== 'weapon') deeds.push(deed('Take off', hero.bag.length < BAG_SIZE, () => { unequip(hero, item.slot); this.rest(); changed('equip'); }, refuse));
    const work = (label: string, cost: ReturnType<typeof upgradeCost>, tier: number, run: () => void) =>
      el('div', 'work', deed(label, affords(hero, cost, tier), () => { run(); changed('craft'); }, refuse), costList(hero, cost, tier));
    if (item.plus < MAX_UPGRADE) deeds.push(work(`Improve to +${item.plus + 1}`, upgradeCost(item), item.tier, () => upgrade(hero, item.id)));
    if (item.tier < hero.tier) deeds.push(work(`Reforge to tier ${ROMAN[item.tier]}`, reforgeCost(item), item.tier + 1, () => reforge(hero, item.id)));
    // Isto só se faz com Segundos de Sobra, que só há depois do fim.
    if (progress.hours.told) {
      if (item.crack) deeds.push(work('Mend the Crack', mendCost(item), item.tier, () => mend(hero, item.id)));
      if (item.affixes.length > 0) deeds.push(deed('Rewrite a Line…', true, () => {
        this.#page = { index: item.rewritten?.index ?? 0, draft: null };
        this.render(this.#desk);
      }, refuse));
    }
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
      el('div', 'shown', plate(item, 'coat'), el('div', '', el('h3', '', nameOf(item)), el('p', 'kind', `${rarity.name} · Tier ${ROMAN[item.tier - 1]}${wearing ? ' · Equipped' : ''}`))),
      ...(wear ? [wear] : []),
      ...itemLines(item, wearing ? item : worn),
      ...setLines(hero, item),
      el('div', 'deeds', ...deeds),
    );
  }
}
