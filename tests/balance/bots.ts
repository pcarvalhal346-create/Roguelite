import { type Hazard, hazardReaches } from '../../src/combat/hazards.ts';
import { flightTime, timeToHit } from '../../src/combat/imminence.ts';
import { chooseTarget, escapeDirection, leadShot } from '../../src/controls/targeting.ts';
import { add, copy, distance, fromAngle, length, normalize, scale, sub, type Vec2, vec } from '../../src/core/math.ts';
import type { ActiveAttack, Enemy } from '../../src/entities/enemy.ts';
import type { SkillId } from '../../src/config/index.ts';
import type { Player, PlayerIntent } from '../../src/entities/player.ts';
import { FlowField, NavGrid } from '../../src/world/navigation.ts';
import type { World } from '../../src/world/world.ts';

export type Bot = (world: World, dt: number) => PlayerIntent;

/** Até quando, em segundos, um jogador antecipa que um golpe lhe vai acertar. */
const FORESIGHT = 1.4;

export interface Skill {
  /** Segundos entre a telegrafia aparecer e o jogador reagir. */
  reaction: number;
  /** Probabilidade de nem reparar num golpe. */
  lapse: number;
  /** Erro de pontaria, em metros. */
  aimError: number;
  /** Esquiva quando faltam entre `min` e `max` segundos para o golpe chegar. Sem isto, nunca esquiva. */
  dodgeAt?: [min: number, max: number];
  /** Afasta-se dos inimigos enquanto dispara? */
  kites?: boolean;
  /** Sai das áreas de perigo a andar? */
  sidesteps?: boolean;
  /** Dispara? */
  attacks: boolean;
  /** Vida perdida nos últimos três segundos que o leva a usar o Rewind. */
  rewindAt?: number;
  /** Usa as habilidades que já recordou? */
  casts?: boolean;
  /** Sai do caminho para abrir as arcas, recolher os veios e apanhar os pássaros? */
  explores?: boolean;
  /** Joga com o manípulo e a mira automática do telemóvel. */
  touch?: boolean;
  /** Em vez de se afastar, encosta-se. */
  brawls?: boolean;
  /** Usa o Rewind também para bater, quando apanha muita gente ou um guardião. */
  bursts?: boolean;
}

export const SKILLS: Record<string, Skill> = {
  'só corre': { reaction: 0.3, lapse: 0, aimError: 0, attacks: false },
  'parado a disparar': { reaction: 0.3, lapse: 0, aimError: 0.3, attacks: true },
  'recua a disparar': { reaction: 0.3, lapse: 0, aimError: 0.4, kites: true, attacks: true },
  'principiante': { reaction: 0.45, lapse: 0.4, aimError: 0.6, dodgeAt: [0.1, 0.5], kites: true, attacks: true, rewindAt: 60 },
  /** Alguém que nunca jogou nada assim, com o telemóvel na mão: usa tudo, mas tarde e às vezes. */
  'novato': { reaction: 0.6, lapse: 0.5, aimError: 0, dodgeAt: [0.1, 0.5], kites: true, attacks: true, rewindAt: 70, casts: true, touch: true },
  'telemóvel': { reaction: 0.4, lapse: 0.3, aimError: 0, dodgeAt: [0.1, 0.4], kites: true, attacks: true, rewindAt: 45, casts: true, touch: true },
  'competente': { reaction: 0.3, lapse: 0.2, aimError: 0.35, dodgeAt: [0.08, 0.32], kites: true, sidesteps: true, attacks: true, rewindAt: 35, casts: true },
  'experiente': { reaction: 0.2, lapse: 0.06, aimError: 0.15, dodgeAt: [0.06, 0.2], kites: true, sidesteps: true, attacks: true, rewindAt: 25, casts: true },
};

interface Threat {
  from: Vec2;
  blow: ActiveAttack | Hazard;
  /** Como se foge: de uma espada e de um círculo, para fora; do resto, para o lado. */
  outwards: boolean;
  dir: Vec2;
  /** Segundos até acertar. */
  left: number;
}

const ready = (player: Player, id: SkillId): boolean =>
  player.skills.has(id) && player.skillCooldowns[id] <= 0 && player.mana >= player.abilities[id].manaCost;

/** Pela ordem em que apetece usá-las: primeiro marca-se e junta-se, depois bate-se, e o que salva guarda-se para o fim. */
const ORDER: readonly SkillId[] = ['parry', 'mend', 'debt', 'tangle', 'collapse', 'autumn', 'stasis', 'quicken', 'hands', 'lance', 'double', 'room'];

/** Onde usar esta habilidade agora, ou `null` se não vale a pena. */
function worth(world: World, id: SkillId, soon: number): Vec2 | null {
  const { player } = world;
  const { range, radius } = player.abilities[id];
  const { pos } = player;
  const foes = world.enemies.filter((e) => e.solid && e.engaged && e.state !== 'turning');
  const near = (within: number) => foes.filter((e) => distance(e.pos, pos) < within);
  const hard = (some: readonly Enemy[]) => some.length >= 2 || some.some((e) => e.config.boss || e.config.elite);
  const health = player.health / player.config.maxHealth;
  switch (id) {
    case 'parry': return soon < player.abilities.parry.window * 0.6 ? pos : null;
    case 'mend': return health < 0.55 ? pos : null;
    case 'quicken': return hard(near(6)) ? pos : null;
    case 'hands': return hard(near(radius * (player.abilities.hands.orbit ? 1.6 : 0.85))) ? near(radius * 1.6)[0]!.pos : null;
    case 'room': return hard(near(11)) && health < 0.85 ? pos : null;
    case 'double': return hard(near(10)) ? add(pos, scale(normalize(sub(near(10)[0]!.pos, pos)), 3)) : null;
    case 'lance': {
      const line = (to: Enemy) => {
        const dir = normalize(sub(to.pos, pos));
        return foes.filter((e) => {
          const at = sub(e.pos, pos);
          const along = at.x * dir.x + at.z * dir.z;
          return along > 0 && along < range && Math.abs(at.x * dir.z - at.z * dir.x) < radius + e.config.radius;
        });
      };
      return near(range).find((e) => hard(line(e)))?.pos ?? null;
    }
    default: {
      // As de área valem a pena com vários inimigos juntos, ou com um guardião à frente.
      const middle = near(range).find((enemy) => hard(world.enemies.filter((e) => e.solid && distance(e.pos, enemy.pos) < radius * 0.8)));
      return middle?.pos ?? null;
    }
  }
}

/** `soon`: segundos até ao próximo golpe de que já se apercebeu. */
function chooseMagic(world: World, soon: number): PlayerIntent['skill'] {
  for (const id of ORDER) {
    const at = ready(world.player, id) ? worth(world, id, soon) : null;
    if (at) return { id, at };
  }
  return null;
}

/** Ao fim destes segundos sem lá chegar, desiste-se do que se foi buscar. */
const PATIENCE = 14;
/** Até onde se vê, em metros, uma coisa que valha o desvio. */
const CURIOSITY = 27;

/** O que ainda há para apanhar à volta, do mais perto para o mais longe. */
function treasures(world: World, tired: WeakSet<object>, wished?: object): { what: object; at: Vec2 }[] {
  const { happenings, errands, chests, nodes, birds, memories, keepsakes, paths, player, zone, chart: { state }, folds } = world;
  const { errand, dials = [], boons = [], caves = [] } = zone;
  // Com a corda a correr não se para para apanhar flores.
  if (errands.winding && errands.running.count) return errands.springs.filter(({ left, secret, at }) => !secret && left === 0 && distance(at, player.pos) < CURIOSITY && paths.reaches(at)).map((spring) => ({ what: spring as object, at: spring.at }));
  const all = [
    ...(errand && (state.errand === 'new' || (state.errand === 'asked' && state.deed)) ? [{ what: errand as object, at: errands.where }] : []),
    ...(errands.trailing ? [{ what: errand!.clues![state.step] as object, at: errand!.stops![state.step]! }] : []),
    ...(state.errand === 'new' ? [] : errands.springs.filter(({ left, secret }) => left === 0 && (secret || !state.deed)).map((spring) => ({ what: spring as object, at: spring.at }))),
    ...(errand?.kind === 'find' && !state.deed ? [{ what: errand.target as object, at: errand.target }] : []),
    ...dials.filter((_, i) => !state.exit && !state.dials.includes(i)).map((at) => ({ what: at as object, at })),
    ...boons.filter((_, i) => !state.boons.includes(i)).map((boon) => ({ what: boon as object, at: boon.at })),
    ...happenings.all.filter(({ kind }, i) => (kind === 'altar' || kind === 'leak') && !happenings.begun(i)).map((tale) => ({ what: tale as object, at: tale.at })),
    ...(state.hollow ? [] : caves.map((cave) => ({ what: cave as object, at: cave.at }))),
    ...chests.map((chest) => ({ what: chest as object, at: chest.at })),
    ...nodes.filter(({ progress, grazer }) => progress < 1 && !grazer).map((node) => ({ what: node.config as object, at: node.config.at })),
    ...keepsakes.map((thing) => ({ what: thing as object, at: thing.at })),
    ...birds.map((bird) => ({ what: bird as object, at: bird.at })),
    ...memories.slice(0, 1).map((memory) => ({ what: memory as object, at: memory.at })),
  ].filter(({ what, at }) => !tired.has(what) && distance(at, player.pos) < (what === wished ? 3 : 1) * CURIOSITY && (what === wished || paths.reaches(at))).sort((a, b) => distance(a.at, player.pos) - distance(b.at, player.pos));
  if (all.length > 0) return all;
  // Quem já apanhou o que havia, e vê uma passagem aberta para onde quer ir, não vai a pé.
  const door = folds.all.find(({ to }) => (to === 'errand' ? errands.owing : !errands.owing && world.cleared));
  const goal = door && (door.to === 'errand' ? errands.where : zone.exit);
  if (door && distance(door.far, player.pos) < CURIOSITY && distance(door.far, player.pos) < distance(goal!, player.pos)) return [{ what: door, at: door.far }];
  const home = folds.to('errand');
  return home?.crossed && !errands.owing && distance(home.near, player.pos) < 6 ? [{ what: home, at: home.near }] : [];
}

/** O que é que a mão de Lucius alcança agora. */
const held = (world: World): object | null => {
  const reach = world.atHand;
  if (!reach) return null;
  return reach.kind === 'chest' ? reach.chest : reach.kind === 'cave' ? reach.cave : reach.kind === 'boon' ? reach.boon : reach.kind === 'errand' ? reach.errand : reach.kind === 'tale' ? reach.tale : reach.kind === 'clue' ? reach.clue : reach.kind === 'spring' ? reach.spring : reach.kind === 'shortcut' ? reach.fold : reach.at;
};

/** Num mapa aberto procura-se: primeiro o que se prometeu, depois o que ainda não se viu, e no fim o que ficou para trás. */
function search(world: World): Vec2[] {
  const { chart, zone, player: { pos }, ambushes, enemies, waiting, keepsakes, errands } = world;
  const { errand } = zone;
  const to = (at: Vec2) => [...chart.way(pos, (i) => i === chart.clearingAt(at))!.via, at];
  if (errand && chart.state.errand === 'asked') {
    if (chart.state.deed) return to(errands.where);
    if (errands.trailing) return to(errand.stops![chart.state.step]!);
    const [still] = errands.springs.filter(({ left, secret }) => !secret && left === 0).sort((a, b) => distance(a.at, pos) - distance(b.at, pos));
    if (still) return to(still.at);
    if (errand.kind === 'find' || errand.kind === 'hunt') return to(errand.target);
  }
  if (world.cleared) return to(zone.exit);
  const frontier = chart.frontier(pos);
  if (frontier) return frontier;
  const left = keepsakes[0]?.at ?? ambushes.find(({ group }) => waiting.some((w) => w.group === group && !w.optional))?.at ?? enemies.find((e) => e.alive && !e.optional)?.pos;
  return to(left ?? zone.exit);
}

export function createBot(skill: Skill, random: () => number): Bot {
  let route: readonly Vec2[] = [];
  let waypoint = 0;
  let time = 0;
  let target: Enemy | null = null;
  let wish: { what: object } | null = null;
  /** Há quanto tempo anda atrás de cada coisa, contando as vezes em que a perdeu de vista. */
  const sought = new WeakMap<object, number>();
  let strayed = false;
  const tired = new WeakSet<object>();
  /** Quando é que cada golpe foi visto, e com quanta folga o jogador lhe vai fugir. */
  const seen = new WeakMap<object, { at: number; dodgeAt: number }>();

  const notice = (blow: object) => {
    let memory = seen.get(blow);
    if (!memory) {
      const [min, max] = skill.dodgeAt ?? [0, 0];
      memory = { at: random() < skill.lapse ? Infinity : time + skill.reaction, dodgeAt: min + random() * (max - min) };
      seen.set(blow, memory);
    }
    return memory;
  };

  /** Golpes de que o jogador já se apercebeu e que o vão atingir, do mais próximo para o mais distante. */
  const threats = (world: World): Threat[] => {
    const all: Threat[] = [];
    for (const enemy of world.enemies) {
      if (!enemy.attack || enemy.attack.phase === 'recover') continue;
      if (time < notice(enemy.attack).at) continue;
      const { dir, config } = enemy.attack;
      all.push({ from: enemy.pos, blow: enemy.attack, dir, outwards: config.kind === 'cone', left: timeToHit(world, enemy, FORESIGHT) });
    }
    for (const arrow of world.projectiles) {
      if (!arrow.blow || arrow.blow.touched || time < notice(arrow.blow).at) continue;
      all.push({ from: arrow.pos, blow: arrow.blow, dir: arrow.dir, outwards: false, left: flightTime(world, arrow, FORESIGHT) });
    }
    for (const hazard of world.hazards) {
      if (hazardReaches(hazard, world) && time >= notice(hazard).at) all.push({ from: hazard.at, blow: hazard, dir: vec(0, 1), outwards: true, left: hazard.left });
    }
    return all.filter((t) => t.left < FORESIGHT).sort((a, b) => a.left - b.left);
  };

  let seenPath: { world: World; field: FlowField } | null = null;
  /** Quem joga com o polegar vê os buracos e as árvores: aponta para onde se passa, e não para onde quer chegar. */
  const look = (world: World, to: Vec2): Vec2 => {
    const { pos, config } = world.player;
    if (seenPath?.world !== world) seenPath = { world, field: new FlowField(new NavGrid(world.terrain)) };
    const { field } = seenPath;
    field.setGoal(to);
    return field.reaches(pos) ? field.directionFrom(pos, config.radius) : normalize(sub(to, pos));
  };

  return (world, dt) => {
    time += dt;
    const { player } = world;
    const me = player.pos;
    // O percurso até à saída é a linha do caminho; quem recomeça a meio apanha-a no ponto mais perto.
    if (world.zone.wide) {
      if (waypoint >= route.length || distance(me, route[waypoint]!) > 45) [route, waypoint] = [[copy(vec(), me), ...search(world)], 1];
    } else if (route.length === 0 || (waypoint < route.length && Math.min(distance(me, route[waypoint]!), distance(me, route[Math.max(0, waypoint - 1)]!)) > 17)) {
      route = world.zone.road;
      waypoint = route.reduce((best, p, i) => (distance(p, me) < distance(route[best]!, me) ? i : best), 0);
    }
    const intent: PlayerIntent = {
      moveTo: null, steering: true, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, skill: null, aim: add(me, vec(0, -1)),
    };
    /** Com o manípulo não há destinos, só direções. */
    const walk = (to: Vec2) => {
      if (!skill.touch) intent.moveTo = to;
      else if (distance(me, to) >= 0.3) intent.heading = look(world, to);
    };

    // Numa corrida contra o tempo não se para a lutar.
    const racing = world.rushLeft !== null;
    // Quem está do outro lado de um vão e ainda não nos viu fica para depois de o saltar.
    const awake = racing ? [] : world.enemies.filter((e) => e.alive && (e.engaged || (distance(e.pos, me) < 11 && world.paths.reaches(e.pos))));
    const nearest = awake.sort((a, b) => distance(a.pos, me) - distance(b.pos, me))[0];

    if (!nearest && skill.explores && !racing) {
      const near = treasures(world, tired, wish?.what);
      // Quem já ia buscar uma coisa não muda de ideias a cada passo.
      const chosen = near.find(({ what }) => what === wish?.what) ?? near[0];
      if (chosen) {
        strayed = true;
        wish = { what: chosen.what };
        sought.set(chosen.what, (sought.get(chosen.what) ?? 0) + dt);
        if (sought.get(chosen.what)! > PATIENCE) tired.add(chosen.what);
        intent.open = held(world) === chosen.what;
        // Metade das pessoas vai para casa com ele, a outra metade fica.
        const { errands: { config }, chart: { state } } = world;
        if (intent.open && chosen.what === config && state.deed && config.parting) world.errands.settle(random() < 0.5 ? 'home' : 'gone');
        walk(distance(me, chosen.at) < 1.2 || intent.open ? me : chosen.at);
        return intent;
      }
      // Acabou o que havia: apanha-se o caminho no ponto mais perto.
      if (strayed) route = [];
      strayed = false;
    }
    wish = null;
    // De uma gruta só se sai com tudo feito, e sai-se de onde se estiver.
    if (!nearest && world.zone.hollow && world.cleared) {
      const { goal } = world;
      intent.open = world.atHand?.kind === 'leave' || world.atHand?.kind === 'chest';
      if (goal && !intent.open) walk(goal);
      return intent;
    }

    if (!nearest || !skill.attacks) {
      // Uma luta à beira de um vão pode tê-lo deixado do lado de cá com o caminho já contado do lado de lá: volta ao último ponto a que chega.
      if (waypoint < route.length && distance(me, route[waypoint]!) > player.config.dodge.leap && !world.paths.reaches(route[waypoint]!)) {
        const back = route.findLastIndex((at, i) => i < waypoint && world.paths.reaches(at));
        if (back >= 0) waypoint = Math.min(waypoint, back + 1);
        else if (world.zone.wide) [route, waypoint] = [[copy(vec(), me), ...search(world)], 1];
      }
      // No fim do caminho, se ainda faltar alguém, segue para onde o jogo aponta.
      const goal = route[waypoint] ?? world.goal ?? world.ambushes[0]?.at ?? world.zone.exit;
      // Ficou alguém para trás, do outro lado de um vão: volta pela mesma rua.
      if (!world.zone.wide && waypoint >= route.length && !world.paths.reaches(goal)) {
        const back = distance(goal, world.zone.road[0]!) < distance(me, world.zone.road[0]!);
        route = back ? [...world.zone.road].reverse() : world.zone.road;
        waypoint = route.reduce((best, p, i) => (distance(p, me) < distance(route[best]!, me) ? i : best), 0);
        walk(route[waypoint]!);
        return intent;
      }
      // Um sino por tocar ou uma emboscada por saltar: vai-se lá.
      const trap = world.ambushes.filter(({ at }) => distance(at, me) < 9 && world.paths.reaches(at)).sort((a, b) => distance(a.at, me) - distance(b.at, me))[0];
      if (trap) {
        walk(trap.at);
        return intent;
      }
      if (distance(me, goal) < 1.2 && waypoint < route.length) waypoint++;
      // Um vão atravessa-se a partir da beira: quem se afastou volta primeiro ao caminho.
      const brink = route[waypoint - 1];
      const strayedOff = brink && distance(me, goal) > player.config.dodge.leap && distance(me, brink) > 0.6 && !world.paths.reaches(goal) && world.paths.reaches(brink);
      walk(strayedOff ? brink : goal);
      // Um vão só se passa com o Time Skip.
      const { leap, manaCost } = player.config.dodge;
      const gap = distance(me, goal) <= leap && !world.paths.reaches(goal);
      if (gap && player.dodgeCooldown <= 0 && player.mana >= manaCost) {
        intent.dodge = true;
        intent.dodgeDir = normalize(sub(goal, me));
        return intent;
      }
      // A correr, foge-se para a frente.
      const [threat] = racing ? threats(world) : [];
      if (threat && skill.dodgeAt && player.mana >= player.config.dodge.manaCost && player.dodgeCooldown <= 0 && threat.left <= notice(threat.blow).dodgeAt) {
        intent.dodge = true;
        intent.dodgeDir = normalize(sub(goal, me));
      }
      return intent;
    }

    const { rewind, dodge } = player.config;
    if (skill.rewindAt && player.rewindCooldown <= 0 && player.mana >= rewind.manaCost && player.echo) {
      const lost = player.echo.health - player.health;
      if (lost >= skill.rewindAt || (lost > 10 && player.health < 30)) {
        intent.rewind = true;
        return intent;
      }
    }

    // Também se volta atrás para rebentar com quem lá ficou.
    if (skill.bursts && player.rewindCooldown <= 0 && player.mana >= rewind.manaCost && player.echo) {
      const { echo } = player;
      const caught = world.enemies.filter((e) => e.solid && distance(e.pos, echo.pos) < rewind.radius);
      if (caught.length >= 3 || caught.some(({ config }) => config.boss)) {
        intent.rewind = true;
        return intent;
      }
    }
    // Quem pode cobrar quando quiser cobra quando já chega para os levar.
    if (skill.casts && player.abilities.debt.call && player.skills.has('debt')) {
      const marked = world.enemies.filter((e) => e.alive && e.debt);
      if (marked.length && marked.filter((e) => world.reckon(e).taken || (e.config.boss && e.debt!.owed >= e.config.maxHealth * player.abilities.debt.mostOfBoss * 0.98)).length >= marked.length / 2) {
        intent.skill = { id: 'debt', at: me };
        return intent;
      }
    }

    // Quem abriu um quarto fica lá dentro.
    const settled = world.sheltered && !player.abilities.room.follows;
    const [threat] = threats(world);
    // Quem tem com que parar o golpe não foge dele.
    if (threat && skill.casts && ready(player, 'parry') && threat.left < 0.35) {
      intent.skill = { id: 'parry', at: me };
      return intent;
    }
    if (threat) {
      const { dir, outwards } = threat;
      const toMe = sub(me, threat.from);
      const side = dir.x * toMe.z - dir.z * toMe.x >= 0 ? 1 : -1;
      const lateral = vec(-dir.z * side, dir.x * side);
      // De uma investida ou de uma flecha sai-se para o lado; de um golpe de espada, para trás.
      const escape = outwards ? normalize(add(normalize(toMe), scale(lateral, 0.4))) : lateral;
      const able = player.mana >= dodge.manaCost && player.dodgeCooldown <= 0;
      if (skill.dodgeAt && able && threat.left <= notice(threat.blow).dodgeAt) {
        intent.aim = add(me, scale(escape, 5));
        // No telemóvel, metade das vezes o polegar está parado e quem escolhe é o jogo.
        if (skill.touch) intent.dodgeDir = random() < 0.5 ? escape : escapeDirection(world);
        intent.dodge = true;
        return intent;
      }
      // De um círculo, até um principiante sai a andar.
      if ((skill.sidesteps && !settled) || (skill.dodgeAt && threat.blow && 'fuse' in threat.blow)) {
        walk(add(me, scale(escape, 3)));
        return intent;
      }
    }

    // Dá a mão quando há com que a gastar; contra o Pai, nunca. Larga-a mesmo antes do fim, se der por isso.
    const { cold } = player;
    const crowd = world.enemies.filter((e) => e.engaged && e.solid).length;
    if (skill.casts && !world.boss?.config.boss?.vigil) {
      if (cold.held ? cold.left < 0.7 && random() < 0.05 : cold.known && cold.charge >= 1 && (crowd >= 3 || world.boss?.engaged)) {
        intent.grasp = true;
        return intent;
      }
    }

    const magic = skill.casts && chooseMagic(world, threat?.left ?? Infinity);
    if (magic) {
      intent.skill = magic;
      return intent;
    }

    if (skill.touch) {
      target = chooseTarget(world, null, target);
      if (target) intent.aim = leadShot(world, target);
      intent.attack = target !== null;
    } else {
      intent.aim = add(nearest.pos, scale(fromAngle(random() * Math.PI * 2), skill.aimError * random()));
      intent.attack = distance(me, nearest.pos) < 11;
    }

    const gap = distance(me, nearest.pos);
    // Quem ainda não nos viu pode estar atrás de uma pedra: chega-se mais.
    if (gap > 9.5 || (!nearest.engaged && gap > 3)) walk(nearest.pos);
    else if (skill.brawls) walk(gap > nearest.config.radius + 1.3 ? nearest.pos : me);
    else if (skill.kites && gap < 6 && !settled) {
      // Recua a contornar o centro da sala, para não acabar encostado à borda.
      const away = normalize(sub(me, nearest.pos));
      const centre = world.zone.road.reduce((a, b) => (distance(a, me) < distance(b, me) ? a : b));
      const inward = sub(centre, me);
      const pull = Math.min(1, length(inward) / 6);
      walk(add(me, scale(normalize(add(away, scale(normalize(inward), pull * 1.3))), 3)));
    } else walk(me);
    return intent;
  };
}

/** No fim não basta bater: ao Pai faz-se companhia, e a Wren dá-se a mão e fica-se. */
export function patient(bot: Bot): Bot {
  return (world, dt) => {
    const intent = bot(world, dt);
    const { boss, last, player } = world;
    const calm: PlayerIntent = { ...intent, attack: false, skill: null, rewind: false };
    if (last) {
      const { at, radius } = last.config;
      const there = distance(at, player.pos) < radius * 0.8;
      return { ...calm, dodge: false, moveTo: there ? null : at, heading: there ? null : normalize(sub(at, player.pos)) };
    }
    if (!boss?.alive || world.vigil === null) return intent;
    if (intent.dodge && !world.keeping) return calm;
    return { ...calm, dodge: false, moveTo: distance(boss.pos, player.pos) > 1.8 ? boss.pos : player.pos };
  };
}
