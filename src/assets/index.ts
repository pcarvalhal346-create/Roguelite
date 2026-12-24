import { ArcherRig } from './archer.ts';
import { CAST } from './cast.ts';
import { FatherRig } from './father.ts';
import { type Folk, FolkRig } from './folk.ts';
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
  father: () => new FatherRig(),
  ...Object.fromEntries(Object.entries(CAST as Record<string, Folk>).map(([name, folk]) => [name, () => new FolkRig(folk)])),
};

export const characterNames = (): string[] => Object.keys(CHARACTERS);

export function createCharacter(name: string, worn?: Wardrobe): CharacterRig {
  const create = CHARACTERS[name];
  if (!create) throw new Error(`Modelo de personagem desconhecido: "${name}"`);
  return create(worn);
}
