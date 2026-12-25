import type { SkillId } from '../config/index.ts';
import { ARTS } from '../hero/arts.ts';
import type { World } from '../world/world.ts';
import { el, replay } from './dom.ts';
import { medallion } from './engraving.ts';
import { icon, type IconName } from './icons.ts';

/** Abaixo disto não vale a pena contar os segundos: o anel chega. */
const WORTH_COUNTING = 1;

/** Medalhão de uma ação: o anel enche enquanto ela recarrega, e o esmalte apaga-se se faltar mana. */
export class Dial {
  readonly root: HTMLElement;
  readonly #count = el('b', 'count');
  #shown = '';
  #ready = true;

  #icon: SVGSVGElement;
  #name: string;

  constructor(name: IconName, place: string = name, ...extra: Node[]) {
    this.#name = name;
    this.#icon = icon(name);
    this.root = el('div', `dial ${place}`, medallion(), this.#icon, this.#count, ...extra);
  }

  /** Passa a ser o botão de outra habilidade. */
  become(id: SkillId): void {
    if (id === this.#name) return;
    this.#name = id;
    const next = icon(id);
    this.#icon.replaceWith(next);
    this.#icon = next;
    this.root.style.setProperty('--tint', ARTS[id].tint);
    this.root.setAttribute('aria-label', ARTS[id].name);
  }

  /** `ready` vai de 0 a 1; `left` são os segundos que faltam. */
  set(ready: number, affordable: boolean, left = 0): void {
    const count = left > WORTH_COUNTING ? String(Math.ceil(left)) : '';
    const shown = `${ready.toFixed(3)} ${affordable} ${count}`;
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.root.style.setProperty('--ready', ready.toFixed(3));
    this.#count.textContent = count;
    const usable = ready >= 1 && affordable;
    this.root.classList.toggle('ready', usable);
    this.root.classList.toggle('spent', !affordable);
    this.root.classList.toggle('counting', count !== '');
    if (usable && !this.#ready) replay(this.root, 'back');
    this.#ready = usable;
  }
}

/** Os mesmos estados no computador e no telemóvel. */
export function showDodge(dial: Dial, { player }: World): void {
  const { cooldown, manaCost } = player.config.dodge;
  dial.set(1 - player.dodgeCooldown / cooldown, player.mana >= manaCost);
}

export function showRewind(dial: Dial, { player }: World): void {
  const { cooldown, manaCost } = player.config.rewind;
  // De mão dada não há para onde voltar.
  dial.root.classList.toggle('locked', player.cold.held);
  if (player.cold.held) return dial.set(0, false);
  // Sem eco ainda não há passado para onde voltar.
  dial.set(1 - player.rewindCooldown / cooldown, player.mana >= manaCost && (player.echo !== null || player.rewindCooldown > 0), player.rewindCooldown);
}

/** A mão fria: enche-se a combater, e enquanto dura esvazia-se. */
export function showGrasp(dial: Dial, { player: { cold } }: World): void {
  if (cold.known && dial.root.hidden) replay(dial.root, 'learnt');
  dial.root.hidden = !cold.known;
  if (!cold.known) return;
  dial.root.classList.toggle('taken', cold.held);
  dial.root.classList.toggle('fading', cold.held && cold.left < 3);
  dial.set(cold.held ? Math.min(0.999, cold.charge) : cold.charge, true, cold.held ? cold.left : 0);
}

/** Tock: só se mostra onde ele pode vir, e desaparece enquanto se luta. O anel enche enquanto não chega. */
export function showRide(dial: Dial, world: World): void {
  const { mount, alive } = world.player;
  const shown = alive && mount.known && mount.outdoors && (mount.riding || !world.inCombat);
  dial.root.hidden = !shown;
  if (!shown) return;
  dial.root.classList.toggle('riding', mount.riding);
  dial.set(mount.calling === null ? 1 : Math.min(0.999, mount.ready), true);
}

/** Um lugar só aparece depois de lá estar uma habilidade que Lucius já saiba. */
export function showSkill(dial: Dial, world: World, slot: number): void {
  const { player } = world;
  const id = player.slots[slot];
  const known = id && player.skills.has(id);
  if (known && dial.root.hidden) replay(dial.root, 'learnt');
  dial.root.hidden = !known;
  if (!known) return;
  dial.become(id);
  // Há contas que se podem cobrar já: o botão volta a servir antes de a recarga acabar.
  if (id === 'debt' && player.abilities.debt.call && world.enemies.some(({ alive, debt }) => alive && debt)) {
    dial.root.classList.add('collect');
    return dial.set(1, true);
  }
  dial.root.classList.remove('collect');
  const { cooldown, manaCost } = player.abilities[id];
  const left = player.skillCooldowns[id];
  dial.set(1 - left / cooldown, player.mana >= manaCost, left);
}
