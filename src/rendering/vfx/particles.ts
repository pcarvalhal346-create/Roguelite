import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

/** `glow` mancha de luz; `spark` risco que aponta para onde vai; `shard` estilhaço a rodar; `smoke` névoa; `star` clarão com pontas. */
export type ParticleShape = 'glow' | 'spark' | 'shard' | 'smoke' | 'star';
type Range = readonly [number, number];
type Point = { x: number; y: number; z: number };

export interface Emission {
  at: Point;
  shape: ParticleShape;
  count: number;
  /** Cores à nascença e no fim. Acima do branco transbordam em brilho. */
  color: number;
  fade?: number;
  force?: number;
  size: Range;
  /** Tamanho no fim, em relação ao do início. */
  grow?: number;
  life: Range;
  speed?: Range;
  /** Direção principal; sem ela sai para todos os lados. */
  dir?: Point;
  /** De 0, tudo na direção, a 1, meia esfera à volta dela. */
  spread?: number;
  /** Esmaga a dispersão na vertical: 0 é um anel no chão. */
  flat?: number;
  /** Raio à volta de `at` onde nascem. */
  radius?: number;
  gravity?: number;
  drag?: number;
  /** Radianos que rodam à volta de `at` durante a vida. */
  swirl?: number;
  /** Em vez de sair, vem desta distância e fecha-se em `at`. */
  gather?: Range;
  delay?: Range;
}

const SHAPES: readonly ParticleShape[] = ['glow', 'spark', 'shard', 'smoke', 'star'];
const CAPACITY = 1800;
/** Números por partícula: origem e nascimento, velocidade e vida, forma, forças, duas cores. */
const STRIDE = 22;

const pick = ([from, to]: Range): number => from + (to - from) * Math.random();

/**
 * Todas as partículas do jogo numa só chamada de desenho. O processador só escreve cada uma
 * quando nasce; o caminho inteiro é calculado na placa gráfica.
 */
export class Particles {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Fração das partículas que se emite mesmo, conforme a qualidade. */
  density = 1;
  readonly #buffer = new InstancedInterleavedBuffer(new Float32Array(CAPACITY * STRIDE), STRIDE, 1);
  #next = 0;
  readonly #color = new Color();

  constructor() {
    this.#buffer.setUsage(DynamicDrawUsage);
    const geometry = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(2, 2);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    const layout = [['aOrigin', 4], ['aVelocity', 4], ['aShape', 4], ['aForces', 4], ['aColor', 3], ['aFade', 3]] as const;
    let offset = 0;
    for (const [name, size] of layout) {
      geometry.setAttribute(name, new InterleavedBufferAttribute(this.#buffer, size, offset));
      offset += size;
    }
    geometry.instanceCount = CAPACITY;
    this.mesh = new Mesh(geometry, material());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.clear();
  }

  emit(e: Emission): void {
    const { array } = this.#buffer;
    const now = this.mesh.material.uniforms.uTime!.value as number;
    const count = Math.max(1, Math.round(e.count * this.density));
    const force = e.force ?? 1;
    const from = this.#color.setHex(e.color).multiplyScalar(force).toArray();
    const to = this.#color.setHex(e.fade ?? e.color).multiplyScalar(force).toArray();
    const flat = e.flat ?? 1;
    for (let n = 0; n < count; n++) {
      const i = this.#next * STRIDE;
      const turn = Math.random() * Math.PI * 2;
      const up = Math.random() * 2 - 1;
      const side = Math.sqrt(1 - up * up);
      let [x, y, z] = [Math.cos(turn) * side, up * flat, Math.sin(turn) * side];
      const origin: [number, number, number] = [e.at.x, e.at.y, e.at.z];
      if (e.radius) {
        const reach = e.radius * Math.sqrt(Math.random());
        origin[0] += x * reach;
        origin[1] += y * reach;
        origin[2] += z * reach;
      }
      if (e.dir) {
        const spread = e.spread ?? 0.3;
        [x, y, z] = [e.dir.x + x * spread, e.dir.y + y * spread, e.dir.z + z * spread];
        const length = Math.hypot(x, y, z) || 1;
        [x, y, z] = [x / length, y / length, z / length];
      }
      const speed = pick(e.gather ?? e.speed ?? [0, 0]);
      const life = pick(e.life);
      array.set(origin, i);
      array[i + 3] = now + (e.delay ? pick(e.delay) : 0);
      array.set([x * speed, y * speed, z * speed, life], i + 4);
      array.set([pick(e.size), e.grow ?? 0, SHAPES.indexOf(e.shape), Math.random()], i + 8);
      array.set([e.gravity ?? 0, e.drag ?? 0, e.swirl ?? 0, e.gather ? 1 : 0], i + 12);
      array.set(from, i + 16);
      array.set(to, i + 19);
      this.#buffer.addUpdateRange(i, STRIDE);
      this.#next = (this.#next + 1) % CAPACITY;
    }
    this.#buffer.needsUpdate = true;
  }

  update(dt: number): void {
    this.mesh.material.uniforms.uTime!.value += dt;
  }

  clear(): void {
    const { array } = this.#buffer;
    for (let i = 0; i < CAPACITY; i++) {
      array[i * STRIDE + 3] = -1e6;
      array[i * STRIDE + 7] = 0.001;
    }
    this.#buffer.clearUpdateRanges();
    this.#buffer.needsUpdate = true;
  }
}

function material(): ShaderMaterial {
  return new ShaderMaterial({
    // Começa longe do zero: a precisão chega e as partículas por nascer ficam fora do tempo.
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aOrigin, aVelocity, aShape, aForces; attribute vec3 aColor, aFade;
      uniform float uTime;
      varying vec2 vP; varying vec3 vColor; varying float vShape, vAge, vSeed;
      vec3 whereAt(float t) {
        float k = clamp(t / aVelocity.w, 0.0, 1.0);
        vec3 way;
        if (aForces.w > 0.5) way = aVelocity.xyz * (1.0 - k * k * (3.0 - 2.0 * k));
        else way = aVelocity.xyz * (aForces.y > 0.01 ? (1.0 - exp(-aForces.y * t)) / aForces.y : t);
        float a = aForces.z * k * (aForces.w > 0.5 ? k : 1.0);
        way.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * way.xz;
        vec3 at = aOrigin.xyz + way;
        at.y -= 0.5 * aForces.x * t * t;
        // O que cai fica no chão.
        if (aForces.x > 0.0) at.y = max(at.y, 0.04);
        return at;
      }
      void main() {
        float t = uTime - aOrigin.w;
        float k = t / aVelocity.w;
        if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vP = position.xy; vShape = aShape.z; vAge = k; vSeed = aShape.w;
        vColor = mix(aColor, aFade, smoothstep(0.1, 0.8, k));
        float size = aShape.x * mix(1.0, aShape.y, k);
        vec4 view = modelViewMatrix * vec4(whereAt(t), 1.0);
        vec2 corner = position.xy * size;
        if (aShape.z > 0.5 && aShape.z < 1.5) {
          vec4 before = modelViewMatrix * vec4(whereAt(max(t - 0.035, 0.0)), 1.0);
          vec2 trail = view.xy - before.xy;
          float length_ = length(trail);
          vec2 axis = length_ > 1e-4 ? trail / length_ : vec2(0.0, 1.0);
          corner = axis * position.y * (size + length_ * 0.75) + vec2(axis.y, -axis.x) * position.x * size * 0.34;
          view.xy -= trail * 0.5;
        } else {
          float spin = aShape.w * 6.283 + (aShape.z > 1.5 && aShape.z < 2.5 ? t * (4.0 + aShape.w * 9.0) * (aShape.w > 0.5 ? 1.0 : -1.0) : t * 0.4);
          if (aShape.z > 3.5) spin = 0.35 * (aShape.w - 0.5);
          // Um estilhaço a rodar no espaço: visto de lado quase desaparece.
          if (aShape.z > 1.5 && aShape.z < 2.5) corner.x *= 0.2 + 0.8 * abs(cos(t * (5.0 + aShape.w * 8.0) + aShape.w * 20.0));
          corner = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * corner;
        }
        view.xy += corner;
        // À frente do que toca, para o chão não a cortar.
        view.z += size * 0.5;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vColor; varying float vShape, vAge, vSeed;
      ${NOISE_GLSL}
      void main() {
        float d = length(vP);
        float light = 0.0;
        vec3 color = vColor;
        float out_ = 1.0 - vAge;
        if (vShape < 0.5) {
          light = exp(-d * d * 5.5) * (1.0 - smoothstep(0.75, 1.0, d)) * out_;
        } else if (vShape < 1.5) {
          float body = 1.0 - abs(vP.x);
          // Cabeça cheia e cauda fina.
          float taper = smoothstep(-1.0, 0.7, vP.y) * smoothstep(1.0, 0.72, vP.y);
          light = pow(max(body, 0.0), 2.2) * taper * min(1.0, out_ * 2.2);
          color += vColor * pow(max(body, 0.0), 9.0) * taper;
        } else if (vShape < 2.5) {
          float edge = 1.0 - (abs(vP.x) * 1.7 + abs(vP.y + vP.x * (vSeed - 0.5)));
          if (edge < 0.0) discard;
          float facet = vP.x > (vSeed - 0.5) * 0.4 ? 1.0 : 0.42;
          light = (facet * 0.62 + smoothstep(0.16, 0.0, edge) * 0.9) * min(1.0, out_ * 3.0);
        } else if (vShape < 3.5) {
          float n = fbm(vP * 1.5 + vSeed * 40.0 + vAge * 0.6);
          light = smoothstep(vAge * 0.75, vAge * 0.75 + 0.42, n) * (1.0 - smoothstep(0.35, 1.0, d)) * out_ * 0.6;
        } else {
          vec2 q = abs(vP);
          float cross_ = max(0.0, 1.0 - q.x) * 0.018 / (q.y + 0.018) + max(0.0, 1.0 - q.y) * 0.018 / (q.x + 0.018);
          vec2 r = abs(mat2(0.7071, 0.7071, -0.7071, 0.7071) * vP) * 1.7;
          cross_ += 0.5 * (max(0.0, 1.0 - r.x) * 0.014 / (r.y + 0.014) + max(0.0, 1.0 - r.y) * 0.014 / (r.x + 0.014));
          light = (cross_ * (1.0 - smoothstep(0.55, 1.0, d)) + exp(-d * d * 26.0)) * out_ * out_;
        }
        gl_FragColor = vec4(color * light, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
}
