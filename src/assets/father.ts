import { LuciusRig } from './lucius.ts';
import type { CharacterPose } from './rig.ts';

/** Maior do que um homem: é o tamanho que tem para quem o enfrenta. */
const SIZE = 1.34;
/** Gasto de tanto voltar: as cores já quase não estão lá. */
const WORN_OUT = '#a9a4c8';

/** Lucius, na noite em que ainda não tinha parado. Os mesmos gestos, com o peso de os ter feito mil vezes. */
export class FatherRig extends LuciusRig {
  #attack = '';

  constructor() {
    super({ weapon: { kind: 'hand', tier: 8, rarity: 0 } });
    this.root.scale.multiplyScalar(SIZE);
    this.tint(WORN_OUT);
  }

  override update(pose: CharacterPose, dt: number): void {
    const { action, attackId = '' } = pose;
    const gesture = attackId.split('-')[0]!;
    if (action === 'strike' && this.#attack !== attackId) {
      if (gesture === 'swing') this.strike(0.03);
      else this.cast(gesture === 'cast');
    }
    this.#attack = action === 'strike' ? attackId : '';
    if (action === 'dead') {
      // Não cai: para, por fim, e desfaz-se.
      this.fade(pose.progress);
      return super.update({ ...pose, action: 'kneel' }, dt);
    }
    super.update({ ...pose, action: this.#gesture(pose, gesture) }, dt);
  }

  #gesture({ action, progress }: CharacterPose, gesture: string): CharacterPose['action'] {
    if (action === 'turning') return progress < 0.75 ? 'kneel' : 'raise';
    if (action === 'stunned') return 'kneel';
    if (action === 'windup') return gesture === 'cast' ? 'raise' : gesture === 'leap' ? 'land' : 'brace';
    if (action === 'strike') return gesture === 'cast' ? 'raise' : gesture === 'leap' ? 'dodge' : 'move';
    return action === 'recover' || action === 'rising' ? 'move' : action;
  }
}
