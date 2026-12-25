import {
  type Camera, Color, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, type Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { PALETTE } from '../assets/palette.ts';

/** Cada nível tem metade do tamanho do anterior: o brilho espalha-se sem custar quase nada. */
const LEVELS = 5;

/** Quantas ondas dobram a imagem ao mesmo tempo. */
export const RIPPLES = 3;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Reduz para metade com treze leituras: sem isto os pontos de luz pequenos tremiam. */
const DOWN = /* glsl */ `
  uniform sampler2D uSource; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
  vec3 at(float x, float y) {
    vec3 c = texture2D(uSource, vUv + vec2(x, y) * uTexel).rgb;
    // Um píxel estragado não brilha: senão espalhava-se em branco por tudo o que está à volta.
    return min(c.r, min(c.g, c.b)) >= 0.0 && max(c.r, max(c.g, c.b)) < 1e4 ? c : vec3(0.0);
  }
  void main() {
    vec3 c = at(0.0, 0.0) * 0.125;
    c += (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.125;
    c += (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0)) * 0.0625;
    c += (at(-2.0, -2.0) + at(2.0, -2.0) + at(-2.0, 2.0) + at(2.0, 2.0)) * 0.03125;
    if (uFirst > 0.5) {
      // Só o que passa do branco brilha, com entrada suave.
      float peak = max(c.r, max(c.g, c.b));
      float soft = clamp(peak - 0.72, 0.0, 0.6);
      c *= max(soft * soft / 2.4, peak - 1.02) / max(peak, 1e-4);
      c = min(c, vec3(6.0));
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

const UP = /* glsl */ `
  uniform sampler2D uSource, uFiner; uniform vec2 uTexel; varying vec2 vUv;
  vec3 at(float x, float y) { return texture2D(uSource, vUv + vec2(x, y) * uTexel).rgb; }
  void main() {
    vec3 c = at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0;
    c += at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
    gl_FragColor = vec4(texture2D(uFiner, vUv).rgb + c / 16.0 * 0.92, 1.0);
  }`;

const FINAL = /* glsl */ `
  uniform sampler2D uSource, uGlow; uniform float uBloom, uSlow, uGrey, uDark, uWhite, uCold, uAspect; uniform vec3 uTint, uShade; uniform vec4 uRings[${RIPPLES}]; varying vec2 vUv;
  float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  void main() {
    vec2 centre = vUv - 0.5;
    // Ondas no ar: a imagem dobra-se na frente de cada uma. São círculos deitados, vistos da câmara.
    vec2 at = vUv;
    float bent = 0.0;
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 ring = uRings[i];
      if (ring.w <= 0.0) continue;
      vec2 away = (vUv - ring.xy) * vec2(uAspect, 1.45);
      float far = length(away);
      float width = 0.03 + ring.z * 0.16;
      float crest = (far - ring.z) / width;
      float push = exp(-crest * crest) * ring.w;
      at -= away / max(far, 1e-3) * push * vec2(1.0 / uAspect, 1.0);
      bent = max(bent, push);
    }
    vec3 color = texture2D(uSource, at).rgb;
    if (!(min(color.r, min(color.g, color.b)) >= 0.0)) {
      // Um píxel estragado por uma conta fora da escala toma a cor do vizinho.
      color = max(texture2D(uSource, at + 2.0 / vec2(textureSize(uSource, 0))).rgb, 0.0);
    }
    if (bent > 0.0005) {
      color.r = texture2D(uSource, at + (at - vUv) * 0.16).r;
      color.b = texture2D(uSource, at - (at - vUv) * 0.16).b;
    }
    if (uSlow > 0.001) {
      // O tempo a esticar: as cores separam-se um pouco para as bordas.
      vec2 pull = centre * dot(centre, centre) * 0.034 * uSlow;
      color.r = texture2D(uSource, at - pull).r;
      color.b = texture2D(uSource, at + pull).b;
    }
    color += texture2D(uGlow, vUv).rgb * uBloom;

    // Um ponto fora da escala não pode estragar a conta.
    color = min(max(color, 0.0), vec3(40.0));

    // Sombras frias e luzes quentes, como na pintura.
    float l = luma(color);
    color *= mix(vec3(0.88, 0.95, 1.1), vec3(1.07, 1.01, 0.92), smoothstep(0.03, 0.5, l));

    // Mundo abrandado: tudo o que não brilha arrefece.
    vec3 cold = mix(vec3(l), vec3(l) * uTint * 1.5, 0.65);
    color = mix(color, cold, uSlow * 0.72 * (1.0 - smoothstep(0.7, 1.6, l)));
    color = mix(color, vec3(l) * vec3(0.86, 0.84, 1.05), uGrey);
    if (uCold > 0.001) {
      // A mão fria tira a cor a tudo, menos ao que pode magoar.
      float danger = smoothstep(0.08, 0.35, (color.r - color.b) / max(max(color.r, color.b), 1e-3)) * smoothstep(0.5, 0.95, color.r);
      vec3 frozen = vec3(l) * vec3(0.72, 0.92, 1.28) + vec3(0.0, 0.004, 0.018);
      color = mix(color, frozen, uCold * 0.74 * (1.0 - danger));
    }

    // Ombro suave no canal mais forte, para os tons não mudarem ao clarear.
    float peak = max(color.r, max(color.g, color.b));
    float mapped = peak < 0.62 ? peak : 0.62 + 0.38 * (1.0 - exp(-(peak - 0.62) / 0.38 * 0.8));
    color *= mapped / max(peak, 1e-4);
    color = mix(color, vec3(mapped), smoothstep(1.4, 5.0, peak) * 0.7);
    color = mix(vec3(luma(color)), color, 1.08);

    float edge = length(centre * vec2(mix(1.0, uAspect, 0.35), 1.0)) * 1.25;
    color = mix(color, color * uShade, smoothstep(0.42, 1.02, edge) * (0.72 + 0.28 * uSlow));
    if (uCold > 0.001) {
      // Geada a crescer das bordas, em agulhas viradas para o centro.
      float a = atan(centre.y, centre.x);
      float needles = abs(fract(a * 23.0 + sin(a * 9.0) * 1.3) - 0.5) + 0.7 * abs(fract(a * 57.0 + sin(a * 17.0) * 2.0) - 0.5);
      float frost = smoothstep(0.86 + 0.2 * needles, 1.24 + 0.1 * needles, edge) * uCold;
      color = mix(color, vec3(0.62, 0.82, 1.0) * (0.5 + 0.5 * needles), frost * 0.55);
    }
    color = mix(color, vec3(0.9, 0.86, 1.0), uWhite);
    color = mix(color, vec3(0.0033, 0.0027, 0.0097), uDark);
    gl_FragColor = vec4(max(color, 0.0), 1.0);
    #include <colorspace_fragment>
    // Um grão mínimo desfaz as faixas nos degradês escuros.
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  }`;

const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']): ShaderMaterial =>
  new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });

/** Luz final: a cena é desenhada com cores acima do branco, que aqui se transformam em brilho. */
export class PostProcess {
  /** 0 = normal, 1 = mundo abrandado. */
  slow = 0;
  /** 0 = normal, 1 = sem cor (derrota). */
  grey = 0;
  /** Cortes das cutscenes: 1 = só tinta, ou só luz. */
  dark = 0;
  white = 0;
  /** 0 = normal, 1 = de mão dada com quem nunca largou. */
  cold = 0;
  bloom = true;
  readonly #renderer: WebGLRenderer;
  readonly #camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly #quad = new Mesh(new PlaneGeometry(2, 2));
  readonly #scene: WebGLRenderTarget;
  readonly #down: WebGLRenderTarget[] = [];
  readonly #up: WebGLRenderTarget[] = [];
  readonly #downPass = pass(DOWN, { uSource: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  readonly #upPass = pass(UP, { uSource: { value: null }, uFiner: { value: null }, uTexel: { value: new Vector2() } });
  readonly #finalPass = pass(FINAL, {
    uSource: { value: null },
    uGlow: { value: null },
    uBloom: { value: 1 },
    uSlow: { value: 0 },
    uGrey: { value: 0 },
    uDark: { value: 0 },
    uWhite: { value: 0 },
    uCold: { value: 0 },
    uAspect: { value: 1 },
    uTint: { value: new Color(PALETTE.time) },
    uShade: { value: new Color(0x5c6494) },
    uRings: { value: Array.from({ length: RIPPLES }, () => new Vector4()) },
  });

  /** Centro e raio em frações da altura do ecrã; `strength` é quanto dobra. */
  setRipple(index: number, x: number, y: number, radius: number, strength: number): void {
    (this.#finalPass.uniforms.uRings!.value as Vector4[])[index]!.set(x, y, radius, strength);
  }

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
    this.#quad.frustumCulled = false;
    const flat = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false } as const;
    this.#scene = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, stencilBuffer: true, minFilter: LinearFilter, magFilter: LinearFilter });
    for (let i = 0; i < LEVELS; i++) {
      this.#down.push(new WebGLRenderTarget(1, 1, flat));
      if (i < LEVELS - 1) this.#up.push(new WebGLRenderTarget(1, 1, flat));
    }
  }

  resize(width: number, height: number): void {
    this.#scene.setSize(width, height);
    for (let i = 0; i < LEVELS; i++) {
      const size = [width, height].map((v) => Math.max(2, v >> (i + 1))) as [number, number];
      this.#down[i]!.setSize(...size);
      this.#up[i]?.setSize(...size);
    }
    this.#finalPass.uniforms.uAspect!.value = width / height;
  }

  render(scene: Scene, camera: Camera): void {
    this.#renderer.setRenderTarget(this.#scene);
    this.#renderer.render(scene, camera);
    if (this.bloom) this.#spreadGlow();
    const { uSource, uGlow, uBloom, uSlow, uGrey, uDark, uWhite, uCold } = this.#finalPass.uniforms;
    uSource!.value = this.#scene.texture;
    uGlow!.value = this.bloom ? this.#up[0]!.texture : null;
    uBloom!.value = this.bloom ? 0.62 : 0;
    uSlow!.value = this.slow;
    uGrey!.value = this.grey;
    uDark!.value = this.dark;
    uWhite!.value = this.white;
    uCold!.value = this.cold;
    this.#draw(this.#finalPass, null);
  }

  #spreadGlow(): void {
    const { uniforms: down } = this.#downPass;
    let source = this.#scene;
    this.#down.forEach((target, i) => {
      down.uSource!.value = source.texture;
      down.uTexel!.value.set(1 / source.width, 1 / source.height);
      down.uFirst!.value = i === 0 ? 1 : 0;
      this.#draw(this.#downPass, target);
      source = target;
    });
    const { uniforms: up } = this.#upPass;
    for (let i = LEVELS - 2; i >= 0; i--) {
      up.uSource!.value = source.texture;
      up.uFiner!.value = this.#down[i]!.texture;
      up.uTexel!.value.set(1 / source.width, 1 / source.height);
      this.#draw(this.#upPass, this.#up[i]!);
      source = this.#up[i]!;
    }
  }

  #draw(material: ShaderMaterial, target: WebGLRenderTarget | null): void {
    this.#quad.material = material;
    this.#renderer.setRenderTarget(target);
    this.#renderer.render(this.#quad, this.#camera);
  }
}
