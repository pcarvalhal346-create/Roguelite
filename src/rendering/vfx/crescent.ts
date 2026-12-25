import { AdditiveBlending, Color, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** O rasto de um golpe de lâmina: um crescente que se abre atrás do gume e se desfaz em fios. */
export class Crescent {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor() {
    this.mesh = new Mesh(plane, new ShaderMaterial({
      uniforms: { uT: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 }, uSeed: { value: 0 }, uThick: { value: 0.4 }, uEdge: { value: new Color() }, uBody: { value: new Color() } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uT, uFrom, uTo, uSeed, uThick; uniform vec3 uEdge, uBody; varying vec2 vP;
        ${NOISE_GLSL}
        void main() {
          float r = length(vP);
          float a = atan(vP.x, vP.y);
          float span = uTo - uFrom;
          float turn = span > 0.0 ? 1.0 : -1.0;
          // 0 onde o golpe começou, 1 onde acaba. Quem passa de meia volta não salta.
          float at = (a - uFrom) * turn;
          at = mod(at + 0.7, 6.28318) - 0.7;
          at /= abs(span);
          float head = 1.0 - pow(max(0.0, 1.0 - uT * 3.4), 1.8);
          float tail = clamp((uT - 0.22) / 0.78, 0.0, 1.0);
          float inside = step(at, head) * smoothstep(tail - 0.08, tail + 0.42, at) * smoothstep(-0.02, 0.05, at);
          // O crescente é grosso a meio e afia-se nas duas pontas.
          float belly = sin(clamp(at / max(head, 0.05), 0.0, 1.0) * 2.7 + 0.28);
          float inner = 0.97 - uThick * belly;
          float body = smoothstep(inner, 0.97, r) * step(r, 0.975);
          float threads = fbm(vec2(r * 26.0 + uSeed, at * 3.0 - uT * 2.0));
          float edge = smoothstep(0.05, 0.0, abs(r - 0.955)) + 0.7 * smoothstep(0.09, 0.0, abs(at - head)) * body;
          float fade = pow(max(0.0, 1.0 - uT), 1.25);
          vec3 light = uEdge * edge * (0.7 + 0.6 * threads) + uBody * pow(max(0.0, body), 1.35) * (0.4 + 1.3 * threads * threads);
          gl_FragColor = vec4(light * inside * fade, 1.0);
          #include <colorspace_fragment>
        }`,
      transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    }));
    this.mesh.renderOrder = 4;
  }

  /** Ângulos em radianos a partir da frente. O golpe vai de `from` para `to`. */
  dress(from: number, to: number, edge: number, body: number, thick: number): this {
    const u = this.mesh.material.uniforms;
    u.uFrom!.value = from;
    u.uTo!.value = to;
    u.uThick!.value = thick;
    u.uEdge!.value.setHex(edge).multiplyScalar(2);
    u.uBody!.value.setHex(body).multiplyScalar(1.5);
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
