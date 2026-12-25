import { GIFTS } from '../combat/gifts.ts';
import type { BoonKind, HappeningConfig } from '../config/index.ts';
import happenings from '../data/happenings.json' with { type: 'json' };
import { onwards } from '../world/tasks.ts';
import type { Reach, World } from '../world/world.ts';
import { el, replay } from './dom.ts';
import type { Projector } from './world-labels.ts';

/** Altura a que fica o aviso, por cima de cada coisa. */
const ABOVE: Record<Reach['kind'], number> = { chest: 1.75, cave: 3.1, climb: 2.6, leave: 0, dial: 2, boon: 2.3, errand: 2.7, shortcut: 2.6, tale: 2.9, clue: 1.6, spring: 2.2 };

/** O que cada ampulheta dá a quem a vira. */
export const GLASSES: Record<BoonKind, readonly [name: string, gives: string]> = {
  swift: ['Glass of Haste', 'Faster feet, faster hands'],
  keen: ['Glass of Noon', '25% more critical hits'],
  shell: ['Glass of Dusk', '40% less damage taken'],
  well: ['Glass of Rain', 'Mana returns three times as fast'],
};

/** Quem mexe num relógio amaldiçoado sabe ao que vai. */
function taleWording({ kind, curse }: HappeningConfig): readonly [act: string, what: string] {
  if (kind === 'altar') return ['Wind the Cursed Clock', `Three waves. Their curse: ${GIFTS[curse!].name}`];
  if (kind === 'leak') return ['Hold It Open', `${happenings.leak.seconds} seconds. The more that fall, the more it leaves`];
  if (kind === 'door') return ['Step In', 'A night somebody left open'];
  return ['See What She’s Got', happenings.caravan.name];
}

/** O que se faz com o que está à mão, e o que é. */
function wording(reach: Reach, world: World, touch: boolean): readonly [act: string, what?: string] {
  switch (reach.kind) {
    case 'chest': return ['Open'];
    case 'cave': return ['Go Down', reach.cave.name];
    case 'climb': return ['Climb Out'];
    case 'leave': return [`${touch ? 'Tap' : 'Click'} Here to Leave the Dungeon`];
    case 'dial': return ['Read the Shadow'];
    case 'boon': return ['Turn the Glass', GLASSES[reach.boon.kind].join(': ')];
    case 'tale': return taleWording(reach.tale);
    case 'clue': return ['Look Closer', reach.clue[0]];
    case 'spring': return reach.spring.secret ? ['Wind It', 'Nobody said anything about this one'] : world.zone.errand!.device!;
    case 'shortcut': return reach.back ? ['Step Through', 'Back to where you were'] : ['Step Through', reach.fold.to === 'exit' ? `To ${onwards(world.zone).at}` : `To ${world.zone.errand!.who.replace(/^(The|An?) /, (article) => article.toLowerCase())}`];
    case 'errand': return [world.chart.state.deed ? 'It’s Done' : 'Listen', reach.errand.who];
  }
}

/** O botão que aparece por cima do que Lucius tem à mão. */
export class Prompt {
  readonly root = el('div', 'prompt');
  onUse: () => void = () => {};
  readonly #projector: Projector;
  readonly #act = el('span');
  readonly #what = el('small');
  readonly #use = el('button', '', el('kbd', '', 'F'), el('span', 'words', this.#act, this.#what));
  readonly #locked = el('p', '', 'Still guarded');
  #shown = '';

  constructor(projector: Projector) {
    this.#projector = projector;
    this.#use.type = 'button';
    this.#use.tabIndex = -1;
    // Ao tocar, e não ao levantar o dedo: abrir uma arca não é carregar num menu.
    this.#use.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onUse();
    });
    this.root.append(this.#use, this.#locked);
  }

  update(world: World, touch: boolean): void {
    const reach = world.atHand;
    const [act, what = ''] = reach ? wording(reach, world, touch) : [''];
    const free = reach?.kind !== 'chest' || world.unguarded(reach.chest);
    // Sair não é uma coisa que esteja num sítio: fica ao fundo do ecrã.
    const leaving = reach?.kind === 'leave';
    const shown = reach ? `${act} ${what} ${free} ${leaving ? '' : reach.at.x}` : '';
    if (shown !== this.#shown) {
      this.#shown = shown;
      this.root.classList.toggle('on', reach !== null);
      this.root.classList.toggle('leaving', leaving);
      if (reach) {
        this.#act.textContent = act;
        this.#what.textContent = what;
        this.#use.hidden = !free;
        this.#locked.hidden = free;
        replay(this.root, 'fresh');
      }
    }
    if (leaving) this.root.style.transform = '';
    if (!reach || leaving) return;
    const { x, y } = this.#projector.worldToScreen(reach.at, ABOVE[reach.kind]);
    this.root.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
