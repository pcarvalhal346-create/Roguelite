import { type Group, Mesh, MeshBasicMaterial, AdditiveBlending, DoubleSide, type BufferGeometry, type SkinnedMesh } from 'three';
import { capturePose, PoseGhost, type PoseSnapshot } from '../assets/character-model.ts';
import { echoMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { clamp, damp, distance, type Vec2 } from '../core/math.ts';

const SAMPLE_INTERVAL = 1 / 30;
/** Mais perto do que isto, o eco só tapava Lucius. */
const NEAR = 1;
const FAR = 2.6;

interface Sample {
  time: number;
  pose: PoseSnapshot;
}

/** Mostra Lucius como estava há `seconds` segundos: o sítio para onde o Rewind o leva. */
export class EchoTrail {
  readonly #body: SkinnedMesh;
  readonly #seconds: number;
  readonly #material = echoMaterial(PALETTE.time, 0);
  readonly #ghost: PoseGhost;
  readonly #mark: Mesh<BufferGeometry, MeshBasicMaterial>;
  #samples: Sample[] = [];
  #time = 0;
  #shown = 0;

  constructor(parent: Group, body: SkinnedMesh, seconds: number, dial: BufferGeometry) {
    this.#body = body;
    this.#seconds = seconds;
    this.#ghost = new PoseGhost(body, this.#material);
    this.#ghost.mesh.renderOrder = 3;
    this.#mark = new Mesh(
      dial,
      new MeshBasicMaterial({ color: PALETTE.gold, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    );
    this.#mark.scale.setScalar(0.72);
    this.#mark.renderOrder = 3;
    parent.add(this.#ghost.mesh, this.#mark);
  }

  /** `at` é a posição do eco na simulação, ou `null` se o Rewind não está disponível. */
  update(at: Vec2 | null, player: Vec2, dt: number): void {
    if (dt > 0) this.#record(dt);
    const past = this.#samples[0];
    const gap = at ? distance(at, player) : 0;
    const wanted = at && past ? clamp((gap - NEAR) / (FAR - NEAR), 0, 1) : 0;
    this.#shown += (wanted - this.#shown) * damp(8, dt);
    const visible = this.#shown > 0.01 && past !== undefined;
    this.#ghost.mesh.visible = this.#mark.visible = visible;
    if (!visible) return;
    this.#ghost.show(past.pose);
    this.#material.opacity = 0.5 * this.#shown;
    this.#mark.material.opacity = 0.55 * this.#shown;
    if (at) this.#mark.position.set(at.x, 0.13, at.z);
    // Anda para trás, como tudo o que Lucius faz ao tempo.
    this.#mark.rotation.y = this.#time * 0.9;
  }

  /** Poses do caminho desfeito, da mais recente para a mais antiga. Recomeça o registo. */
  unwind(count: number): PoseSnapshot[] {
    const samples = this.#samples;
    this.#samples = [];
    const poses = Array.from({ length: Math.min(count, samples.length) }, (_, i) => {
      const index = Math.round((1 - i / Math.max(1, count - 1)) * (samples.length - 1));
      return samples[index]!.pose;
    });
    return poses;
  }

  dispose(): void {
    this.#ghost.dispose();
    this.#material.dispose();
    this.#mark.removeFromParent();
    this.#mark.material.dispose();
  }

  #record(dt: number): void {
    this.#time += dt;
    const last = this.#samples.at(-1);
    if (!last || this.#time - last.time >= SAMPLE_INTERVAL) {
      // As poses que saem da janela são reaproveitadas: nada de lixo a cada frame.
      const expired = this.#samples.length > 1 && this.#time - this.#samples[1]!.time > this.#seconds ? this.#samples.shift() : undefined;
      this.#samples.push({ time: this.#time, pose: capturePose(this.#body, expired?.pose) });
    }
    while (this.#samples.length > 1 && this.#time - this.#samples[1]!.time > this.#seconds) this.#samples.shift();
  }
}
