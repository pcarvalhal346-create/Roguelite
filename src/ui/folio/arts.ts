import { type AbilitiesConfig, baseLucius, type SkillId } from '../../config/index.ts';
import { type ArtForm, ARTS, assign, branchOf, hurdle, knows, learn, lessonsLeft, PRICE, RECALLED, reshape, SLOT_KEYS, unlearn } from '../../hero/arts.ts';
import { outfitOf } from '../../hero/hero.ts';
import { CLASSES, type HeroClass } from '../../hero/weave.ts';
import { el } from '../dom.ts';
import { medallion } from '../engraving.ts';
import { icon } from '../icons.ts';
import { deed, type Desk, type Tab } from './shared.ts';

const tidy = (n: number) => String(Math.round(n * 10) / 10);
const share = (n: number) => `${Math.round(n * 100)}%`;
const times = (n: number) => (n > 1 ? ` × ${n}` : '');

/** Os números que importam em cada uma, com as palavras de quem joga. */
const FIGURES: { [Id in SkillId]: (a: AbilitiesConfig[Id]) => [string, string][] } = {
  collapse: ({ damage, windup }) => [['Damage', tidy(damage)], ['Pulls for', `${tidy(windup)}s`]],
  hands: ({ damage, count }) => [['Damage', `${tidy(damage)} each`], ['Hands', String(count)]],
  lance: ({ damage, count, range }) => [['Damage', `${tidy(damage)}${times(count)}`], ['Reach', `${tidy(range)}m`]],
  quicken: ({ haste, move, duration, force }) => [['Attack speed', `+${share(haste - 1)}`], ['Run speed', `+${share(move - 1)}`], ['Lasts', `${tidy(duration)}s`], ...(force > 1 ? [['Damage', `+${share(force - 1)}`] as [string, string]] : [])],
  stasis: ({ duration, breaks }) => [['Lasts', `${tidy(duration)}s`], ...(breaks ? [['Damage', tidy(breaks)] as [string, string]] : [])],
  room: ({ duration, ease, mend, mirror }) => [['Lasts', `${tidy(duration)}s`], ['Blows', `−${share(1 - ease)}`], ...(mend ? [['Recovers', `${tidy(mend * 100)}% / s`] as [string, string]] : []), ...(mirror ? [['Arrows', tidy(mirror)] as [string, string]] : [])],
  parry: ({ damage, window, blows }) => [['Damage', tidy(damage)], ['Waits', `${tidy(window)}s`], ...(blows > 1 ? [['Blows', String(blows)] as [string, string]] : [])],
  mend: ({ most, share: part, over, damage }) => [['Recovers', `up to ${share(most * Math.min(1, part))}`], ...(over ? [['Over', `${tidy(over)}s`] as [string, string]] : []), ...(damage ? [['Damage', `up to ${tidy(damage)}`] as [string, string]] : [])],
  debt: ({ term, share: part, execute }) => [['Lasts', `${tidy(term)}s`], ['Keeps', `${share(part)} of each hit`], ['Finishes', `under ${share(execute)}`]],
  double: ({ duration, share: part, damage, count }) => [['Lasts', `${tidy(duration)}s`], ...(part ? [['Damage', `${share(part)} of yours${times(count)}`] as [string, string]] : []), ...(damage ? [['Burst', tidy(damage)] as [string, string]] : [])],
  tangle: ({ duration, share: part, most }) => [['Lasts', `${tidy(duration)}s`], ['Shares', share(part)], ['Ties', `up to ${most}`]],
  autumn: ({ damage, every, duration, pace }) => [['Damage', `${tidy(damage / every)} / s`], ['Slows', share(1 - pace)], ['Lasts', `${tidy(duration)}s`]],
};

/** A segunda árvore: à esquerda o que há para aprender, ao meio como é, à direita o que faz. */
export class ArtsTab implements Tab {
  readonly root = el('section', 'arts');
  #chosen: SkillId | null = null;
  /** A variante que se está a ver, mesmo que ainda não se saiba. */
  #form: string | null = null;
  #sure = false;
  #desk!: Desk;

  /** O que se deve ver na janela. */
  get showing(): { id: SkillId; form: string | null } {
    return { id: this.#chosen!, form: this.#form };
  }

  render(desk: Desk): void {
    this.#desk = desk;
    const { arts } = desk.hero;
    if (!this.#chosen) this.#pick(arts.slots.find((id) => id !== null) ?? 'debt');
    this.root.replaceChildren(this.#tree(), this.#stage(), this.#detail());
  }

  /** As teclas do jogo também servem aqui: põem a habilidade nesse lugar. */
  key(code: string): boolean {
    const slot = SLOT_KEYS.findIndex((key) => code === `Key${key}`);
    if (slot < 0) return false;
    this.#place(slot);
    return true;
  }

  #pick(id: SkillId): void {
    this.#chosen = id;
    this.#form = this.#desk.hero.arts.forms[id] ?? null;
    this.#sure = false;
  }

  /** Redesenha sem mudar nada em Lucius. */
  #show(): void {
    const held = (document.activeElement as HTMLElement | null)?.dataset?.key;
    this.render(this.#desk);
    this.#desk.look();
    if (held) this.root.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
  }

  #place(slot: number): void {
    const { hero, calm, changed, refuse } = this.#desk;
    if (calm && assign(hero, slot, this.#chosen!)) changed('equip');
    else refuse();
  }

  #tree(): HTMLElement {
    const { hero } = this.#desk;
    const left = lessonsLeft(hero);
    const branches = (Object.keys(CLASSES) as HeroClass[]).map((cls) => {
      const nodes = branchOf(cls).map((id) => {
        const known = knows(hero, id);
        const state = known ? 'ready' : hurdle(hero, id) === null ? 'open' : 'far';
        const slot = hero.arts.slots.indexOf(id);
        const pips = Object.keys(ARTS[id].forms).map((form) => el('i', `${knows(hero, `${id}.${form}`) ? 'has' : ''} ${hero.arts.forms[id] === form ? 'on' : ''}`));
        const button = el('button', `art ${state}`, el('span', 'dial skill ready', medallion(), icon(id)), el('span', 'pips', ...pips), el('span', 'name', ARTS[id].name));
        if (slot >= 0) button.firstElementChild!.append(el('kbd', '', SLOT_KEYS[slot]!));
        button.type = 'button';
        button.dataset.key = `art-${id}`;
        (button.firstElementChild as HTMLElement).style.setProperty('--tint', ARTS[id].tint);
        button.style.setProperty('--tint', ARTS[id].tint);
        button.setAttribute('aria-pressed', String(id === this.#chosen));
        button.setAttribute('aria-label', `${ARTS[id].name}${known ? '' : ', not learned'}`);
        button.addEventListener('click', () => {
          this.#pick(id);
          this.#show();
        });
        return button;
      });
      return el('div', `branch ${cls}`, el('h3', '', CLASSES[cls].name), el('div', 'chain', ...nodes));
    });
    const spent = hero.arts.known.some((id) => !RECALLED.includes(id as SkillId));
    const undo = deed(this.#sure ? 'Yes, start over' : 'Start over', spent && this.#desk.calm, () => {
      if (!this.#sure) {
        this.#sure = true;
        this.#show();
        return;
      }
      unlearn(hero);
      this.#pick(this.#chosen!);
      this.#desk.changed('craft');
    }, this.#desk.refuse, 'quiet');
    const count = el('p', 'points', el('b', '', String(left)), left === 1 ? ' lesson to spend' : ' lessons to spend');
    count.title = 'One every two levels, and one from every guardian.';
    return el('div', 'branches', el('header', '', count, ...(spent ? [undo] : [])), ...branches);
  }

  #stage(): HTMLElement {
    const { hero, calm } = this.#desk;
    const mine = knows(hero, this.#chosen!);
    const slots = hero.arts.slots.map((id, slot) => {
      const inside = id ?? undefined;
      const button = el('button', `slot dial skill ${inside && knows(hero, inside) ? 'ready' : ''}`, medallion(), ...(inside ? [icon(inside)] : []), el('kbd', '', SLOT_KEYS[slot]!));
      button.type = 'button';
      button.dataset.key = `slot-${slot}`;
      button.setAttribute('aria-label', `${SLOT_KEYS[slot]}: ${inside ? ARTS[inside].name : 'empty'}`);
      if (inside) button.style.setProperty('--tint', ARTS[inside].tint);
      button.classList.toggle('chosen', inside === this.#chosen);
      button.classList.toggle('asks', mine && calm && !hero.arts.slots.includes(this.#chosen));
      button.addEventListener('click', () => {
        // Sem nada para lá pôr, mostra o que lá está.
        if (mine && inside !== this.#chosen) return this.#place(slot);
        if (inside) this.#pick(inside);
        this.#show();
      });
      return button;
    });
    const at = hero.arts.slots.indexOf(this.#chosen);
    const hint = !mine ? '' : !calm ? 'Not while they’re after you.' : at >= 0 ? 'Ready to use.' : 'Choose where to put it.';
    return el('div', 'stage', el('div', 'theatre', el('div', 'glass')), el('div', 'belt', ...slots), el('p', 'hint', hint));
  }

  #figures(): HTMLElement {
    const { hero } = this.#desk;
    const id = this.#chosen!;
    const forms = { ...hero.arts.forms };
    if (this.#form) forms[id] = this.#form;
    else delete forms[id];
    const ability = outfitOf({ ...hero, arts: { ...hero.arts, forms } }, baseLucius).abilities[id];
    const cost: [string, string] = ability.manaCost > 0 ? ['Mana', tidy(ability.manaCost)] : ['Health', share('toll' in ability ? ability.toll : 0)];
    const rows = [...(FIGURES[id] as (a: typeof ability) => [string, string][])(ability), cost, ['Ready in', `${tidy(ability.cooldown)}s`] as [string, string]];
    return el('dl', 'numbers', ...rows.map(([name, value]) => el('div', '', el('dt', '', name), el('dd', '', value))));
  }

  #way(form: string | null, name: string, text: string): HTMLElement {
    const { hero } = this.#desk;
    const id = this.#chosen!;
    const known = knows(hero, form ? `${id}.${form}` : id);
    const used = known && (hero.arts.forms[id] ?? null) === form;
    const button = el('button', `way ${known ? 'has' : ''} ${used ? 'used' : ''}`, el('b', '', name), ...(text ? [el('small', '', text)] : []));
    button.type = 'button';
    button.dataset.key = `way-${form ?? 'plain'}`;
    button.setAttribute('aria-pressed', String(form === this.#form));
    button.addEventListener('click', () => {
      this.#form = form;
      this.#show();
    });
    return button;
  }

  #detail(): HTMLElement {
    const { hero, calm, changed, refuse } = this.#desk;
    const id = this.#chosen!;
    const { cls, name, text, forms } = ARTS[id];
    const wanted = this.#form && knows(hero, id) ? `${id}.${this.#form}` : id;
    const known = knows(hero, wanted);
    const why = this.#form && !knows(hero, id) ? hurdle(hero, `${id}.${this.#form}`) : hurdle(hero, wanted);
    const price = wanted === id ? PRICE.art : PRICE.form;
    const used = known && (hero.arts.forms[id] ?? null) === this.#form;
    const action = !known
      ? [deed(`Learn (${price} ${price === 1 ? 'lesson' : 'lessons'})`, why === null, () => {
          learn(hero, wanted);
          // Aprender uma variante é para a usar.
          if (wanted !== id && calm) reshape(hero, id, this.#form);
          changed('node');
        }, refuse, 'main')]
      : used ? [] : [deed('Use it this way', calm, () => {
          reshape(hero, id, this.#form);
          changed('equip');
        }, refuse, 'main')];
    return el(
      'div', `about ${cls}`,
      el('p', 'kind', CLASSES[cls].name),
      el('h3', '', name),
      el('p', 'text', text),
      this.#figures(),
      el('div', 'ways', this.#way(null, 'As it is', ''), ...Object.entries(forms).map(([form, { name, text }]: [string, ArtForm]) => this.#way(form, name, text))),
      ...action,
      ...(why ? [el('p', 'why', why)] : []),
    );
  }
}
