import type { Object3D, SkinnedMesh } from 'three';
import { damp } from '../core/math.ts';

/** O que uma personagem está a fazer, em termos que qualquer modelo consegue animar. */
export interface CharacterPose {
  action: 'move' | 'dodge' | 'windup' | 'strike' | 'recover' | 'stunned' | 'dead' | 'raise' | 'brace' | 'land' | 'kneel' | 'offer' | 'reach' | 'turning' | 'rising' | 'ride' | 'work';
  /** Qual o ataque, quando a ação é um ataque; ou o ofício, quando é um trabalho. */
  attackId?: string;
  /** Fração cumprida da ação, 0 a 1. */
  progress: number;
  /** Velocidade em relação à corrida normal, 0 a 1. */
  speed: number;
  /** De 0 a 1, quanto a passada se alargou para lá da corrida normal. */
  haste?: number;
  /** Direção do movimento em relação à frente: 1 = em frente, -1 = às arrecuas. */
  forward: number;
  /** Fase do combate, nos guardiões. */
  phase?: number;
  /** De 0, sereno, a 1, grave. Só se nota de perto. */
  mood?: number;
  /** De 0 a 1, quanto dá a mão: a esquerda de um adulto, a direita de uma criança. */
  hand?: number;
  /** Montado: a que altura vai sentado, em metros, e quanto o dorso se inclina. */
  seat?: { height: number; pitch: number };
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
  /** `glowDt` é o tempo de quem vê: um golpe em quem está parado no tempo também tem de se notar. */
  update(pose: CharacterPose, dt: number, glowDt?: number): void;
  /** Parado no tempo, de 0 a 1. */
  chill?(amount: number): void;
  /** Tinge o corpo todo: os mesmos moldes servem para mais do que uma gente. */
  tint?(color: string): void;
  /** Golpe com a arma, que chega a meio ao fim de `windup` segundos. Devolve de que lado vem. */
  strike?(windup: number): 1 | -1;
  /** Gesto instantâneo de magia. */
  cast?(both?: boolean): void;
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

/** Medidas de uma perna, em metros do próprio modelo. */
export interface LegSize {
  /** Da anca ao início da coxa. */
  drop: number;
  thigh: number;
  shin: number;
  /** Do tornozelo à sola. */
  sole: number;
}

/**
 * Assenta os pés: a sola fica paralela ao chão e devolve-se a altura a que a anca tem de estar
 * para o pé (ou o joelho) mais baixo tocar no chão.
 */
export function plantFeet(bone: (name: string) => Object3D, { drop, thigh, shin, sole }: LegSize, level = 1): number {
  const lean = bone('hips').rotation.x;
  let height = 0;
  for (const side of ['L', 'R']) {
    const upper = lean + bone(`leg${side}`).rotation.x;
    const lower = upper + bone(`shin${side}`).rotation.x;
    const foot = bone(`foot${side}`);
    foot.rotation.x = -lower * level;
    const knee = drop + thigh * Math.cos(upper);
    // Com o pé inclinado, é a biqueira que chega primeiro ao chão.
    const toe = Math.abs(Math.sin(lower + foot.rotation.x)) * 0.12;
    height = Math.max(height, knee + 0.09, knee + shin * Math.cos(lower) + sole + toe);
  }
  return height;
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
