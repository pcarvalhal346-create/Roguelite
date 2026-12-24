import { ArcherRig } from './archer.ts';
import { ErrantRig } from './errant.ts';
import { GuardianRig } from './guardian.ts';
import { LuciusRig } from './lucius.ts';
import type { Wardrobe } from './lucius-body.ts';
import type { CharacterRig } from './rig.ts';
import { WarriorRig } from './warrior.ts';

/** Nome usado nos dados → modelo. Trocar um modelo provisório por um definitivo é mudar uma linha aqui. */
const CHARACTERS: Record<string, (worn?: Wardrobe) => CharacterRig> = {
  lucius: (worn) => new LuciusRig(worn),
  warrior: () => new WarriorRig(),
  archer: () => new ArcherRig(),
  errant: () => new ErrantRig(),
  guardian: () => new GuardianRig(),
};

export function createCharacter(name: string, worn?: Wardrobe): CharacterRig {
  const create = CHARACTERS[name];
  if (!create) throw new Error(`Modelo de personagem desconhecido: "${name}"`);
  return create(worn);
}
