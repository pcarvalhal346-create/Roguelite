import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, type Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { capturePose, PoseGhost, type PoseSnapshot } from '../assets/character-model.ts';
import { hologramMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { clamp, damp, distance, type Vec2, vec } from '../core/math.ts';
import { Sigil } from './vfx/sigil.ts';
import { type Knot, Thread } from './vfx/thread.ts';

const SAMPLE_INTERVAL = 1 / 30;
/** Em cima de Lucius o holograma quase não se vê, para não o tapar. */
const NEAR = 0.35;
const FAR = 1.3;
/** Marcas no chão ao longo do caminho: doze, como as horas. */
const TICKS = 12;
/** Mais juntas do que isto empilhavam-se. */
const TICK_GAP = 0.3;
const UP = new Vector3(0, 1, 0);

interface Sample {
  time: number;
  pose: PoseSnapshot;
}

export interface EchoState {
  /** Há mana para voltar? */
  able: boolean;
  /** Está alguém ao alcance do rebentamento? */
  armed: boolean;
}

/** A anca é o primeiro osso: diz por onde ele passou. */
const placeOf = ({ pose }: Sample): Vec2 => vec(pose[12]!, pose[14]!);

/** Losango no chão, a apontar para onde ele ia. */
function tickGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.26, 0.085, 0, 0, -0.085, 0, 0, 0, 0, -0.16, -0.085, 0, 0, 0.085, 0, 0]), 3));
  return geometry;
}

/**
 * O holograma do Rewind: Lucius como era há `seconds` segundos, sempre a seguir-lhe os passos. É
 * para ali que ele volta, e o aro no chão mostra até onde rebenta a chegada.
 */
export class EchoTrail {
  readonly #body: SkinnedMesh;
  readonly #seconds: number;
  readonly #hologram = hologramMaterial();
  readonly #ghost: PoseGhost;
  /** Andam para trás, como tudo o que Lucius faz ao tempo. */
  readonly #mark = new Sigil().dress({ rim: PALETTE.gold, core: PALETTE.time, force: 0.7, spin: -0.9, pool: 0.5 });
  readonly #reach = new Sigil().dress({ rim: PALETTE.time, core: PALETTE.violet, force: 0.34, spin: -0.35, pool: 0.12 });
  readonly #ticks = new InstancedMesh(tickGeometry(), new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }), TICKS);
  /** O que o liga a Lucius, pelo caminho que ele fez. */
  readonly #thread: Thread;
  readonly #radius: number;
  /** Num retrato de Lucius o passado só tapava a vista. */
  hidden = false;
  #samples: Sample[] = [];
  #time = 0;
  #shown = 0;
  #armed = 0;

  constructor(parent: Group, body: SkinnedMesh, { seconds, radius }: { seconds: number; radius: number }) {
    this.#body = body;
    this.#seconds = seconds;
    this.#radius = radius;
    this.#ghost = new PoseGhost(body, this.#hologram.material);
    this.#ghost.mesh.renderOrder = 3;
    this.#mark.mesh.scale.setScalar(0.95);
    this.#ticks.frustumCulled = false;
    this.#ticks.renderOrder = 2;
    this.#thread = new Thread(Math.ceil(seconds / SAMPLE_INTERVAL) + 4, seconds);
    parent.add(this.#ghost.mesh, this.#mark.mesh, this.#reach.mesh, this.#ticks, this.#thread.mesh);
  }

  /** `at` é a posição do eco na simulação, ou `null` se o Rewind não está pronto. */
  update(at: Vec2 | null, player: Vec2, dt: number, { able, armed }: EchoState): void {
    if (dt > 0) this.#record(dt);
    const past = this.#samples[0];
    const wanted = at && past ? 0.3 + 0.7 * clamp((distance(at, player) - NEAR) / (FAR - NEAR), 0, 1) : 0;
    this.#shown += (wanted - this.#shown) * damp(wanted ? 7 : 16, dt);
    this.#armed += ((armed && able ? 1 : 0) - this.#armed) * damp(9, dt);
    const visible = !this.hidden && this.#shown > 0.01 && past !== undefined;
    for (const mesh of [this.#ghost.mesh, this.#mark.mesh, this.#reach.mesh, this.#ticks, this.#thread.mesh]) mesh.visible = visible;
    if (!visible) return;
    const { uTime, uShown, uAble } = this.#hologram.uniforms;
    uTime.value = this.#time;
    uShown.value = this.#shown;
    uAble.value += ((able ? 1 : 0) - uAble.value) * damp(10, dt);
    this.#ghost.show(past.pose);
    this.#mark.show(1, 1 - this.#shown, dt);
    this.#reach.show(1, 1 - this.#shown * (0.35 + 0.65 * this.#armed) * (0.35 + 0.65 * uAble.value), dt * (1 + this.#armed * 4));
    this.#reach.mesh.scale.setScalar(this.#radius * (0.96 + 0.04 * this.#armed));
    if (at) {
      this.#mark.mesh.position.set(at.x, 0.13, at.z);
      this.#reach.mesh.position.set(at.x, 0.11, at.z);
    }
    this.#layTicks(uAble.value);
    // Da mais recente para a mais antiga, a sair do sítio onde Lucius se vê agora.
    const knots: Knot[] = [{ at: player, age: 0 }];
    for (let i = this.#samples.length - 1; i >= 0; i--) knots.push({ at: placeOf(this.#samples[i]!), age: this.#time - this.#samples[i]!.time });
    this.#thread.lay(knots, this.#time, this.#shown, uAble.value);
  }

  /** As marcas ficam onde ele passou; o holograma vai-as apagando ao passar por elas. */
  #layTicks(able: number): void {
    const every = this.#seconds / TICKS;
    const newest = Math.floor(this.#time / every) * every;
    const color = new Color();
    let last: Vec2 | null = null;
    let used = 0;
    for (let i = 0; i < TICKS; i++) {
      const index = this.#samples.findIndex((s) => s.time >= newest - i * every);
      const sample = this.#samples[index];
      const next = this.#samples[Math.min(index + 2, this.#samples.length - 1)];
      if (index <= 0 || !sample || !next) continue;
      const [at, ahead] = [placeOf(sample), placeOf(next)];
      const age = (this.#time - sample.time) / this.#seconds;
      if (last && distance(last, at) < TICK_GAP) continue;
      last = at;
      const turn = new Quaternion().setFromAxisAngle(UP, Math.atan2(ahead.x - at.x, ahead.z - at.z));
      const size = 0.8 + 0.8 * age;
      this.#ticks.setMatrixAt(used, new Matrix4().compose(new Vector3(at.x, 0.12, at.z), turn, new Vector3(size, size, size)));
      // Acendem-se à medida que o holograma se aproxima delas.
      color.set(PALETTE.time).lerp(new Color(PALETTE.gold), age).multiplyScalar((0.9 + 2.2 * age ** 2) * this.#shown * (0.3 + 0.7 * able) * Math.min(1, (1 - age) * 9));
      this.#ticks.setColorAt(used++, color);
    }
    this.#ticks.count = used;
    this.#ticks.instanceMatrix.needsUpdate = true;
    if (this.#ticks.instanceColor) this.#ticks.instanceColor.needsUpdate = true;
  }

  /** Poses do caminho desfeito, da mais recente para a mais antiga. Recomeça o registo. */
  unwind(count: number): PoseSnapshot[] {
    const samples = this.#samples;
    this.#samples = [];
    this.#shown = 0;
    return Array.from({ length: Math.min(count, samples.length) }, (_, i) => {
      const index = Math.round((1 - i / Math.max(1, count - 1)) * (samples.length - 1));
      return samples[index]!.pose;
    });
  }

  dispose(): void {
    this.#ghost.dispose();
    this.#thread.dispose();
    this.#hologram.material.dispose();
    this.#mark.dispose();
    this.#reach.dispose();
    this.#ticks.removeFromParent();
    this.#ticks.geometry.dispose();
    (this.#ticks.material as MeshBasicMaterial).dispose();
    this.#ticks.dispose();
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
