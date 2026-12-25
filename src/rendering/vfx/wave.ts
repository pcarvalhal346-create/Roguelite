import { AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** Onda de choque rente ao chão: uma frente fina e quente que arrasta farrapos de luz para trás. */
export class Wave {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(plane, new ShaderMaterial({
      uniforms: { uT: { value: 0 }, uSeed: { value: 0 }, uInward: { value: 0 }, uFront: { value: new Color() }, uTrail: { value: new Color() } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uSeed, uInward; uniform vec3 uFront, uTrail; varying vec2 vP;
        ${NOISE_GLSL}
        void main() {
          float r = length(vP);
          float grown = uInward > 0.5 ? 1.0 - uT * uT : 1.0 - pow(max(0.0, 1.0 - uT), 3.0);
          float at = 0.1 + 0.86 * grown;
          vec2 dir = vP / max(r, 1e-3);
          // Raios: ruído em volta, esticado ao longo do raio.
          float rays = fbm(dir * 5.0 + uSeed + r * 0.8);
          float gap = at - r;
          float front = smoothstep(0.05, 0.0, abs(gap - 0.02));
          float reach = 0.16 + 0.42 * rays * (1.0 - uT * 0.5);
          float trail = step(0.0, gap) * smoothstep(reach, 0.0, gap) * (0.25 + rays);
          float life = pow(max(0.0, 1.0 - uT), uInward > 0.5 ? 0.4 : 1.3) * smoothstep(0.0, 0.08, uT + 0.02);
          vec3 light = uFront * front * (0.6 + rays) + uTrail * trail * 0.55;
          gl_FragColor = vec4(light * life * smoothstep(1.0, 0.94, r), 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }));
    this.mesh.renderOrder = 3;
  }

  dress(front: number, trail: number, inward: boolean, force = 1): this {
    const u = this.mesh.material.uniforms;
    u.uFront!.value.setHex(front).multiplyScalar(2.2 * force);
    u.uTrail!.value.setHex(trail).multiplyScalar(1.4 * force);
    u.uInward!.value = inward ? 1 : 0;
    u.uSeed!.value = Math.random() * 50;
    return this;
  }

  show(t: number): void {
    this.mesh.material.uniforms.uT!.value = t;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}
