import type { Bone, Object3D, SkinnedMesh } from 'three';
import { CharacterModel, type CharacterBlueprint, type ModelOptions } from './character-model.ts';
import { damp } from '../core/math.ts';
import { type CharacterPose, type CharacterRig, HitFlash, type LegSize, plantFeet, reach } from './rig.ts';
import type { Triple } from './geometry.ts';

/** Ângulos de um braço ou perna: a articulação de cima e a dobra do meio. */
export type Limb = readonly [Triple, number];

/** Base comum aos inimigos de duas pernas: ossos à mão, clarão de dano e dissolução na morte. */
export abstract class HumanoidRig implements CharacterRig {
  readonly root: Object3D;
  readonly body: SkinnedMesh;
  protected readonly model: CharacterModel;
  protected stride = Math.random() * 6;

  get gait(): number {
    return this.stride;
  }

  protected time = Math.random() * 6;
  readonly #flash: HitFlash;

  readonly #legs: LegSize;
  #missing = 0;

  constructor(blueprint: CharacterBlueprint, options: ModelOptions, scale: number, legs: LegSize) {
    this.model = new CharacterModel(blueprint, options);
    this.#legs = legs;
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

  chill(amount: number): void {
    this.model.material.toon.uChill.value = amount;
  }

  tint(color: string): void {
    this.model.material.color.set(color);
  }

  update(pose: CharacterPose, dt: number, glowDt = dt): void {
    this.time += dt;
    this.#flash.update(glowDt);
    if (pose.action === 'dead') {
      // Não cai: desfaz-se de baixo para cima, como se nunca tivesse existido.
      this.model.dissolve(Math.max(0.001, pose.progress));
      this.bone('hips').position.y += dt * 0.5;
      return;
    }
    // Quem volta do esquecimento refaz-se dos pés à cabeça.
    const missing = pose.action === 'rising' ? 1 - pose.progress : 0;
    if (missing !== this.#missing) this.model.dissolve((this.#missing = missing));
    const lift = this.animate(pose, dt);
    const hips = this.bone('hips');
    const height = plantFeet((name) => this.bone(name), this.#legs, 1 - 0.4 * pose.speed) + lift;
    hips.position.y += (height - hips.position.y) * damp(30, dt);
  }

  /** Põe os ossos na pose e devolve quanto o corpo deve subir além dos pés assentes. */
  protected abstract animate(pose: CharacterPose, dt: number): number;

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
