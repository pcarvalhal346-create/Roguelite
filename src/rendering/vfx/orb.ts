import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';
import { PALETTE } from '../../assets/palette.ts';

const plane = new PlaneGeometry(2, 2);

/** Um buraco no tempo: centro sem luz nenhuma e, à volta, tudo o que ele está a engolir. Sempre virado para a câmara. */
export class Orb {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(plane, new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uForce: { value: 1 }, uSize: { value: 1 },
        uDeep: { value: new Color(0x07041c) }, uViolet: { value: new Color(PALETTE.violet) }, uGold: { value: new Color(PALETTE.gold) }, uWhite: { value: new Color(PALETTE.timeBright) },
      },
      vertexShader: /* glsl */ `
        uniform float uSize; varying vec2 vP;
        void main() {
          vP = position.xy;
          vec4 view = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          view.xy += position.xy * uSize;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uForce; uniform vec3 uDeep, uViolet, uGold, uWhite; varying vec2 vP;
        ${NOISE_GLSL}
        void main() {
          float r = length(vP);
          if (r > 1.0) discard;
          const float CORE = 0.36;
          float angle = atan(vP.y, vP.x);
          // Braços em espiral, a cair para dentro.
          float spiral = angle * 3.0 / 6.28318 + log(max(r, 0.02)) * 1.9 + uTime * 2.4;
          float wisps = fbm(vec2(cos(spiral * 6.28318), sin(spiral * 6.28318)) * 1.7 + vec2(r * 5.0, uTime * 1.6));
          float disc = smoothstep(1.0, CORE, r) * smoothstep(CORE * 0.86, CORE * 1.1, r);
          float ring = exp(-abs(r - CORE * 1.04) * 34.0);
          vec3 light = mix(uViolet, uGold, smoothstep(0.55, 0.3, r)) * disc * pow(max(0.0, wisps), 1.6) * 4.2;
          light += mix(uWhite, uGold, 0.25) * ring * 3.2;
          float dark = 1.0 - smoothstep(CORE * 0.9, CORE * 1.06, r);
          vec3 color = mix(light, uDeep, dark) * mix(1.0, uForce, 1.0 - dark);
          float alpha = max(dark, clamp(disc * wisps * 1.8 + ring, 0.0, 1.0)) * smoothstep(1.0, 0.8, r);
          gl_FragColor = vec4(max(color, 0.0), alpha);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      // Por cima de quem está a ser puxado: é o centro do golpe.
      depthTest: false,
    }));
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
  }

  show(time: number, size: number, force: number): void {
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uSize!.value = size;
    u.uForce!.value = force;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}
