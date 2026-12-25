import { AdditiveBlending, type BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, type Sprite, TorusGeometry } from 'three';
import { arcOutline, bevelBox, bevelPrism, lathe, part, taperedTube } from '../assets/geometry.ts';
import { PALETTE } from '../assets/palette.ts';
import { clamp, lerpVec } from '../core/math.ts';
import type { Slot } from '../hero/items.ts';
import type { Drop } from '../world/world.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { solid } from './tokens.ts';

/** A luz de cada raridade: o mesmo que se vê no caderno. */
export const RARITY_LIGHT = [0xd8d2e8, 0x8fe6a0, 0x7cbcff, 0xc79bff, PALETTE.goldBright] as const;

const TURN = Math.PI * 2;
/** Quanto demora a peça a pousar, a que altura salta, e quantas voltas dá. */
const LEAP = { time: 0.55, height: 2.1, spins: 1.5 };
/** Altura do feixe por raridade. As comuns não têm: quem passa por elas nem olha. */
const BEAM = [0, 1.5, 3, 5.4, 10] as const;

/** Cada peça vê-se pelo que é, com a cor da raridade no pormenor. */
const MODELS: Record<Slot, (hue: number) => BufferGeometry[]> = {
  weapon: (hue) => [
    part(bevelPrism([[-0.05, -0.1], [0.07, -0.1], [0.13, 0.5], [0.03, 0.98], [-0.09, 0.46]], 0.06, 0.015), 0xdfe6f5, { metal: 0.9, at: [0, 0, -0.03] }),
    part(bevelPrism(arcOutline(0.13, 0.19, 0, TURN * 0.999, 18), 0.07, 0.012), hue, { at: [0, -0.2, -0.035], glow: 0.4 }),
    part(new CylinderGeometry(0.035, 0.045, 0.34, 7), PALETTE.timber, { at: [0, -0.5, 0] }),
  ],
  coat: (hue) => [
    part(bevelBox(0.72, 0.2, 0.52, 0.07), 0x4a4a8c, { at: [0, 0, 0], top: 0x6f70b8 }),
    part(bevelBox(0.62, 0.14, 0.44, 0.05), 0x3a3874, { at: [0, 0.16, 0], top: 0x5a5aa0 }),
    part(bevelBox(0.1, 0.38, 0.55, 0.02), hue, { at: [0, 0.07, 0], glow: 0.3 }),
    part(bevelPrism(arcOutline(0.07, 0.12, 0, TURN * 0.999, 12), 0.04, 0.008), PALETTE.gold, { at: [0, 0.27, 0.02], rotate: [-Math.PI / 2, 0, 0], metal: 1 }),
  ],
  hood: (hue) => [
    part(lathe([[0.36, -0.14], [0.38, 0.02], [0.3, 0.24], [0.16, 0.38], [0, 0.42]], 14), 0x423f84, { top: 0x6f70b8 }),
    part(new TorusGeometry(0.36, 0.05, 6, 22), hue, { at: [0, -0.12, 0], rotate: [Math.PI / 2, 0, 0], glow: 0.35 }),
  ],
  boots: (hue) => [-1, 1].flatMap((side) => [
    part(bevelBox(0.2, 0.42, 0.22, 0.05), 0x5c4150, { at: [side * 0.17, 0.12, -0.06], top: 0x8a6672 }),
    part(bevelBox(0.21, 0.16, 0.42, 0.05), 0x4a3444, { at: [side * 0.17, -0.12, 0.05] }),
    part(bevelBox(0.23, 0.07, 0.25, 0.02), hue, { at: [side * 0.17, 0.27, -0.06], glow: 0.35 }),
  ]),
  ring: (hue) => [
    part(new TorusGeometry(0.22, 0.055, 8, 26), PALETTE.gold, { metal: 1, top: PALETTE.goldBright }),
    part(bevelBox(0.18, 0.16, 0.16, 0.05), hue, { at: [0, 0.27, 0], glow: 0.7 }),
  ],
  amulet: (hue) => [
    part(new TorusGeometry(0.28, 0.022, 6, 28), PALETTE.gold, { metal: 1, at: [0, 0.2, 0] }),
    part(bevelPrism(arcOutline(0.1, 0.17, 0, TURN * 0.999, 18), 0.06, 0.012), PALETTE.goldBright, { metal: 1, at: [0, -0.2, -0.03] }),
    part(new CylinderGeometry(0.1, 0.1, 0.05, 16), hue, { at: [0, -0.2, 0], rotate: [Math.PI / 2, 0, 0], glow: 0.7 }),
    part(taperedTube([[0, -0.08, 0], [0, -0.03, 0]], () => 0.03, { segments: 2, sides: 5 }), PALETTE.gold, { metal: 1 }),
  ],
};

/** O raio de uma coluna de luz que se desfaz para cima e para os lados. Uma só placa, sempre de frente. */
function beamMaterial(color: number, force: number): ShaderMaterial {
  // Na borda da placa o `vUv` pode passar um nada de 0 a 1. A potência de um número negativo não existe, e um pixel assim espalha-se em branco pelo brilho todo.
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color(color) }, uShown: { value: 0 }, uTime: { value: 0 }, uForce: { value: force } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Vira-se para a câmara só à volta do eixo de pé.
        vec4 centre = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
        centre.x += position.x;
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec3 uColor; uniform float uShown; uniform float uTime; uniform float uForce;
      void main() {
        float side = abs(vUv.x - 0.5) * 2.0;
        float core = pow(max(0.0, 1.0 - side * 3.2), 1.6);
        float halo = pow(max(0.0, 1.0 - side), 2.6) * 0.42;
        float rise = 0.86 + 0.14 * sin(vUv.y * 16.0 - uTime * 4.0);
        float fade = pow(max(0.0, 1.0 - vUv.y), 1.35) * smoothstep(0.0, 0.03, vUv.y);
        float alpha = (core + halo) * rise * fade * uShown * uForce;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.55), alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
  });
}

/** Uma peça no chão: salta de quem a largou, pousa, e fica a brilhar conforme o que vale. */
export class Loot {
  readonly root = new Group();
  readonly #drop: Drop;
  readonly #body: Group;
  readonly #glow: Sprite;
  readonly #beam: Mesh<PlaneGeometry, ShaderMaterial> | null;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #waste: { dispose(): void }[];

  constructor(drop: Drop) {
    this.#drop = drop;
    const { slot, rarity } = drop.item;
    const color = RARITY_LIGHT[rarity]!;
    const { group, waste } = solid(MODELS[slot](color), 0.02);
    this.#body = group;
    this.#body.scale.setScalar(1.05 + rarity * 0.06);
    this.#glow = glowSprite(color, 1.6 + rarity * 0.45, 0);
    this.#pool = new Mesh(new PlaneGeometry(1.8 + rarity * 0.5, 1.8 + rarity * 0.5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
    this.#pool.position.y = 0.1;
    const tall = BEAM[rarity]!;
    this.#beam = tall ? new Mesh(new PlaneGeometry(0.7 + rarity * 0.16, tall).translate(0, tall / 2, 0), beamMaterial(color, 0.5 + rarity * 0.13)) : null;
    if (this.#beam) {
      this.#beam.frustumCulled = false;
      this.#beam.renderOrder = 3;
      this.root.add(this.#beam);
      waste.push(this.#beam.geometry, this.#beam.material);
    }
    this.#waste = [...waste, this.#glow.material, this.#pool.geometry, this.#pool.material];
    this.root.add(this.#body, this.#glow, this.#pool);
  }

  update(time: number): void {
    const { from, at, age, item } = this.#drop;
    const t = clamp(age / LEAP.time, 0, 1);
    const landed = clamp((age - LEAP.time) / 0.4, 0, 1);
    const { x, z } = lerpVec(from, at, 1 - (1 - t) ** 1.4);
    this.root.position.set(x, 0, z);
    // Ao pousar ainda dá um saltinho.
    const hop = landed > 0 && landed < 1 ? Math.sin(landed * Math.PI) * 0.22 : 0;
    const lift = 4 * LEAP.height * t * (1 - t) + 0.45 + hop + landed * Math.sin(time * 2 + at.x) * 0.06;
    this.#body.position.y = this.#glow.position.y = lift;
    this.#body.rotation.y = time * 1.1 + (1 - t) * TURN * LEAP.spins;
    this.#body.rotation.z = (1 - t) * TURN * 0.6 + 0.16;
    this.#glow.material.opacity = 0.35 + 0.1 * item.rarity * landed + 0.08 * Math.sin(time * 3 + at.z);
    this.#pool.material.opacity = landed * (0.22 + 0.07 * item.rarity);
    if (!this.#beam) return;
    this.#beam.material.uniforms.uShown!.value = landed;
    this.#beam.material.uniforms.uTime!.value = time;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.#waste) thing.dispose();
  }
}
