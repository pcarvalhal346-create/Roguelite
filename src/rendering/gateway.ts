import { type BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, type Sprite } from 'three';
import { GATE, gateLeaf, gateLight, gateLock, gatePosts, lampAt, lanternGlass } from '../assets/gates.ts';
import { PALETTE } from '../assets/palette.ts';
import type { PassageConfig } from '../config/index.ts';
import { add, damp, fromAngle, scale, type Vec2 } from '../core/math.ts';
import { glowSprite } from './glow.ts';
import { CaveMouth } from './landmarks.ts';
import { createBank } from './mist.ts';
import { solid } from './tokens.ts';

/** Até onde abrem os batentes, em radianos. */
const WIDE = 1.75;
/** A boca de uma escada fica encostada à borda, do lado de fora. */
const SUNK = 0.35;

/** Uma saída que se faz a pé: fechada enquanto alguém a guarda, e aberta a partir daí. */
export interface Exit {
  readonly root: Group;
  /** De 0, fechada, a 1, aberta. */
  readonly open: number;
  update(time: number, dt: number, open: boolean): void;
  reset(): void;
  dispose?(): void;
}

/** Um portão ao cimo de uma estrada que se perde na névoa. */
export class Gateway implements Exit {
  readonly root = new Group();
  readonly #leaves: Group[];
  readonly #lamps: Sprite[];
  readonly #glass: MeshBasicMaterial;
  readonly #face = new MeshBasicMaterial();
  readonly #light: Color;
  readonly #bank: ReturnType<typeof createBank>;
  #open: number;
  readonly #start: number;

  /** `start`: um portão por onde se acabou de chegar já está aberto. `thick`: quanta névoa há ao fundo da estrada. */
  constructor({ at, facing, reach }: PassageConfig, look: string, random: () => number, start = 0, thick = 1) {
    this.#open = this.#start = start;
    this.root.position.set(at.x, 0, at.z);
    this.root.rotation.y = facing;
    this.#light = new Color(gateLight(look));
    this.root.add(solid(gatePosts(look, random), 0.03).group);
    this.#glass = new MeshBasicMaterial();
    this.#lamps = [-1, 1].map((side) => {
      const glass = new Mesh<BufferGeometry, MeshBasicMaterial>(lanternGlass(), this.#glass);
      glass.position.set(...lampAt(side));
      const glow = glowSprite(gateLight(look), 3.2, 0);
      glow.position.set(...lampAt(side));
      this.root.add(glass, glow);
      return glow;
    });
    this.#leaves = [-1, 1].map((side) => {
      const leaf = solid(gateLeaf(look, side, random), 0.022).group;
      leaf.position.x = side * (GATE.half - 0.1);
      this.root.add(leaf);
      return leaf;
    });
    const lock = solid(gateLock(), 0.02).group;
    const face = new Mesh(lanternGlass().rotateX(Math.PI / 2).scale(1.5, 1.5, 0.16), this.#face);
    face.position.z = -0.03;
    lock.add(face);
    lock.position.set(GATE.half - 0.24, 0.98, -0.13);
    this.#leaves[0]!.add(lock);
    this.#bank = createBank(reach, random, thick);
    this.root.add(this.#bank.mesh);
    this.#show(0);
  }

  get open(): number {
    return this.#open;
  }

  update(time: number, dt: number, open: boolean): void {
    this.#open += ((open ? 1 : 0) - this.#open) * damp(2.6, dt);
    this.#show(time);
  }

  #show(time: number): void {
    const open = this.#open;
    // Abre depressa, passa um pouco e volta: tem peso.
    const swing = WIDE * (open + 0.12 * Math.sin(open * Math.PI));
    this.#leaves.forEach((leaf, i) => (leaf.rotation.y = (i ? 1 : -1) * swing));
    const flame = 0.92 + 0.05 * Math.sin(time * 7.3) + 0.04 * Math.sin(time * 11.9);
    this.#glass.color.set(PALETTE.iron).lerp(this.#light, 0.12 + 0.88 * open);
    for (const lamp of this.#lamps) lamp.material.opacity = (0.06 + 0.46 * open) * flame;
    this.#face.color.set(PALETTE.gold).lerp(new Color(PALETTE.time), open);
    this.#bank.update(open);
  }

  reset(): void {
    this.#open = this.#start;
  }
}

/** Uma escada para o andar de baixo. */
export class Stairway implements Exit {
  readonly root = new Group();
  readonly #mouth: CaveMouth;
  #open = 0;

  constructor({ at, facing }: PassageConfig, tones: { rock: number; rockTop: number }) {
    const spot: Vec2 = add(at, scale(fromAngle(facing), SUNK));
    this.#mouth = new CaveMouth({ model: 'mouth', a: spot, radius: 1.9, height: 3.4, facing: (facing * 180) / Math.PI + 180 }, tones);
    this.root.add(this.#mouth.root);
  }

  get open(): number {
    return this.#open;
  }

  update(time: number, dt: number, open: boolean): void {
    this.#open += ((open ? 1 : 0) - this.#open) * damp(2, dt);
    this.#mouth.update(time, dt, !open);
  }

  reset(): void {
    this.#open = 0;
  }

  dispose(): void {
    this.#mouth.dispose();
  }
}
