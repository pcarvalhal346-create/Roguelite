import { type BufferGeometry, CylinderGeometry, Group, Mesh, SphereGeometry, type Sprite, TorusGeometry } from 'three';
import { bevelBox, bevelPrism, lathe, merge, part, taperedTube, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import type { AmbushConfig, BirdConfig, KeepsakeConfig } from '../config/index.ts';
import { damp } from '../core/math.ts';
import { glowSprite } from './glow.ts';
import { inTheAir } from './mist.ts';

const METAL = { metal: 1, top: PALETTE.goldBright } as const;

export function solid(pieces: BufferGeometry[], width = 0.026): { group: Group; waste: { dispose(): void }[] } {
  const geometry = withOutlineNormals(merge(pieces));
  const [paint, line] = [inTheAir(toonMaterial({ rimStrength: 0.6 })), inTheAir(outlineMaterial(width))];
  const body = new Mesh(geometry, paint);
  body.castShadow = body.receiveShadow = true;
  const group = new Group();
  group.add(body, new Mesh(geometry, line));
  return { group, waste: [geometry, paint, line] };
}

/** Um sino de rua por tocar. Quem chega perto acorda quem o guarda; depois de o guardarem, balança de vez. */
export class Belfry {
  readonly root = new Group();
  readonly #bell = new Group();
  readonly #glow: Sprite;
  readonly #waste: { dispose(): void }[];
  #swing = 0;
  #lit = 0;

  constructor({ at }: AmbushConfig) {
    const frame = solid([
      part(new CylinderGeometry(1.15, 1.3, 0.22, 8), PALETTE.stoneDark, { at: [0, 0.1, 0], top: PALETTE.stone[1] }),
      ...[-1, 1].flatMap((side) => [
        part(taperedTube([[side * 0.95, 0.1, 0], [side * 0.86, 1.4, 0], [side * 0.7, 2.6, 0]], (t) => 0.13 - 0.03 * t, { segments: 6, sides: 7 }), PALETTE.timber, { top: PALETTE.barkLight }),
        part(taperedTube([[side * 0.86, 1.7, 0], [side * 0.5, 2.3, 0], [side * 0.16, 2.6, 0]], () => 0.06, { segments: 5, sides: 5 }), PALETTE.timber),
      ]),
      part(bevelBox(1.95, 0.2, 0.26, 0.04), PALETTE.timber, { at: [0, 2.66, 0], top: PALETTE.barkLight }),
      part(bevelPrism([[-1.2, 0], [1.2, 0], [0, 0.55]], 0.7, 0.03), PALETTE.roof, { at: [0, 2.78, -0.35], top: PALETTE.roofLight }),
    ]);
    const bell = solid([
      part(lathe([[0.52, -1.02], [0.46, -0.86], [0.34, -0.5], [0.28, -0.2], [0.14, -0.06], [0, -0.05]], 20), PALETTE.brass, METAL),
      part(new TorusGeometry(0.51, 0.035, 6, 24), PALETTE.goldBright, { at: [0, -1, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
      part(new CylinderGeometry(0.03, 0.03, 0.9, 6), PALETTE.iron, { at: [0, -0.66, 0], metal: 0.6 }),
      part(new SphereGeometry(0.11, 10, 8), PALETTE.iron, { at: [0, -1.14, 0], metal: 0.6 }),
      part(new TorusGeometry(0.09, 0.03, 6, 12), PALETTE.iron, { metal: 0.6 }),
    ]);
    this.#bell.position.y = 2.52;
    this.#bell.add(bell.group);
    this.#glow = glowSprite(PALETTE.gold, 3.4, 0.2);
    this.#glow.position.y = 1.8;
    this.#waste = [...frame.waste, ...bell.waste, this.#glow.material];
    this.root.position.set(at.x, 0, at.z);
    // De frente para a câmara.
    this.root.rotation.y = Math.PI / 4;
    this.root.add(frame.group, this.#bell, this.#glow);
  }

  /** `silent` à espera, `woken` com gente em cima dele, `rung` já tocado. */
  update(time: number, dt: number, state: 'silent' | 'woken' | 'rung'): void {
    const pull = { silent: 0, woken: 0.07, rung: 0.62 }[state];
    this.#swing += (pull - this.#swing) * damp(state === 'rung' ? 5 : 2, dt);
    if (state === 'rung') this.#swing *= 0.9985;
    this.#bell.rotation.z = Math.sin(time * 4.4) * this.#swing;
    this.#lit += ((state === 'rung' ? 1 : 0) - this.#lit) * damp(2, dt);
    this.#glow.material.opacity = 0.16 + 0.06 * Math.sin(time * 2) + 0.34 * this.#lit;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}

const [PAPER, FOLD] = [0xfff4dc, 0xe2cfae];

/** As dobras de um pássaro de papel, a olhar para +z. */
export const birdPieces = (): BufferGeometry[] => [
  part(bevelPrism([[-0.34, 0], [0.1, 0.12], [0.44, 0.05], [0.1, -0.1]], 0.1, 0.02), PAPER, { rotate: [0, -Math.PI / 2, 0], at: [0.05, 0, 0], glow: 0.22 }),
  ...[-1, 1].map((side) => part(bevelPrism([[0, -0.16], [0, 0.14], [0.62, 0.3], [0.5, 0.02]], 0.012, 0.003), side > 0 ? PAPER : FOLD, { rotate: [-Math.PI / 2, side > 0 ? 0.42 : Math.PI - 0.42, 0], at: [0, 0.05, 0], glow: 0.22 })),
  part(bevelPrism([[0, 0], [0.2, 0.26], [0.26, 0.2], [0.1, -0.04]], 0.04, 0.008), FOLD, { rotate: [0, -Math.PI / 2, 0], at: [0.02, 0.04, 0.24] }),
  part(bevelPrism([[0, 0], [-0.3, 0.2], [-0.24, -0.04]], 0.03, 0.006), FOLD, { rotate: [0, -Math.PI / 2, 0], at: [0.015, 0.02, -0.24] }),
];

/** Pássaro dobrado em papel, a pairar onde alguém o escondeu. */
export class PaperBird {
  readonly root = new Group();
  readonly #body: Group;
  readonly #glow: Sprite;
  readonly #waste: { dispose(): void }[];
  #gone = 0;

  constructor({ at }: BirdConfig) {
    const { group, waste } = solid(birdPieces(), 0.014);
    this.#body = group;
    this.#glow = glowSprite(0xffe9b0, 1.9, 0.5);
    this.#waste = [...waste, this.#glow.material];
    this.root.position.set(at.x, 0, at.z);
    this.root.add(group, this.#glow);
  }

  update(time: number, dt: number, found: boolean): void {
    if (found) this.#gone = Math.min(1, this.#gone + dt * 0.7);
    this.root.visible = this.#gone < 1;
    if (!this.root.visible) return;
    // Encontrado, levanta voo.
    const rise = this.#gone ** 2 * 7;
    this.#body.position.y = this.#glow.position.y = 1.05 + Math.sin(time * 1.7) * 0.12 + rise;
    this.#body.rotation.set(-0.25 - this.#gone * 0.5, time * (0.5 + this.#gone * 7), Math.sin(time * 1.3) * 0.12);
    this.#glow.material.opacity = (0.4 + 0.16 * Math.sin(time * 2.4)) * (1 - this.#gone);
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}

/** Um embrulho com fita: uma coisa que é de alguém, à espera de ser levada para casa. */
export class Keepsake {
  readonly root = new Group();
  readonly #body: Group;
  readonly #glow: Sprite;
  readonly #waste: { dispose(): void }[];
  #gone = 0;
  #free = 0;

  constructor({ at }: KeepsakeConfig) {
    const [paper, ribbon] = [0xd9bd90, 0x7d6bff];
    const { group, waste } = solid([
      part(bevelBox(0.62, 0.36, 0.46, 0.05), paper, { top: 0xf3dfba, glow: 0.12 }),
      part(bevelBox(0.09, 0.385, 0.485, 0.02), ribbon, { top: 0xb8abff, glow: 0.35 }),
      part(bevelBox(0.645, 0.385, 0.09, 0.02), ribbon, { top: 0xb8abff, glow: 0.35 }),
      ...[-1, 1].map((side) => part(new TorusGeometry(0.1, 0.03, 6, 14), ribbon, { at: [side * 0.1, 0.23, 0], rotate: [0.35, side * 0.5, side * 0.5], scale: [1.15, 0.72, 1], glow: 0.4 })),
      part(bevelPrism([[0, -0.07], [0.2, -0.07], [0.26, 0], [0.2, 0.07], [0, 0.07]], 0.012, 0.003), 0xfff4dc, { at: [0.2, 0.2, 0.2], rotate: [-1.1, 0.3, 0.2], glow: 0.3 }),
    ], 0.02);
    this.#body = group;
    this.#glow = glowSprite(PALETTE.gold, 3, 0.4);
    this.#waste = [...waste, this.#glow.material];
    this.root.position.set(at.x, 0, at.z);
    this.root.add(group, this.#glow);
  }

  /** `free`: já ninguém o guarda. */
  update(time: number, dt: number, free: boolean, found: boolean): void {
    if (found) this.#gone = Math.min(1, this.#gone + dt * 1.4);
    this.#free += ((free ? 1 : 0) - this.#free) * damp(3, dt);
    this.root.visible = this.#gone < 1;
    if (!this.root.visible) return;
    const lift = this.#free * (0.38 + Math.sin(time * 1.8) * 0.07);
    this.#body.position.y = 0.24 + lift + this.#gone * 1.1;
    this.#body.rotation.y = 0.5 + time * 0.55 * this.#free + this.#gone * 5;
    this.#body.scale.setScalar(Math.max(0.001, 1 - this.#gone ** 2));
    this.#glow.position.y = 0.6 + lift + this.#gone;
    this.#glow.material.opacity = (0.14 + this.#free * (0.36 + 0.12 * Math.sin(time * 2.4))) * (1 - this.#gone) + Math.sin(this.#gone * Math.PI) * 0.8;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}
