import type { Vec2 } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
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

/** Barras de vida dos inimigos, números de dano e avisos curtos junto das personagens. */
export class WorldLabels {
  readonly root = el('div', 'labels');
  readonly #projector: Projector;
  /** O jogador pode preferir não ver números. */
  showDamage = true;
  readonly #bars = new Map<Enemy, HTMLElement>();
  /** O dano à espera de quem está em Stasis. */
  readonly #tallies = new Map<Enemy, HTMLElement>();
  #labels: Label[] = [];
  /** Quem está a sentir agora o que ficou à espera: o número dele já se disse. */
  #landing: Enemy | null = null;

  constructor(projector: Projector) {
    this.#projector = projector;
  }

  attach(world: World): void {
    this.root.replaceChildren();
    this.#bars.clear();
    this.#tallies.clear();
    this.#labels = [];

    const { events, player } = world;
    events.on('heldLanded', ({ enemy, amount }) => {
      this.#landing = enemy;
      if (this.showDamage) this.#say(String(amount), 'damage landed', enemy.pos, enemy.config.height + 0.2, 1.2);
    });
    events.on('enemyHeld', ({ enemy }) => this.#tally(enemy, world.owed(enemy)));
    events.on('enemyHurt', ({ enemy, amount, critical }) => {
      this.#bars.get(enemy)?.style.setProperty('--share', Math.max(0, enemy.health / enemy.config.maxHealth).toFixed(3));
      const landed = this.#landing === enemy;
      this.#landing = null;
      if (!this.showDamage || landed) return;
      const jitter = (Math.random() - 0.5) * 0.7;
      this.#say(String(amount), critical ? 'damage critical' : 'damage', { x: enemy.pos.x + jitter, z: enemy.pos.z - jitter }, enemy.config.height, 0.65);
    });
    events.on('enemyAlerted', ({ enemy }) => this.#say('!', 'alert', enemy.pos, enemy.config.height + 0.5, 0.7));
    events.on('enemyStunned', ({ enemy }) => this.#say('Stunned', 'good', enemy.pos, enemy.config.height + 0.4, 1.1));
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

  /** Um número que cresce por cima de quem está parado. Fica dourado quando já chega para o vencer. */
  #tally(enemy: Enemy, owed: number): void {
    let node = this.#tallies.get(enemy);
    if (!node) {
      node = el('div', 'tally', el('span'));
      this.#tallies.set(enemy, node);
      this.root.append(node);
    }
    node.firstElementChild!.textContent = this.showDamage ? String(owed) : '◆';
    node.classList.toggle('enough', owed >= enemy.health);
    replay(node, 'struck');
    this.#bars.get(enemy)?.style.setProperty('--held', Math.min(1, owed / enemy.config.maxHealth).toFixed(3));
  }

  /** Um guardião tem a vida ao alto do ecrã; os outros por cima da cabeça. */
  #addBar(enemy: Enemy): void {
    const node = el('div', `enemy-bar ${enemy.config.model}`, el('i', 'lag'), el('i', 'held'), el('i', 'fill'));
    this.#bars.set(enemy, node);
    this.root.append(node);
  }

  update(world: World, dt: number): void {
    for (const enemy of world.enemies) if (!this.#bars.has(enemy) && !enemy.config.boss) this.#addBar(enemy);
    for (const [enemy, node] of this.#bars) {
      const visible = enemy.solid && enemy.state !== 'turning' && (enemy.engaged || enemy.health < enemy.config.maxHealth);
      node.classList.toggle('on', visible);
      node.classList.toggle('stunned', enemy.state === 'stunned');
      if (visible) this.#place(node, this.#projector.positionOf(enemy), enemy.config.height + 0.25);
    }
    for (const [enemy, node] of this.#tallies) {
      if (enemy.held > 0 && enemy.solid) this.#place(node, this.#projector.positionOf(enemy), enemy.config.height + 0.55);
      else {
        node.remove();
        this.#tallies.delete(enemy);
        this.#bars.get(enemy)?.style.setProperty('--held', '0');
      }
    }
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
