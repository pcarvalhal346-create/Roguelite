/** O Lucius de um jogador simulado: o que veste, o que fabrica e por onde cresce. */
import { ARTS, assign, branchOf, knows, learn, RECALLED, recollect } from '../../src/hero/arts.ts';
import { canTake, craft, equip, gainXp, type Hero, newHero, pointsLeft, salvage, stow, take, tierAt, upgrade, xpToNext } from '../../src/hero/hero.ts';
import { type Family, FORMS, makeItem, ratingOf, SLOTS } from '../../src/hero/items.ts';
import { type HeroClass, NODES } from '../../src/hero/weave.ts';

/** Gasta o que houver: veste o melhor, desfaz o resto, melhora e fabrica o que ficou para trás. */
export function manage(hero: Hero, cls: HeroClass, random: () => number, family: Family): void {
  for (const item of [...hero.bag]) {
    const worn = hero.worn[item.slot];
    // Muda-se de arma quando o ganho se nota.
    if (!worn || ratingOf(item) > ratingOf(worn) * (item.slot === 'weapon' ? 1.05 : 1)) equip(hero, item.id);
  }
  for (const item of [...hero.bag]) salvage(hero, item.id);
  for (const slot of SLOTS) {
    const worn = hero.worn[slot];
    if (worn && worn.tier >= hero.tier) continue;
    const made = craft(hero, { slot, tier: hero.tier, kind: worn?.kind ?? (slot === 'weapon' ? FORMS[0]! : family) }, 0, random);
    if (made && (!worn || ratingOf(made) > ratingOf(worn))) equip(hero, made.id);
  }
  for (const slot of ['weapon', 'coat', 'hood', 'boots'] as const) while (hero.worn[slot] && hero.worn[slot].tier === hero.tier && upgrade(hero, hero.worn[slot].id));
  while (pointsLeft(hero) > 0) {
    const open = NODES.filter(({ id }) => !hero.weave.includes(id) && canTake(hero, id)).sort((a, b) => Number(b.cls === cls) - Number(a.cls === cls) || random() - 0.5);
    if (!open[0] || !take(hero, open[0].id)) break;
  }
  study(hero, cls, random);
}

/** Aprende o ramo da sua classe, por ordem, e leva o que aprendeu em último. */
export function study(hero: Hero, cls: HeroClass, random: () => number): void {
  // As três da história voltam todas no primeiro capítulo, e cada capítulo acaba com um guardião.
  if (hero.level < 6) return;
  for (const id of RECALLED) recollect(hero, id);
  hero.arts.lessons = Math.max(hero.arts.lessons, Math.floor((hero.level - 1) / 5));
  const others = (['chronomancer', 'keeper', 'weaver'] as const).filter((other) => other !== cls);
  for (const id of [cls, ...others].flatMap(branchOf)) {
    if (!knows(hero, id) && learn(hero, id)) assign(hero, 2 - (hero.arts.known.filter((known) => !known.includes('.')).length % 2), id);
    const forms = Object.keys(ARTS[id].forms);
    // Uma variante por habilidade chega: a outra fica para quando sobrar.
    if (knows(hero, id) && !hero.arts.forms[id]) learn(hero, `${id}.${forms[Math.floor(random() * forms.length)]}`);
  }
}

/** Um Lucius como costuma chegar a este nível. */
export function atLevel(level: number, cls: HeroClass, random: () => number, family: Family): Hero {
  const hero = newHero();
  while (hero.level < level) gainXp(hero, xpToNext(hero.level) - hero.xp);
  hero.tier = Math.max(1, tierAt(level));
  const tier = Math.max(1, tierAt(level - 1));
  if (level > 1) for (const slot of SLOTS) stow(hero, makeItem({ id: hero.nextId++, slot, tier, rarity: slot === 'weapon' ? 2 : 1 }, random));
  manage(hero, cls, random, family);
  return hero;
}
