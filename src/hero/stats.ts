import type { AbilitiesConfig, FinishConfig, PlayerConfig, Skills, Traits } from '../config/types.ts';
import items from '../data/items.json' with { type: 'json' };
import relics from '../data/relics.json' with { type: 'json' };

/** Tudo o que o equipamento, a grelha e o nível podem mudar. */
export const STATS = {
  health: { name: 'Health', unit: '' },
  healthPct: { name: 'Health', unit: '%' },
  mana: { name: 'Mana', unit: '' },
  power: { name: 'Damage', unit: '%' },
  bolt: { name: 'Shard damage', unit: '%' },
  skills: { name: 'Skill damage', unit: '%' },
  rewindDamage: { name: 'Rewind damage', unit: '%' },
  swift: { name: 'Attack speed', unit: '%' },
  haste: { name: 'Cooldown reduction', unit: '%' },
  speed: { name: 'Movement speed', unit: '%' },
  crit: { name: 'Critical chance', unit: '%' },
  critPower: { name: 'Critical damage', unit: '%' },
  armor: { name: 'Armor', unit: '' },
  regen: { name: 'Mana per second', unit: '' },
  regenPct: { name: 'Mana recovery', unit: '%' },
  manaOnHit: { name: 'Mana on hit', unit: '' },
  recovery: { name: 'Recovery out of combat', unit: '%' },
  leech: { name: 'Health per kill', unit: '%' },
  luck: { name: 'Item find', unit: '%' },
  yield: { name: 'Gathering yield', unit: '%' },
  skipRange: { name: 'Time Skip range', unit: '%' },
  stasisTime: { name: 'Stasis duration', unit: '%' },
  stasisSize: { name: 'Stasis size', unit: '%' },
  collapseSize: { name: 'Time Collapse size', unit: '%' },
  rewindSize: { name: 'Rewind burst size', unit: '%' },
  rewindRest: { name: 'Rewind cooldown reduction', unit: '%' },
  dodgeRest: { name: 'Time Skip cooldown reduction', unit: '%' },
  dodgeCost: { name: 'Time Skip mana cost reduction', unit: '%' },
  perfectTime: { name: 'Perfect Skip window', unit: '%' },
} as const;

export type Stat = keyof typeof STATS;
export type Mods = Partial<Record<Stat, number>>;
export type Form = keyof typeof items.forms;

const pct = (share: number) => `${Math.round(share * 100)}%`;
const { sip, verdigris, toll, lateHour, nerve, answer, deepGlass, standIn, certainty, patina, hourglass, compound, aftershock, guillotine, marginalia, tenthSecond } = relics;

/** Regras novas, e não números: vêm da grelha, das peças lendárias e dos conjuntos. */
export const PERKS = {
  splinter: 'Critical hits throw two more shards.',
  overflow: 'At full mana, your shards hit 30% harder.',
  pierce: 'Your shards pass through one enemy.',
  bloodclock: 'Every enemy you defeat takes one second off all your cooldowns.',
  echoShots: 'Your hologram fires every shard you fired three seconds ago, at half strength.',
  shelter: 'After a Rewind you take 40% less damage for three seconds.',
  afterglow: 'A Perfect Skip heals you for 6% of your health.',
  holdTheLine: 'While Stasis is active, you take 25% less damage.',
  lastSecond: 'A killing blow triggers Rewind instead, if it is ready.',
  flicker: 'A Perfect Skip makes Borrowed Time ready again.',
  shatterpoint: 'Enemies in Stasis take 35% more damage.',
  doubleSkip: 'Time Skip can be used twice in a row.',
  everyonePays: 'When Borrowed Time runs out, enemies nearby take half of it.',
  undertow: 'Time Collapse leaves Stasis behind.',
  // Daqui para baixo só vêm no equipamento; ver `src/combat/relics.ts`.
  sip: `Your blade heals you for ${(sip.heal * 100).toFixed(1)}% of your health for each enemy it cuts, up to ${sip.most} at once.`,
  verdigris: `Your hits leave verdigris: ${pct(verdigris.share)} of the damage again over ${verdigris.seconds} seconds. It adds up, it eats under glass, and nothing heals while it works.`,
  toll: `Your finishing blow rings: everyone within ${toll.radius} meters takes ${pct(toll.share)} of a shard.`,
  compass: 'Your shards bend toward whoever is in front of them.',
  lateHour: `Below ${pct(lateHour.below)} health, all your cooldowns run ${pct(lateHour.haste - 1)} faster.`,
  nerve: `After a Perfect Skip you hit ${pct(nerve.force - 1)} harder for ${nerve.seconds} seconds.`,
  answer: `When something hits you, everyone close takes a full shard back. Every ${answer.armor} points of Armor add another.`,
  deepGlass: `${pct(deepGlass.share)} of the damage you take is paid in mana instead, while there is any.`,
  standIn: `Time Skip leaves an echo where you stood. For ${standIn.seconds} seconds it throws your shards at ${pct(standIn.share)} strength.`,
  certainty: `Your first hit within ${certainty.seconds} seconds of a Time Skip is always critical.`,
  patina: `Whatever falls leaves verdigris on everyone nearby: ${pct(patina.share)} of its own health.`,
  hourglass: `Each elite you defeat leaves you an hourglass blessing for ${hourglass.seconds} seconds.`,
  compound: `When Borrowed Time takes someone, it moves on to the nearest enemy with ${pct(compound.share)} of the debt already owed.`,
  aftershock: `Time Collapse happens twice. The second time it hits for ${pct(aftershock.share)}.`,
  guillotine: `Critical hits finish anyone below ${pct(guillotine.below)} health. Guardians only flinch.`,
  entourage: 'Stasis gathers around you, and walks with you.',
  marginalia: `After you use a skill, your next ${marginalia.attacks} attacks hit ${pct(marginalia.force - 1)} harder.`,
  tenthSecond: `Every ${tenthSecond.every} seconds, one blow does nothing at all.`,
  followThrough: 'Every critical hit takes half a second off Time Skip.',
} as const;

export type Perk = keyof typeof PERKS;

/** Nada encolhe abaixo disto, por muito que se junte. */
const LEAST_REST = 0.45;
const LEAST_HEALTH = 0.4;

export function addMods(into: Mods, from: Mods, times = 1): Mods {
  for (const [stat, value] of Object.entries(from) as [Stat, number][]) into[stat] = (into[stat] ?? 0) + value * times;
  return into;
}

/** O que, numa habilidade, é dano. */
const DEALT = ['damage', 'breaks', 'mirror'];

/** A mesma conta em todas as habilidades. */
export const eachSkill = (skills: Skills, change: (skill: Skills[keyof Skills]) => object): Skills =>
  Object.fromEntries(Object.entries(skills).map(([id, skill]) => [id, change(skill)])) as unknown as Skills;

export interface Outfit {
  player: PlayerConfig;
  abilities: AbilitiesConfig;
  traits: Traits;
}

/** Faz o Lucius desta partida: os números de origem, mudados por tudo o que ele tem. */
export function outfit(base: Pick<Outfit, 'player' | 'abilities'>, mods: Mods, weapon: { form: Form; power: number }, perks: Iterable<Perk>): Outfit {
  const { player, abilities } = base;
  const { temporalBolt: bolt, ...skills } = abilities;
  const has = new Set<string>(perks);
  const get = (stat: Stat) => mods[stat] ?? 0;
  const more = (stat: Stat) => 1 + get(stat) / 100;
  const rest = (...stats: Stat[]) => Math.max(LEAST_REST, stats.reduce((left, stat) => left * (1 - get(stat) / 100), 1));

  const might = weapon.power * more('power');
  const spells = might * more('skills');
  const { debt, stasis, collapse, ...others } = eachSkill(skills, (skill) => ({
    ...skill,
    cooldown: skill.cooldown * rest('haste'),
    // Tudo o que é dano cresce com a arma. O resto fica como está.
    ...Object.fromEntries(DEALT.flatMap((key) => (key in skill ? [[key, (skill as unknown as Record<string, number>)[key]! * spells]] : []))),
  }));
  const form = items.forms[weapon.form] as { bolt: Partial<Record<string, number>>; cut: Partial<Record<string, number>>; finish: Partial<FinishConfig>; count?: number; spread?: number; pierce?: number };
  const shaped = (key: string) => form.bolt[key] ?? 1;
  const maxHealth = Math.round((player.maxHealth + get('health')) * Math.max(LEAST_HEALTH, more('healthPct')));

  return {
    player: {
      ...player,
      maxHealth,
      maxMana: Math.round(player.maxMana + get('mana')),
      moveSpeed: player.moveSpeed * more('speed'),
      manaRegen: (player.manaRegen + get('regen')) * more('regenPct'),
      recovery: { ...player.recovery, healthPerSecond: (player.recovery.healthPerSecond * more('recovery') * maxHealth) / player.maxHealth },
      dodge: {
        ...player.dodge,
        distance: player.dodge.distance * more('skipRange'),
        leap: player.dodge.leap * more('skipRange'),
        cooldown: player.dodge.cooldown * rest('dodgeRest'),
        manaCost: player.dodge.manaCost * rest('dodgeCost'),
        perfect: {
          ...player.dodge.perfect,
          window: player.dodge.perfect.window * more('perfectTime'),
          slowDuration: player.dodge.perfect.slowDuration * more('perfectTime'),
        },
      },
      rewind: {
        ...player.rewind,
        cooldown: player.rewind.cooldown * rest('haste', 'rewindRest'),
        radius: player.rewind.radius * more('rewindSize'),
        damage: player.rewind.damage * might * more('rewindDamage'),
      },
    },
    abilities: {
      temporalBolt: {
        ...bolt,
        arm: weapon.form,
        windup: (bolt.windup * shaped('windup')) / more('swift'),
        cooldown: (bolt.cooldown * shaped('cooldown')) / more('swift'),
        manaOnHit: (bolt.manaOnHit + get('manaOnHit')) * shaped('manaOnHit'),
        count: form.count ?? 1,
        spread: form.spread ?? 0,
        pierce: (form.pierce ?? 0) + (has.has('pierce') ? 1 : 0),
        cut: {
          reach: bolt.cut.reach * (form.cut.reach ?? 1),
          angle: Math.min(360, bolt.cut.angle * (form.cut.angle ?? 1)),
          share: bolt.cut.share * (form.cut.share ?? 1),
          knockback: bolt.cut.knockback * (form.cut.knockback ?? 1),
        },
        finish: { ...bolt.finish, ...form.finish },
        projectile: {
          speed: bolt.projectile.speed * shaped('speed'),
          range: bolt.projectile.range * shaped('range'),
          radius: bolt.projectile.radius * shaped('radius'),
          knockback: bolt.projectile.knockback * shaped('knockback'),
          damage: bolt.projectile.damage * shaped('damage') * might * more('bolt'),
        },
      },
      ...others,
      debt: { ...debt, share: debt.share * spells, spill: has.has('everyonePays') ? 0.5 : debt.spill },
      stasis: { ...stasis, duration: stasis.duration * more('stasisTime'), radius: stasis.radius * more('stasisSize') },
      collapse: { ...collapse, radius: collapse.radius * more('collapseSize') },
    },
    traits: {
      armor: Math.max(0, get('armor')),
      crit: Math.min(0.75, (5 + get('crit')) / 100),
      critPower: 1.5 + get('critPower') / 100,
      leech: get('leech') / 100,
      perks: has,
    },
  };
}
