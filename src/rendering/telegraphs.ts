import { Color, type Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { AttackConfig } from '../config/index.ts';
import type { ActiveAttack, Enemy } from '../entities/enemy.ts';
import { angleOf, type Vec2 } from '../core/math.ts';
import { PALETTE } from '../assets/palette.ts';

const LEVEL = 0.12;
/** Folga à volta da forma para o contorno não ser cortado. */
const MARGIN = 0.3;

/**
 * Área de perigo no chão. O contorno mostra onde o golpe acerta; o enchimento mostra quando.
 * As medidas são as do ataque: o que se vê é o que magoa.
 */
class Telegraph {
  readonly mesh: Mesh;
  readonly #material: ShaderMaterial;

  constructor(attack: AttackConfig) {
    const cone = attack.kind === 'cone';
    this.#material = new ShaderMaterial({
      uniforms: {
        uCone: { value: cone },
        uReach: { value: attack.reach },
        uHalf: { value: attack.kind === 'cone' ? (attack.angle * Math.PI) / 360 : attack.width / 2 },
        uProgress: { value: 0 },
        uLocked: { value: 0 },
        uFade: { value: 1 },
        uColor: { value: new Color(PALETTE.danger) },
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
    this.mesh = new Mesh(geometry, this.#material);
    this.mesh.renderOrder = 2;
  }

  update(attack: ActiveAttack, pos: Vec2): void {
    const u = this.#material.uniforms;
    this.mesh.position.set(pos.x, LEVEL, pos.z);
    this.mesh.rotation.y = angleOf(attack.dir);
    const preparing = attack.phase === 'windup';
    const progress = preparing ? Math.min(1, attack.time / attack.config.windup) : 1;
    u.uProgress!.value = progress;
    // Contorno claro: a direção já não muda. É a altura certa para sair.
    u.uLocked!.value = progress >= attack.config.trackFraction ? 1 : 0;
    u.uFade!.value = preparing ? Math.min(1, attack.time / 0.1) : 1;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.#material.dispose();
    this.mesh.removeFromParent();
  }
}

/** Mostra as telegrafias de todos os inimigos. */
export class TelegraphLayer {
  readonly #parent: Group;
  readonly #active = new Map<ActiveAttack, Telegraph>();

  constructor(parent: Group) {
    this.#parent = parent;
  }

  update(enemies: readonly Enemy[], positionOf: (enemy: Enemy) => Vec2): void {
    const live = new Set<ActiveAttack>();
    for (const enemy of enemies) {
      const { attack } = enemy;
      const visible = attack && (attack.phase === 'windup' || (attack.phase === 'strike' && attack.config.kind === 'charge'));
      if (!visible) continue;
      live.add(attack);
      let telegraph = this.#active.get(attack);
      if (!telegraph) {
        this.#active.set(attack, (telegraph = new Telegraph(attack.config)));
        this.#parent.add(telegraph.mesh);
      }
      telegraph.update(attack, attack.phase === 'windup' ? positionOf(enemy) : attack.origin);
    }
    for (const [attack, telegraph] of this.#active) {
      if (live.has(attack)) continue;
      telegraph.dispose();
      this.#active.delete(attack);
    }
  }

  clear(): void {
    this.update([], () => ({ x: 0, z: 0 }));
  }
}
