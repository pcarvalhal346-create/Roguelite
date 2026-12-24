import { thinkEnemy } from '../ai/enemy-brain.ts';
import { type Hazard, stepHazards } from '../combat/hazards.ts';
import { imminentBlows } from '../combat/imminence.ts';
import { type Field, stepFields } from '../combat/skills.ts';
import type { AttackConfig, ChestConfig, GameConfig, GatherConfig, MemoryConfig, EnemyConfig, SkillId, SpawnConfig, ZoneConfig } from '../config/index.ts';
import hero from '../data/hero.json' with { type: 'json' };
import { EventBus } from '../core/events.ts';
import { createRandom } from '../core/random.ts';
import { angleDelta, normalize, add, angleOf, copy, distance, fromAngle, length, scale, sub, type Vec2, vec } from '../core/math.ts';
import { Enemy } from '../entities/enemy.ts';
import { Player, type PlayerIntent } from '../entities/player.ts';
import { arrowFrom, Projectile } from '../entities/projectile.ts';
import { threatAt } from '../hero/hero.ts';
import { Terrain } from './collision.ts';
import { FlowField, NavGrid } from './navigation.ts';

export interface GameEvents {
  playerCast: { dir: Vec2 };
  /** A lâmina passou. `struck`: em quantos acertou. */
  playerCut: { dir: Vec2; struck: number };
  playerDodged: { from: Vec2; dir: Vec2 };
  playerHurt: { amount: number };
  /** Um golpe acertou em Lucius durante a esquiva. */
  playerEvaded: void;
  playerDied: void;
  manaDenied: void;
  /** Esquivou no último instante: o mundo abranda. */
  perfectDodge: { from: Vec2 };
  /** Lucius saiu do tempo e vai a caminho do eco. */
  rewindStarted: { from: Vec2; to: Vec2 };
  /** Chegou. `struck`: quantos inimigos apanhou o rebentamento. */
  playerRewound: { at: Vec2; healed: number; struck: number };
  /** `at`: onde pousou, ou o centro da área. */
  skillUsed: { id: SkillId; from: Vec2; at: Vec2 };
  collapseBurst: { at: Vec2 };
  memoryFound: { memory: MemoryConfig };
  /** `hostile`: a flecha era de um inimigo. */
  projectileEnded: { pos: Vec2; dir: Vec2; reason: 'enemy' | 'player' | 'obstacle' | 'range'; hostile: boolean };
  enemyAlerted: { enemy: Enemy };
  enemyWindup: { enemy: Enemy; attack: AttackConfig };
  enemyStrike: { enemy: Enemy; attack: AttackConfig };
  enemyStunned: { enemy: Enemy };
  enemyHurt: { enemy: Enemy; amount: number; dir: Vec2; critical: boolean };
  enemyDied: { enemy: Enemy };
  /** Caiu do ar onde estava o círculo. */
  enemyLanded: { enemy: Enemy };
  hazardPlaced: { hazard: Hazard };
  hazardStruck: { hazard: Hazard };
  /** O guardião chegou a meia vida: o combate para e muda. */
  bossTurned: { enemy: Enemy };
  /** Parou ao pé de um veio e está a tirar material. */
  gatherStarted: { node: GatherNode };
  gathered: { node: GatherNode };
  chestOpened: { chest: ChestConfig };
  /** Último inimigo derrotado: a saída abre. */
  zoneCleared: void;
  zoneCompleted: void;
}

/** Um veio por recolher. `progress` vai de 0 a 1. */
export interface GatherNode {
  config: GatherConfig;
  progress: number;
}

export type WorldPhase = 'playing' | 'lost' | 'won';

export interface RunStats {
  time: number;
  shots: number;
  hits: number;
  damageTaken: number;
  /** Golpes inimigos que chegaram ao fim sem acertar. */
  evaded: number;
}

/** A que distância Lucius toca numa memória, em metros. */
const MEMORY_REACH = 2.1;

/** Recolher: a que distância, quanto demora, e a que velocidade ainda conta como parado. */
const GATHER_REACH = 1.9;
const GATHER_TIME = 0.9;
const GATHER_PACE = 1.2;
const CHEST_REACH = 2;
/** O que as regras especiais valem. */
const PERK = { overflow: 1.3, shatterpoint: 1.35, shelter: 0.6, holdTheLine: 0.75, afterglow: 0.06, undertow: 1.4, splinters: 0.4 };

/** Estado completo de uma tentativa. Não sabe o que é um ecrã. */
export class World {
  readonly events = new EventBus<GameEvents>();
  readonly zone: ZoneConfig;
  readonly terrain: Terrain;
  /** Caminhos até Lucius, partilhados por todos os inimigos. */
  readonly paths: FlowField;
  readonly player: Player;
  /** Memórias ainda por encontrar. */
  readonly memories: MemoryConfig[];
  readonly nodes: GatherNode[];
  readonly chests: ChestConfig[];
  readonly boss: Enemy | null;
  enemyTotal: number;
  readonly stats: RunStats = { time: 0, shots: 0, hits: 0, damageTaken: 0, evaded: 0 };
  enemies: Enemy[];
  projectiles: Projectile[] = [];
  hazards: Hazard[] = [];
  fields: Field[] = [];
  phase: WorldPhase = 'playing';
  /** Quantos inimigos estão a preparar ou a executar um golpe. */
  attackers = 0;
  /** Tempo real que falta de mundo abrandado. */
  slowLeft = 0;

  /** Sorte do combate: só os golpes críticos. */
  readonly #random: () => number;
  #nextProjectileId = 1;
  readonly #config: GameConfig;

  /** `recalled`: quantas memórias da zona já foram encontradas. Recomeça-se na última. */
  constructor(config: GameConfig, recalled = 0) {
    this.#config = config;
    this.zone = config.zone;
    this.terrain = new Terrain(
      config.zone.ground,
      config.zone.obstacles.map((o) => ({ a: o.a, b: o.b ?? o.a, radius: o.radius })),
    );
    const found = config.zone.memories.slice(0, recalled);
    const last = found.at(-1);
    this.memories = config.zone.memories.slice(recalled);
    const grid = new NavGrid(this.terrain);
    this.paths = new FlowField(grid);
    this.#random = createRandom(config.zone.seed + 7);
    this.nodes = (config.zone.gather ?? []).map((node) => ({ config: node, progress: 0 }));
    this.chests = (config.zone.chests ?? []).filter((chest) => !last || chest.after > last.after);
    this.player = new Player(
      config,
      [...config.zone.skills, ...found.map((m) => m.skill)],
      last?.at ?? config.zone.playerStart,
      new FlowField(grid),
    );
    this.enemies = config.zone.enemies
      .filter((spawn) => !last || spawn.group > last.after)
      .map((spawn, i) => new Enemy(i, enemyFor(config, spawn), spawn));
    this.enemyTotal = this.enemies.length;
    this.boss = this.enemies.find((e) => e.config.boss) ?? null;
  }

  get enemiesLeft(): number {
    return this.enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
  }

  /** A saída está aberta? */
  get cleared(): boolean {
    return this.enemiesLeft === 0 && this.memories.length === 0;
  }

  /** Para onde seguir agora: a próxima memória, se o caminho estiver livre, ou a saída. */
  get goal(): Vec2 | null {
    if (this.phase !== 'playing') return null;
    const memory = this.memories[0];
    if (!memory) return this.cleared ? this.zone.exit : null;
    return this.enemies.some((e) => e.alive && e.group <= memory.after) ? null : memory.at;
  }

  /** Velocidade a que corre tudo o que não é de Lucius. */
  get timeScale(): number {
    if (this.player.rewinding) return this.player.config.rewind.worldPace;
    return this.slowLeft > 0 ? this.player.config.dodge.perfect.slowScale : 1;
  }

  get inCombat(): boolean {
    return this.enemies.some((e) => e.engaged);
  }

  /** Quanto tempo passa para os inimigos enquanto passam `dt` segundos para Lucius. */
  enemyTime(dt: number): number {
    if (this.player.rewinding) return dt * this.player.config.rewind.worldPace;
    const slowed = Math.min(dt, this.slowLeft);
    return dt - slowed * (1 - this.player.config.dodge.perfect.slowScale);
  }

  /** Que parte do tempo passa neste ponto para quem não é Lucius. */
  paceAt(pos: Vec2): number {
    return this.fields.some((f) => f.kind === 'stasis' && distance(f.at, pos) < f.radius) ? 0 : 1;
  }

  step(dt: number, intent: PlayerIntent): void {
    if (this.phase === 'playing') this.stats.time += dt;
    this.player.step(dt, intent, this);
    stepFields(this, dt);
    const enemyDt = this.enemyTime(dt);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.#stepEnemies(enemyDt);
    for (const enemy of this.enemies) copy(enemy.velocity, scale(sub(enemy.pos, enemy.prevPos), 1 / dt));
    this.#stepProjectiles(dt, enemyDt);
    stepHazards(this, enemyDt);
    this.#findMemory();
    this.#gather(dt);
    this.#openChests();
    this.#checkExit();
  }

  /** Lucius acabou de esquivar. Se fugiu a um golpe mesmo a chegar, o mundo abranda. */
  judgeDodge(): void {
    if (this.slowLeft > 0) return;
    const { window, slowDuration, manaRefund } = this.player.config.dodge.perfect;
    const blows = imminentBlows(this, window).filter((blow) => !blow.outplayed);
    if (blows.length === 0) return;
    for (const blow of blows) blow.outplayed = true;
    this.slowLeft = slowDuration;
    this.player.gainMana(manaRefund);
    if (this.player.has('afterglow')) this.player.heal(this.player.config.maxHealth * PERK.afterglow);
    if (this.player.has('flicker')) this.player.skillCooldowns.shift = 0;
    this.events.emit('perfectDodge', { from: copy(vec(), this.player.pos) });
  }

  /** O golpe da arma: apanha todos os que estiverem dentro do arco. */
  cut(dir: Vec2): void {
    const { player } = this;
    const { cut, projectile } = player.bolt;
    const facing = angleOf(dir);
    let struck = 0;
    for (const enemy of [...this.enemies]) {
      if (!enemy.solid) continue;
      const to = sub(enemy.pos, player.pos);
      const gap = length(to) - enemy.config.radius;
      if (gap > cut.reach) continue;
      // Encostado, acerta sempre: o corpo tapa o arco todo.
      if (gap > 0.15 && Math.abs(angleDelta(facing, angleOf(to))) > (cut.angle * Math.PI) / 360) continue;
      this.hurtEnemy(enemy, projectile.damage * cut.share, normalize(to, dir), cut.knockback);
      struck++;
    }
    this.events.emit('playerCut', { dir, struck });
  }

  /** `share`: que parte do dano leva, para os disparos do holograma. */
  spawnBolt(origin: Vec2, dir: Vec2, share = 1): void {
    const { player } = this;
    const { count, spread } = player.bolt;
    const force = share * (player.has('overflow') && player.mana >= player.config.maxMana - 0.5 ? PERK.overflow : 1);
    for (let i = 0; i < count; i++) {
      const turn = count > 1 ? (((i / (count - 1) - 0.5) * spread) * Math.PI) / 180 : 0;
      this.#shard(origin, turn ? fromAngle(angleOf(dir) + turn) : dir, force);
    }
    if (share === 1) this.stats.shots++;
  }

  #shard(origin: Vec2, dir: Vec2, force: number): Projectile {
    const { projectile, manaOnHit, pierce } = this.player.bolt;
    const shard = new Projectile(this.#nextProjectileId++, force === 1 ? projectile : { ...projectile, damage: projectile.damage * force }, manaOnHit, origin, dir);
    shard.pierce = pierce;
    this.projectiles.push(shard);
    return shard;
  }

  /** O disparo em curso deste inimigo passa a flecha. */
  spawnArrow(enemy: Enemy): void {
    this.projectiles.push(arrowFrom(enemy, this.#nextProjectileId++));
  }

  /** Devolve se o golpe fez dano. */
  hurtPlayer(amount: number): boolean {
    const { player } = this;
    if (!player.alive) return false;
    const { armor } = player.traits;
    const softened = (amount * 100) / (100 + armor) * (player.shelterLeft > 0 ? PERK.shelter : 1) * (player.has('holdTheLine') && this.fields.some((f) => f.kind === 'stasis') ? PERK.holdTheLine : 1);
    // A armadura nunca chega a zero, e as contas fazem-se em números inteiros, como se veem.
    amount = Math.max(1, Math.round(softened));
    if (!player.hurt(amount, this)) {
      if (player.evading) this.events.emit('playerEvaded', undefined);
      return false;
    }
    this.stats.damageTaken += amount;
    this.events.emit('playerHurt', { amount });
    if (!player.alive) {
      this.phase = 'lost';
      this.events.emit('playerDied', undefined);
    }
    return true;
  }

  /** Devolve se o golpe foi crítico. */
  hurtEnemy(enemy: Enemy, amount: number, dir: Vec2, knockback: number): boolean {
    if (!enemy.solid || enemy.state === 'turning') return false;
    const { boss, maxHealth } = enemy.config;
    const { traits } = this.player;
    const critical = traits.crit > 0 && this.#random() < traits.crit;
    amount = Math.round(amount * (critical ? traits.critPower : 1) * (this.player.has('shatterpoint') && this.paceAt(enemy.pos) === 0 ? PERK.shatterpoint : 1));
    enemy.health -= amount;
    const turns = boss !== undefined && enemy.phase === 1 && enemy.health <= maxHealth * boss.turnsAt;
    // Por muito forte que seja o golpe, a segunda fase nunca se salta.
    if (turns) enemy.health = Math.max(enemy.health, maxHealth * boss.turnsAt);
    if (!boss) copy(enemy.push, add(enemy.push, scale(dir, knockback)));
    this.alertGroup(enemy.group);
    this.events.emit('enemyHurt', { enemy, amount, dir, critical });
    if (turns) this.#turn(enemy);
    if (enemy.health > 0) return critical;
    this.#kill(enemy);
    // Quem o guardião trouxe de volta só existe enquanto ele existir.
    if (boss) for (const other of this.enemies) if (other.alive) this.#kill(other);
    if (this.enemiesLeft > 0) return critical;
    // Com o último guarda vão-se as flechas dele: ninguém morre depois de ganhar.
    this.shatterArrows();
    if (this.cleared) this.events.emit('zoneCleared', undefined);
    return critical;
  }

  #kill(enemy: Enemy): void {
    enemy.health = Math.min(enemy.health, 0);
    enemy.enter('dead');
    this.player.heal(this.player.config.maxHealth * this.player.traits.leech);
    if (this.player.has('bloodclock')) this.player.hasten(1);
    this.events.emit('enemyDied', { enemy });
  }

  /** Desfaz as flechas em voo. */
  shatterArrows(where: (arrow: Projectile) => boolean = () => true): void {
    for (const p of this.projectiles) {
      if (!p.hostile || !p.alive || !where(p)) continue;
      p.alive = false;
      this.events.emit('projectileEnded', { pos: copy(vec(), p.pos), dir: p.dir, reason: 'range', hostile: true });
    }
  }

  /** O guardião volta o relógio atrás: os caídos regressam, e Lucius recorda-se. */
  #turn(enemy: Enemy): void {
    const { turnTime } = enemy.config.boss!;
    enemy.phase = 2;
    enemy.enter('turning');
    enemy.turnLeft = turnTime;
    enemy.cooldowns.clear();
    for (const hazard of this.hazards) hazard.done = true;
    this.shatterArrows();
    const { turn } = this.zone;
    if (turn) this.player.skills.add(turn.skill);
    for (const { type, at } of turn?.summons ?? []) {
      const guard = new Enemy(this.enemyTotal++, enemyFor(this.#config, { type }), { type, at, group: enemy.group, patrol: [] });
      // Levantam-se enquanto os ponteiros correm.
      guard.enter('turning');
      guard.turnLeft = turnTime;
      this.enemies.push(guard);
    }
    this.events.emit('bossTurned', { enemy });
  }

  stunEnemy(enemy: Enemy, duration: number): void {
    if (enemy.attack) enemy.cooldowns.set(enemy.attack.config.id, enemy.attack.config.cooldown);
    enemy.enter('stunned');
    enemy.stunLeft = duration;
    this.events.emit('enemyStunned', { enemy });
  }

  /** Quem vê Lucius avisa o resto do grupo. */
  alertGroup(group: number): void {
    for (const enemy of this.enemies) {
      if (enemy.group !== group || (enemy.state !== 'idle' && enemy.state !== 'patrol')) continue;
      enemy.enter('chase');
      this.events.emit('enemyAlerted', { enemy });
    }
  }

  #stepEnemies(dt: number): void {
    this.paths.setGoal(this.player.pos);
    for (const enemy of this.enemies) {
      this.attackers = this.enemies.filter((e) => e.attack && e.attack.phase !== 'recover').length;
      copy(enemy.prevPos, enemy.pos);
      const stopped = enemy.alive && this.paceAt(enemy.pos) === 0;
      enemy.pace = stopped ? (enemy.config.boss?.pace ?? 0) : 1;
      // Parado no tempo: os empurrões acumulam-se e só se sentem quando ele volta a andar.
      if (enemy.pace === 0) continue;
      thinkEnemy(enemy, this, dt * enemy.pace);
      if (length(enemy.push) > 0) {
        this.terrain.move(enemy.pos, enemy.push, enemy.config.radius);
        copy(enemy.push, vec());
      }
    }
    this.#separateBodies();
    this.enemies = this.enemies.filter((e) => e.alive || e.stateTime < e.config.dyingTime);
  }

  /** Ninguém ocupa o mesmo lugar. Durante a esquiva, Lucius atravessa os inimigos. */
  #separateBodies(): void {
    const { player } = this;
    const living = this.enemies.filter((e) => e.solid);
    living.forEach((enemy, i) => {
      for (const other of living.slice(i + 1)) {
        pushApart(enemy.pos, enemy.config.radius, other.pos, other.config.radius, yields(enemy, other));
      }
      if (player.alive && !player.dodging && !player.rewinding && enemy.attack?.phase !== 'strike') {
        pushApart(player.pos, player.config.radius, enemy.pos, enemy.config.radius, enemy.config.boss ? 1 : 0.5);
      }
    });
    for (const enemy of living) this.terrain.resolve(enemy.pos, enemy.config.radius);
    // A voltar atrás, o caminho pode passar por cima de um vão que ele atravessou com o Time Shift.
    if (!player.rewinding) this.terrain.resolve(player.pos, player.config.radius);
  }

  #stepProjectiles(dt: number, enemyDt: number): void {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      const pace = p.hostile ? this.paceAt(p.pos) : 1;
      // Suspensa em Stasis, uma flecha não anda nem magoa.
      if (pace === 0) continue;
      p.advance(p.hostile ? enemyDt : dt);
      const target = p.hostile ? undefined : this.#firstEnemyTouching(p);
      if (this.#strikesPlayer(p)) {
        this.#endProjectile(p, 'player');
      } else if (target) {
        this.stats.hits++;
        this.player.gainMana(p.manaOnHit);
        if (p.pierce-- > 0) p.passed.add(target);
        else this.#endProjectile(p, 'enemy');
        const critical = this.hurtEnemy(target, p.config.damage, p.dir, p.config.knockback);
        if (critical && p.splits && this.player.has('splinter')) this.#splinter(p, target);
      } else if (p.blockedBy(this.terrain)) {
        this.#endProjectile(p, 'obstacle');
      } else if (p.remaining <= 0) {
        this.#endProjectile(p, 'range');
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);
  }

  /** Dois estilhaços seguem para os lados de quem levou o golpe. */
  #splinter(p: Projectile, struck: Enemy): void {
    for (const side of [-0.6, 0.6]) {
      const shard = this.#shard(copy(vec(), p.pos), fromAngle(angleOf(p.dir) + side), PERK.splinters);
      shard.passed.add(struck);
      shard.splits = false;
    }
  }

  /** Uma flecha evitada passa por Lucius e segue caminho; já não lhe pode acertar. */
  #strikesPlayer(p: Projectile): boolean {
    const { blow } = p;
    const { player } = this;
    if (!blow || blow.touched || !player.alive || !p.touches(player.pos, player.config.radius)) return false;
    blow.touched = true;
    blow.landed = this.hurtPlayer(p.config.damage);
    return blow.landed;
  }

  #firstEnemyTouching(p: Projectile): Enemy | undefined {
    let best: Enemy | undefined;
    let bestDistance = Infinity;
    for (const enemy of this.enemies) {
      if (!enemy.solid || p.passed.has(enemy)) continue;
      const d = distance(p.pos, enemy.pos);
      if (p.touches(enemy.pos, enemy.config.radius) && d < bestDistance) [best, bestDistance] = [enemy, d];
    }
    return best;
  }

  #endProjectile(p: Projectile, reason: GameEvents['projectileEnded']['reason']): void {
    p.alive = false;
    if (p.blow && !p.blow.landed) this.stats.evaded++;
    this.events.emit('projectileEnded', { pos: copy(vec(), p.pos), dir: p.dir, reason, hostile: p.hostile });
  }

  /** Uma memória só se apanha com calma, depois do combate. */
  #findMemory(): void {
    const memory = this.memories[0];
    if (!memory || this.phase !== 'playing' || this.player.rewinding || this.inCombat || distance(this.player.pos, memory.at) > MEMORY_REACH) return;
    this.memories.shift();
    this.player.skills.add(memory.skill);
    this.events.emit('memoryFound', { memory });
    if (this.cleared) this.events.emit('zoneCleared', undefined);
  }

  /** Recolhe-se parado e fora de combate. Quem se afasta recomeça. */
  #gather(dt: number): void {
    const { player } = this;
    const node = this.nodes.find(({ config, progress }) => progress < 1 && distance(config.at, player.pos) < GATHER_REACH);
    for (const other of this.nodes) if (other !== node && other.progress < 1) other.progress = 0;
    if (!node || !player.alive || this.inCombat || length(player.velocity) > GATHER_PACE) return;
    if (node.progress === 0) this.events.emit('gatherStarted', { node });
    node.progress = Math.min(1, node.progress + dt / GATHER_TIME);
    if (node.progress === 1) this.events.emit('gathered', { node });
  }

  /** Já ninguém guarda esta arca. */
  unguarded(chest: ChestConfig): boolean {
    return !this.enemies.some((e) => e.alive && e.group === chest.after);
  }

  #openChests(): void {
    if (this.chests.length === 0 || this.inCombat || !this.player.alive) return;
    const at = this.chests.findIndex((chest) => distance(chest.at, this.player.pos) < CHEST_REACH && this.unguarded(chest));
    if (at >= 0) this.events.emit('chestOpened', { chest: this.chests.splice(at, 1)[0]! });
  }

  #checkExit(): void {
    if (this.phase !== 'playing' || !this.cleared || this.player.rewinding) return;
    if (distance(this.player.pos, this.zone.exit) > this.zone.exit.radius) return;
    this.phase = 'won';
    this.events.emit('zoneCompleted', undefined);
  }
}

/** O inimigo desta zona: o nível multiplica-lhe a vida e o dano, e os de elite são maiores. */
function enemyFor({ enemies, zone }: GameConfig, { type, elite }: Pick<SpawnConfig, 'type' | 'elite'>): EnemyConfig {
  const base = enemies[type]!;
  const threat = threatAt(zone.level ?? 1);
  if (!elite && threat.health === 1) return base;
  const by = elite ? hero.elite : { health: 1, damage: 1, scale: 1 };
  return {
    ...base,
    name: elite ? `Elder ${base.name.split(' ').at(-1)}` : base.name,
    elite: elite ?? false,
    maxHealth: Math.round(base.maxHealth * threat.health * by.health),
    radius: base.radius * by.scale,
    height: base.height * by.scale,
    attacks: base.attacks.map((attack) => ({ ...attack, damage: Math.round(attack.damage * threat.damage * by.damage) })),
  };
}

/** Um guardião não sai do sítio por ninguém. */
const yields = (a: Enemy, b: Enemy): number => (a.config.boss ? 0 : b.config.boss ? 1 : 0.5);

/** Afasta dois círculos sobrepostos. `share` é a parte que cabe ao primeiro. */
function pushApart(a: Vec2, ra: number, b: Vec2, rb: number, share: number): void {
  const d = sub(a, b);
  const len = length(d);
  const overlap = ra + rb - len;
  if (overlap <= 0) return;
  const dir = len > 1e-6 ? scale(d, 1 / len) : vec(1, 0);
  a.x += dir.x * overlap * share;
  a.z += dir.z * overlap * share;
  b.x -= dir.x * overlap * (1 - share);
  b.z -= dir.z * overlap * (1 - share);
}
