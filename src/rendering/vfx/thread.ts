import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Sphere } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';
import { PALETTE } from '../../assets/palette.ts';
import { distance, type Vec2 } from '../../core/math.ts';

/** Por onde passa o fio, e há quantos segundos. */
export interface Knot {
  at: Vec2;
  age: number;
}

/** Meia largura da faixa onde os dois fios se cruzam, e a altura a que vai: a da cintura. */
const HALF = 0.38;
const HEIGHT = 0.92;
/** Pontos mais juntos do que isto não têm direção. */
const STEP = 0.07;
/** Um salto maior do que isto entre dois pontos não foi a andar: o fio atravessa-o mais fino. */
const LEAP = 1.1;

/**
 * O fio que liga Lucius a quem ele era: segue o caminho que ele fez, azul na mão dele e dourado à chegada
 * ao holograma. São dois fios entrançados que correm para trás, com um traço maior a cada segundo.
 */
export class Thread {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly #most: number;
  readonly #spots: Float32Array;
  readonly #ways: Float32Array;
  readonly #marks: Float32Array;

  constructor(most: number, seconds: number) {
    this.#most = most;
    const geometry = new BufferGeometry();
    const buffer = (name: string, size: number) => {
      const array = new Float32Array(most * 2 * size);
      geometry.setAttribute(name, new BufferAttribute(array, size).setUsage(DynamicDrawUsage));
      return array;
    };
    this.#spots = buffer('position', 3);
    this.#ways = buffer('aWay', 2);
    this.#marks = buffer('aMark', 4);
    geometry.setIndex(Array.from({ length: most - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat());
    geometry.boundingSphere = new Sphere(undefined, Infinity);
    this.mesh = new Mesh(geometry, new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uShown: { value: 0 }, uAble: { value: 1 }, uLong: { value: 0 }, uSeconds: { value: seconds }, uHalf: { value: HALF },
        uNow: { value: new Color(PALETTE.time) }, uThen: { value: new Color(PALETTE.gold) }, uCore: { value: new Color(PALETTE.timeBright) }, uDull: { value: new Color(PALETTE.violet) }, uShade: { value: new Color(0x1b1750) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      // Junta luz, mas também escurece um pouco por baixo: sobre relva clara só a luz não se via.
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      depthWrite: false,
      side: DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `knots` vai de Lucius para o holograma. */
  lay(knots: readonly Knot[], time: number, shown: number, able: number): void {
    const { uniforms } = this.mesh.material;
    uniforms.uTime!.value = time;
    uniforms.uShown!.value = shown;
    uniforms.uAble!.value = able;
    let [used, run] = [0, 0];
    let last: Vec2 | null = null;
    let way: Vec2 = { x: 0, z: 1 };
    for (const [i, { at, age }] of knots.entries()) {
      const gap = last ? distance(last, at) : 0;
      const end = i === knots.length - 1;
      if (used === this.#most || (last && gap < STEP && !end)) continue;
      let j = i + 1;
      while (j < knots.length && distance(knots[j]!.at, at) < STEP) j++;
      const next = knots[j]?.at;
      const [from, to] = [last ?? at, next ?? at];
      const far = distance(from, to);
      if (far > 1e-3) way = { x: (to.x - from.x) / far, z: (to.z - from.z) / far };
      run += gap;
      const thin = gap > LEAP || (next && distance(next, at) > LEAP) ? 0 : 1;
      for (const side of [-1, 1]) {
        const v = used * 2 + (side + 1) / 2;
        this.#spots.set([at.x, HEIGHT, at.z], v * 3);
        this.#ways.set([way.x, way.z], v * 2);
        this.#marks.set([side, run, age, thin], v * 4);
      }
      last = at;
      used++;
    }
    const { geometry } = this.mesh;
    geometry.setDrawRange(0, Math.max(0, used - 1) * 6);
    uniforms.uLong!.value = run;
    for (const name of ['position', 'aWay', 'aMark']) geometry.attributes[name]!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const VERTEX = /* glsl */ `
  attribute vec2 aWay; attribute vec4 aMark;
  uniform float uHalf, uTime; varying vec4 vMark;
  void main() {
    vMark = aMark;
    vec3 at = position;
    // Ondula devagar, como uma coisa pousada na água.
    at.y += sin(aMark.y * 1.1 + uTime * 1.7) * 0.06;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vec2 axis = (modelViewMatrix * vec4(aWay.x, 0.0, aWay.y, 0.0)).xy;
    axis = length(axis) > 1e-3 ? normalize(axis) : vec2(0.0, 1.0);
    view.xy += vec2(axis.y, -axis.x) * aMark.x * uHalf;
    gl_Position = projectionMatrix * view;
  }`;

const FRAGMENT = /* glsl */ `
  uniform float uTime, uShown, uAble, uSeconds, uLong; uniform vec3 uNow, uThen, uCore, uDull, uShade; varying vec4 vMark;
  ${NOISE_GLSL}
  void main() {
    float across = vMark.x;
    float run = vMark.y;
    float old = clamp(vMark.z / uSeconds, 0.0, 1.0);
    // Começa a sair de Lucius e acaba antes de tapar a cara ao holograma.
    float ends = smoothstep(0.15, 0.75, run) * smoothstep(0.1, 0.6, uLong - run);
    float amp = 0.5 * ends * mix(0.35, 1.0, vMark.w);
    float strands = 0.0;
    float halo = 0.0;
    for (int i = 0; i < 2; i++) {
      float phase = run * 2.6 - uTime * 5.0 + float(i) * 3.1416;
      float gap = abs(across - sin(phase) * amp);
      // O fio que passa por trás apaga-se: é isso que os faz parecer entrançados.
      float near = 0.55 + 0.45 * cos(phase);
      strands += smoothstep(0.17, 0.05, gap) * near;
      halo += pow(smoothstep(0.75, 0.0, gap), 1.6) * near;
    }
    // Clarões que correm de Lucius para trás.
    float pulse = pow(max(0.0, 0.5 + 0.5 * sin(run * 1.5 - uTime * 7.0)), 8.0);
    float grain = noise(vec2(run * 5.0 - uTime * 6.0, across * 3.0));
    // Um traço por segundo, e outros pequenos entre eles.
    float whole = abs(fract(vMark.z + 0.5) - 0.5);
    float quarter = abs(fract(vMark.z * 4.0 + 0.5) - 0.5) / 4.0;
    float width = max(fwidth(vMark.z), 1e-4);
    float ticks = smoothstep(width * 2.6, width * 1.1, whole) * smoothstep(0.98, 0.8, abs(across)) * step(0.5, vMark.z) * 1.8
      + smoothstep(width * 1.6, width * 0.5, quarter) * smoothstep(0.5, 0.35, abs(across)) * 0.5;
    ticks *= smoothstep(0.5, 0.05, width) * vMark.w;
    vec3 tint = mix(uNow, uThen, smoothstep(0.15, 0.95, old));
    vec3 light = tint * (halo * (0.5 + 0.4 * grain) + strands * 1.1 + ticks * 1.3) + uCore * strands * (0.35 + 1.5 * pulse);
    light = mix(uDull * (halo * 0.25 + strands * 0.6), light, 0.12 + 0.88 * uAble);
    float shown = ends * uShown * (0.7 + 0.3 * old);
    float shade = clamp(halo * 0.42 + strands * 0.35 + ticks * 0.4, 0.0, 0.7) * shown;
    gl_FragColor = vec4(light * shown + uShade * shade * 0.35, shade);
    #include <colorspace_fragment>
  }`;
