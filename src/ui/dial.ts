import type { World } from '../world/world.ts';
import { el } from './dom.ts';

/** Mostrador de uma ação: o ponteiro dá a volta enquanto ela recarrega e apaga-se se faltar mana. */
export class Dial {
  readonly root: HTMLElement;
  #shown = '';

  constructor(className: string, ...children: Node[]) {
    this.root = el('div', `dial ${className}`, ...children);
  }

  /** `ready` vai de 0 a 1. */
  set(ready: number, affordable: boolean): void {
    const shown = `${ready.toFixed(3)} ${affordable}`;
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.root.style.setProperty('--ready', ready.toFixed(3));
    this.root.classList.toggle('ready', ready >= 1 && affordable);
    this.root.classList.toggle('spent', !affordable);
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
  dial.set(1 - player.rewindCooldown / cooldown, player.mana >= manaCost && player.echo !== null);
}
