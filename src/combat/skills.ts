import relics from '../data/relics.json' with { type: 'json' };
import type { SkillId } from '../config/index.ts';
import type { Enemy } from '../entities/enemy.ts';
import { add, angleOf, copy, distance, fromAngle, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Projectile } from '../entities/projectile.ts';
import { closestOnSegment } from '../world/collision.ts';
import type { World } from '../world/world.ts';

/** Área de efeito posta por Lucius. O tempo dela é o dele, não o dos inimigos. */
export interface Field {
  kind: SkillId;
  at: Vec2;
  radius: number;
  time: number;
  duration: number;
  /** O vidro parte-se no fim, com este dano: só de mão dada. */
  breaks?: number;
  /** Anda com Lucius: o centro é onde ele estiver. */
  follows?: boolean;
  /** É a segunda vez, e vale esta parte da primeira. */
  again?: number;
  /** Uma linha: para onde vai, e até onde. */
  line?: { dir: Vec2; reach: number };
  /** Puxa quem apanha para o centro, a esta velocidade, e não faz mais nada. */
  pull?: number;
  /** Quanto falta para a próxima dentada. */
  next?: number;
}

/** De quanto em quanto se procura chão onde pousar. */
const SEARCH_STEP = 0.25;
/** Quanto dura a Stasis que o Time Collapse pode deixar. */
const UNDERTOW_TIME = 1.4;
/** Quem está a ser puxado para aqui perto do centro. */
const CORE = 0.4;
/** Quanto dura um puxão, e a que distância de Lucius para. */
const TUG = 0.4;
const ARM = 1.5;
/** Quanto tempo a segunda linha espera pela primeira. */
const ECHOED = 1.1;
/** Até onde o outono chega a crescer. */
const RIPE = 6;

/** Faz o que a habilidade faz. Mana e recarga já foram pagas. `dir`: para onde Lucius apontou. Devolve onde aconteceu. */
export function useSkill(world: World, id: SkillId, wish: Vec2, dir: Vec2): Vec2 {
  const { player } = world;
  const { range } = player.abilities[id];
  const at = add(player.pos, scale(normalize(sub(wish, player.pos)), Math.min(range, distance(wish, player.pos))));
  const self = copy(vec(), player.pos);
  return CASTS[id](world, id === 'lance' ? self : at, dir) ?? at;
}

type Cast = (world: World, at: Vec2, dir: Vec2) => Vec2 | void;
const place = (world: World, field: Omit<Field, 'time'>): void => void world.fields.push({ ...field, time: 0 });
const inside = (world: World, at: Vec2, radius: number) => world.enemies.filter((e) => e.solid && distance(e.pos, at) < radius + e.config.radius);

const CASTS: Record<SkillId, Cast> = {
  debt(world, at) {
    for (const enemy of inside(world, at, world.player.abilities.debt.radius)) world.lend(enemy);
  },

  stasis(world, at) {
    const { player } = world;
    const { radius, duration, breaks } = player.abilities.stasis;
    const follows = player.has('entourage');
    if (follows) copy(at, player.pos);
    place(world, { kind: 'stasis', at, radius, duration, ...(breaks ? { breaks } : {}), ...(follows ? { follows } : {}) });
  },

  collapse(world, at) {
    const { radius, windup } = world.player.abilities.collapse;
    place(world, { kind: 'collapse', at, radius, duration: windup });
  },

  hands(world, _at, dir) {
    const { count, spread, orbit, speed, size, radius, damage, knockback } = world.player.abilities.hands;
    const config = { speed, range: radius, radius: size, damage, knockback };
    const gaps = spread >= 360 ? count : count - 1;
    for (let i = 0; i < count; i++) {
      const angle = angleOf(dir) + (((orbit || spread >= 360 ? i / count : i / gaps - 0.5) * (orbit ? 360 : spread)) * Math.PI) / 180;
      const way = fromAngle(angle);
      world.throwHand(config, way, orbit ? { angle, radius, speed: speed * 0.55, left: orbit } : null);
    }
  },

  lance(world, from, dir) {
    const { count, spread, range: reach, radius, windup } = world.player.abilities.lance;
    for (let i = 0; i < count; i++) {
      const turn = count > 1 ? ((i / (count - 1) - 0.5) * spread * Math.PI) / 180 : 0;
      place(world, { kind: 'lance', at: copy(vec(), from), radius, duration: windup, line: { dir: fromAngle(angleOf(dir) + turn), reach } });
    }
  },

  quicken({ player }) {
    const { duration, toll } = player.abilities.quicken;
    player.quickLeft = duration;
    // Nunca o deixa cair por isso.
    if (toll > 0) player.health = Math.max(1, player.health - player.health * toll);
  },

  room(world, at) {
    const { radius, duration, follows } = world.player.abilities.room;
    place(world, { kind: 'room', at, radius, duration, follows });
  },

  parry(world, at) {
    const { window, blows, pull, radius } = world.player.abilities.parry;
    world.player.guard = { left: window, blows };
    if (pull > 0) place(world, { kind: 'parry', at, radius, duration: TUG, pull, follows: true });
  },

  mend(world, at) {
    const { player } = world;
    const { window, least, most, share, over, damage, radius } = player.abilities.mend;
    const wound = Math.min(most, Math.max(least, player.heedWounds(window)));
    const healed = wound * share * player.config.maxHealth;
    if (over > 0) player.stitches = { rate: healed / over, left: over };
    else player.heal(healed);
    if (damage > 0) for (const enemy of inside(world, at, radius)) world.hurtEnemy(enemy, damage * (0.35 + (0.65 * wound) / most), normalize(sub(enemy.pos, at)), 0.8);
    world.events.emit('mended', { at: copy(vec(), at), radius: damage > 0 ? radius : 0, over });
  },

  double(world, at) {
    const { player } = world;
    const { count, duration, every, share, sight, bait, radius, damage } = player.abilities.double;
    for (let i = 0; i < count; i++) {
      const spot = count > 1 ? add(at, scale(fromAngle((i / count) * Math.PI * 2), 1.8)) : at;
      world.terrain.resolve(spot, player.config.radius);
      // Dentro de uma parede ou por cima do vazio não há onde estar: fica ao pé dele.
      if (!world.terrain.isFree(spot, player.config.radius * 0.8)) copy(spot, player.pos);
      world.relics.standIns.push({
        at: copy(vec(), spot), facing: angleOf(normalize(sub(spot, player.pos), fromAngle(player.facing))), left: duration, next: 0.25 + (i * every) / count, share, every, sight, called: true,
        ...(bait > 0 ? { bait: { within: bait, radius, damage } } : {}),
      });
      world.events.emit('stoodIn', { at: copy(vec(), spot), seconds: duration, ...(bait > 0 ? { bait } : {}) });
    }
  },

  tangle(world, at) {
    const { radius, most, duration, pull } = world.player.abilities.tangle;
    const held = inside(world, at, radius).sort((a, b) => distance(a.pos, at) - distance(b.pos, at)).slice(0, most);
    for (const enemy of held) world.alertGroup(enemy.group);
    world.knot = held.length > 1 ? { held: new Set(held), left: duration } : null;
    if (pull > 0) place(world, { kind: 'tangle', at, radius, duration: TUG, pull });
  },

  autumn(world, at) {
    const { radius, duration, every } = world.player.abilities.autumn;
    place(world, { kind: 'autumn', at, radius, duration, next: every * 0.5 });
  },
};

/** Onde o Time Skip pousa: à distância certa, ou do outro lado do que lá estiver, ou onde houver chão. */
export function skipLanding({ terrain, player }: World, dir: Vec2): Vec2 {
  const { distance: usual, leap } = player.config.dodge;
  const at = (d: number) => add(player.pos, scale(dir, d));
  const free = (d: number) => terrain.isFree(at(d), player.config.radius);
  for (let d = usual; d <= leap + 1e-6; d += SEARCH_STEP) if (free(d)) return at(d);
  for (let d = usual - SEARCH_STEP; d > 0; d -= SEARCH_STEP) if (free(d)) return at(d);
  return copy(vec(), player.pos);
}

/** Salta o segundo que ia gastar a lá chegar: deixa de estar aqui e passa a estar ali. */
export function skip(world: World, dir: Vec2): void {
  const { player, terrain } = world;
  copy(player.pos, skipLanding(world, dir));
  terrain.resolve(player.pos, player.config.radius);
  // Sem isto, o desenho arrastava-o de um lado ao outro.
  copy(player.prevPos, player.pos);
}

/** Os segundos desfeitos pelo Rewind libertam-se à volta de Lucius. Devolve quantos inimigos apanharam. */
export function releaseRewind(world: World): number {
  const { player } = world;
  const { radius, damage, knockback, stun } = player.config.rewind;
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, player.pos) < radius + e.config.radius);
  world.shatterArrows((p) => distance(p.pos, player.pos) < radius);
  for (const enemy of caught) {
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, player.pos)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  return caught.length;
}

/** Ao dar a mão, o frio sai de Lucius para todos os lados. Devolve quantos apanhou. */
export function releaseGrasp(world: World): number {
  const { player } = world;
  const { radius, damage, knockback, stun } = player.config.cold.burst;
  const caught = world.enemies.filter((e) => e.solid && distance(e.pos, player.pos) < radius + e.config.radius);
  world.shatterArrows((p) => distance(p.pos, player.pos) < radius);
  // Vale tantos golpes simples como os que o dano diz, para crescer com a arma.
  const share = damage / 12;
  for (const enemy of caught) {
    world.hurtEnemy(enemy, player.bolt.projectile.damage * share, normalize(sub(enemy.pos, player.pos)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  return caught.length;
}

export function stepFields(world: World, dt: number): void {
  for (const field of world.fields) {
    field.time += dt;
    // É o mesmo ponto que o desenho segue.
    if (field.follows) copy(field.at, world.player.pos);
    if (field.pull) drag(world, inside(world, field.at, field.radius), field.at, field.pull * dt, field.follows ? ARM : CORE);
    else if (field.kind === 'collapse') collapse(world, field, dt);
    else if (field.kind === 'lance') lance(world, field);
    else if (field.kind === 'room') quiet(world, field, dt);
    else if (field.kind === 'autumn') wither(world, field, dt);
    else if (field.breaks && field.time >= field.duration) shatter(world, field, field.breaks);
    else if (field.kind === 'stasis' && field.time >= field.duration) world.events.emit('stasisEnded', { at: field.at });
  }
  world.fields = world.fields.filter((f) => f.time < f.duration);
}

/** Puxa toda a gente para um ponto, menos os guardiões. */
function drag(world: World, caught: readonly Enemy[], at: Vec2, step: number, core: number): void {
  for (const enemy of caught) {
    const gap = distance(enemy.pos, at) - core;
    if (enemy.config.boss || gap <= 0) continue;
    world.terrain.move(enemy.pos, scale(normalize(sub(at, enemy.pos)), Math.min(gap, step)), enemy.girth);
  }
}

/** A linha acende-se de uma ponta à outra, e apanha todos os que lá estiverem. */
function lance(world: World, { at, radius, time, duration, line, again = 1 }: Field): void {
  if (time < duration) return;
  const { damage, knockback, repeat } = world.player.abilities.lance;
  const { dir, reach } = line!;
  const end = add(at, scale(dir, reach));
  world.events.emit('lanceFired', { from: at, dir, reach, width: radius, again: again < 1 });
  for (const enemy of [...world.enemies]) {
    if (enemy.solid && distance(closestOnSegment(enemy.pos, at, end), enemy.pos) < radius + enemy.config.radius) world.hurtEnemy(enemy, damage * again, dir, knockback);
  }
  if (repeat > 0 && again === 1) place(world, { kind: 'lance', at, radius, duration: ECHOED, line: line!, again: repeat });
}

/** Dentro do quarto: as flechas ficam à porta, e quem lá está recupera. */
function quiet(world: World, { at, radius }: Field, dt: number): void {
  const { player } = world;
  const { mirror, mend } = player.abilities.room;
  const near = (p: Projectile) => distance(p.pos, at) < radius;
  if (mirror > 0) for (const arrow of world.projectiles) if (arrow.hostile && arrow.alive && near(arrow)) world.turnBack(arrow, mirror);
  world.shatterArrows(near);
  if (mend > 0 && distance(player.pos, at) < radius) player.heal(player.config.maxHealth * mend * dt);
}

/** O chão envelhece quem está em cima dele. */
function wither(world: World, field: Field, dt: number): void {
  const { every, damage, drift } = world.player.abilities.autumn;
  const { at } = field;
  if (drift > 0) {
    const near = world.enemies.filter((e) => e.solid && e.engaged).sort((a, b) => distance(a.pos, at) - distance(b.pos, at))[0];
    const gap = near ? distance(near.pos, at) : 0;
    if (gap > 0.2) copy(at, add(at, scale(normalize(sub(near!.pos, at)), Math.min(gap, drift * dt))));
  }
  if ((field.next! -= dt) > 0) return;
  field.next! += every;
  world.events.emit('autumnTick', { at: copy(vec(), at), radius: field.radius });
  for (const enemy of inside(world, at, field.radius)) world.hurtEnemy(enemy, damage, vec(), 0);
}

/** Alguém caiu em cima dele: o outono alastra, e dura mais. */
export function harvest(world: World, fallen: Vec2): void {
  const { grow } = world.player.abilities.autumn;
  if (grow <= 0) return;
  for (const field of world.fields) {
    if (field.kind !== 'autumn' || distance(field.at, fallen) > field.radius + 0.6) continue;
    field.radius = Math.min(RIPE, field.radius + grow);
    field.duration += 1.2;
  }
}

/** O instante parado estala, com quem lá está dentro. */
function shatter(world: World, { at, radius }: Field, damage: number): void {
  for (const enemy of world.enemies.filter((e) => e.solid && distance(e.pos, at) < radius + e.config.radius)) {
    world.hurtEnemy(enemy, damage, normalize(sub(enemy.pos, at)), 0.8);
  }
  world.events.emit('stasisBroke', { at, radius });
}

function collapse(world: World, { at, radius, time, duration, again = 1 }: Field, dt: number): void {
  const { pull, damage, knockback, stun } = world.player.abilities.collapse;
  const caught = inside(world, at, radius);
  if (time < duration) return drag(world, caught, at, pull * dt, CORE);
  world.shatterArrows((p) => distance(p.pos, at) < radius);
  for (const enemy of caught) {
    world.hurtEnemy(enemy, damage * again, normalize(sub(enemy.pos, at)), knockback);
    if (enemy.alive && !enemy.config.boss) world.stunEnemy(enemy, stun);
  }
  if (again === 1 && world.player.has('aftershock')) {
    const { share, windup } = relics.aftershock;
    world.fields.push({ kind: 'collapse', at: copy(vec(), at), radius, time: 0, duration: windup, again: share });
    world.events.emit('collapseAgain', { at, radius, windup });
  }
  if (again === 1 && world.player.has('undertow')) world.fields.push({ kind: 'stasis', at, radius: radius * 0.7, time: 0, duration: UNDERTOW_TIME });
  world.events.emit('collapseBurst', { at });
}
