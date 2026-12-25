import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { fan } from '../ai/enemy-brain.ts';
import type { Hazard } from '../combat/hazards.ts';
import type { ChargeAttack, ConeAttack, ShotAttack } from '../config/index.ts';
import type { ActiveAttack, Enemy } from '../entities/enemy.ts';
import { angleOf, type Vec2 } from '../core/math.ts';
import { PALETTE } from '../assets/palette.ts';

const LEVEL = 0.12;
/** Folga à volta da forma para o contorno não ser cortado. */
const MARGIN = 0.3;

type Shape = ConeAttack | ChargeAttack | ShotAttack;
const drawn = (config: ActiveAttack['config']): config is Shape => config.kind === 'cone' || config.kind === 'charge' || config.kind === 'shot';

/** A cor do perigo, a mesma para todos os avisos; cada ambiente pode puxá-la para onde se leia melhor. */
const DANGER = { value: new Color(PALETTE.danger) };
export const tintDanger = (color: number = PALETTE.danger): void => void DANGER.value.set(color);

/**
 * Área de perigo no chão. O contorno mostra onde o golpe acerta; o enchimento mostra quando.
 * As medidas são as do ataque: o que se vê é o que magoa.
 */
class Telegraph {
  readonly root = new Group();
  readonly #geometry: PlaneGeometry;
  readonly #material: ShaderMaterial;

  constructor(attack: Shape) {
    const cone = attack.kind === 'cone';
    this.#material = new ShaderMaterial({
      uniforms: {
        uCone: { value: cone },
        uReach: { value: attack.reach },
        uHalf: { value: attack.kind === 'cone' ? (attack.angle * Math.PI) / 360 : attack.width / 2 },
        uProgress: { value: 0 },
        uLocked: { value: 0 },
        uFade: { value: 1 },
        uColor: DANGER,
        uHot: { value: new Color(PALETTE.dangerBright) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform bool uCone; uniform float uReach, uHalf, uProgress, uLocked, uFade; uniform vec3 uColor, uHot;
        varying vec2 vP;
        void main() {
          float along, edge;
          if (uCone) {
            along = length(vP);
            float a = abs(atan(vP.x, vP.y));
            edge = min(uReach - along, a < uHalf ? along * sin(min(uHalf - a, 1.57)) : -1.0);
          } else {
            along = vP.y;
            edge = min(uHalf - abs(vP.x), min(vP.y, uReach - vP.y));
          }
          if (edge < 0.0) discard;
          float filled = step(along, uProgress * uReach);
          float front = smoothstep(0.35, 0.0, abs(along - uProgress * uReach)) * step(0.001, uProgress);
          float line = smoothstep(0.1, 0.04, edge);
          float alpha = 0.16 + 0.26 * filled + 0.35 * front + 0.75 * line;
          vec3 color = mix(uColor, uHot, clamp(line * (0.25 + uLocked * 0.6) + front * 0.5, 0.0, 1.0));
          gl_FragColor = vec4(color, min(alpha, 0.95) * uFade);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    });
    const width = (cone ? attack.reach * 2 : attack.width) + MARGIN;
    const depth = (cone ? attack.reach * 2 : attack.reach) + MARGIN;
    const geometry = new PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
    if (!cone) geometry.translate(0, 0, attack.reach / 2);
    this.#geometry = geometry;
    // Um disparo em leque mostra cada linha por onde vai passar alguma coisa.
    for (const offset of attack.kind === 'shot' ? fan(attack.count ?? 1, attack.spread ?? 0) : [0]) {
      const mesh = new Mesh(geometry, this.#material);
      mesh.renderOrder = 2;
      mesh.rotation.y = offset;
      this.root.add(mesh);
    }
  }

  update(attack: ActiveAttack, pos: Vec2): void {
    const u = this.#material.uniforms;
    this.root.position.set(pos.x, LEVEL, pos.z);
    this.root.rotation.y = angleOf(attack.dir);
    const preparing = attack.phase === 'windup';
    const progress = preparing ? Math.min(1, attack.time / attack.config.windup) : 1;
    u.uProgress!.value = progress;
    // Contorno claro: a direção já não muda. É a altura certa para sair.
    u.uLocked!.value = progress >= attack.config.trackFraction ? 1 : 0;
    u.uFade!.value = preparing ? Math.min(1, attack.time / 0.1) : 1;
  }

  dispose(): void {
    this.#geometry.dispose();
    this.#material.dispose();
    this.root.removeFromParent();
  }
}

const disc = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/**
 * Círculo que vai rebentar: um mostrador de perigo. O ponteiro dá a volta enquanto o pavio arde,
 * e quando chega às doze o golpe cai.
 */
class Countdown {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor({ at, radius }: Hazard) {
    this.mesh = new Mesh(disc, new ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 }, uFade: { value: 0 }, uRadius: { value: radius },
        uColor: DANGER, uHot: { value: new Color(PALETTE.dangerBright) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uProgress, uFade, uRadius; uniform vec3 uColor, uHot; varying vec2 vP;
        void main() {
          float r = length(vP);
          if (r > 1.0) discard;
          float unit = 1.0 / uRadius;
          float around = fract(atan(vP.x, -vP.y) / 6.28318 + 1.0);
          float line = smoothstep(0.1, 0.03, (1.0 - r) / unit);
          float inner = smoothstep(0.05, 0.015, abs(r - 0.8) / unit);
          float hour = abs(fract(around * 12.0 + 0.5) - 0.5) / 12.0 * 6.28318 * r / unit;
          float ticks = smoothstep(0.07, 0.03, hour) * step(0.8, r) * step(r, 0.97);
          // O que o ponteiro já varreu fica cheio.
          float swept = step(around, uProgress);
          float hand = smoothstep(0.12, 0.02, abs(around - uProgress) * 6.28318 * r / unit) * step(r, 0.8);
          float close = smoothstep(0.72, 1.0, uProgress);
          float alpha = 0.13 + 0.3 * swept + 0.8 * line + 0.35 * inner + 0.6 * ticks + 0.7 * hand + 0.25 * close;
          vec3 color = mix(uColor, uHot, clamp(line * 0.35 + hand * 0.8 + ticks * swept * 0.6 + close * 0.35, 0.0, 1.0));
          gl_FragColor = vec4(color, min(alpha, 0.96) * uFade);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    }));
    this.mesh.position.set(at.x, LEVEL + 0.005, at.z);
    this.mesh.scale.setScalar(radius);
    // As doze ficam para cima do ecrã, como num relógio de parede.
    this.mesh.rotation.y = Math.PI / 4;
    this.mesh.renderOrder = 2;
  }

  update({ left, fuse }: Hazard): void {
    const u = this.mesh.material.uniforms;
    u.uProgress!.value = 1 - Math.max(0, left) / fuse;
    u.uFade!.value = Math.min(1, (fuse - left) / 0.12);
  }

  dispose(): void {
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}

/** Mostra as telegrafias de todos os inimigos. */
export class TelegraphLayer {
  readonly #parent: Group;
  readonly #active = new Map<ActiveAttack, Telegraph>();
  readonly #countdowns = new Map<Hazard, Countdown>();

  constructor(parent: Group) {
    this.#parent = parent;
  }

  update(enemies: readonly Enemy[], hazards: readonly Hazard[], positionOf: (enemy: Enemy) => Vec2): void {
    this.#updateHazards(hazards);
    const live = new Set<ActiveAttack>();
    for (const enemy of enemies) {
      const { attack } = enemy;
      const visible = attack && drawn(attack.config) && (attack.phase === 'windup' || (attack.phase === 'strike' && attack.config.kind === 'charge'));
      if (!visible) continue;
      live.add(attack);
      let telegraph = this.#active.get(attack);
      if (!telegraph) {
        this.#active.set(attack, (telegraph = new Telegraph(attack.config as Shape)));
        this.#parent.add(telegraph.root);
      }
      telegraph.update(attack, attack.phase === 'windup' ? positionOf(enemy) : attack.origin);
    }
    for (const [attack, telegraph] of this.#active) {
      if (live.has(attack)) continue;
      telegraph.dispose();
      this.#active.delete(attack);
    }
  }

  #updateHazards(hazards: readonly Hazard[]): void {
    for (const hazard of hazards) {
      let countdown = this.#countdowns.get(hazard);
      if (!countdown) {
        this.#countdowns.set(hazard, (countdown = new Countdown(hazard)));
        this.#parent.add(countdown.mesh);
      }
      countdown.update(hazard);
    }
    for (const [hazard, countdown] of this.#countdowns) {
      if (hazards.includes(hazard)) continue;
      countdown.dispose();
      this.#countdowns.delete(hazard);
    }
  }

  clear(): void {
    this.update([], [], () => ({ x: 0, z: 0 }));
  }
}
