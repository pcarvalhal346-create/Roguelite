import { add, angleDelta, angleOf, copy, distance, fromAngle, length, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import data from '../data/relics.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { Projectile } from '../entities/projectile.ts';
import type { BoonKind } from '../config/index.ts';
import type { World } from '../world/world.ts';

/** Verdete: o que ainda falta tirar, em quanto tempo, e quando é a próxima dentada. */
export interface Rust {
  owed: number;
  left: number;
  next: number;
}

/** Quem ficou onde Lucius estava, a disparar por ele. */
export interface StandIn {
  at: Vec2;
  facing: number;
  left: number;
  next: number;
  /** Que parte do dano levam os disparos dele, de quanto em quanto tempo, e até onde vê. */
  share: number;
  every: number;
  sight: number;
  /** Veio de uma habilidade, e não de um salto. */
  called?: boolean;
  /** Não dispara: chama os inimigos até esta distância, e no fim rebenta. */
  bait?: { within: number; radius: number; damage: number };
}

const BLESSINGS: readonly BoonKind[] = ['swift', 'keen', 'shell', 'well'];
const ORIGIN = 0.5;

/**
 * As regras que só vêm no equipamento: peças lendárias e conjuntos. O mundo diz o que aconteceu e isto responde.
 * Os números estão em `relics.json`, e os textos que os explicam em `PERKS` leem-nos de lá.
 */
export class Relics {
  standIns: StandIn[] = [];
  /** Segundos que faltam de coragem, e de golpe certo. */
  nerve = 0;
  certain = 0;
  /** Quantos golpes ainda saem com tinta. */
  ink = 0;
  /** Quanto falta para voltar a parar um golpe. */
  rest = 0;
  /** O que o golpe que está a sair leva a mais. */
  force = 1;
  readonly #world: World;

  constructor(world: World) {
    this.#world = world;
  }

  #has(perk: string): boolean {
    return this.#world.player.has(perk);
  }

  step(dt: number): void {
    this.nerve = Math.max(0, this.nerve - dt);
    this.certain = Math.max(0, this.certain - dt);
    if (this.rest > 0 && (this.rest -= dt) <= 0) this.#world.events.emit('guardReady', undefined);
    for (const twin of this.standIns) this.#shootFor(twin, dt);
    const over = this.standIns.filter(({ left }) => left <= 0);
    if (over.length === 0) return;
    this.standIns = this.standIns.filter(({ left }) => left > 0);
    for (const { bait, at } of over) if (bait) this.#burst(at, bait);
  }

  #burst(at: Vec2, { radius, damage }: NonNullable<StandIn['bait']>): void {
    const { enemies, events } = this.#world;
    events.emit('doubleBurst', { at, radius });
    for (const enemy of [...enemies]) if (enemy.solid && distance(enemy.pos, at) < radius + enemy.config.radius) this.#world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), 1);
  }

  #shootFor(twin: StandIn, dt: number): void {
    const { every, share, sight } = twin;
    twin.left -= dt;
    if (twin.bait || (twin.next -= dt) > 0) return;
    const { enemies, terrain } = this.#world;
    const near = enemies.filter((e) => e.solid && distance(e.pos, twin.at) < sight && terrain.isLineClear(twin.at, e.pos, 0.2)).sort((a, b) => distance(a.pos, twin.at) - distance(b.pos, twin.at))[0];
    if (!near) return;
    twin.next = every;
    const dir = normalize(sub(near.pos, twin.at));
    twin.facing = angleOf(dir);
    this.#world.spawnBolt(add(twin.at, scale(dir, ORIGIN)), dir, share);
  }

  /** Saltou daqui. */
  skipped(from: Vec2, facing: number): void {
    if (this.#has('certainty')) this.certain = data.certainty.seconds;
    if (!this.#has('standIn')) return;
    const { seconds, most, share, every, sight } = data.standIn;
    const left = this.standIns.filter(({ called }) => !called).slice(1 - most);
    this.standIns = [...this.standIns.filter(({ called }) => called), ...left, { at: copy(vec(), from), facing, left: seconds, next: 0.3, share, every, sight }];
    this.#world.events.emit('stoodIn', { at: from, seconds });
  }

  perfect(): void {
    if (this.#has('nerve')) this.nerve = data.nerve.seconds;
  }

  cast(): void {
    if (this.#has('marginalia')) this.ink = data.marginalia.attacks;
  }

  /** O golpe da arma vai sair, ou já saiu. */
  draw(): void {
    this.force = this.ink > 0 ? data.marginalia.force : 1;
    this.ink = Math.max(0, this.ink - 1);
  }

  sheathe(): void {
    this.force = 1;
  }

  /** A lâmina apanhou estes todos. */
  reaped(struck: ReadonlySet<Enemy>, finisher: boolean): void {
    const { player, enemies, events } = this.#world;
    if (struck.size > 0 && this.#has('sip')) player.heal(player.config.maxHealth * data.sip.heal * Math.min(data.sip.most, struck.size));
    if (!finisher || !this.#has('toll')) return;
    const { radius, share } = data.toll;
    const at = copy(vec(), player.pos);
    events.emit('tolled', { at, radius });
    for (const enemy of [...enemies]) {
      if (enemy.solid && !struck.has(enemy) && distance(enemy.pos, at) < radius + enemy.config.radius) this.#world.hurtEnemy(enemy, player.bolt.projectile.damage * share, normalize(sub(enemy.pos, at)), 0.8);
    }
  }

  /** O que multiplica o próximo golpe, seja ele qual for. */
  get might(): number {
    return this.nerve > 0 ? data.nerve.force : 1;
  }

  /** O primeiro golpe depois de um salto não falha. */
  sure(): boolean {
    if (this.certain <= 0) return false;
    this.certain = 0;
    return true;
  }

  /** Um golpe de Lucius acabou de acertar. */
  struck(enemy: Enemy, amount: number, critical: boolean, dir: Vec2): void {
    const { player } = this.#world;
    if (critical && this.#has('followThrough')) player.dodgeCooldown = Math.max(0, player.dodgeCooldown - data.followThrough.seconds);
    if (!enemy.alive || enemy.state === 'turning') return;
    if (this.#has('verdigris')) this.tarnish(enemy, amount * data.verdigris.share);
    if (critical && !enemy.config.boss && this.#has('guillotine') && enemy.health <= enemy.config.maxHealth * data.guillotine.below) this.#world.cutShort(enemy, dir);
  }

  tarnish(enemy: Enemy, amount: number): void {
    // Quem só pára se lhe fizerem companhia não pode estar a ser roído por dentro.
    if (enemy.config.boss?.vigil && this.#world.vigil !== null) return;
    const { seconds, every } = data.verdigris;
    enemy.rust = { owed: (enemy.rust?.owed ?? 0) + amount, left: seconds, next: enemy.rust?.next ?? every };
  }

  /** O verdete rói por baixo do vidro, e não deixa sarar. */
  gnaw(enemy: Enemy, dt: number): void {
    const { rust } = enemy;
    if (!rust || !enemy.solid || enemy.state === 'turning') return;
    const { every } = data.verdigris;
    rust.left -= dt;
    if ((rust.next -= dt) > 0 && rust.left > 0) return;
    const bite = rust.left <= 0 ? rust.owed : Math.min(rust.owed, (rust.owed * every) / (rust.left + every));
    rust.owed -= bite;
    rust.next = every;
    if (rust.left <= 0) enemy.rust = null;
    enemy.unhurt = 0;
    this.#world.seep(enemy, Math.max(1, Math.round(bite)));
  }

  /** Um golpe vem a caminho e ia acertar. Devolve se ficou por ali. */
  stops(): boolean {
    if (this.rest > 0 || !this.#has('tenthSecond')) return false;
    const { player, events } = this.#world;
    this.rest = data.tenthSecond.every;
    player.invulnerableLeft = data.tenthSecond.grace;
    events.emit('blowStopped', undefined);
    return true;
  }

  /** Parte do golpe paga-se em mana: a mesma fração, de um lado e do outro. */
  spare(amount: number): number {
    const { player } = this.#world;
    if (!this.#has('deepGlass') || player.mana < 1) return amount;
    const { maxHealth, maxMana } = player.config;
    const paid = Math.min(amount * data.deepGlass.share, (player.mana / maxMana) * maxHealth);
    player.gainMana((-paid / maxHealth) * maxMana);
    return amount - paid;
  }

  /** Acertaram-lhe. Quem está ao pé leva a resposta. */
  wounded(): void {
    if (!this.#has('answer')) return;
    const { player, enemies, events } = this.#world;
    const { radius, armor } = data.answer;
    const at = copy(vec(), player.pos);
    const damage = player.bolt.projectile.damage * (1 + player.traits.armor / armor);
    events.emit('answered', { at, radius });
    for (const enemy of [...enemies]) if (enemy.solid && distance(enemy.pos, at) < radius + enemy.config.radius) this.#world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), 1.4);
  }

  fell(enemy: Enemy): void {
    const { player, enemies, events, random } = this.#world;
    if (this.#has('patina')) {
      const { share, radius } = data.patina;
      const amount = Math.max(enemy.rust?.owed ?? 0, enemy.config.maxHealth * share);
      for (const other of enemies) if (other !== enemy && other.solid && distance(other.pos, enemy.pos) < radius + other.config.radius) this.tarnish(other, amount);
    }
    const { seconds } = data.hourglass;
    if (enemy.config.elite && this.#has('hourglass') && player.alive && (this.#world.boon?.left ?? 0) < seconds) {
      const kind = BLESSINGS[Math.floor(random() * BLESSINGS.length)]!;
      this.#world.boon = { kind, left: seconds };
      events.emit('boonTaken', { boon: { at: copy(vec(), enemy.pos), kind } });
    }
  }

  /** A dívida levou-o: o que sobra dela passa para o vizinho. */
  collected(enemy: Enemy, amount: number): void {
    if (!this.#has('compound')) return;
    const { share, radius } = data.compound;
    const next = this.#world.enemies.filter((other) => other !== enemy && other.solid && distance(other.pos, enemy.pos) < radius).sort((a, b) => distance(a.pos, enemy.pos) - distance(b.pos, enemy.pos))[0];
    if (!next) return;
    this.#world.lend(next);
    next.debt!.owed += amount * share;
    this.#world.events.emit('debtMoved', { from: copy(vec(), enemy.pos), to: next });
  }

  /** Os estilhaços viram-se para quem está à frente deles. */
  bend(shard: Projectile, dt: number): void {
    if (!this.#has('compass')) return;
    const { sight, cone, turn } = data.compass;
    const facing = angleOf(shard.dir);
    let least = Infinity;
    let toward = 0;
    for (const enemy of this.#world.enemies) {
      if (!enemy.solid || shard.passed.has(enemy)) continue;
      const to = sub(enemy.pos, shard.pos);
      const delta = angleDelta(facing, angleOf(to));
      const far = length(to);
      if (far > sight || far > least || Math.abs(delta) > (cone * Math.PI) / 180) continue;
      [least, toward] = [far, delta];
    }
    if (least < Infinity) copy(shard.dir, fromAngle(facing + Math.max(-turn * dt, Math.min(turn * dt, toward))));
  }
}
