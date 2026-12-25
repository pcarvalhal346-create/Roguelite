import { type BufferGeometry, CylinderGeometry, Group, Mesh, TorusGeometry } from 'three';
import type { Trade } from '../world/harvest.ts';
import { bevelPrism, merge, part, withOutlineNormals } from './geometry.ts';
import { outlineMaterial, toonMaterial } from './materials.ts';
import { PALETTE } from './palette.ts';

const [WOOD, WOOD_LIGHT] = [0x5b3a2c, 0xa87850];
const [STEEL, STEEL_LIGHT] = [0x6f7fae, 0xe6efff];
const { brass: BRASS, goldBright: BRIGHT, time: EDGE, timeBright: SHINE } = PALETTE;

/** Um cabo com virolas. A mão fica na origem, e a cabeça para +Y. */
const haft = (from: number, to: number, thick = 0.024): BufferGeometry[] => [
  part(new CylinderGeometry(thick, thick * 1.15, to - from, 8), WOOD, { at: [0, (from + to) / 2, 0], top: WOOD_LIGHT }),
  ...[from + 0.03, to - 0.05].map((y) => part(new CylinderGeometry(thick * 1.5, thick * 1.5, 0.045, 8), BRASS, { at: [0, y, 0], top: BRIGHT, metal: 1 })),
];

/** O gume aponta sempre para +X. São pesadas de cabeça, para se lerem de cima. */
const MODELS: Record<Trade, () => BufferGeometry[]> = {
  mine: () => [
    ...haft(-0.34, 0.6),
    part(bevelPrism([[0.44, -0.14], [0.3, 0.02], [0.08, 0.1], [-0.08, 0.1], [-0.27, 0.03], [-0.36, -0.08], [-0.24, -0.02], [-0.07, 0.01], [0.07, 0.01], [0.27, -0.05]], 0.07, 0.014), STEEL, { at: [0, 0.55, 0], top: STEEL_LIGHT, metal: 1 }),
    part(bevelPrism([[0.45, -0.15], [0.36, -0.03], [0.3, -0.05]], 0.05, 0.008), EDGE, { at: [0.012, 0.55, 0], top: SHINE, glow: 0.9 }),
    part(new CylinderGeometry(0.05, 0.05, 0.1, 10), BRASS, { at: [0, 0.6, 0], rotate: [Math.PI / 2, 0, 0], top: BRIGHT, metal: 1 }),
  ],
  chop: () => [
    ...haft(-0.36, 0.6),
    part(bevelPrism([[-0.1, 0.09], [0.05, 0.08], [0.2, 0.17], [0.27, 0], [0.22, -0.17], [0.05, -0.06], [-0.1, -0.07]], 0.075, 0.016), STEEL, { at: [0, 0.5, 0], top: STEEL_LIGHT, metal: 1 }),
    part(bevelPrism([[0.2, 0.18], [0.285, 0.1], [0.305, 0], [0.285, -0.1], [0.22, -0.18], [0.25, 0]], 0.04, 0.008), EDGE, { at: [0, 0.5, 0], top: SHINE, glow: 0.9 }),
    part(new CylinderGeometry(0.045, 0.045, 0.1, 10), BRASS, { at: [0, 0.5, 0], rotate: [Math.PI / 2, 0, 0], top: BRIGHT, metal: 1 }),
  ],
  reap: () => [
    ...haft(-0.14, 0.2, 0.027),
    // Uma foice em meia-lua, com o gume por dentro.
    part(new TorusGeometry(0.26, 0.03, 6, 22, Math.PI * 1.15).scale(1, 1, 0.45), STEEL, { at: [0.19, 0.36, 0], rotate: [0, 0, -0.55], top: STEEL_LIGHT, metal: 1 }),
    part(new TorusGeometry(0.232, 0.012, 5, 22, Math.PI * 1.1).scale(1, 1, 0.5), EDGE, { at: [0.19, 0.36, 0], rotate: [0, 0, -0.52], top: SHINE, glow: 0.9 }),
  ],
  shear: () => [
    part(new TorusGeometry(0.075, 0.02, 6, 16, Math.PI * 1.2), BRASS, { at: [0, -0.05, 0], rotate: [0, 0, Math.PI * 0.9], top: BRIGHT, metal: 1 }),
    ...[-1, 1].flatMap((side) => [
      part(bevelPrism([[side * 0.02, 0], [side * 0.075, 0.03], [side * 0.07, 0.22], [side * 0.015, 0.4], [side * 0.005, 0.1]], 0.03, 0.006), STEEL, { at: [0, 0, 0], rotate: [0, 0, -side * 0.1], top: STEEL_LIGHT, metal: 1 }),
      part(bevelPrism([[side * 0.004, 0.08], [side * 0.022, 0.1], [side * 0.02, 0.38]], 0.034, 0.004), EDGE, { at: [0, 0, 0], rotate: [0, 0, -side * 0.1], top: SHINE, glow: 0.8 }),
    ]),
  ],
};

/** Maiores do que seriam: a esta distância é a cabeça da ferramenta que diz o que ele está a fazer. */
const BIG = 1.28;
const made: Partial<Record<Trade, BufferGeometry>> = {};

/** A ferramenta que aparece na mão de Lucius enquanto trabalha. */
export class Tool {
  readonly root = new Group();
  readonly #paint = toonMaterial({ rimStrength: 0.7 });
  readonly #line = outlineMaterial(0.011);
  readonly #body = new Mesh(undefined, this.#paint);
  readonly #edge = new Mesh(undefined, this.#line);
  #shown = 0;

  constructor() {
    this.#body.castShadow = true;
    this.root.add(this.#body, this.#edge);
    this.root.visible = false;
  }

  /** `trade` a `null` arruma-a. Aparece e some num instante: é feita de tempo. */
  hold(trade: Trade | null, dt: number): number {
    if (trade) this.#body.geometry = this.#edge.geometry = made[trade] ??= withOutlineNormals(merge(MODELS[trade]()));
    this.#shown += ((trade ? 1 : 0) - this.#shown) * (1 - Math.exp(-(trade ? 16 : 26) * dt));
    this.root.visible = this.#shown > 0.04;
    this.root.scale.setScalar(Math.max(0.001, this.#shown * BIG));
    return this.#shown;
  }

  dispose(): void {
    this.#paint.dispose();
    this.#line.dispose();
  }
}
