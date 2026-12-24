import { AdditiveBlending, Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
/** Altura do gume: a meio do corpo de quem apanha. */
const BLADE = 0.85;

/** O Full Circle: um mostrador no chão, e um ponteiro de luz que dá a volta por cima dele. */
export class ClockHand {
  readonly root = new Group();
  readonly #face: Mesh<PlaneGeometry, ShaderMaterial>;
  readonly #blade: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(radius: number, from: number, colors: { rim: number; edge: number; trail: number }) {
    this.#face = new Mesh(plane, material(0));
    this.#blade = new Mesh(plane, material(1));
    this.#face.position.y = 0.15;
    this.#blade.position.y = BLADE;
    this.#face.renderOrder = 3;
    this.#blade.renderOrder = 5;
    for (const mesh of [this.#face, this.#blade]) {
      const u = mesh.material.uniforms;
      u.uFrom!.value = from;
      u.uRim!.value.setHex(colors.rim).multiplyScalar(1.5);
      u.uEdge!.value.setHex(colors.edge).multiplyScalar(1.9);
      u.uTrail!.value.setHex(colors.trail).multiplyScalar(1.35);
      this.root.add(mesh);
    }
    this.root.scale.set(radius, 1, radius);
  }

  /** `swept` são os radianos já andados desde o princípio; `struck` vai de 0 a 1 depois de bater a hora. */
  show(swept: number, struck: number, time: number): void {
    for (const { material } of [this.#face, this.#blade]) {
      material.uniforms.uSwept!.value = swept;
      material.uniforms.uStruck!.value = struck;
      material.uniforms.uTime!.value = time;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.#face.material.dispose();
    this.#blade.material.dispose();
  }
}

const material = (blade: 0 | 1): ShaderMaterial => new ShaderMaterial({
  defines: { BLADE: blade },
  uniforms: { uFrom: { value: 0 }, uSwept: { value: 0 }, uStruck: { value: 0 }, uTime: { value: 0 }, uRim: { value: new Color() }, uEdge: { value: new Color() }, uTrail: { value: new Color() } },
  vertexShader: /* glsl */ `
    varying vec2 vP;
    void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uFrom, uSwept, uStruck, uTime; uniform vec3 uRim, uEdge, uTrail; varying vec2 vP;
    ${NOISE_GLSL}
    const float TURN = 6.2831853;
    float line(float d, float w) { return smoothstep(w, 0.0, abs(d)); }
    void main() {
      float r = length(vP);
      if (r > 1.0) discard;
      float a = atan(vP.x, vP.y);
      // Quanto andou o ponteiro até passar por aqui, e há quanto passou.
      float way = mod(uFrom - a, TURN);
      float behind = mod(uSwept - way, TURN);
      float passed = step(way, uSwept);
      float hand = uFrom - uSwept;
      vec2 along = vec2(sin(hand), cos(hand));
      float ahead = dot(vP, along), off = dot(vP, vec2(along.y, -along.x));
      float alive = 1.0 - smoothstep(0.0, 0.35, uStruck);
      float threads = fbm(vec2(r * 22.0, way * 2.2 + uTime));
      vec3 light = vec3(0.0);
      #if BLADE
        // O gume: largo junto ao punho, um olho a meio e a ponta afiada, como os ponteiros antigos.
        float t = clamp(ahead, 0.0, 1.0);
        float eye = line(t - 0.7, 0.13);
        float width = mix(0.034, 0.006, t) + 0.05 * eye * eye;
        float body = smoothstep(width, width * 0.35, abs(off)) * step(0.1, ahead) * smoothstep(1.0, 0.985, ahead);
        float halo = exp(-abs(off) * 16.0) * smoothstep(0.02, 0.3, ahead) * smoothstep(1.0, 0.9, r);
        light += (uEdge * body * 2.0 + uTrail * halo * 0.9) * alive;
        // O ar cortado, a fechar-se atrás.
        float wake = exp(-behind * 2.6) * passed * smoothstep(0.12, 0.95, r) * smoothstep(1.0, 0.97, r);
        light += (uTrail * (0.25 + 1.1 * threads * threads) + uEdge * line(r - 0.955, 0.03) * 0.9) * wake * alive;
      #else
        float open = smoothstep(0.0, 0.7, uSwept);
        float ring = line(r - 0.965, 0.014) + 0.6 * line(r - 0.9, 0.007) + 0.35 * line(r - 0.3, 0.008);
        float halo = exp(-abs(r - 0.965) * 26.0) * 0.45;
        // Doze horas: cada uma acende-se quando o ponteiro lhe passa por cima, e todas quando ele fecha a volta.
        float cell = way / TURN * 12.0;
        float near = abs(fract(cell + 0.5) - 0.5) * TURN / 12.0 * r;
        float hour = mod(floor(cell + 0.5), 12.0);
        float tick = smoothstep(0.02, 0.008, near) * smoothstep(0.72, 0.74, r) * smoothstep(0.89, 0.87, r);
        float lit = step(hour * TURN / 12.0, uSwept);
        light += uRim * (ring + halo) * open;
        light += mix(uTrail * 0.35, uEdge * (1.0 + 1.6 * exp(-behind * 3.0)), lit) * tick * open;
        light += uTrail * passed * (0.1 + 0.5 * exp(-behind * 1.5)) * (0.35 + 0.9 * threads) * smoothstep(0.1, 0.9, r) * smoothstep(1.0, 0.96, r);
        // A hora bate: o mostrador inteiro responde e apaga-se.
        light *= 1.0 + 2.4 * uStruck * (1.0 - uStruck) * 4.0 * step(0.001, uStruck);
      #endif
      gl_FragColor = vec4(light * (1.0 - uStruck) * (1.0 - uStruck), 1.0);
      #include <colorspace_fragment>
    }`,
  transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
});
