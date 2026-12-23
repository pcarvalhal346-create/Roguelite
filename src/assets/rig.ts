import type { Object3D, SkinnedMesh } from 'three';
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
 * Contrato entre a renderização e um modelo. Os modelos atuais são feitos em código;
 * um modelo GLB só precisa de implementar isto (com um `AnimationMixer`, por exemplo).
 */
export interface CharacterRig {
  readonly root: Object3D;
  /** Malha principal, para copiar a pose nos ecos. */
  readonly body: SkinnedMesh;
  /** Partes que vivem em coordenadas do mundo e não seguem `root`, como a capa. */
  readonly loose?: Object3D;
  update(pose: CharacterPose, dt: number): void;
  /** Gesto instantâneo de disparo. */
  cast?(): void;
  /** Clarão ao receber dano. */
  flash(color: number): void;
  /** Tira o modelo da cena e liberta a memória da placa gráfica. */
  dispose(): void;
}

/** Leva a rotação de um osso até ao alvo sem saltos. */
export function reach(bone: Object3D, x: number, y: number, z: number, rate: number, dt: number): void {
  const t = damp(rate, dt);
  bone.rotation.x += (x - bone.rotation.x) * t;
  bone.rotation.y += (y - bone.rotation.y) * t;
  bone.rotation.z += (z - bone.rotation.z) * t;
}

interface FlashMaterial {
  emissive: { set(color: number): unknown };
  emissiveIntensity: number;
}

/** Clarão de dano: acende num instante e apaga-se depressa. */
export class HitFlash {
  readonly #material: FlashMaterial;
  #left = 0;

  constructor(material: FlashMaterial) {
    this.#material = material;
  }

  start(color: number): void {
    this.#left = 1;
    this.#material.emissive.set(color);
  }

  update(dt: number): void {
    this.#left = Math.max(0, this.#left - dt * 7);
    this.#material.emissiveIntensity = this.#left * 0.8;
  }
}
