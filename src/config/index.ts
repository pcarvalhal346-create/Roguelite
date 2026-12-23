import abilities from '../data/abilities.json' with { type: 'json' };
import enemies from '../data/enemies.json' with { type: 'json' };
import player from '../data/player.json' with { type: 'json' };
import zone from '../data/zone-fracture.json' with { type: 'json' };
import type { EnemyConfig, GameConfig } from './types.ts';

export type * from './types.ts';

const ATTACK_KINDS = ['cone', 'charge', 'shot'];

/** O TypeScript não garante uniões literais vindas de JSON; isto falha cedo e com uma mensagem útil. */
export function validate(config: GameConfig): GameConfig {
  for (const [id, enemy] of Object.entries(config.enemies)) {
    for (const attack of enemy.attacks) {
      if (!ATTACK_KINDS.includes(attack.kind)) {
        throw new Error(`enemies.json: "${id}" tem um ataque de tipo desconhecido "${attack.kind}"`);
      }
    }
  }
  for (const spawn of config.zone.enemies) {
    if (!config.enemies[spawn.type]) {
      throw new Error(`zona "${config.zone.name}": inimigo desconhecido "${spawn.type}"`);
    }
  }
  return config;
}

export const gameConfig: GameConfig = validate({
  player,
  abilities,
  enemies: enemies as Record<string, EnemyConfig>,
  zone,
});
