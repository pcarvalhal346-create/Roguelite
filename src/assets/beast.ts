import type { Bone, BufferGeometry, SkinnedMesh } from 'three';
import { clamp, damp, lerp } from '../core/math.ts';
import { CharacterBlueprint, CharacterModel } from './character-model.ts';
import { type CharacterPose, type CharacterRig, HitFlash, reach } from './rig.ts';

/** Comprimento dos três ossos de uma perna, e quanto dobram parados. */
export interface BeastLeg {
  /** Onde nasce, em relação ao meio do corpo. */
  at: readonly [x: number, y: number, z: number];
  bones: readonly [number, number, number];
  rest: readonly [number, number, number];
}

/** O esqueleto de um animal de quatro patas. O corpo aponta para +Z, e o osso `body` está a meio dele. */
export interface BeastFrame {
  front: BeastLeg;
  back: BeastLeg;
  /** Base do pescoço em relação ao meio do corpo, e a cabeça em relação à base. */
  neck: readonly [number, number];
  head: readonly [number, number];
  tail: readonly [number, number];
  /** Passadas por segundo a galope: os pequenos dão mais. */
  cadence: number;
}

/** Quem dá alguma coisa ao ser tosquiado: 0 inteiro, 1 já sem nada. */
export interface Shearable extends BeastRig {
  shear(gone: number): void;
}

export const FEET = ['FL', 'FR', 'BL', 'BR'] as const;
type Foot = (typeof FEET)[number];
const legOf = (frame: BeastFrame, foot: Foot): BeastLeg => (foot[0] === 'F' ? frame.front : frame.back);

/** Altura a que o meio do corpo fica com as quatro patas no chão. */
export const standing = ({ front }: BeastFrame): number => {
  const [a, b, c] = front.rest;
  return -front.at[1] + front.bones[0] * Math.cos(a) + front.bones[1] * Math.cos(a + b) + front.bones[2] * Math.cos(a + b + c);
};

/** Os ossos, já no sítio. As peças ficam por conta de quem o veste. */
export function beastBones(frame: BeastFrame): CharacterBlueprint {
  const beast = new CharacterBlueprint()
    .bone('body', null, 0, standing(frame), 0)
    .bone('neck', 'body', 0, ...frame.neck)
    .bone('head', 'neck', 0, ...frame.head)
    .bone('tail', 'body', 0, ...frame.tail);
  for (const foot of FEET) {
    const { at: [x, y, z], bones: [upper, lower] } = legOf(frame, foot);
    beast
      .bone(`upper${foot}`, 'body', foot[1] === 'L' ? x : -x, y, z)
      .bone(`lower${foot}`, `upper${foot}`, 0, -upper, 0)
      .bone(`hoof${foot}`, `lower${foot}`, 0, -lower, 0);
  }
  return beast;
}

/** A mesma peça nas duas pernas de um par. */
export function onPair(beast: CharacterBlueprint, pair: 'F' | 'B', bone: 'upper' | 'lower' | 'hoof', parts: () => BufferGeometry[]): void {
  for (const side of ['L', 'R']) beast.add(`${bone}${pair}${side}`, parts());
}

/** Em que altura da passada cada pata toca o chão: a trote vão em diagonal, a galope aos pares. */
const TROT: Record<Foot, number> = { FL: 0, BR: 0.02, FR: 0.5, BL: 0.52 };
const GALLOP: Record<Foot, number> = { BL: 0, BR: 0.1, FL: 0.46, FR: 0.58 };
const TURN = Math.PI * 2;

/** Anda, trota e galopa. Serve a qualquer bicho de quatro patas. */
export class BeastRig implements CharacterRig {
  readonly root;
  readonly body: SkinnedMesh;
  protected readonly model: CharacterModel;
  protected readonly bones: Record<string, Bone>;
  protected time = 0;
  readonly #frame: BeastFrame;
  readonly #height: number;
  readonly #flash: HitFlash;
  #stride = 0;
  #gallop = 0;
  #bob = 0;

  constructor(frame: BeastFrame, blueprint: CharacterBlueprint, { silhouette = 0x8fb8ff, line }: { silhouette?: number; line?: number } = {}) {
    this.#frame = frame;
    this.#height = standing(frame);
    this.model = new CharacterModel(blueprint, { outline: 0.0068, silhouette, ...(line === undefined ? {} : { line }) });
    this.#flash = new HitFlash(this.model.material);
    this.root = this.model.root;
    this.body = this.model.mesh;
    this.bones = Object.fromEntries(blueprint.boneNames.map((name) => [name, this.model.bone(name)]));
  }

  /** Quanto o dorso está acima do sítio de repouso, para quem vai sentado nele. */
  get bob(): number {
    return this.#bob;
  }

  get pitch(): number {
    return this.bones.body!.rotation.x;
  }

  flash(color: number): void {
    this.#flash.start(color);
  }

  tint(color: string): void {
    this.model.material.color.set(color);
  }

  /** Desfaz-se: 0 inteiro, 1 já cá não está. */
  dissolve(gone: number): void {
    this.model.dissolve(gone);
  }

  dispose(): void {
    this.model.dispose();
  }

  /** `speed` vai de 0 a 1 a trote e daí para cima a galope. `action: 'reach'` põe-no a pastar. */
  update({ action, speed, progress }: CharacterPose, dt: number): void {
    this.time += dt;
    this.#flash.update(dt);
    const { body, neck, head, tail } = this.bones as Record<'body' | 'neck' | 'head' | 'tail', Bone>;
    const dead = action === 'dead' ? clamp(progress * 2.2, 0, 1) : 0;
    const going = dead ? 0 : Math.min(1, speed * 1.6);
    this.#gallop += (clamp((speed - 0.55) / 0.5, 0, 1) - this.#gallop) * damp(7, dt);
    const run = this.#gallop;
    this.#stride = (this.#stride + dt * this.#frame.cadence * lerp(0.62, 1, run) * Math.max(0.45, Math.min(1.25, speed)) * (going > 0.02 ? 1 : 0)) % 1;

    const roll = Math.sin(this.#stride * TURN - 0.7);
    reach(body, going * run * 0.13 * roll, 0, dead * 1.45, 26, dt);
    let lowest = 0;
    for (const foot of FEET) lowest = Math.max(lowest, this.#step(foot, going, run, dead, body.rotation.x, dt));
    // No meio do galope as quatro patas saem do chão.
    const air = going * (run * 0.2 * Math.max(0, Math.sin(this.#stride * TURN + 1.9)) + (1 - run) * 0.05 * Math.abs(Math.sin(this.#stride * TURN)));
    const height = lerp(lowest, this.#height * 0.3, dead) + air;
    body.position.y += (height - body.position.y) * damp(38, dt);
    this.#bob = body.position.y - this.#height;

    const breathe = Math.sin(this.time * 1.7);
    const graze = action === 'reach' ? 1 : 0;
    reach(neck, going * (0.34 * run - 0.12 * run * roll) + 0.03 * breathe + graze * 1.75, (1 - going) * 0.1 * Math.sin(this.time * 0.5), 0, 9, dt);
    reach(head, -going * run * 0.2 - 0.04 * breathe + graze * 0.35, (1 - going) * 0.16 * Math.sin(this.time * 0.5 + 0.8), 0, 9, dt);
    reach(tail, 0.35 * going + 0.1 * Math.sin(this.time * 6), 0.3 * Math.sin(this.time * 2.6) * (1 - going * 0.6), 0, 12, dt);
  }

  /** Move uma pata e devolve a que altura ela obriga o corpo a estar. */
  #step(foot: Foot, going: number, run: number, dead: number, pitch: number, dt: number): number {
    const leg = legOf(this.#frame, foot);
    const [front, at] = [foot[0] === 'F', (this.#stride - lerp(TROT[foot], GALLOP[foot], run) + 1) % 1];
    // Metade da passada empurra o chão para trás; a outra metade traz a pata, dobrada, para a frente.
    const stance = lerp(0.52, 0.36, run);
    const pushing = at < stance;
    const t = pushing ? at / stance : (at - stance) / (1 - stance);
    const wide = lerp(0.38, 0.74, run) * going;
    const swing = pushing ? lerp(-wide, wide, t) : lerp(wide, -wide, t * t * (3 - 2 * t));
    const lift = pushing ? 0 : Math.sin(t * Math.PI) * going;
    const [a, b, c] = leg.rest;
    const bend = lift * lerp(0.75, 1.3, run);
    const angles: [number, number, number] = front
      ? [a + swing - lift * 0.45, b + bend * 1.25, c + bend * 0.7 - (pushing ? swing * 0.35 : 0)]
      : [a + swing - lift * 0.55, b + bend * 0.95, c - bend * 0.25 - (pushing ? swing * 0.4 : 0)];
    if (dead) for (let i = 0; i < 3; i++) angles[i] = lerp(angles[i]!, [0.5, 0.4, 0.3][i]! * (front ? -1 : 1), dead);
    reach(this.bones[`upper${foot}`]!, angles[0], 0, 0, 34, dt);
    reach(this.bones[`lower${foot}`]!, angles[1], 0, 0, 34, dt);
    reach(this.bones[`hoof${foot}`]!, angles[2], 0, 0, 34, dt);
    let [turn, down] = [pitch, -leg.at[1] * Math.cos(pitch) + leg.at[2] * Math.sin(pitch)];
    (['upper', 'lower', 'hoof'] as const).forEach((bone, i) => {
      turn += this.bones[`${bone}${foot}`]!.rotation.x;
      down += leg.bones[i]! * Math.cos(turn);
    });
    return down;
  }
}
