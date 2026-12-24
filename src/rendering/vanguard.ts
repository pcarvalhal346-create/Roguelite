import { type Group, Matrix4, type SkinnedMesh, Vector3 } from 'three';
import { capturePose, PoseGhost, type PoseSnapshot } from '../assets/character-model.ts';
import { hologramMaterial } from '../assets/materials.ts';
import type { Guise } from '../assets/unbound.ts';
import type { ColdHand } from '../combat/cold-hand.ts';
import { damp, lerpVec, type Vec2 } from '../core/math.ts';
import { Sigil } from './vfx/sigil.ts';

const LOOKS: Record<Guise, { glass: number; edge: number; sand: number; rim: number; core: number }> = {
  cold: { glass: 0x1c2a58, edge: 0xe9f7ff, sand: 0x93dcff, rim: 0xdff3ff, core: 0x5aa6e8 },
  warm: { glass: 0x9a8f86, edge: 0xfffbea, sand: 0xfff2c4, rim: 0xfff0bd, core: 0xd9d6ff },
};
const [SHIFT, TURN, BACK, BONE] = [new Matrix4(), new Matrix4(), new Matrix4(), new Matrix4()];

/**
 * De mão dada, o holograma deixa de vir atrás. Vai à frente, com os gestos que Lucius ainda está a
 * fazer, e um mostrador sem ponteiros segue por baixo dos pés de cada um.
 */
export class Vanguard {
  readonly #body: SkinnedMesh;
  readonly #hologram;
  readonly #ghost: PoseGhost;
  readonly #mark: Sigil;
  readonly #ground: Sigil;
  #pose: PoseSnapshot | undefined;
  #time = 0;
  #shown = 0;

  constructor(parent: Group, body: SkinnedMesh, guise: Guise) {
    const { rim, core, ...tones } = LOOKS[guise];
    this.#body = body;
    this.#hologram = hologramMaterial(tones);
    this.#ghost = new PoseGhost(body, this.#hologram.material);
    this.#ghost.mesh.renderOrder = 3;
    this.#mark = new Sigil().dress({ rim, core, force: 0.75, spin: 2.6, pool: guise === 'warm' ? 0.25 : 0.5 });
    this.#ground = new Sigil().dress({ rim, core, force: 0.6, spin: -1.5, pool: guise === 'warm' ? 0.3 : 0.75 });
    this.#mark.mesh.scale.setScalar(1);
    this.#ground.mesh.scale.setScalar(2.3);
    parent.add(this.#ghost.mesh, this.#mark.mesh, this.#ground.mesh);
  }

  /** `turned`: para onde Lucius está desenhado, em radianos. */
  update(hand: ColdHand, alpha: number, player: Vec2, turned: number, dt: number): void {
    this.#time += dt;
    this.#shown += ((hand.left > 0.35 ? 1 : 0) - this.#shown) * damp(hand.left > 0.35 ? 7 : 12, dt);
    const at = lerpVec(hand.prevPos, hand.pos, alpha);
    const { uTime, uShown } = this.#hologram.uniforms;
    uTime.value = -this.#time * 2;
    uShown.value = this.#shown;
    this.#pose = capturePose(this.#body, this.#pose);
    BACK.makeTranslation(new Vector3(-player.x, 0, -player.z));
    TURN.makeRotationY(hand.facing - turned).multiply(BACK);
    SHIFT.makeTranslation(new Vector3(at.x, 0, at.z)).multiply(TURN);
    for (let i = 0; i < this.#pose.length; i += 16) BONE.fromArray(this.#pose, i).premultiply(SHIFT).toArray(this.#pose, i);
    this.#ghost.show(this.#pose);
    this.#mark.show(1, 1 - this.#shown, dt);
    this.#mark.mesh.position.set(at.x, 0.13, at.z);
    this.#ground.show(1, 1 - this.#shown, dt);
    this.#ground.mesh.position.set(player.x, 0.115, player.z);
  }

  /** Onde estava, para o golpe deixar rasto. */
  get pose(): PoseSnapshot | undefined {
    return this.#pose?.slice();
  }

  dispose(): void {
    this.#ghost.dispose();
    this.#hologram.material.dispose();
    this.#mark.dispose();
    this.#ground.dispose();
  }
}
