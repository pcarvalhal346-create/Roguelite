import relics from '../data/relics.json' with { type: 'json' };
import { ColdHand, unbridled } from '../combat/cold-hand.ts';
import { releaseGrasp, releaseRewind, skip, useSkill } from '../combat/skills.ts';
import type { AbilitiesConfig, GameConfig, Loadout, PlayerConfig, ProjectileAbility, SkillId, Traits } from '../config/index.ts';
import { RECALLED } from '../hero/arts.ts';
import {
  add, angleOf, clamp, copy, damp, distance, dot, fromAngle, length, lerp, lerpAngle, lerpVec, normalize, scale, sub, type Vec2, vec,
} from '../core/math.ts';
import { Course, type FlowField } from '../world/navigation.ts';
import type { World } from '../world/world.ts';
import { Mount, type NoRide, RIDE_WEIGHT } from './mount.ts';

/** O que o jogador quer fazer neste passo. A simulação só conhece isto, nunca o rato. */
export interface PlayerIntent {
  /** Destino novo, ou `null` se não houve ordem de movimento. */
  moveTo: Vec2 | null;
  /** O destino está a ser arrastado (botão premido)? */
  steering: boolean;
  /** Direção de um manípulo, com intensidade 0 a 1. Tem prioridade sobre `moveTo`. */
  heading: Vec2 | null;
  attack: boolean;
  dodge: boolean;
  /** Para onde esquivar; sem isto, esquiva para a mira. */
  dodgeDir: Vec2 | null;
  rewind: boolean;
  /** Dar a mão fria, ou largá-la. */
  grasp: boolean;
  /** Abrir a arca que está à mão. */
  open: boolean;
  /** Chamar a montada, ou descer dela. */
  ride: boolean;
  /** Habilidade pedida neste passo, e onde. */
  skill: { id: SkillId; at: Vec2 } | null;
  aim: Vec2;
}

/** Onde Lucius estava, e como, num instante passado. */
export interface Echo {
  pos: Vec2;
  facing: number;
  health: number;
}

interface Moment extends Echo {
  at: number;
}

/** Viagem de volta em curso. */
interface Return {
  time: number;
  /** Por onde passou, do mais antigo para o mais recente. */
  path: Vec2[];
  echo: Echo;
}

const ARRIVE = 0.02;
/** Com menos passado do que isto, o Rewind mal se notava. */
const MIN_PAST = 0.5;
/** Destino tapado por um inimigo ou inalcançável: ao fim deste tempo sem avançar, Lucius para. */
const STUCK_TIME = 0.25;
/** Com o manípulo encostado a um obstáculo: a que distância se procura chão do outro lado, e quanto a mais se aceita andar. */
const BEYOND = [1.6, 2.4, 3.2, 4.2];
const EXTRA = 7.5;
/** Segundos que a volta pode demorar, e quanto o manípulo pode rodar sem a cancelar. */
const DETOUR = { time: 2, sway: 0.85 };
/** Duração do abrigo depois de um Rewind, e a força dos disparos do holograma. */
const SHELTER_TIME = 3;
const ECHO_SHARE = 0.5;
/** Ao dar a mão, nada lhe toca durante este tempo. */
const GRASP_SHELTER = 0.7;

export class Player {
  config: PlayerConfig;
  /** O que as habilidades valem agora: de mão dada, valem mais. */
  abilities: AbilitiesConfig;
  #own: AbilitiesConfig;
  traits: Traits;
  readonly cold: ColdHand;
  readonly mount = new Mount();
  readonly pos: Vec2;
  readonly prevPos: Vec2;
  readonly velocity = vec();
  facing = Math.PI;
  health: number;
  mana: number;
  moveTarget: Vec2 | null = null;

  /** Tempo que falta para o disparo preparado sair; `null` se não está a disparar. */
  windupLeft: number | null = null;
  attackCooldown = 0;
  slowLeft = 0;

  dodgeLeft = 0;
  dodgeCooldown = 0;
  invulnerableLeft = 0;
  sinceHurt = Infinity;
  /** Há quanto tempo não ataca, não esquiva nem usa magia. */
  sinceActed = Infinity;
  /** Quantos golpes seguidos já deu. */
  combo = 0;

  rewindCooldown = 0;
  /** Tempo que falta de abrigo, depois de um Rewind. */
  shelterLeft = 0;
  /** O instante a que o Rewind volta agora. `null` enquanto não há passado suficiente. */
  echo: Echo | null = null;

  /** O que está em cada lugar, e o que disso já sabe usar. */
  slots: Loadout;
  readonly skills = new Set<SkillId>();
  /** O que a história já lhe devolveu, mesmo que não o leve. */
  readonly recalled: Set<SkillId>;
  readonly skillCooldowns: Record<SkillId, number>;
  /** Tempo que falta de Quicken. */
  quickLeft = 0;
  /** À espera do próximo golpe, para o parar; ver `World.hurtPlayer`. */
  guard: { left: number; blows: number } | null = null;
  /** Feridas a fechar devagar: quanto por segundo, e durante quanto tempo. */
  stitches: { rate: number; left: number } | null = null;

  /** Há quanto tempo corre sem ninguém atrás dele. */
  #roaming = 0;
  #return: Return | null = null;
  /** O golpe que está a sair fecha a sequência? */
  #finishing = false;
  #comboLeft = 0;
  #skillWish: PlayerIntent['skill'] = null;
  #skillBuffer = 0;
  #dodgeDir = vec(0, 1);
  #dodgeBuffer = 0;
  /** Direção pedida com o toque que ainda está à espera. */
  #dodgeWish: Vec2 | null = null;
  #stuck = 0;
  /** A volta que se está a dar a um obstáculo, para continuar na direção do manípulo. */
  #detour: { dir: Vec2; to: Vec2; left: number } | null = null;
  #clock = 0;
  /** Os últimos segundos de Lucius, do mais antigo para o mais recente. */
  #past: Moment[] = [];
  /** O primeiro de dois saltos já foi. */
  #skipSpent = false;
  /** Quanto perdeu, e quando: é o que se pode ainda desfazer. */
  #wounds: { at: number; amount: number }[] = [];
  /** Disparos à espera de que o holograma os repita. */
  #shots: { at: number; dir: Vec2 }[] = [];
  readonly #path: FlowField;
  readonly #course = new Course();

  /** `recalled`: quais das três que a história devolve já lhe foram devolvidas. */
  constructor({ player: config, abilities, traits, loadout = RECALLED }: Pick<GameConfig, 'player' | 'abilities' | 'traits' | 'loadout'>, recalled: Iterable<SkillId>, start: Vec2, path: FlowField, grasped = false) {
    this.#path = path;
    this.config = config;
    this.abilities = this.#own = abilities;
    this.traits = traits;
    this.cold = new ColdHand(grasped);
    this.skillCooldowns = Object.fromEntries(Object.keys(abilities).map((id) => [id, 0])) as Record<SkillId, number>;
    this.recalled = new Set(recalled);
    this.slots = loadout;
    this.arm(loadout);
    this.pos = copy(vec(), start);
    this.prevPos = copy(vec(), start);
    this.health = config.maxHealth;
    this.mana = config.maxMana;
  }

  /** Põe estas habilidades nos três lugares. As que a história ainda não devolveu ficam à espera dela. */
  arm(loadout: Loadout): void {
    this.slots = loadout;
    this.skills.clear();
    for (const id of loadout) if (id && (!RECALLED.includes(id) || this.recalled.has(id))) this.skills.add(id);
  }

  /** A história devolveu-lhe uma habilidade. */
  recall(id: SkillId): void {
    this.recalled.add(id);
    this.arm(this.slots);
  }

  /** Subiu de nível ou mudou de equipamento: a vida e a mana mantêm a proporção. */
  retune({ player, abilities, traits }: Pick<GameConfig, 'player' | 'abilities' | 'traits'>): void {
    this.health *= player.maxHealth / this.config.maxHealth;
    this.mana *= player.maxMana / this.config.maxMana;
    this.config = player;
    this.#own = abilities;
    this.traits = traits;
    this.#gird();
  }

  #gird(): void {
    this.abilities = this.cold.held ? unbridled(this.#own, this.config.cold) : this.#own;
  }

  has(perk: string): boolean {
    return this.traits.perks.has(perk);
  }

  heal(amount: number): void {
    if (this.alive) this.health = Math.min(this.config.maxHealth, this.health + amount);
  }

  /** Larga o que estava a fazer e fica quieto: começou uma cena. `seated`: se vinha montado, montado fica. */
  halt(seated = false): void {
    copy(this.prevPos, this.pos);
    copy(this.velocity, vec());
    this.moveTarget = null;
    this.windupLeft = null;
    this.dodgeLeft = this.#dodgeBuffer = this.#skillBuffer = this.slowLeft = 0;
    this.mount.calling = null;
    if (!seated) this.mount.riding = false;
  }

  /** Aparece noutro sítio do mapa. O que ficou para trás já não serve para voltar. */
  leap(to: Vec2): void {
    copy(this.pos, to);
    this.halt();
    this.#past = [];
    this.echo = null;
  }

  /** Tira tempo a todas as recargas. */
  hasten(seconds: number): void {
    this.rewindCooldown = Math.max(0, this.rewindCooldown - seconds);
    this.#rest(seconds);
  }

  #rest(seconds: number): void {
    for (const id of Object.keys(this.skillCooldowns) as SkillId[]) this.skillCooldowns[id] = Math.max(0, this.skillCooldowns[id] - seconds);
  }

  /** Quantas vezes mais depressa ataca agora, e quanto mais forte bate. */
  get haste(): number {
    return this.quickLeft > 0 ? this.abilities.quicken.haste : 1;
  }

  get force(): number {
    return this.quickLeft > 0 ? this.abilities.quicken.force : 1;
  }

  /** Que parte da vida toda perdeu nos últimos `seconds`. Depois disto, essas feridas já não contam. */
  heedWounds(seconds: number): number {
    const lost = this.#wounds.filter(({ at }) => this.#clock - at <= seconds).reduce((sum, { amount }) => sum + amount, 0);
    this.#wounds = [];
    return lost / this.config.maxHealth;
  }

  get bolt(): ProjectileAbility {
    return this.abilities.temporalBolt;
  }

  /** Um golpe, agora, acertava-lhe? */
  get exposed(): boolean {
    return this.alive && !this.rewinding && this.invulnerableLeft <= 0;
  }

  get alive(): boolean {
    return this.health > 0;
  }

  get dodging(): boolean {
    return this.dodgeLeft > 0;
  }

  /** Está fora do tempo, a caminho do eco. */
  get rewinding(): boolean {
    return this.#return !== null;
  }

  /** Invulnerável por ter esquivado, e não por ter acabado de levar um golpe. */
  get evading(): boolean {
    return this.invulnerableLeft > 0 && this.sinceHurt > this.config.hitInvulnerability;
  }

  step(dt: number, intent: PlayerIntent, world: World): void {
    copy(this.prevPos, this.pos);
    if (!this.alive) {
      copy(this.velocity, vec());
      return;
    }
    this.#tick(dt, world);
    if (this.#return) {
      this.#travelBack(dt, this.#return, world);
      return;
    }
    if (intent.grasp) this.#grasp(world);
    if (this.cold.step(world, dt)) this.#letGo(world, false);
    if (this.cold.held) {
      if (intent.rewind) world.events.emit('neverBack', undefined);
    } else {
      // Em cima de Tock vai-se depressa de mais para o holograma: o passado recomeça ao descer.
      if (!this.mount.riding) this.#remember();
      if (intent.rewind && this.#rewind(world)) return;
    }
    this.#ride(dt, intent, world);
    this.#updateDodge(dt, intent, world);
    if (!this.dodging) {
      this.#updateSkill(dt, intent, world);
      this.#updateAttack(dt, intent, world);
      this.#updateMovement(dt, intent, world);
    }
  }

  /** Monta fora de combate. Quem luta, ou leva um golpe, luta a pé. */
  #ride(dt: number, intent: PlayerIntent, world: World): void {
    const { mount } = this;
    if (!mount.known) return;
    const acts = intent.attack || intent.dodge || intent.skill !== null || intent.grasp || intent.rewind || this.cold.held;
    if (mount.riding) {
      if (intent.ride || acts) this.unseat(world);
      return;
    }
    if (mount.calling !== null) {
      if (intent.ride || acts || world.inCombat) mount.calling = null;
      else if (mount.call(dt)) {
        this.#past = [];
        this.#shots = [];
        this.echo = null;
        world.events.emit('mounted', { at: copy(vec(), this.pos) });
      }
      return;
    }
    if (!intent.ride || acts) return;
    const no: NoRide | null = !mount.outdoors ? 'roof' : world.inCombat ? 'fight' : null;
    if (no) return void world.events.emit('mountDenied', { why: no });
    mount.calling = 0;
    world.events.emit('mountCalled', { at: copy(vec(), this.pos) });
  }

  /** Vira-se para o que está a fazer com as mãos. */
  lookAt(at: Vec2, dt: number): void {
    this.facing = lerpAngle(this.facing, angleOf(sub(at, this.pos)), damp(12, dt));
  }

  /** Desce de Tock, por querer ou à força. */
  unseat(world: World): void {
    this.mount.calling = null;
    if (!this.mount.riding) return;
    this.mount.riding = false;
    world.events.emit('dismounted', { at: copy(vec(), this.pos), facing: this.facing, speed: length(this.velocity) });
  }

  /** Devolve `false` se o golpe foi evitado. */
  hurt(amount: number, world: World): boolean {
    if (!this.alive || this.rewinding || this.invulnerableLeft > 0) return false;
    // A última oportunidade: o golpe que o matava manda-o para trás.
    if (amount >= this.health && !this.cold.held && this.has('lastSecond') && this.#rewind(world, true)) return true;
    this.health = Math.max(0, this.health - amount);
    this.#wounds = [...this.#wounds.slice(-30), { at: this.#clock, amount }];
    this.invulnerableLeft = this.config.hitInvulnerability;
    this.sinceHurt = 0;
    this.unseat(world);
    return true;
  }

  /** De 0 a 1, quanto a passada já se alargou por não haver ninguém por perto. */
  get stride(): number {
    const { after, ramp } = this.config.stride;
    return clamp((this.#roaming - after) / ramp, 0, 1);
  }

  gainMana(amount: number): void {
    this.mana = clamp(this.mana + amount, 0, this.config.maxMana);
  }

  #tick(dt: number, world: World): void {
    this.#clock += dt;
    this.shelterLeft = Math.max(0, this.shelterLeft - dt);
    this.#repeatShots(world);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    // Com a vida a acabar, há quem se lembre de tudo mais depressa.
    const rest = this.has('lateHour') && this.health < this.config.maxHealth * relics.lateHour.below ? dt * relics.lateHour.haste : dt;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - rest);
    // Conta no tempo dos inimigos: com o mundo abrandado, o golpe esquivado também chega mais tarde.
    this.invulnerableLeft = Math.max(0, this.invulnerableLeft - world.enemyTime(dt));
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.rewindCooldown = Math.max(0, this.rewindCooldown - rest);
    this.#rest(rest);
    this.quickLeft = Math.max(0, this.quickLeft - dt);
    if (this.guard && (this.guard.left -= dt) <= 0) this.guard = null;
    if (this.stitches) {
      this.heal(this.stitches.rate * Math.min(dt, this.stitches.left));
      if ((this.stitches.left -= dt) <= 0) this.stitches = null;
    }
    this.sinceHurt += dt;
    this.sinceActed += dt;
    this.#comboLeft -= dt;
    if (this.#comboLeft <= 0) this.combo = 0;
    this.gainMana(this.config.manaRegen * world.rules.mana * dt);

    // Numa corrida contra o relógio o passo é o de sempre: o tempo foi contado para ele.
    const calm = !world.inCombat;
    if (!calm || world.rushLeft !== null || this.sinceHurt < 1 || this.mount.riding) this.#roaming = 0;
    else this.#roaming = length(this.velocity) > 1 ? this.#roaming + dt : Math.max(0, Math.min(this.#roaming, this.config.stride.after + this.config.stride.ramp) - dt * 6);

    const { delay, healthPerSecond } = this.config.recovery;
    if (calm && !world.rules.bleak && !this.cold.held && this.sinceHurt > delay) {
      this.health = Math.min(this.config.maxHealth, this.health + healthPerSecond * dt);
    }
  }

  /** O holograma faz o que Lucius fez há três segundos, e isso inclui disparar. */
  #repeatShots(world: World): void {
    while (this.#shots.length > 0 && this.#clock - this.#shots[0]!.at >= this.config.rewind.seconds) {
      const { dir } = this.#shots.shift()!;
      if (this.echo) world.spawnBolt(add(this.echo.pos, scale(dir, 0.5)), dir, ECHO_SHARE);
    }
  }

  #remember(): void {
    this.#past.push({ at: this.#clock, pos: copy(vec(), this.pos), facing: this.facing, health: this.health });
    while (this.#clock - this.#past[0]!.at > this.config.rewind.seconds + 1e-6) this.#past.shift();
    const oldest = this.#past[0]!;
    this.echo = this.#clock - oldest.at >= MIN_PAST ? oldest : null;
  }

  /** Dá a mão ao que nunca largou, ou larga-a antes do fim. */
  #grasp(world: World): void {
    const { cold, config } = this;
    if (cold.held) {
      if (cold.ripe(config.cold)) this.#letGo(world, true);
      return;
    }
    if (!cold.known) return;
    if (cold.charge < 1) {
      world.events.emit('handDenied', undefined);
      return;
    }
    cold.take(this.pos, this.facing, config.cold);
    this.#gird();
    // De mão dada não há para onde voltar: o que ficou para trás perde-se.
    this.#past = [];
    this.#shots = [];
    this.echo = null;
    this.windupLeft = null;
    this.attackCooldown = 0;
    this.sinceActed = 0;
    this.#rest(Infinity);
    this.invulnerableLeft = Math.max(this.invulnerableLeft, GRASP_SHELTER);
    world.events.emit('handTaken', { at: copy(vec(), this.pos), struck: releaseGrasp(world) });
  }

  /** `chosen`: largou por vontade própria. Quem larga pode voltar atrás; quem se agarra até ao fim espera. */
  #letGo(world: World, chosen: boolean): void {
    this.cold.letGo();
    this.#gird();
    this.rewindCooldown = chosen ? 0 : this.config.rewind.cooldown;
    for (const id of this.skills) this.skillCooldowns[id] = Math.min(this.skillCooldowns[id], this.#own[id].cooldown);
    world.events.emit('handLet', { at: copy(vec(), this.pos), chosen });
  }

  /** Sai do tempo e começa a voltar ao eco. Devolve se partiu mesmo. */
  #rewind(world: World, free = false): boolean {
    const cfg = this.config.rewind;
    if (this.rewindCooldown > 0 || !this.echo) return false;
    if (free) this.gainMana(cfg.manaCost);
    if (this.mana < cfg.manaCost) {
      world.events.emit('manaDenied', undefined);
      return false;
    }
    this.mana -= cfg.manaCost;
    this.sinceActed = 0;
    this.rewindCooldown = cfg.cooldown;
    this.dodgeLeft = this.#dodgeBuffer = this.slowLeft = this.#skillBuffer = 0;
    this.windupLeft = null;
    this.moveTarget = null;
    copy(this.velocity, vec());
    this.#return = { time: 0, path: this.#past.map(({ pos }) => pos), echo: this.echo };
    // A história recomeça aqui, senão dava para saltar entre dois pontos.
    this.#past = [];
    this.#shots = [];
    this.echo = null;
    world.stats.rewinds++;
    world.events.emit('rewindStarted', { from: copy(vec(), this.pos), to: copy(vec(), this.#return.echo.pos) });
    return true;
  }

  /** Percorre ao contrário o caminho dos últimos segundos, cada vez mais depressa, e rebenta à chegada. */
  #travelBack(dt: number, back: Return, world: World): void {
    const cfg = this.config.rewind;
    const { path, echo } = back;
    back.time += dt;
    const left = 1 - Math.min(1, back.time / cfg.travel) ** 1.5;
    if (left > 1e-6) {
      const at = left * (path.length - 1);
      const i = Math.floor(at);
      copy(this.pos, lerpVec(path[i]!, path[Math.min(i + 1, path.length - 1)]!, at - i));
      return;
    }
    this.#return = null;
    // Voltar atrás nunca tira vida.
    const healed = Math.max(0, echo.health - this.health);
    this.health += healed;
    this.facing = echo.facing;
    copy(this.pos, echo.pos);
    world.terrain.resolve(this.pos, this.config.radius);
    copy(this.prevPos, this.pos);
    this.invulnerableLeft = Math.max(this.invulnerableLeft, cfg.invulnerability);
    if (this.has('shelter')) this.shelterLeft = SHELTER_TIME;
    world.events.emit('playerRewound', { at: copy(vec(), this.pos), healed, struck: releaseRewind(world) });
  }

  #updateDodge(dt: number, intent: PlayerIntent, world: World): void {
    const cfg = this.config.dodge;
    this.#dodgeBuffer = intent.dodge ? cfg.inputBuffer : Math.max(0, this.#dodgeBuffer - dt);
    if (intent.dodge || intent.dodgeDir) this.#dodgeWish = intent.dodgeDir;

    if (this.#dodgeBuffer > 0 && !this.dodging && this.dodgeCooldown <= 0) {
      this.#dodgeBuffer = 0;
      if (this.mana < cfg.manaCost) {
        world.events.emit('manaDenied', undefined);
      } else {
        this.mana -= cfg.manaCost;
        this.sinceActed = 0;
        this.dodgeLeft = cfg.duration;
        // Com dois saltos, o primeiro sai de graça para a recarga; o segundo gasta-a.
        this.#skipSpent = this.has('doubleSkip') && !this.#skipSpent;
        this.dodgeCooldown = this.#skipSpent ? cfg.duration : cfg.cooldown;
        this.invulnerableLeft = Math.max(this.invulnerableLeft, cfg.invulnerability);
        this.windupLeft = null;
        this.slowLeft = 0;
        this.moveTarget = null;
        this.#dodgeDir = normalize(this.#dodgeWish ?? sub(intent.aim, this.pos), fromAngle(this.facing));
        this.facing = angleOf(this.#dodgeDir);
        // Conta-se o golpe a que fugiu antes de lá deixar de estar.
        world.judgeDodge();
        const from = copy(vec(), this.pos);
        skip(world, this.#dodgeDir);
        // Sai do outro lado já em corrida, sem travagem brusca.
        copy(this.velocity, scale(this.#dodgeDir, this.config.moveSpeed));
        world.events.emit('playerDodged', { from, to: copy(vec(), this.pos), dir: this.#dodgeDir });
        world.relics.skipped(from, this.facing);
      }
    }

    this.dodgeLeft = Math.max(0, this.dodgeLeft - dt);
  }

  #updateSkill(dt: number, intent: PlayerIntent, world: World): void {
    this.#skillBuffer = Math.max(0, this.#skillBuffer - dt);
    if (intent.skill && this.skills.has(intent.skill.id)) {
      this.#skillWish = { id: intent.skill.id, at: copy(vec(), intent.skill.at) };
      this.#skillBuffer = this.config.dodge.inputBuffer;
    }
    const wish = this.#skillWish;
    if (!wish || this.#skillBuffer <= 0) return;
    if (wish.id === 'debt' && this.abilities.debt.call && world.callDebts()) {
      this.#skillWish = null;
      return;
    }
    if (this.skillCooldowns[wish.id] > 0) return;
    this.#skillWish = null;
    const { manaCost, cooldown } = this.abilities[wish.id];
    if (this.mana < manaCost) {
      world.events.emit('manaDenied', undefined);
      return;
    }
    this.mana -= manaCost;
    this.sinceActed = 0;
    this.skillCooldowns[wish.id] = cooldown;
    // Numa hora em que só se pode fazer uma coisa de cada vez, as outras esperam.
    if (world.rules.single) for (const id of this.skills) if (id !== wish.id) this.skillCooldowns[id] = Math.max(this.skillCooldowns[id], world.rules.single);
    this.windupLeft = null;
    const from = copy(vec(), this.pos);
    const dir = normalize(sub(wish.at, from), fromAngle(this.facing));
    this.facing = angleOf(dir);
    this.slowLeft = this.bolt.slow.duration;
    const at = useSkill(world, wish.id, wish.at, dir);
    world.relics.cast();
    world.events.emit('skillUsed', { id: wish.id, from, at, dir });
  }

  #updateAttack(dt: number, intent: PlayerIntent, world: World): void {
    if (this.windupLeft === null && intent.attack && this.attackCooldown <= 0) {
      this.windupLeft = this.bolt.windup / this.haste;
      this.attackCooldown = this.bolt.cooldown / this.haste;
      this.slowLeft = this.bolt.slow.duration;
      const { hits, window } = this.bolt.finish;
      const step = this.combo;
      this.#finishing = ++this.combo >= hits;
      this.#comboLeft = this.bolt.cooldown + window;
      if (this.#finishing) this.combo = 0;
      const dir = normalize(sub(intent.aim, this.pos), fromAngle(this.facing));
      world.events.emit('playerCast', { dir, step, finisher: this.#finishing });
      if (this.cold.held) this.cold.strike(world, dir, this.#finishing);
    }
    if (this.windupLeft === null) return;

    const dir = normalize(sub(intent.aim, this.pos), fromAngle(this.facing));
    this.facing = angleOf(dir);
    this.sinceActed = 0;
    this.windupLeft -= dt;
    if (this.windupLeft <= 0) {
      this.windupLeft = null;
      world.relics.draw();
      world.cut(dir, this.#finishing);
      world.spawnBolt(add(this.pos, scale(dir, 0.5)), dir, 1, this.#finishing);
      world.relics.sheathe();
      if (this.has('echoShots') && !this.cold.held) this.#shots.push({ at: this.#clock, dir });
    }
  }

  /** Para onde se vai com o manípulo nesta direção: a direito, ou à volta do que o travou. */
  #steer(dir: Vec2, dt: number): Vec2 {
    const { radius } = this.config;
    if (this.#detour) {
      this.#detour.left -= dt;
      if (this.#detour.left <= 0 || dot(dir, this.#detour.dir) < DETOUR.sway || distance(this.pos, this.#detour.to) < radius) this.#detour = null;
    }
    return this.#detour ? this.#path.directionFrom(this.pos, radius) : dir;
  }

  /** Encravado: se houver chão logo do outro lado, e a volta for curta, dá-a. Contra uma parede ou a borda fica onde está. */
  #goRound(dir: Vec2, world: World): void {
    for (const reach of BEYOND) {
      const to = add(this.pos, scale(dir, reach));
      if (!world.terrain.isFree(to, this.config.radius)) continue;
      this.#path.setGoal(to);
      if (this.#path.lengthFrom(this.pos) > reach + EXTRA) continue;
      this.#detour = { dir, to, left: DETOUR.time };
      return;
    }
  }

  #updateMovement(dt: number, intent: PlayerIntent, world: World): void {
    const stick = intent.heading;
    if (stick) this.moveTarget = null;
    else if (intent.moveTo) {
      // Um clique noutro sítio é uma ordem nova: obedece-se no mesmo instante.
      if (!this.moveTarget || distance(this.moveTarget, intent.moveTo) > 0.8) this.#course.forget();
      this.moveTarget = copy(vec(), intent.moveTo);
      // Um clique no vazio ou num pilar vale como o ponto livre mais próximo.
      world.terrain.resolve(this.moveTarget, this.config.radius);
      this.#path.setGoal(this.moveTarget);
    }

    // A direção muda no próprio instante; só o módulo da velocidade é suavizado.
    const { mount } = this;
    const topSpeed = this.config.moveSpeed * mount.pace * world.swiftness * (this.slowLeft > 0 ? this.bolt.slow.multiplier : 1);
    if (!stick) this.#detour = null;
    const effort = stick ? Math.min(1, length(stick)) : this.moveTarget ? 1 : 0;
    const pace = lerp(length(this.velocity), topSpeed * effort, damp(this.config.acceleration * (mount.riding ? RIDE_WEIGHT : 1), dt));
    if (this.moveTarget) {
      const gap = distance(this.pos, this.moveTarget);
      const { radius } = this.config;
      const { terrain, stats } = world;
      const heading = terrain.isPathFree(this.pos, this.moveTarget, radius) ? normalize(sub(this.moveTarget, this.pos))
        : this.#course.keep(this.#path.directionFrom(this.pos, radius), stats.time, (dir) => terrain.isPathFree(this.pos, add(this.pos, scale(dir, 0.4)), radius));
      copy(this.velocity, scale(heading, Math.min(pace, gap / dt)));
      if (gap < ARRIVE) this.moveTarget = null;
    } else {
      // Largar o manípulo trava na direção em que ia.
      copy(this.velocity, scale(stick && effort > 0.01 ? this.#steer(normalize(stick), dt) : normalize(this.velocity), pace));
    }
    if (length(this.velocity) < 0.05) return;

    const progress = world.terrain.move(this.pos, scale(this.velocity, dt), this.config.radius);
    this.#stuck = progress < 0.2 ? this.#stuck + dt : 0;
    if (this.#stuck > STUCK_TIME && (stick || !intent.steering)) {
      this.#detour = null;
      if (stick) this.#goRound(normalize(stick), world);
      this.moveTarget = null;
      this.#stuck = 0;
    }
    if (this.slowLeft <= 0 && effort > 0.01) this.facing = angleOf(this.velocity);
  }
}
