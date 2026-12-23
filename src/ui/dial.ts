import type { SkillId } from '../config/index.ts';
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

  constructor(name: 'attack' | 'dodge' | 'rewind' | SkillId, ...extra: Node[]) {
    this.root = el('div', `dial ${name}`, medallion(), icon(name as IconName), this.#count, ...extra);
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
  // Sem eco ainda não há passado para onde voltar.
  dial.set(1 - player.rewindCooldown / cooldown, player.mana >= manaCost && (player.echo !== null || player.rewindCooldown > 0), player.rewindCooldown);
}

/** Uma habilidade só aparece depois de Lucius a recordar. */
export function showSkill(dial: Dial, { player }: World, id: SkillId): void {
  const known = player.skills.has(id);
  if (known && dial.root.hidden) replay(dial.root, 'learnt');
  dial.root.hidden = !known;
  if (!known) return;
  const { cooldown, manaCost } = player.abilities[id];
  const left = player.skillCooldowns[id];
  dial.set(1 - left / cooldown, player.mana >= manaCost, left);
}
