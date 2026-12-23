import { Group, type Material, Mesh } from 'three';
import { withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { stranger } from '../assets/town.ts';
import { inTheAir } from './mist.ts';

/** Dissolução com que já não resta nada da figura. */
const GONE = 1.6;

/** A figura sem cara, quando aparece fora da cidade de antes. */
export class Visitor {
  readonly root = new Group();
  readonly #body;
  readonly #material = inTheAir(toonMaterial(), { painted: true });

  constructor({ x, z, facing }: { x: number; z: number; facing: number }) {
    const geometry = withOutlineNormals(stranger());
    this.#body = new Mesh(geometry, this.#material);
    this.#body.castShadow = true;
    this.root.add(this.#body, new Mesh(geometry, inTheAir(outlineMaterial(0.03))));
    this.root.position.set(x, 0, z);
    this.root.rotation.y = (facing * Math.PI) / 180;
    this.root.scale.setScalar(1.16);
  }

  /** De 0, ausente, a 1, inteira. */
  show(presence: number, time: number): void {
    this.root.visible = presence > 0.001;
    this.#material.toon.uDissolve.value = (1 - presence) * GONE;
    this.root.children[1]!.visible = presence > 0.98;
    this.root.position.y = (1 - presence) ** 2 * 1.2 + Math.sin(time * 0.9) * 0.02;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.#body.geometry.dispose();
    for (const mesh of this.root.children) ((mesh as Mesh).material as Material).dispose();
  }
}
