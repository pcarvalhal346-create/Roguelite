import { AdditiveBlending, Color, DoubleSide, type Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL } from '../assets/materials.ts';
import { GIFTS, wardShare } from '../combat/gifts.ts';
import type { Vec2 } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { Effects } from './effects.ts';

/** O vidro e a guarda são deles: a cor é a do âmbar, longe do azul de Lucius e mais calma do que a do perigo. */
const GLASS = 0xffc9a0;
const BRIGHT = 0xfff0dc;
const HEALING = 0xa8f0b8;

const ball = new SphereGeometry(1, 28, 18);
const disc = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** Um ovo de vidro à volta do corpo, que vai rachando com o que leva. */
class Shell {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  #shown = 0;
  #struck = 0;

  constructor() {
    this.mesh = new Mesh(ball, new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uShown: { value: 0 }, uCracked: { value: 0 }, uStruck: { value: 0 }, uGlass: { value: new Color(GLASS) }, uBright: { value: new Color(BRIGHT) } },
      vertexShader: /* glsl */ `
        varying vec3 vP, vN, vEye;
        void main() {
          vP = position;
          vN = normalize(normalMatrix * normal);
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-view.xyz);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uShown, uCracked, uStruck; uniform vec3 uGlass, uBright;
        varying vec3 vP, vN, vEye;
        ${NOISE_GLSL}
        void main() {
          float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vEye)))), 2.2);
          vec2 at = vec2(atan(vP.x, vP.z) * 1.6, vP.y * 2.6);
          // As rachas são onde o ruído passa por meio: finas, e cada vez mais.
          float vein = abs(noise(at * 2.1 + 3.0) - 0.5) + abs(noise(at * 4.7) - 0.5) * 0.45;
          float crack = smoothstep(0.02 + uCracked * 0.075, 0.0, vein) * smoothstep(0.02, 0.2, uCracked);
          float glint = smoothstep(0.66, 0.8, fbm(at * 0.7 + vec2(uTime * 0.16, -uTime * 0.1)));
          vec3 light = uGlass * (0.05 + rim * 0.85) + uBright * (crack * 0.9 + glint * (0.05 + rim * 0.3) + uStruck * (0.14 + rim * 0.9));
          gl_FragColor = vec4(light * uShown, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false,
    }));
    this.mesh.renderOrder = 4;
  }

  strike(): void {
    this.#struck = 1;
  }

  update(time: number, dt: number, at: Vec2, { config: { height, radius } }: Enemy, ward: number): void {
    this.#shown += ((ward > 0 ? 1 : 0) - this.#shown) * Math.min(1, dt * 9);
    this.#struck = Math.max(0, this.#struck - dt * 5);
    this.mesh.visible = this.#shown > 0.02;
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uShown!.value = this.#shown;
    u.uCracked!.value = 1 - ward;
    u.uStruck!.value = this.#struck;
    const wide = Math.max(radius * 1.7, height * 0.46) * (1.12 - this.#shown * 0.12 + this.#struck * 0.03);
    this.mesh.scale.set(wide, height * 0.6, wide);
    this.mesh.position.set(at.x, height * 0.5, at.z);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

/** O círculo de quem protege os outros: um aro tracejado, sem chão pintado, para ninguém o tomar por um golpe. */
class Ring {
  readonly mesh = new Mesh(disc, new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShown: { value: 0 }, uGlass: { value: new Color(GLASS) } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uShown; uniform vec3 uGlass; varying vec2 vP;
      void main() {
        float far = length(vP);
        float around = atan(vP.x, vP.y) / 6.28318;
        float dash = smoothstep(0.24, 0.3, abs(fract(around * 24.0 + uTime * 0.25) - 0.5));
        float line = smoothstep(0.03, 0.008, abs(far - 0.965)) * dash + smoothstep(0.012, 0.0, abs(far - 0.915)) * 0.5;
        float veil = smoothstep(0.55, 0.96, far) * step(far, 0.965) * 0.1;
        gl_FragColor = vec4(uGlass * (line * 0.95 + veil) * uShown, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  }));
  #shown = 0;

  constructor() {
    this.mesh.scale.setScalar(GIFTS.sheltering.radius);
    this.mesh.renderOrder = 2;
  }

  update(time: number, dt: number, at: Vec2, on: boolean): void {
    this.#shown += ((on ? 1 : 0) - this.#shown) * Math.min(1, dt * 5);
    this.mesh.visible = this.#shown > 0.02;
    this.mesh.position.set(at.x, 0.12, at.z);
    this.mesh.material.uniforms.uTime!.value = time;
    this.mesh.material.uniforms.uShown!.value = this.#shown;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

/** O que se vê dos dons de quem os tem. */
export class GiftView {
  readonly #fx: Effects;
  readonly #parent: Group;
  readonly #shells = new Map<Enemy, Shell>();
  readonly #rings = new Map<Enemy, Ring>();

  constructor(fx: Effects, parent: Group) {
    this.#fx = fx;
    this.#parent = parent;
  }

  clear(): void {
    for (const part of [...this.#shells.values(), ...this.#rings.values()]) part.dispose();
    this.#shells.clear();
    this.#rings.clear();
  }

  strike(enemy: Enemy): void {
    this.#shells.get(enemy)?.strike();
  }

  /** O vidro parte-se em bocados que caem. */
  break(at: Vec2, height: number): void {
    const point = { x: at.x, y: height * 0.5, z: at.z };
    this.#fx.wave(at, 2.6, BRIGHT, GLASS, 0.35);
    this.#fx.light(at, 1.4, GLASS, 6, 7, 0.4);
    this.#fx.particles.emit({ at: point, shape: 'shard', count: 34, color: BRIGHT, fade: GLASS, force: 1.3, size: [0.1, 0.28], life: [0.45, 0.9], radius: height * 0.35, speed: [3, 8], gravity: 13, drag: 1.4 });
    this.#fx.particles.emit({ at: point, shape: 'spark', count: 14, color: BRIGHT, fade: GLASS, force: 1.6, size: [0.09, 0.16], life: [0.2, 0.4], speed: [6, 13], drag: 4 });
  }

  /** Dobra-se aqui e desdobra-se ali. */
  skip(from: Vec2, to: Vec2, height: number): void {
    this.#fx.streak(from, to, height * 0.5, { core: BRIGHT, edge: GLASS, thread: GLASS, width: 0.8, force: 0.9 }, 0.35);
    this.#fx.wave(from, 1.7, GLASS, GLASS, 0.3, { inward: true, force: 0.8 });
    this.#fx.wave(to, 2.1, BRIGHT, GLASS, 0.36);
    this.#fx.flash(to, height * 0.55, GLASS, 1.9, 0.22);
  }

  update(time: number, dt: number, enemies: Iterable<readonly [Enemy, { position: Vec2; visible: boolean }]>): void {
    const here = new Set<Enemy>();
    for (const [enemy, { position, visible }] of enemies) {
      if (enemy.gifts.size === 0) continue;
      here.add(enemy);
      const up = enemy.solid && visible;
      if (enemy.gifts.has('warded')) this.#part(this.#shells, enemy, () => new Shell()).update(time, dt, position, enemy, up ? wardShare(enemy) : 0);
      if (enemy.gifts.has('sheltering')) this.#part(this.#rings, enemy, () => new Ring()).update(time, dt, position, up && enemy.engaged);
      if (!up || dt === 0) continue;
      const { height, radius } = enemy.config;
      if (enemy.mending && Math.random() < dt * 14) {
        this.#fx.particles.emit({ at: { x: position.x, y: 0.2, z: position.z }, shape: 'star', count: 1, color: HEALING, force: 1.2, size: [0.16, 0.26], life: [0.7, 1.1], radius: radius * 1.3, speed: [0.8, 1.6], dir: { x: 0, y: 1, z: 0 }, spread: 0.1, gravity: -1 });
      }
      if (enemy.gifts.has('quickened') && enemy.state === 'chase' && Math.random() < dt * 22) {
        this.#fx.particles.emit({ at: { x: position.x, y: height * 0.45, z: position.z }, shape: 'spark', count: 1, color: GLASS, force: 0.9, size: [0.07, 0.13], life: [0.25, 0.45], radius: radius * 0.9, speed: [0.2, 0.8] });
      }
    }
    for (const parts of [this.#shells, this.#rings]) for (const [enemy, part] of parts) if (!here.has(enemy)) (part.dispose(), parts.delete(enemy));
  }

  #part<T extends Shell | Ring>(parts: Map<Enemy, T>, enemy: Enemy, make: () => T): T {
    let part = parts.get(enemy);
    if (!part) {
      part = make();
      parts.set(enemy, part);
      this.#parent.add(part.mesh);
    }
    return part;
  }
}
