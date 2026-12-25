import abilities from '../data/abilities.json' with { type: 'json' };
import difficulty from '../data/difficulty.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import player from '../data/player.json' with { type: 'json' };
import adro from '../data/zones/adro.json' with { type: 'json' };
import bosque from '../data/zones/bosque.json' with { type: 'json' };
import fratura from '../data/zones/fratura.json' with { type: 'json' };
import { type Hero, newHero, outfitOf } from '../hero/hero.ts';
import type { EnemyConfig, GameConfig, Trial, ZoneConfig } from './types.ts';

export type * from './types.ts';

/** As dificuldades, da mais branda para a mais dura. */
export const TRIALS = difficulty satisfies Record<string, Trial>;
const LADDER = Object.keys(TRIALS) as Difficulty[];
/** Nem com muitas quedas os inimigos deixam de doer. */
const LEAST_MERCY = 0.3;
/** A dificuldade depois de cair `falls` vezes no mesmo sítio: na mais branda, cada queda amacia a seguinte. */
export const trialAfter = (id: Difficulty, falls = 0): Trial => ({ ...TRIALS[id], damage: TRIALS[id].damage * Math.max(LEAST_MERCY, TRIALS[id].mercy ** falls) });
/** A dificuldade logo abaixo. Nada, se já for a mais branda. */
export const easier = (than: Difficulty): Difficulty | undefined => LADDER[LADDER.indexOf(than) - 1];
export type Difficulty = keyof typeof TRIALS;

const ATTACK_KINDS = ['cone', 'charge', 'shot', 'blink', 'chimes'];
const SKILLS = Object.keys(abilities);

/** Um inimigo pode ser igual a outro em tudo menos no nome, na cor e no que mais disser. */
type Listed = EnemyConfig | (Partial<EnemyConfig> & { like: string });

/** Todos os inimigos do jogo, já com o que herdam. */
export const bestiary: Record<string, EnemyConfig> = Object.fromEntries(
  Object.entries(enemies as unknown as Record<string, Listed>).map(([id, listed], _i, all) => {
    if (!('like' in listed)) return [id, listed];
    const { like, ...own } = listed;
    return [id, { ...(Object.fromEntries(all)[like] as EnemyConfig), ...own }];
  }),
);

/** O TypeScript não garante uniões literais vindas de JSON; isto falha cedo e com uma mensagem útil. */
export function validate(config: GameConfig): GameConfig {
  for (const [id, enemy] of Object.entries(config.enemies)) {
    for (const attack of enemy.attacks) {
      if (!ATTACK_KINDS.includes(attack.kind)) {
        throw new Error(`enemies.json: "${id}" tem um ataque de tipo desconhecido "${attack.kind}"`);
      }
    }
  }
  const { zone } = config;
  for (const { type } of [...zone.enemies, ...(zone.turn?.summons ?? [])]) {
    if (!config.enemies[type]) throw new Error(`zona "${zone.name}": inimigo desconhecido "${type}"`);
  }
  for (const skill of [...zone.skills, ...zone.memories.map((m) => m.skill), ...(zone.turn ? [zone.turn.skill] : [])]) {
    if (!SKILLS.includes(skill)) throw new Error(`zona "${zone.name}": habilidade desconhecida "${skill}"`);
  }
  return config;
}

/** As zonas da campanha, pela ordem em que se atravessam. */
export const campaign: readonly ZoneConfig[] = [fratura, bosque, adro] as ZoneConfig[];

/** Lucius sem nada: a origem de todos os números. */
export const baseLucius = { player, abilities };

/** Tudo o que uma partida precisa de saber para se jogar numa zona, com o Lucius dado. */
export const configFor = (zone: ZoneConfig, lucius: Hero = newHero()): GameConfig =>
  validate({ ...outfitOf(lucius, baseLucius), loadout: lucius.arts.slots, enemies: bestiary, zone });

export const gameConfig: GameConfig = configFor(campaign[0]!);
