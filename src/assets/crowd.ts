import { BufferAttribute, type BufferGeometry, Matrix4, type SkinnedMesh, Vector3 } from 'three';
import { CAST } from './cast.ts';
import { type Folk, FolkRig } from './folk.ts';

/**
 * Quem enchia a rua na noite da festa. É a mesma gente que se vai encontrar perdida pelos pedaços da cidade:
 * da segunda vez que se vê esta noite, já se lhes sabe o nome.
 */
export const CROWD = {
  postman: CAST.postman, teacher: CAST.teacher, nightkeeper: CAST.nightkeeper, ticketgirl: CAST.ticketgirl, cups: CAST.cups, magician: CAST.magician,
  assistant: CAST.assistant, carousel: CAST.carousel, watchman: CAST.watchman, quarter: CAST.quarter, coatboy: CAST.coatboy,
  // Uma prima do rapaz dos casacos.
  coatgirl: { ...CAST.coatboy, head: 'june', cloth: [0x2f4a68, 0x4f7fa8, 0xf0dca8], skin: 0xf0c4a4, hair: 0x7a4034 },
  stranger: CAST.stranger,
} as const satisfies Record<string, Folk>;

export type Bystander = keyof typeof CROWD;

/** Prende um corpo na pose em que está: uma malha sem ossos, que custa o mesmo que uma cadeira. */
function frozen(body: SkinnedMesh): BufferGeometry {
  const still = body.geometry.clone();
  const [skins, weights] = [still.getAttribute('skinIndex'), still.getAttribute('skinWeight')];
  const bones = body.skeleton.bones.map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, body.skeleton.boneInverses[i]!));
  const [from, sum, turned] = [new Vector3(), new Vector3(), new Vector3()];
  for (const name of ['position', 'normal', 'aSmooth'] as const) {
    const list = still.getAttribute(name) as BufferAttribute;
    for (let i = 0; i < list.count; i++) {
      from.fromBufferAttribute(list, i);
      sum.set(0, 0, 0);
      for (const [bone, weight] of [[skins.getX(i), weights.getX(i)], [skins.getY(i), weights.getY(i)]] as const) {
        if (weight) sum.addScaledVector(name === 'position' ? turned.copy(from).applyMatrix4(bones[bone]!) : turned.copy(from).transformDirection(bones[bone]!), weight);
      }
      list.setXYZ(i, sum.x, sum.y, sum.z);
    }
  }
  still.deleteAttribute('skinIndex').deleteAttribute('skinWeight');
  return still;
}

/** Alguém parado, à espera, de frente para +z. A escala do corpo já vai na malha. */
export function bystander(who: Bystander): BufferGeometry {
  const rig = new FolkRig(CROWD[who]);
  for (let i = 0; i < 20; i++) rig.update({ action: 'move', progress: 0, speed: 0, forward: 1 }, 0.1);
  rig.root.updateMatrixWorld(true);
  const still = frozen(rig.body);
  rig.dispose();
  return still;
}
