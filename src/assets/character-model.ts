import {
  Bone, BufferAttribute, type BufferGeometry, Group, type Material, Matrix4, Skeleton, SkinnedMesh, Vector3,
} from 'three';
import { merge, type Triple, withOutlineNormals } from './geometry.ts';
import { BEHIND, markInStencil, outlineMaterial, silhouetteMaterial, toonMaterial, type ToonMaterial } from './materials.ts';

interface BoneSpec {
  parent: string | null;
  at: Triple;
}

/** Quanto um vértice pertence ao segundo osso, em função da posição local. */
type Blend = { bone: string; weight(x: number, y: number, z: number): number };

/**
 * Receita de uma personagem: ossos e peças. Compila-se uma vez para uma única malha com esqueleto
 * e cada exemplar partilha essa geometria. Um guarda inteiro custa um desenho, mais o contorno.
 */
export class CharacterBlueprint {
  readonly #bones = new Map<string, BoneSpec>();
  readonly #parts: { bone: string; geometry: BufferGeometry; blend?: Blend }[] = [];
  #geometry: BufferGeometry | null = null;

  bone(name: string, parent: string | null, ...at: Triple): this {
    this.#bones.set(name, { parent, at });
    return this;
  }

  /** As peças são desenhadas em coordenadas do próprio osso, na pose de repouso. */
  add(bone: string, parts: BufferGeometry[], blend?: Blend): this {
    for (const geometry of parts) this.#parts.push(blend ? { bone, geometry, blend } : { bone, geometry });
    return this;
  }

  get boneNames(): string[] {
    return [...this.#bones.keys()];
  }

  restPosition(name: string): Vector3 {
    const result = new Vector3();
    for (let at: string | null = name; at; at = this.#bones.get(at)!.parent) {
      result.add(new Vector3(...this.#bones.get(at)!.at));
    }
    return result;
  }

  createBones(): Map<string, Bone> {
    const bones = new Map<string, Bone>();
    for (const [name, { parent, at }] of this.#bones) {
      const bone = new Bone();
      bone.name = name;
      bone.position.set(...at);
      if (parent) bones.get(parent)!.add(bone);
      bones.set(name, bone);
    }
    return bones;
  }

  get geometry(): BufferGeometry {
    return (this.#geometry ??= this.#compile());
  }

  /** Quem já não vai usar este molde deita-o fora. Os exemplares vivos voltam a pedi-lo à placa sozinhos. */
  dispose(): void {
    this.#geometry?.dispose();
    this.#geometry = null;
  }

  #compile(): BufferGeometry {
    const names = this.boneNames;
    const compiled = this.#parts.map(({ bone, geometry, blend }) => {
      const position = geometry.getAttribute('position');
      const indices = new Uint16Array(position.count * 4);
      const weights = new Float32Array(position.count * 4);
      for (let i = 0; i < position.count; i++) {
        const w = blend ? blend.weight(position.getX(i), position.getY(i), position.getZ(i)) : 0;
        indices.set([names.indexOf(bone), blend ? names.indexOf(blend.bone) : 0, 0, 0], i * 4);
        weights.set([1 - w, w, 0, 0], i * 4);
      }
      const placed = geometry.clone().applyMatrix4(new Matrix4().setPosition(this.restPosition(bone)));
      placed.setAttribute('skinIndex', new BufferAttribute(indices, 4));
      placed.setAttribute('skinWeight', new BufferAttribute(weights, 4));
      return placed;
    });
    return withOutlineNormals(merge(compiled));
  }
}

export interface ModelOptions {
  outline: number;
  silhouette: number;
  /** Cor do contorno. */
  line?: number;
}

/** Um exemplar vivo: ossos próprios, material próprio, geometria partilhada. */
export class CharacterModel {
  readonly root = new Group();
  readonly mesh: SkinnedMesh;
  readonly material: ToonMaterial = toonMaterial();
  readonly #bones: Map<string, Bone>;
  readonly #extras: SkinnedMesh[] = [];

  constructor(blueprint: CharacterBlueprint, { outline, silhouette, line: ink }: ModelOptions) {
    this.#bones = blueprint.createBones();
    const bones = [...this.#bones.values()];
    const skeleton = new Skeleton(bones, blueprint.boneNames.map((n) => new Matrix4().setPosition(blueprint.restPosition(n)).invert()));
    this.root.add(...bones.filter((b) => !b.parent));

    const layer = (material: Material): SkinnedMesh => {
      const mesh = new SkinnedMesh(blueprint.geometry, material);
      mesh.frustumCulled = false;
      mesh.bind(skeleton, new Matrix4());
      this.root.add(mesh);
      return mesh;
    };
    markInStencil(this.material);
    this.mesh = layer(this.material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;

    const line = outlineMaterial(outline, ink);
    markInStencil(line);
    this.#extras.push(layer(line));
    const hidden = silhouetteMaterial(silhouette);
    const shade = layer(hidden);
    shade.renderOrder = 1;
    shade.layers.set(BEHIND);
    this.#extras.push(shade);
  }

  bone(name: string): Bone {
    const bone = this.#bones.get(name);
    if (!bone) throw new Error(`Osso desconhecido: "${name}"`);
    return bone;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.mesh.skeleton.dispose();
    this.material.dispose();
    for (const { material } of this.#extras) (material as Material).dispose();
  }

  /** Desfaz o corpo, de 0 a 1. O contorno e a silhueta saem logo: são de um corpo inteiro. */
  dissolve(amount: number): void {
    this.material.toon.uDissolve.value = amount;
    for (const extra of this.#extras) extra.visible = amount <= 0;
    this.mesh.castShadow = amount < 0.45;
  }
}

/** Matrizes dos ossos, seguidas, para guardar ou repor uma pose inteira. */
export type PoseSnapshot = Float32Array;

export function capturePose(body: SkinnedMesh, out: PoseSnapshot = new Float32Array(body.skeleton.bones.length * 16)): PoseSnapshot {
  body.skeleton.bones.forEach((bone, i) => bone.matrixWorld.toArray(out, i * 16));
  return out;
}

/**
 * Cópia de uma personagem que mostra poses guardadas. Os ossos ficam fora da cena,
 * por isso só mudam quando se lhes dá outra pose.
 */
export class PoseGhost {
  readonly mesh: SkinnedMesh;

  constructor(body: SkinnedMesh, material: Material) {
    this.mesh = new SkinnedMesh(body.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.bind(new Skeleton(body.skeleton.bones.map(() => new Bone()), body.skeleton.boneInverses), new Matrix4());
  }

  show(pose: PoseSnapshot): void {
    this.mesh.skeleton.bones.forEach((bone, i) => bone.matrixWorld.fromArray(pose, i * 16));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}
