import { GIFTS, wardShare } from '../combat/gifts.ts';
import { distance, type Vec2 } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import { type Item, nameOf, RARITIES } from '../hero/items.ts';
import type { Drop, World } from '../world/world.ts';
import { el, replay } from './dom.ts';

/** O que a interface precisa da renderização para colar texto ao mundo. */
export interface Projector {
  worldToScreen(pos: Vec2, height: number): { x: number; y: number };
  positionOf(enemy: Enemy): Vec2;
}

interface Label {
  node: HTMLElement;
  pos: Vec2;
  height: number;
  left: number;
}

const MAX_LABELS = 24;
/** De que distância se lê o nome do que caiu; o que é raro lê-se de longe. */
const READ = 9;
const SHINES = 2;
/** Um nome só aparece depois de a peça pousar. */
const LANDED = 0.5;
/** O tamanho desses nomes, em píxeis: meia letra e uma linha. */
const LETTER = 4.4;
const LINE = 29;

/** Barras de vida dos inimigos, números de dano e avisos curtos junto das personagens. */
export class WorldLabels {
  readonly root = el('div', 'labels');
  readonly #projector: Projector;
  /** O jogador pode preferir não ver números. */
  showDamage = true;
  /** O que esta peça vale ao lado da que ele traz vestida: melhor, pior, ou nem para a mala vai. */
  verdict: (item: Item) => 'better' | 'worse' | 'scrap' = () => 'worse';
  readonly #bars = new Map<Enemy, HTMLElement>();
  /** O relógio de quem vive de tempo emprestado, com o que já deve. */
  readonly #debts = new Map<Enemy, HTMLElement>();
  readonly #drops = new Map<Drop, HTMLElement>();
  #labels: Label[] = [];
  /** Quem está a pagar agora: o número dele já se disse. */
  #landing: Enemy | null = null;

  constructor(projector: Projector) {
    this.#projector = projector;
  }

  attach(world: World): void {
    this.root.replaceChildren();
    this.#bars.clear();
    this.#debts.clear();
    this.#drops.clear();
    this.#labels = [];

    const { events, player } = world;
    events.on('debtDue', ({ enemy, amount, taken }) => {
      this.#landing = enemy;
      if (taken) this.#say('Time’s Up', 'taken', enemy.pos, enemy.config.height + 0.3, 1.3);
      else if (this.showDamage) this.#say(String(amount), 'damage due', enemy.pos, enemy.config.height + 0.2, 1.2);
    });
    events.on('debtGrew', ({ enemy }) => {
      const clock = this.#debts.get(enemy);
      if (clock) replay(clock, 'struck');
    });
    events.on('enemyHurt', ({ enemy, amount, critical }) => {
      const landed = this.#landing === enemy;
      this.#landing = null;
      if (!this.showDamage || landed) return;
      const jitter = (Math.random() - 0.5) * 0.7;
      this.#say(String(amount), critical ? 'damage critical' : 'damage', { x: enemy.pos.x + jitter, z: enemy.pos.z - jitter }, enemy.config.height, 0.65);
    });
    events.on('enemySeeped', ({ enemy, amount }) => this.showDamage && this.#say(String(amount), 'damage rust', { x: enemy.pos.x + 0.4, z: enemy.pos.z + 0.4 }, enemy.config.height * 0.6, 0.55));
    events.on('enemyCutShort', ({ enemy }) => this.#say('Cut Short', 'taken', enemy.pos, enemy.config.height + 0.4, 1.1));
    events.on('blowStopped', () => this.#say('Not This One', 'perfect', player.pos, 2.3, 1));
    events.on('wardStruck', ({ enemy, amount, broke }) => {
      if (this.showDamage) this.#say(String(amount), 'damage glass', { x: enemy.pos.x, z: enemy.pos.z }, enemy.config.height, 0.6);
      if (broke) this.#say('Shattered', 'good', enemy.pos, enemy.config.height + 0.7, 1.2);
    });
    events.on('manaDrunk', ({ amount }) => amount > 0 && this.#say(`−${amount}`, 'mana', player.pos, 2.4, 0.9));
    events.on('enemyAlerted', ({ enemy }) => this.#say('!', 'alert', enemy.pos, enemy.config.height + 0.5, 0.7));
    events.on('enemyStunned', ({ enemy }) => {
      // Um grupo inteiro atordoado diz-se uma vez.
      if (this.#labels.some(({ node, pos, left }) => node.textContent === 'Stunned' && left > 0.6 && distance(pos, enemy.pos) < 7)) return;
      this.#say('Stunned', 'good', enemy.pos, enemy.config.height + 0.7, 1.1);
    });
    events.on('playerHurt', ({ amount }) => this.#say(`-${amount}`, 'hurt', player.pos, 2, 0.8));
    events.on('perfectDodge', () => this.#say('Perfect Skip', 'perfect', player.pos, 2.3, 1.1));
    events.on('playerEvaded', () => world.slowLeft > 0 || this.#say('Evaded', 'good', player.pos, 2.1, 0.8));
    events.on('ambushed', ({ ambush }) => ambush.bell || this.#say('Ambush!', 'alert', player.pos, 2.6, 1.4));
    events.on('bellRung', ({ ambush }) => this.#say('The bell remembers', 'perfect', ambush.at, 3.4, 2));
    events.on('enemyRewound', ({ enemy }) => this.#say('Rewind', 'alert', enemy.pos, enemy.config.height + 0.6, 1.2));
    events.on('counted', ({ seconds }) => {
      const at = world.boss?.pos ?? world.last?.config.at;
      if (at && seconds > 0) this.#say(['One', 'Two', 'Three', 'Four'][seconds - 1] ?? '', 'count', at, (world.boss?.config.height ?? 2) + 0.7, 1.1);
    });
    events.on('handDenied', () => this.#say('Not Yet', 'mana', player.pos, 2.1, 0.8));
    events.on('handFed', ({ enemy, amount }) => this.#say(`+${amount}`, 'hurt', enemy.pos, enemy.config.height + 0.2, 0.9));
    events.on('manaDenied', () => this.#say('No Mana', 'mana', player.pos, 2.1, 0.8));
  }

  /** Um mostrador por cima de quem deve: o ponteiro diz quanto falta, e o número quanto vai cair. Fica dourado quando já o leva. */
  #showDebts(world: World): void {
    for (const enemy of world.enemies) {
      const { debt } = enemy;
      if (!debt || !enemy.solid) continue;
      let node = this.#debts.get(enemy);
      if (!node) {
        node = el('div', 'debt-clock', el('i'), el('b'));
        this.#debts.set(enemy, node);
        this.root.append(node);
      }
      const { amount, taken } = world.reckon(enemy);
      const text = this.showDamage && amount > 0 ? String(Math.round(debt.owed)) : '';
      const number = node.lastElementChild!;
      if (number.textContent !== text) number.textContent = text;
      node.classList.toggle('enough', taken);
      node.classList.toggle('stopped', enemy.pace === 0);
      node.style.setProperty('--left', (debt.left / debt.term).toFixed(3));
      this.#bars.get(enemy)?.style.setProperty('--held', Math.min(1, amount / enemy.config.maxHealth).toFixed(3));
      this.#place(node, this.#projector.positionOf(enemy), enemy.config.height + 0.45);
    }
    for (const [enemy, node] of this.#debts) {
      if (enemy.debt && enemy.solid) continue;
      node.remove();
      this.#debts.delete(enemy);
      this.#bars.get(enemy)?.style.setProperty('--held', '0');
    }
  }

  /** O nome de cada peça caída, na cor do que ela vale. */
  #showDrops({ drops, player }: World): void {
    const taken: { x: number; y: number; half: number }[] = [];
    for (const drop of drops) {
      if (this.#drops.has(drop)) continue;
      const node = el('div', `drop-name ${RARITIES[drop.item.rarity]!.id}`, el('span', '', nameOf(drop.item)));
      node.classList.add(this.verdict(drop.item));
      this.#drops.set(drop, node);
      this.root.append(node);
    }
    for (const [drop, node] of this.#drops) {
      if (!drops.includes(drop)) {
        node.remove();
        this.#drops.delete(drop);
        continue;
      }
      const near = drop.age > LANDED && (drop.item.rarity >= SHINES || distance(drop.at, player.pos) < READ);
      node.classList.toggle('on', near);
      if (!near) continue;
      const { x, y } = this.#projector.worldToScreen(drop.at, 0.95);
      // Várias peças caem juntas: os nomes empilham-se em vez de se taparem.
      const spot = { x, y, half: nameOf(drop.item).length * LETTER + 12 };
      for (let clash; (clash = taken.find((other) => Math.abs(other.y - spot.y) < LINE && Math.abs(other.x - spot.x) < other.half + spot.half)); ) spot.y = clash.y - LINE;
      taken.push(spot);
      node.style.transform = `translate(${x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
    }
  }

  /** Um guardião tem a vida ao alto do ecrã; os outros por cima da cabeça. */
  #addBar(enemy: Enemy): void {
    const { model, name, elite } = enemy.config;
    const node = el('div', `enemy-bar ${model}`, el('i', 'lag'), el('i', 'held'), el('i', 'fill'), el('i', 'glass'));
    // Quem se destaca diz quem é, e o que sabe fazer.
    if (elite) node.append(el('div', 'who', el('b', '', name), ...(enemy.gifts.size ? [el('span', '', [...enemy.gifts].map((gift) => GIFTS[gift].name).join(' · '))] : [])));
    this.#bars.set(enemy, node);
    this.root.append(node);
  }

  update(world: World, dt: number): void {
    for (const enemy of world.enemies) if (!this.#bars.has(enemy) && !enemy.config.boss) this.#addBar(enemy);
    for (const [enemy, node] of this.#bars) {
      const visible = enemy.solid && enemy.state !== 'turning' && (enemy.engaged || enemy.health < enemy.config.maxHealth);
      node.classList.toggle('on', visible);
      node.classList.toggle('stunned', enemy.state === 'stunned');
      if (visible) {
        node.style.setProperty('--share', Math.max(0, enemy.health / enemy.config.maxHealth).toFixed(3));
        if (enemy.gifts.has('warded')) node.style.setProperty('--glass', wardShare(enemy).toFixed(3));
      }
      if (visible) this.#place(node, this.#projector.positionOf(enemy), enemy.config.height + 0.25);
    }
    this.#showDebts(world);
    this.#showDrops(world);
    for (const label of this.#labels) {
      label.left -= dt;
      if (label.left <= 0) label.node.remove();
      else this.#place(label.node, label.pos, label.height);
    }
    this.#labels = this.#labels.filter((l) => l.left > 0);
    this.root.hidden = world.phase === 'won';
  }

  #say(text: string, kind: string, at: Vec2, height: number, life: number): void {
    if (this.#labels.length >= MAX_LABELS) this.#labels.shift()!.node.remove();
    const node = el('div', `label ${kind}`, el('span', '', text));
    node.style.setProperty('--life', `${life}s`);
    this.root.append(node);
    const label = { node, pos: { x: at.x, z: at.z }, height, left: life };
    this.#labels.push(label);
    this.#place(node, label.pos, height);
  }

  #place(node: HTMLElement, pos: Vec2, height: number): void {
    const { x, y } = this.#projector.worldToScreen(pos, height);
    node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
}
