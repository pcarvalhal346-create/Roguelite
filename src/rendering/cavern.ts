import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { stalactiteGeometry } from '../assets/cavern.ts';
import { toonMaterial } from '../assets/materials.ts';
import { distance, lerpVec, type Vec2, vec } from '../core/math.ts';
import { glowTexture } from './glow.ts';
import type { Cave } from './looks.ts';
import { inTheAir } from './mist.ts';

/** A luz que Lucius traz ao peito: chega para ver quem vem, não para ver o fim. */
const LANTERN = { height: 5.2, strength: 17, reach: 16, decay: 1 };
const SHAFT = { height: 15, top: 1.1, foot: 2.5 };

/** O teto só se vê nas cenas: quantas estalactites, e a que altura. */
const CEILING = { count: 150, from: 7.4, to: 13, spread: 15 };

/** O que só há debaixo de terra: a luz que anda com Lucius, e a claridade por onde ele desceu. */
export class Cavern {
  readonly root = new Group();
  readonly #lantern: PointLight;
  readonly #shaft: ShaderMaterial;
  readonly #ceiling: InstancedMesh;

  constructor({ lantern, day, tones }: Cave, way: Vec2, road: readonly Vec2[], random: () => number) {
    this.#lantern = new PointLight(lantern, LANTERN.strength, LANTERN.reach, LANTERN.decay);
    this.#shaft = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new Color(day) } },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN;
        void main() { vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vN; uniform float uTime; uniform vec3 uColor;
        void main() {
          // Raios que andam devagar à volta, e se perdem antes de tocar no chão.
          float ray = 0.55 + 0.45 * sin(vUv.x * 37.7 + uTime * 0.21) * sin(vUv.x * 69.1 - uTime * 0.13);
          float soft = smoothstep(0.0, 0.75, abs(vN.z));
          float along = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
          gl_FragColor = vec4(uColor, 0.17 * ray * soft * along);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    });
    const shaft = new Mesh(new CylinderGeometry(SHAFT.top, SHAFT.foot, SHAFT.height, 40, 1, true), this.#shaft);
    shaft.position.set(way.x, SHAFT.height / 2, way.z);
    shaft.renderOrder = 2;
    const pool = new Mesh(
      new PlaneGeometry(9.5, 9.5).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: glowTexture(), color: day, transparent: true, opacity: 0.34, blending: AdditiveBlending, depthWrite: false }),
    );
    pool.position.set(way.x, 0.09, way.z);
    this.#ceiling = new InstancedMesh(stalactiteGeometry(tones, random), inTheAir(toonMaterial({ rimStrength: 0.2 }), { painted: true }), CEILING.count);
    for (let i = 0; i < CEILING.count; i++) {
      const k = Math.floor(random() * (road.length - 1));
      const c = lerpVec(road[k]!, road[k + 1]!, random());
      const [angle, away] = [random() * Math.PI * 2, 1.5 + random() * CEILING.spread];
      let at = vec(c.x + Math.cos(angle) * away, c.z + Math.sin(angle) * away);
      // Nada pendurado no buraco por onde entra a luz.
      if (distance(at, way) < 4) at = vec(at.x + 6, at.z + 6);
      const size = 0.8 + random() ** 2 * 2;
      const high = CEILING.from + random() * (CEILING.to - CEILING.from) + size;
      this.#ceiling.setMatrixAt(i, new Matrix4().compose(new Vector3(at.x, high, at.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), random() * 6), new Vector3(size, size * (0.9 + random() * 0.9), size)));
    }
    this.#ceiling.computeBoundingSphere();
    this.#ceiling.visible = false;
    this.root.add(this.#lantern, shaft, pool, this.#ceiling);
  }

  /** Do alto tapava tudo: só existe quando a câmara desce. */
  set ceiling(visible: boolean) {
    this.#ceiling.visible = visible;
  }

  update(time: number, focus: Vec2): void {
    this.#lantern.position.set(focus.x, LANTERN.height, focus.z);
    this.#lantern.intensity = LANTERN.strength * (1 + 0.035 * Math.sin(time * 7.3) + 0.025 * Math.sin(time * 12.7));
    this.#shaft.uniforms.uTime!.value = time;
  }
}
