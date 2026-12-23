import {
  Color, GreaterDepth, Group, KeepStencilOp, type Material, Mesh, MeshBasicMaterial, MeshLambertMaterial, NotEqualStencilFunc,
  type Object3D, ReplaceStencilOp,
} from 'three';
import { damp } from '../core/math.ts';

/** O que uma personagem está a fazer, em termos que qualquer modelo consegue animar. */
export interface CharacterPose {
  action: 'move' | 'dodge' | 'windup' | 'strike' | 'recover' | 'stunned' | 'dead';
  /** Qual o ataque, quando a ação é um ataque. */
  attackId?: string;
  /** Fração cumprida da ação, 0 a 1. */
  progress: number;
  /** Velocidade em relação à corrida normal, 0 a 1. */
  speed: number;
  /** Direção do movimento em relação à frente: 1 = em frente, -1 = às arrecuas. */
  forward: number;
}

/**
 * Contrato entre a renderização e um modelo. Os modelos provisórios são feitos em código;
 * um modelo GLB definitivo só precisa de implementar isto (com um `AnimationMixer`, por exemplo).
 */
export interface CharacterRig {
  readonly root: Object3D;
  update(pose: CharacterPose, dt: number): void;
  /** Gesto instantâneo de disparo. */
  cast?(): void;
  /** Clarão ao receber dano. */
  flash(color: number): void;
  /** Tira o modelo da cena e liberta a memória da placa gráfica. */
  dispose(): void;
}

const STENCIL_CHARACTER = 1;

/** Base dos modelos provisórios: material próprio, clarão de dano e silhueta atrás de obstáculos. */
export abstract class ProceduralRig implements CharacterRig {
  readonly root = new Group();
  protected readonly material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  #flash = 0;

  abstract update(pose: CharacterPose, dt: number): void;

  flash(color: number): void {
    this.#flash = 1;
    this.material.emissive.set(color);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as Material).dispose();
    });
  }

  protected updateFlash(dt: number): void {
    this.#flash = Math.max(0, this.#flash - dt * 7);
    this.material.emissiveIntensity = this.#flash * 0.9;
  }

  /** Quando algo tapa a personagem, vê-se a sua silhueta. Chamar depois de montar o modelo. */
  protected addSilhouette(color: number): void {
    const meshes: Mesh[] = [];
    this.root.traverse((o) => {
      if (o instanceof Mesh) meshes.push(o);
    });
    const silhouette = new MeshBasicMaterial({
      color: new Color(color),
      transparent: true,
      opacity: 0.55,
      depthFunc: GreaterDepth,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: STENCIL_CHARACTER,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
      stencilFail: KeepStencilOp,
    });
    for (const m of meshes) {
      const material = m.material as MeshLambertMaterial;
      material.stencilWrite = true;
      material.stencilRef = STENCIL_CHARACTER;
      material.stencilZPass = ReplaceStencilOp;
      const ghost = new Mesh(m.geometry, silhouette);
      ghost.userData.silhouette = true;
      m.add(ghost);
    }
  }
}

/** Leva a rotação de uma articulação até ao alvo sem saltos. */
export function reach(joint: Object3D, x: number, y: number, z: number, rate: number, dt: number): void {
  const t = damp(rate, dt);
  joint.rotation.x += (x - joint.rotation.x) * t;
  joint.rotation.y += (y - joint.rotation.y) * t;
  joint.rotation.z += (z - joint.rotation.z) * t;
}

export function joint(parent: Object3D, x: number, y: number, z: number): Group {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}
