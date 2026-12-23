import { ArcherRig } from './archer.ts';
import { LuciusRig } from './lucius.ts';
import type { CharacterRig } from './rig.ts';
import { WarriorRig } from './warrior.ts';

/** Nome usado nos dados → modelo. Trocar um modelo provisório por um definitivo é mudar uma linha aqui. */
const CHARACTERS: Record<string, () => CharacterRig> = {
  lucius: () => new LuciusRig(),
  warrior: () => new WarriorRig(),
  archer: () => new ArcherRig(),
};

export function createCharacter(name: string): CharacterRig {
  const create = CHARACTERS[name];
  if (!create) throw new Error(`Modelo de personagem desconhecido: "${name}"`);
  return create();
}
