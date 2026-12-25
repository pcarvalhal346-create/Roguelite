import { AdditiveBlending, Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

/** Quadrado de 0 a 1 ao comprido: 0 na cauda, 1 na cabeça. */
const plane = new PlaneGeometry(2, 1, 1, 1).translate(0, -0.5, 0);

export interface CometLook {
  core: number;
  edge: number;
  /** Cor dos dois fios que se enrolam à volta. */
  thread?: number;
  length: number;
  width: number;
  force?: number;
}

/**
 * Rasto de energia preso à cabeça de algo que avança em +Z. Está sempre de frente para a câmara,
 * venha de onde vier, e a energia corre para trás.
 */
export class Comet {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor({ core, edge, thread = edge, length, width, force = 1 }: CometLook) {
    this.mesh = new Mesh(plane, new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 1 },
        uSeed: { value: Math.random() * 20 },
        uSize: { value: [width, length] },
        uCore: { value: new Color(core).multiplyScalar(2.4 * force) },
        uEdge: { value: new Color(edge).multiplyScalar(1.5 * force) },
        uThread: { value: new Color(thread).multiplyScalar(2 * force) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  set length(value: number) {
    this.mesh.material.uniforms.uSize!.value[1] = value;
  }

  /** `fade` de 1, cheio, a 0. */
  update(time: number, fade = 1): void {
    const u = this.mesh.material.uniforms;
    u.uTime!.value = time;
    u.uFade!.value = fade;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  uniform vec2 uSize; varying vec2 vP;
  void main() {
    vP = vec2(position.x, position.y + 1.0);
    vec4 view = modelViewMatrix * vec4(0.0, 0.0, position.y * uSize.y + uSize.x * 0.35, 1.0);
    vec2 axis = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xy;
    axis = length(axis) > 1e-3 ? normalize(axis) : vec2(0.0, 1.0);
    view.xy += vec2(axis.y, -axis.x) * position.x * uSize.x;
    gl_Position = projectionMatrix * view;
  }`;

const FRAGMENT = /* glsl */ `
  uniform float uTime, uFade, uSeed; uniform vec2 uSize; uniform vec3 uCore, uEdge, uThread; varying vec2 vP;
  ${NOISE_GLSL}
  void main() {
    float along = vP.y;
    float across = vP.x;
    float ratio = uSize.y / uSize.x;
    // Língua de energia: larga à frente, com a cauda desfiada pelo ruído.
    float flow = fbm(vec2(across * 2.2, along * ratio * 1.1 + uTime * 7.0) + uSeed);
    float fine = noise(vec2(across * 9.0, along * ratio * 2.2 + uTime * 13.0) + uSeed);
    float shape = pow(max(0.0, along), 0.75) * smoothstep(1.0, 0.86, along) * 0.8;
    float body = smoothstep(0.0, 0.5, shape - abs(across + (flow - 0.5) * 0.5 * (1.0 - along)) + (flow - 0.5) * 0.5);
    float core = smoothstep(0.3, 0.0, abs(across)) * smoothstep(0.35, 0.95, along) * smoothstep(1.0, 0.9, along);
    // Dois fios em hélice, um de cada lado do tempo.
    float wave = along * ratio * 2.6 + uTime * 16.0;
    float amp = 0.42 * smoothstep(1.0, 0.6, along) * (0.4 + 0.6 * along);
    float thread = 0.0;
    for (int i = 0; i < 2; i++) {
      float phase = wave + float(i) * 3.1416;
      float y = across - sin(phase) * amp;
      thread += 0.02 / (abs(y) + 0.02) * (0.55 + 0.45 * cos(phase));
    }
    thread *= smoothstep(0.0, 0.45, along) * smoothstep(1.0, 0.85, along) * smoothstep(1.0, 0.6, abs(across));
    vec3 light = uEdge * body * (0.35 + 0.9 * fine * along) + uCore * core * (0.7 + 0.5 * flow) + uThread * max(thread - 0.12, 0.0) * 0.8;
    gl_FragColor = vec4(light * uFade, 1.0);
    #include <colorspace_fragment>
  }`;
