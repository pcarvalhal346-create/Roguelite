import { type Trade, TRADES } from '../world/harvest.ts';
import { icon } from './icons.ts';
import { WorkBar } from './work-bar.ts';
import type { Whisper } from '../config/index.ts';
import { SLOT_KEYS } from '../hero/arts.ts';
import { type Hero, MAX_LEVEL, nextCost, pointsLeft } from '../hero/hero.ts';
import { LIFETIME, yearsLeft } from '../hero/years.ts';
import { CALLING } from '../hero/weave.ts';
import { type Good, type Item, nameOf, RARITIES } from '../hero/items.ts';
import type { Find } from '../hero/journey.ts';
import { COLD_VOICE } from '../story/cold-voice.ts';
import { ChartView } from './chart.ts';
import { Dial, showDodge, showGrasp, showRewind, showRide, showSkill } from './dial.ts';
import face from '../assets/portrait.webp?inline';
import coldFace from '../assets/portrait-cold.webp?inline';
import tales from '../data/happenings.json' with { type: 'json' };
import { el, replay } from './dom.ts';
import { engrave, rule } from './engraving.ts';
import { art, artOf, plate } from './folio/art.ts';
import { materialName } from './folio/shared.ts';
import { GLASSES } from './prompt.ts';
import type { Projector } from './world-labels.ts';
import { BOON, type World } from '../world/world.ts';

/** Vida ou mana, numa barra com caixilho de latão. */
class Gauge {
  readonly root: HTMLElement;
  readonly #value = el('b');
  #shown = '';

  constructor(kind: 'life' | 'mana', label: string) {
    this.root = el('div', `vital ${kind}`, el('div', 'tube', el('i', 'lag'), el('i', 'past'), el('i', 'fill'), el('i', 'mark')), this.#value);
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
    this.#value.replaceChildren(String(Math.ceil(value)), el('small', '', ` / ${max}`));
    this.root.setAttribute('aria-valuenow', String(Math.ceil(value)));
    this.root.setAttribute('aria-valuemax', String(max));
  }
}

/** Índices num arco de mostrador, um por sala. */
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
    this.root.replaceChildren(el('h3', '', name), el('div', 'track', el('i', 'lag'), el('i', 'held'), el('i', 'fill'), el('i', 'mark')), el('p', '', about!.title));
  }

  update(world: World): void {
    const boss = this.#boss;
    if (!boss) return;
    const shown = `${boss.engaged} ${boss.state} ${boss.phase} ${boss.health} ${boss.debt?.owed ?? 0}`;
    if (shown === this.#shown) return;
    this.#shown = shown;
    this.root.classList.toggle('on', boss.engaged);
    this.root.classList.toggle('turning', boss.state === 'turning');
    this.root.classList.toggle('stunned', boss.state === 'stunned');
    this.root.classList.toggle('second', boss.phase > 1);
    this.root.style.setProperty('--share', Math.max(0, boss.health / boss.config.maxHealth).toFixed(4));
    this.root.style.setProperty('--held', (world.reckon(boss).amount / boss.config.maxHealth).toFixed(4));
  }
}

interface Offer {
  item: Item;
  line: HTMLElement;
  act: HTMLElement;
}

/** Folga entre a borda do ecrã e o ponteiro que indica a saída. */
const EDGE = 74;

/** O que o jogador precisa de ver a jogar: vida, mana, habilidades, guardas que faltam e para onde ir. */
export class Hud {
  readonly root: HTMLElement;
  readonly #projector: Projector;
  readonly #life = new Gauge('life', 'Health');
  readonly #mana = new Gauge('mana', 'Mana');
  readonly #dodge = new Dial('dodge', 'dodge', el('kbd', '', 'Space'));
  readonly #rewind = new Dial('rewind', 'rewind', el('kbd', '', 'E'));
  readonly #grasp = new Dial('grasp', 'grasp', el('kbd', '', 'T'));
  readonly #ride = new Dial('ride', 'ride', el('kbd', '', 'H'));
  readonly #skills = SLOT_KEYS.map((key) => new Dial('debt', 'skill', el('kbd', '', key)));
  readonly #guards = el('div', 'guards');
  readonly #boss = new BossBar();
  readonly work = new WorkBar();
  readonly #banner = el('div', 'banner');
  /** Avisos à espera de vez. */
  readonly #next: [title: string, line: string, above: string][] = [];
  readonly #vignette = el('div', 'vignette');
  /** Uma hora às escuras: só se vê à volta de Lucius. */
  readonly #gloom = el('div', 'gloom');
  readonly #compass = el('div', 'compass', engrave('-20 -20 40 40', '', '<path d="M17 0-7 -10-2 0-7 10Z" fill="url(#brass)" stroke="#0b0919" stroke-width="2.4" paint-order="stroke"/>'));
  readonly #level = el('b', 'level');
  readonly #title = el('small');
  readonly #face = el('img');
  #other = false;
  /** Quem ele é, ao alto: a cara, o nível à volta dela, a vida e a mana. */
  readonly #who = el('div', 'who-am-i', el('div', 'portrait', this.#face, engrave('-50 -50 100 100', 'years-round', '<circle r="45.500" class="groove"/><circle r="45.500" class="grown" pathLength="1" transform="rotate(90)"/><circle r="49" class="hoop"/><circle r="41.500" class="hoop"/>'), this.#level), el('div', 'name', el('b', '', 'Lucius'), this.#title));
  readonly #finds = el('div', 'finds');
  /** As peças apanhadas que ele pode vestir já. */
  readonly #offers: Offer[] = [];
  /** Veste a peça. Devolve se ainda a tinha. */
  onWear: (item: Item) => boolean = () => false;
  readonly #satchel = el('button', 'folio-button', art('satchel'), el('kbd', '', 'I'));
  onSatchel: () => void = () => {};
  readonly #paper = el('div', 'paper');
  readonly #whisper = el('div', 'whisper');
  /** O que ainda há para dizer. */
  readonly #lines: Whisper[] = [];
  #talking = false;
  /** Alguém começou a falar. */
  onSay: (who?: string) => void = () => {};
  readonly chart = new ChartView();
  /** A ampulheta que está a correr. */
  readonly #glass = el('div', 'boon', engrave('-9 -11 18 22', '', '<path d="M-7-10H7V-8L1.2 0 7 8V10H-7V8L-1.2 0-7-8Z"/>'), el('b'), el('small'), el('i'));
  /** Quanto falta para a corrida acabar. */
  readonly #rush = el('div', 'rush', el('b'), el('i'));
  /** Salas por acalmar: uma marca por cada. */
  #rooms: number[] = [];
  #left = -1;

  constructor(projector: Projector) {
    this.#projector = projector;
    this.#face.src = face;
    this.#face.alt = '';
    this.#who.append(el('div', 'vitals', this.#life.root, this.#mana.root));
    this.#satchel.type = 'button';
    this.#satchel.tabIndex = -1;
    this.#satchel.setAttribute('aria-label', 'Open the folio');
    this.#satchel.addEventListener('click', () => this.onSatchel());
    this.#banner.addEventListener('animationend', (e) => {
      if (e.target !== this.#banner) return;
      this.#banner.classList.remove('on');
      const waiting = this.#next.shift();
      if (waiting) this.announce(...waiting);
    });
    this.#whisper.addEventListener('animationend', () => {
      this.#whisper.classList.remove('on');
      this.#speak();
    });
    this.root = el(
      'div',
      'hud',
      this.#gloom, this.#vignette,
      this.#guards,
      this.#rush,
      this.#boss.root,
      this.work.root,
      this.#banner,
      this.#compass,
      this.#who,
      el('div', 'dials', this.#skills[0]!.root, this.#skills[1]!.root, this.#rewind.root, this.#skills[2]!.root, this.#dodge.root, this.#grasp.root, this.#ride.root),
      this.#finds,
      this.#paper,
      this.#whisper,
      this.#satchel,
      this.#glass,
      this.chart.root,
    );
  }

  attach(world: World): void {
    this.#left = -1;
    this.#rooms = [...new Set([...world.enemies, ...world.waiting].filter(({ optional }) => !optional).map(({ group }) => group))].sort((a, b) => a - b);
    // Num mapa aberto o que falta está escrito ao pé do mapa.
    this.#guards.replaceChildren(...(this.#rooms.length && !world.zone.wide ? [indices(this.#rooms.length)] : []));
    this.chart.attach(world);
    this.#finds.replaceChildren();
    this.#offers.length = 0;
    this.#paper.classList.remove('on');
    this.hushed();
    this.#boss.attach(world.boss);
    this.#banner.replaceChildren();
    this.#banner.classList.remove('on');
    this.#next.length = 0;
    this.#vignette.classList.remove('hit');
    world.events.on('playerHurt', () => replay(this.#vignette, 'hit'));
    this.#gloom.classList.toggle('on', world.rules.dark);
    // Cada habilidade acende a rua por um instante.
    for (const light of ['skillUsed', 'playerRewound'] as const) world.events.on(light, () => world.rules.dark && replay(this.#gloom, 'lit'));
    world.events.on('manaDenied', () => replay(this.#mana.root, 'denied'));
  }

  /** Título grande que aparece e desaparece sozinho. */
  announce(title: string, line: string, above = ''): void {
    // Subir de nível no instante em que se recorda uma habilidade não pode tapar a habilidade.
    if (this.#banner.getAnimations().length > 0) {
      this.#next.push([title, line, above]);
      return;
    }
    this.#banner.replaceChildren(el('p', 'above', above), el('h2', '', title), rule(), el('p', '', line));
    replay(this.#banner, 'on');
  }

  /** Nível, experiência, e se há pontos por gastar. */
  showHero(hero: Hero): void {
    const { lived } = hero.years;
    const old = hero.level >= MAX_LEVEL && lived > 0;
    this.#level.textContent = String(old ? lived : hero.level);
    this.#title.textContent = `${CALLING}${old ? `, ${lived === 1 ? 'a year' : `${lived} years`} on` : ''}`;
    this.#who.style.setProperty('--share', (lived >= LIFETIME ? 1 : hero.xp / nextCost(hero)).toFixed(3));
    const points = pointsLeft(hero) + yearsLeft(hero.years);
    this.#satchel.querySelector('.badge')?.remove();
    if (points > 0) this.#satchel.append(el('b', 'badge', String(points)));
  }

  /** Há peças novas na mala que ainda não se foram ver. */
  set fresh(on: boolean) {
    this.#satchel.classList.toggle('fresh', on);
  }

  /** O que se acabou de apanhar. As peças veem-se; o material soma-se numa linha só. `offered`: a que vale a pena vestir já. */
  found({ items, gain }: Find, offered: readonly Item[] = []): void {
    for (const item of items) {
      const line = el('div', `find ${RARITIES[item.rarity]!.id}`, plate(item, artOf(item)), el('b', '', nameOf(item)));
      if (offered.includes(item)) this.#offer(line, item);
      this.#toast(line);
    }
    for (const [name, amount] of Object.entries(gain)) {
      const held = this.#finds.querySelector<HTMLElement>(`[data-of="${name}"]`);
      const sum = amount + Number(held?.dataset.sum ?? 0);
      held?.remove();
      const line = el('div', 'find', art(name as Good), el('b', '', `+${sum}`), materialName(name));
      Object.assign(line.dataset, { of: name, sum: String(sum) });
      this.#toast(line);
    }
  }

  /** Ficou melhor num ofício: diz-se onde se diz o que se apanhou. */
  learnt(trade: Trade, level: number): void {
    this.#toast(el('div', 'find trade', icon(trade), el('b', '', `${TRADES[trade].name} ${level}`), 'You work faster'));
  }

  /** Um pássaro desdobrado: o que ela lá escreveu. */
  paper(text: string, found: number, total: number, title = ''): void {
    this.#paper.replaceChildren(...(title ? [el('h3', '', title)] : []), el('p', '', text), el('small', '', `${found} of ${total}`));
    replay(this.#paper, 'on');
  }

  /** O que Lucius pensa enquanto anda. */
  whisper(said: Whisper): void {
    // No meio de uma conversa espera-se pela vez; um pensamento cala o anterior.
    if (this.#talking) this.#lines.push(said);
    else this.#utter(said);
  }

  /** Alguém fala com ele sem o jogo parar: uma frase de cada vez. */
  talk(who: string, said: readonly string[]): void {
    this.#talking = true;
    this.#lines.length = 0;
    this.#lines.push(...said.map((text) => ({ who, text })));
    this.#speak();
  }

  #speak(): void {
    const next = this.#lines.shift();
    if (next) this.#utter(next);
    else this.#talking = false;
  }

  #utter({ text, who }: Whisper): void {
    this.onSay(who);
    this.#whisper.replaceChildren(...(who ? [el('b', '', who)] : []), el('p', '', text));
    this.#whisper.style.setProperty('--long', `${(2.2 + text.length / 15).toFixed(1)}s`);
    this.#whisper.classList.toggle('cold', who === COLD_VOICE);
    replay(this.#whisper, 'on');
  }

  hushed(): void {
    this.#lines.length = 0;
    this.#talking = false;
    this.#whisper.classList.remove('on');
  }

  /** Uma peça melhor veste-se logo ali, sem abrir o caderno. Por cada lugar do corpo só há uma à escolha. */
  #offer(line: HTMLElement, item: Item): void {
    this.#withdraw(this.#offers.find(({ item: { slot } }) => slot === item.slot));
    const act = el('button', '', 'Equip', el('kbd', '', 'G'));
    act.type = 'button';
    act.tabIndex = -1;
    act.setAttribute('aria-label', `Equip ${nameOf(item)}`);
    const offer = { item, line, act };
    // Ao tocar, como nas arcas: ninguém para de jogar para isto.
    act.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.wear(offer);
    });
    line.classList.add('offered');
    line.append(act);
    line.addEventListener('animationend', (e) => e.target === line && this.#withdraw(offer));
    this.#offers.push(offer);
  }

  #withdraw(offer: Offer | undefined): void {
    if (!offer) return;
    this.#offers.splice(this.#offers.indexOf(offer), 1);
    offer.act.remove();
  }

  /** Quem abre o caderno escolhe lá. */
  withdraw(): void {
    while (this.#offers.length > 0) this.#withdraw(this.#offers[0]);
  }

  /** Veste uma das peças oferecidas; sem dizer qual, a última. */
  wear(offer = this.#offers.at(-1)): void {
    if (!offer || !this.#offers.includes(offer)) return;
    this.#withdraw(offer);
    const worn = this.onWear(offer.item);
    offer.line.classList.remove('offered');
    if (worn) offer.line.append(el('small', '', 'Equipped'));
    offer.line.classList.add('worn-now');
  }

  #toast(line: HTMLElement): void {
    line.addEventListener('animationend', (e) => e.target === line && line.remove());
    this.#finds.append(line);
    // Quando são muitas, saem primeiro as que não esperam por resposta.
    while (this.#finds.childElementCount > 5) {
      const out = this.#finds.querySelector('.find:not(.offered)') ?? this.#finds.firstElementChild!;
      this.#withdraw(this.#offers.find(({ line }) => line === out));
      out.remove();
    }
  }

  update(world: World, dt: number): void {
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
    showGrasp(this.#grasp, world);
    showRide(this.#ride, world);
    this.work.update(world, (at, height) => this.#projector.worldToScreen(at, height));
    this.root.classList.toggle('handed', player.cold.known);
    this.#guise(player.cold.held);
    this.#skills.forEach((dial, slot) => showSkill(dial, world, slot));
    if (world.rules.dark) {
      const { x, y } = this.#projector.worldToScreen(player.pos, 1);
      this.#gloom.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    this.#boss.update(world);
    if (!world.boss) this.#showGuards(world);
    this.#showRush(world);
    this.#showWay(world);
    this.#showGlass(world);
    this.chart.update(dt);
  }

  /** Quando a mão fria manda, quem se vê no retrato é o outro. */
  #guise(cold: boolean): void {
    if (cold === this.#other) return;
    this.#other = cold;
    this.#who.classList.toggle('cold', cold);
    this.#face.src = cold ? coldFace : face;
  }

  #showGlass({ boon }: World): void {
    this.#glass.classList.toggle('on', boon !== null);
    if (!boon) return;
    const [name, gives] = GLASSES[boon.kind];
    const [, title, line] = this.#glass.children;
    if (title!.textContent !== name) [title!.textContent, line!.textContent] = [name, gives];
    this.#glass.dataset.kind = boon.kind;
    this.#glass.style.setProperty('--share', (boon.left / BOON.seconds).toFixed(3));
    this.#glass.classList.toggle('late', boon.left < 6);
  }

  /** O tempo que falta: para chegar ao fim de uma corrida, ou para uma fenda se fechar. */
  #showRush({ rushLeft, parLeft, zone, boss, happenings: { leak, all } }: World): void {
    // Com o guardião à frente, o relógio cede-lhe o lugar.
    const left = rushLeft ?? leak?.left ?? (boss?.engaged ? null : parLeft);
    this.#rush.classList.toggle('on', left !== null);
    if (left === null) return;
    const seconds = Math.ceil(left);
    const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const face = this.#rush.firstElementChild!;
    if (face.textContent !== text) face.textContent = text;
    this.#rush.classList.toggle('par', rushLeft === null && !leak);
    this.#rush.classList.toggle('late', rushLeft !== null && left <= 10);
    // Numa fenda, a barra mede quem já caiu, até à próxima recompensa.
    const { steps, seconds: whole } = tales.leak;
    const next = leak && all[leak.index] ? (steps.find((step) => leak.felled < step) ?? steps.at(-1)!) : 0;
    this.#rush.dataset.of = leak ? `${leak.felled} of ${next}` : '';
    this.#rush.style.setProperty('--share', (leak ? Math.min(1, leak.felled / next) : left / (zone.rush ?? zone.par ?? whole)).toFixed(4));
  }

  #showGuards(world: World): void {
    const left = world.enemiesLeft;
    if (left === this.#left) return;
    this.#left = left;
    const quiet = this.#rooms.map((room) => !world.guarded((group) => group === room));
    this.#guards.querySelectorAll('.batons path').forEach((baton, i) => baton.classList.toggle('out', quiet[i]));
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
