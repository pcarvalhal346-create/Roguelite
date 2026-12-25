import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

const tube = new CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);

/** Coluna de luz a subir do chão. */
export class Pillar {
  readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;

  constructor(core: number, edge: number, force = 1) {
    this.mesh = new Mesh(tube, new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uLight: { value: 1 },
        uCore: { value: new Color(core).multiplyScalar(force) }, uEdge: { value: new Color(edge).multiplyScalar(force) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying float vFacing;
        void main() {
          vUv = uv;
          vFacing = abs(normalize(normalMatrix * normal).z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uLight; uniform vec3 uCore, uEdge; varying vec2 vUv; varying float vFacing;
        ${NOISE_GLSL}
        void main() {
          float up = vUv.y;
          float rays = fbm(vec2(vUv.x * 22.0, up * 1.3 - uTime * 1.7)) * 0.7 + fbm(vec2(vUv.x * 60.0, up * 2.0 - uTime * 3.1)) * 0.5;
          float body = smoothstep(0.15, 1.0, vFacing);
          float fade = pow(max(0.0, 1.0 - up), 1.7) * smoothstep(0.0, 0.02, up);
          vec3 light = mix(uEdge, uCore, body * rays) * (0.25 + rays * rays * 1.9) * body * fade * uLight;
          gl_FragColor = vec4(max(light, 0.0), 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }));
    this.mesh.renderOrder = 4;
  }

  show(time: number, radius: number, height: number, light: number): void {
    this.mesh.scale.set(radius, height, radius);
    this.mesh.material.uniforms.uTime!.value = time;
    this.mesh.material.uniforms.uLight!.value = light;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}
