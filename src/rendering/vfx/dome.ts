import { AdditiveBlending, Color, DoubleSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';
import { PALETTE } from '../../assets/palette.ts';

const half = new SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2);

/** Cúpula de tempo parado: vidro que só se vê nas bordas, gravado com as linhas das horas. */
export class Dome {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(half, new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uDrawn: { value: 0 }, uGone: { value: 0 },
        uGlass: { value: new Color(PALETTE.time) }, uLine: { value: new Color(PALETTE.timeBright) }, uGold: { value: new Color(PALETTE.gold) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vP, vNormalView, vEye;
        void main() {
          vP = position;
          vNormalView = normalize(normalMatrix * normal);
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(-view.xyz);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uDrawn, uGone; uniform vec3 uGlass, uLine, uGold;
        varying vec3 vP, vNormalView, vEye;
        ${NOISE_GLSL}
        void main() {
          float up = clamp(vP.y, 0.0, 1.0);
          // Sobe do chão até fechar no topo; a orla que sobe vai acesa.
          float ahead = uDrawn * 1.12 - up;
          if (ahead < 0.0) discard;
          float edge = uDrawn < 1.0 ? smoothstep(0.1, 0.0, ahead) : 0.0;
          float facing = abs(dot(normalize(vNormalView), normalize(vEye)));
          float rim = pow(max(0.0, 1.0 - facing), 2.6);

          float around = atan(vP.x, vP.z) / 6.28318 * 12.0;
          float high = asin(up) / 1.5708;
          float wide = max(fwidth(around), 1e-4);
          float hours = smoothstep(wide * 1.6, 0.0, abs(fract(around + 0.5) - 0.5)) * (1.0 - smoothstep(0.55, 0.9, high));
          float turns = smoothstep(fwidth(high) * 1.8, 0.0, abs(fract(high * 4.0 + 0.5) - 0.5) / 4.0) * step(0.02, high);
          // Reflexos lentos: a luz ainda se mexe, o resto não.
          float glint = smoothstep(0.62, 0.8, fbm(vec2(around * 0.5 + uTime * 0.12, high * 3.0 - uTime * 0.05)));

          vec3 light = uGlass * (0.035 + rim * 0.75);
          light += uLine * (hours * 0.16 + turns * 0.12) * (0.4 + rim);
          light += uLine * glint * (0.06 + rim * 0.35);
          light += uGold * smoothstep(0.09, 0.0, up) * 0.7;
          light += uLine * edge * 1.6;
          // Quando acaba, estala em bocados.
          float grain = noise(vec2(around * 1.4, high * 7.0));
          float left = uGone <= 0.0 ? 1.0 : smoothstep(uGone - 0.05, uGone, grain * 0.94);
          float burn = uGone <= 0.0 ? 0.0 : smoothstep(uGone + 0.14, uGone, grain * 0.94) * left;
          light = light * left + uLine * burn * 0.9;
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

  show(time: number, drawn: number, gone: number): void {
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uDrawn!.value = drawn;
    u.uGone!.value = gone;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}
