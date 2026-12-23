import type { World } from '../world/world.ts';
import { Dial, showDodge, showRewind, showSkill } from './dial.ts';
import { el, replay } from './dom.ts';
import { engrave, gauge, rule } from './engraving.ts';
import type { Projector } from './world-labels.ts';

/** Vida ou mana, num ponteiro que se esvazia. */
class Gauge {
  readonly root: HTMLElement;
  readonly #value = el('b');
  #shown = '';

  constructor(kind: 'life' | 'mana', label: string) {
    this.root = el('div', `vital ${kind}`, gauge(kind), this.#value);
    this.root.setAttribute('role', 'meter');
    this.root.setAttribute('aria-label', label);
  }

  /** `past` é o valor que o Rewind devolve, quando devolve alguma coisa. */
  set(value: number, max: number, past = 0): void {
    const shown = `${Math.ceil(value)} ${Math.ceil(past)} ${max}`;
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.root.style.setProperty('--share', (Math.ceil(value) / max).toFixed(3));
    this.root.style.setProperty('--past', (past / max).toFixed(3));
    this.root.classList.toggle('echoed', past > value + 1);
    this.#value.textContent = String(Math.ceil(value));
    this.root.setAttribute('aria-valuenow', String(Math.ceil(value)));
    this.root.setAttribute('aria-valuemax', String(max));
  }
}

/** Índices num arco de mostrador, um por guarda. */
const ARC = { radius: 520, step: 1.9 };

function indices(count: number): SVGSVGElement {
  const half = ((count - 1) * ARC.step) / 2;
  const batons = Array.from({ length: count }, (_, i) => `<path transform="rotate(${i * ARC.step - half})" d="M-2.6 -${ARC.radius}h5.2l-1.4 17-1.2 3-1.2-3Z"/>`).join('');
  const edge = half + ARC.step * 0.9;
  const arc = (r: number) => {
    const x = Math.sin((edge * Math.PI) / 180) * r;
    const y = -Math.cos((edge * Math.PI) / 180) * r;
    return `M${-x} ${y}A${r} ${r} 0 0 1 ${x} ${y}`;
  };
  const width = Math.sin((edge * Math.PI) / 180) * ARC.radius * 2 + 40;
  return engrave(
    `${-width / 2} -${ARC.radius + 12} ${width} 44`,
    'indices',
    `<path d="${arc(ARC.radius + 7)}" class="band"/><path d="${arc(ARC.radius - 9)}" class="plate"/><g class="batons">${batons}</g>`,
  );
}

/** A vida de um guardião, ao alto do ecrã: um só ponteiro que se esvazia dos dois lados. */
class BossBar {
  readonly root = el('div', 'boss');
  #boss: World['boss'] = null;
  #shown = '';

  attach(boss: World['boss']): void {
    this.#boss = boss;
    this.#shown = '';
    this.root.className = 'boss';
    if (!boss) return this.root.replaceChildren();
    const { name, boss: about } = boss.config;
    this.root.style.setProperty('--turns', String(about!.turnsAt));
    this.root.replaceChildren(el('h3', '', name), el('div', 'track', el('i', 'lag'), el('i', 'fill'), el('i', 'mark')), el('p', '', about!.title));
  }

  update(): void {
    const boss = this.#boss;
    if (!boss) return;
    const shown = `${boss.engaged} ${boss.state} ${boss.phase} ${boss.health}`;
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.root.classList.toggle('on', boss.engaged);
    this.root.classList.toggle('turning', boss.state === 'turning');
    this.root.classList.toggle('stunned', boss.state === 'stunned');
    this.root.classList.toggle('second', boss.phase > 1);
    this.root.style.setProperty('--share', Math.max(0, boss.health / boss.config.maxHealth).toFixed(4));
  }
}

const SKILLS = ['shift', 'stasis', 'collapse'] as const;

/** Folga entre a borda do ecrã e o ponteiro que indica a saída. */
const EDGE = 74;

/** O que o jogador precisa de ver a jogar: vida, mana, habilidades, guardas que faltam e para onde ir. */
export class Hud {
  readonly root: HTMLElement;
  readonly #projector: Projector;
  readonly #life = new Gauge('life', 'Vida');
  readonly #mana = new Gauge('mana', 'Mana');
  readonly #dodge = new Dial('dodge', el('kbd', '', 'Espaço'));
  readonly #rewind = new Dial('rewind', el('kbd', '', 'E'));
  readonly #skills = { shift: new Dial('shift', el('kbd', '', 'Q')), stasis: new Dial('stasis', el('kbd', '', 'W')), collapse: new Dial('collapse', el('kbd', '', 'R')) };
  readonly #guards = el('div', 'guards');
  readonly #boss = new BossBar();
  readonly #banner = el('div', 'banner');
  readonly #vignette = el('div', 'vignette');
  readonly #compass = el('div', 'compass', engrave('-20 -20 40 40', '', '<path d="M17 0-7 -10-2 0-7 10Z" fill="url(#brass)" stroke="#0b0919" stroke-width="2.4" paint-order="stroke"/>'));
  #fallen = -1;
  #total = -1;

  constructor(projector: Projector) {
    this.#projector = projector;
    this.root = el(
      'div',
      'hud',
      this.#vignette,
      this.#guards,
      this.#boss.root,
      this.#banner,
      this.#compass,
      el('div', 'vitals', this.#life.root, el('div', 'dials', this.#skills.shift.root, this.#skills.stasis.root, this.#rewind.root, this.#skills.collapse.root, this.#dodge.root), this.#mana.root),
    );
  }

  attach(world: World): void {
    this.#fallen = -1;
    this.#total = -1;
    this.#guards.replaceChildren();
    this.#boss.attach(world.boss);
    this.#banner.replaceChildren();
    this.#vignette.classList.remove('hit');
    world.events.on('playerHurt', () => replay(this.#vignette, 'hit'));
    world.events.on('manaDenied', () => replay(this.#mana.root, 'denied'));
  }

  /** Título grande que aparece e desaparece sozinho. */
  announce(title: string, line: string, above = ''): void {
    this.#banner.replaceChildren(el('p', 'above', above), el('h2', '', title), rule(), el('p', '', line));
    replay(this.#banner, 'on');
  }

  update(world: World): void {
    const { player } = world;
    const { rewind, maxHealth } = player.config;
    const canRewind = player.alive && player.rewindCooldown <= 0 && player.mana >= rewind.manaCost;
    this.#life.set(player.health, maxHealth, canRewind ? player.echo?.health : 0);
    this.#mana.set(player.mana, player.config.maxMana);
    const low = player.alive && player.health <= maxHealth * 0.3;
    this.#life.root.classList.toggle('low', low);
    this.#vignette.classList.toggle('low', low);

    showDodge(this.#dodge, world);
    showRewind(this.#rewind, world);
    for (const id of SKILLS) showSkill(this.#skills[id], world, id);
    this.#boss.update();
    if (!world.boss) this.#showGuards(world);
    this.#showWay(world);
  }

  #showGuards(world: World): void {
    if (world.enemyTotal !== this.#total) {
      this.#total = world.enemyTotal;
      this.#guards.replaceChildren(...(this.#total ? [indices(this.#total)] : []));
    }
    const fallen = world.enemyTotal - world.enemiesLeft;
    if (fallen === this.#fallen) return;
    this.#fallen = fallen;
    this.#guards.querySelectorAll('.batons path').forEach((baton, i) => baton.classList.toggle('out', i < fallen));
    this.#guards.classList.toggle('done', world.cleared);
  }

  /** Com o caminho livre e o destino fora do ecrã, um ponteiro na borda diz para que lado fica. */
  #showWay(world: World): void {
    const { goal } = world;
    if (!goal) {
      this.#compass.classList.remove('on');
      return;
    }
    const { clientWidth: width, clientHeight: height } = this.root;
    const { x, y } = this.#projector.worldToScreen(goal, 1);
    const hidden = (x < EDGE || y < EDGE || x > width - EDGE || y > height - EDGE);
    this.#compass.classList.toggle('on', hidden);
    this.#compass.classList.toggle('memory', goal !== world.zone.exit);
    if (!hidden) return;
    const [dx, dy] = [x - width / 2, y - height / 2];
    const share = Math.min((width / 2 - EDGE) / Math.abs(dx), (height / 2 - EDGE) / Math.abs(dy));
    this.#compass.style.transform = `translate(${(width / 2 + dx * share).toFixed(1)}px, ${(height / 2 + dy * share).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
  }
}
