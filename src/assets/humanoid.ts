import type { Bone, Object3D, SkinnedMesh } from 'three';
import { CharacterModel, type CharacterBlueprint, type ModelOptions } from './character-model.ts';
import { type CharacterPose, type CharacterRig, HitFlash, reach } from './rig.ts';
import type { Triple } from './geometry.ts';

/** Ângulos de um braço ou perna: a articulação de cima e a dobra do meio. */
export type Limb = readonly [Triple, number];

/** Base comum aos inimigos de duas pernas: ossos à mão, clarão de dano e dissolução na morte. */
export abstract class HumanoidRig implements CharacterRig {
  readonly root: Object3D;
  readonly body: SkinnedMesh;
  protected readonly model: CharacterModel;
  protected stride = Math.random() * 6;
  protected time = Math.random() * 6;
  readonly #flash: HitFlash;

  constructor(blueprint: CharacterBlueprint, options: ModelOptions, scale: number) {
    this.model = new CharacterModel(blueprint, options);
    this.root = this.model.root;
    this.body = this.model.mesh;
    this.root.scale.setScalar(scale);
    this.#flash = new HitFlash(this.model.material);
  }

  flash(color: number): void {
    this.#flash.start(color);
  }

  dispose(): void {
    this.model.dispose();
  }

  update(pose: CharacterPose, dt: number): void {
    this.time += dt;
    this.#flash.update(dt);
    const { uDissolve } = this.model.material.toon;
    if (pose.action === 'dead') {
      // Não cai: desfaz-se de baixo para cima, como se nunca tivesse existido.
      uDissolve.value = Math.max(0.001, pose.progress);
      this.bone('hips').position.y += dt * 0.5;
      this.model.mesh.castShadow = pose.progress < 0.45;
      return;
    }
    this.animate(pose, dt);
  }

  protected abstract animate(pose: CharacterPose, dt: number): void;

  protected bone(name: string): Bone {
    return this.model.bone(name);
  }

  protected turn(name: string, angles: Triple, rate: number, dt: number): void {
    reach(this.bone(name), ...angles, rate, dt);
  }

  protected limb(kind: 'arm' | 'leg', side: 'L' | 'R', [upper, bend]: Limb, rate: number, dt: number): void {
    this.turn(`${kind}${side}`, upper, rate, dt);
    this.turn(kind === 'arm' ? `fore${side}` : `shin${side}`, [bend, 0, 0], rate, dt);
  }

  /** Aponta uma arma presa à mão para uma inclinação do mundo, qualquer que seja a pose do braço. */
  protected aimHeld(weapon: string, pitch: number, chain: readonly string[], rate: number, dt: number): void {
    const carried = chain.reduce((sum, name) => sum + this.bone(name).rotation.x, 0);
    this.turn(weapon, [pitch - carried, 0, 0], rate, dt);
  }
}
