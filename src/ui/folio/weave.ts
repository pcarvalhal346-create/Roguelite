import { affords, canTake, MAX_LEVEL, pointsLeft, take, unweave, unweaveCost } from '../../hero/hero.ts';
import { PERKS } from '../../hero/stats.ts';
import { CLASSES, classOf, type HeroClass, LINKS, NODES, nodeOf, priceOf, reachable, spentOn, type WeaveNode } from '../../hero/weave.ts';
import { el } from '../dom.ts';
import { engrave, ticks } from '../engraving.ts';
import { glyph, type IconName } from '../icons.ts';
import { yearsLeft } from '../../hero/years.ts';
import { deed, type Desk, statLines, type Tab } from './shared.ts';
import { YearsPage } from './years.ts';

/** Distância de cada anel ao centro, e raio de cada tipo de nó. */
const RINGS = [0, 62, 102, 146, 188, 232, 280];
const SIZE = { minor: 9, notable: 16, keystone: 20 };
/** Um toque escolhe o nó mais próximo, até esta distância: num telemóvel os dedos são maiores do que os nós. */
const REACH = 34;
const HEARTS: Record<HeroClass, number> = { chronomancer: 1.5, keeper: 5.5, weaver: 9.5 };

const spot = ({ hour, ring }: Pick<WeaveNode, 'hour' | 'ring'>) => {
  const turn = (hour / 12) * Math.PI * 2;
  return { x: Math.sin(turn) * RINGS[ring]!, y: -Math.cos(turn) * RINGS[ring]! };
};
const round = (n: number) => Math.round(n * 10) / 10;

function link([a, b]: readonly [WeaveNode, WeaveNode], taken: ReadonlySet<string>): string {
  const [p, q] = [spot(a), spot(b)];
  const state = taken.has(a.id) && taken.has(b.id) ? 'lit' : taken.has(a.id) || taken.has(b.id) ? 'near' : '';
  const path = a.ring === b.ring ? `A${RINGS[a.ring]} ${RINGS[a.ring]} 0 0 1 ${round(q.x)} ${round(q.y)}` : `L${round(q.x)} ${round(q.y)}`;
  return `<path class="link ${a.cls} ${state}" d="M${round(p.x)} ${round(p.y)}${path}"/>`;
}

function shapeOf({ kind }: WeaveNode): string {
  const r = SIZE[kind];
  if (kind === 'minor') return `<circle r="${r}"/>`;
  if (kind === 'notable') return `<path d="M0-${r}L${r * 0.86} 0 0 ${r}-${r * 0.86} 0Z"/>`;
  // Um losango com pontas de ponteiro.
  return `<path d="M0-${r * 1.3}Q${r * 0.35}-${r * 0.35} ${r * 1.3} 0 ${r * 0.35} ${r * 0.35} 0 ${r * 1.3}-${r * 0.35} ${r * 0.35}-${r * 1.3} 0-${r * 0.35}-${r * 0.35} 0-${r * 1.3}Z"/>`;
}

/** A grelha: um mostrador de doze horas. Quatro são de cada classe, e do centro sai-se para onde se quiser. */
export class WeaveTab implements Tab {
  readonly root = el('section', 'weave');
  #chosen = NODES[0]!.id;
  /** Classe em grande plano; sem ela, vê-se o mostrador todo. */
  #focus: HeroClass | null = null;
  #sure = false;
  #desk!: Desk;
  /** Depois do último nível, a grelha tem uma segunda página. */
  readonly #years = new YearsPage();
  #turned = false;

  render(desk: Desk): void {
    this.#desk = desk;
    const { hero } = desk;
    if (hero.level < MAX_LEVEL) this.#turned = false;
    // Com tudo gasto na grelha e anos por gastar, abre logo neles.
    else if (this.#fresh) this.#turned = pointsLeft(hero) === 0 && yearsLeft(hero.years) > 0;
    this.#fresh = false;
    const again = () => this.render(this.#desk);
    const panel = this.#turned ? el('div', 'panel', ...this.#years.about(desk)) : this.#panel();
    if (hero.level >= MAX_LEVEL) panel.prepend(this.#pages());
    this.root.replaceChildren(this.#turned ? this.#years.board(hero, again) : this.#board(), panel);
  }

  /** Da primeira vez que se abre decide-se em que página. */
  #fresh = true;

  #pages(): HTMLElement {
    const { hero } = this.#desk;
    const page = (label: string, turned: boolean, waiting: number) => {
      const button = el('button', 'page-of', label, ...(waiting > 0 ? [el('b', 'badge', String(waiting))] : []));
      button.type = 'button';
      button.dataset.key = `weave-${turned ? 'years' : 'grid'}`;
      button.setAttribute('aria-pressed', String(this.#turned === turned));
      button.addEventListener('click', () => {
        this.#turned = turned;
        this.render(this.#desk);
      });
      return button;
    };
    return el('div', 'pages-of', page('The Weave', false, pointsLeft(hero)), page('Years', true, yearsLeft(hero.years)));
  }

  key(code: string): boolean {
    if (this.#turned) return false;
    const node = nodeOf(this.#chosen)!;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[code];
    if (code === 'Enter') {
      this.#take();
      return true;
    }
    if (!step) return false;
    // Os nós-chave não existem em todas as horas: salta-se por cima das que não têm.
    for (let i = 1; i <= 12; i++) {
      const next = nodeOf(`${(node.hour + step[0]! * i + 12) % 12}.${node.ring + step[1]!}`);
      if (next || step[1]) {
        if (next) this.#choose(next.id);
        break;
      }
    }
    return true;
  }

  #choose(id: string): void {
    if (id === this.#chosen) return;
    this.#chosen = id;
    this.#sure = false;
    this.render(this.#desk);
  }

  #take(): void {
    if (take(this.#desk.hero, this.#chosen)) this.#desk.changed('node');
    else this.#desk.refuse();
  }

  #board(): HTMLElement {
    const { hero } = this.#desk;
    const taken = new Set(hero.weave);
    const points = pointsLeft(hero);
    const nodes = NODES.map((node) => {
      const { x, y } = spot(node);
      const state = taken.has(node.id) ? 'taken' : reachable(node, taken) ? (points >= priceOf(node) ? 'open' : 'next') : '';
      return `<g class="node ${node.cls} ${node.kind} ${state} ${node.id === this.#chosen ? 'chosen' : ''}" transform="translate(${round(x)} ${round(y)})">${shapeOf(node)}${node.skill ? `<g class="sign" transform="translate(-8.2 -8.2) scale(.34)">${glyph(node.skill as IconName)}</g>` : ''}</g>`;
    });
    const spokes = NODES.filter(({ ring }) => ring === 1).map((node) => {
      const { x, y } = spot(node);
      return `<path class="link ${node.cls} ${taken.has(node.id) ? 'lit' : 'near'}" d="M0 0L${round(x)} ${round(y)}"/>`;
    });
    const sectors = (Object.keys(CLASSES) as HeroClass[]).map((cls) => {
      const [from, to] = [-2, 2].map((half) => ((HEARTS[cls] + half) / 12) * Math.PI * 2) as [number, number];
      const at = (r: number, turn: number) => `${round(Math.sin(turn) * r)} ${round(-Math.cos(turn) * r)}`;
      return `<path class="sector ${cls}" d="M${at(34, from)}L${at(310, from)}A310 310 0 0 1 ${at(310, to)}L${at(34, to)}Z"/>`;
    });
    const heart = this.#focus ? spot({ hour: HEARTS[this.#focus], ring: 4 }) : null;
    const box = heart ? `${round(heart.x - 172)} ${round(heart.y - 172)} 344 344` : '-318 -318 636 636';
    const svg = engrave(
      box,
      'board',
      `${sectors.join('')}<circle r="312" class="edge"/><circle r="306" class="fine"/><path d="${ticks(60, 300, 306, 5)}" class="fine"/><path d="${ticks(12, 296, 306)}" stroke="url(#brass)" stroke-width="2"/>
      ${RINGS.slice(1).map((r) => `<circle r="${r}" class="orbit"/>`).join('')}
      <g class="links">${spokes.join('')}${LINKS.map((pair) => link(pair, taken)).join('')}</g>
      <circle r="24" fill="url(#enamel)" stroke="url(#brass)" stroke-width="3"/><path d="M0-15 2.600 0 0 6-2.600 0ZM0 0 11 5.500-1 3Z" fill="url(#steel)"/>
      <g class="nodes">${nodes.join('')}</g>`,
    );
    svg.addEventListener('click', (e) => {
      const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
      const [near] = NODES.map((node) => ({ id: node.id, d: Math.hypot(spot(node).x - point.x, spot(node).y - point.y) })).sort((a, b) => a.d - b.d);
      if (near!.d < REACH) this.#choose(near!.id);
    });
    return el('div', 'board-frame', svg);
  }

  #panel(): HTMLElement {
    const { hero, changed, refuse } = this.#desk;
    const node = nodeOf(this.#chosen)!;
    const has = hero.weave.includes(node.id);
    const points = pointsLeft(hero);
    const price = priceOf(node);
    const able = canTake(hero, node.id);
    const why = has ? 'Yours.' : able ? '' : !reachable(node, new Set(hero.weave)) ? 'Not connected to your path yet.' : `Needs ${price} ${price === 1 ? 'point' : 'points'}.`;
    const classes = (Object.keys(CLASSES) as HeroClass[]).map((cls) => {
      const button = el('button', `class ${cls}`, el('b', '', CLASSES[cls].name), el('small', '', String(spentOn(hero.weave, cls))));
      button.type = 'button';
      button.dataset.key = `class-${cls}`;
      button.title = CLASSES[cls].text;
      button.setAttribute('aria-pressed', String(this.#focus === cls));
      button.classList.toggle('mine', classOf(hero.weave) === cls);
      button.addEventListener('click', () => {
        this.#focus = this.#focus === cls ? null : cls;
        this.render(this.#desk);
      });
      return button;
    });
    const cost = unweaveCost(hero);
    const undo = deed(this.#sure ? `Yes, unweave for ${cost.dust} dust` : `Unweave everything (${cost.dust} dust)`, hero.weave.length > 0 && affords(hero, cost), () => {
      if (!this.#sure) {
        this.#sure = true;
        this.render(this.#desk);
        return;
      }
      this.#sure = false;
      unweave(hero);
      changed('craft');
    }, refuse, 'quiet');
    return el(
      'div', 'panel',
      el('p', 'points', el('b', '', String(points)), points === 1 ? ' point to spend' : ' points to spend'),
      el('div', 'classes', ...classes),
      el(
        'div', `about ${node.cls}`,
        el('p', 'kind', `${CLASSES[node.cls].name} · ${{ minor: 'Thread', notable: 'Knot', keystone: 'Keystone' }[node.kind]}`),
        el('h3', '', node.name),
        ...(node.text || node.perk ? [el('p', 'perk', node.text ?? PERKS[node.perk!])] : []),
        el('ul', 'lines', ...statLines(node.mods ?? {})),
        ...(has ? [] : [deed(price > 1 ? `Weave (${price} points)` : 'Weave', able, () => this.#take(), refuse, 'main')]),
        ...(why ? [el('p', 'why', why)] : []),
      ),
      ...(hero.weave.length > 0 ? [undo] : []),
    );
  }
}
