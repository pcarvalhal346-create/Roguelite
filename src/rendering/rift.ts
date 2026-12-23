import { Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, PointLight, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { NOISE_GLSL, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { shardGeometry } from '../assets/props.ts';
import { lerp, smoothstep, type Vec2 } from '../core/math.ts';

const SHARDS = 26;

interface Shard {
  angle: number;
  lift: number;
  reach: number;
  size: number;
  spin: number;
}

/** Uma fenda no tempo, com luz própria e estilhaços à volta. */
export class Rift {
  readonly root = new Group();
  readonly #plane: Mesh;
  readonly #material = riftMaterial();
  readonly #light = new PointLight(PALETTE.violet, 14, 14, 1.6);
  readonly #shards: InstancedMesh;
  readonly #orbits: Shard[];
  readonly #size: number;

  constructor(at: Vec2, random: () => number, size = 1) {
    this.#size = size;
    this.root.position.set(at.x, 0, at.z);
    this.#plane = new Mesh(new PlaneGeometry(3.4, 5.6), this.#material);
    this.#plane.position.y = 2.55 * size;
    this.#plane.rotation.y = Math.PI / 4;
    this.#light.position.set(0.8, 2.2 * size, 0.8);
    this.#light.distance = 14 * size;
    this.#shards = new InstancedMesh(shardGeometry(), toonMaterial({ rim: PALETTE.timeBright, rimStrength: 1.1 }), SHARDS);
    this.#shards.frustumCulled = false;
    this.#orbits = Array.from({ length: SHARDS }, (_, i) => {
      this.#shards.setColorAt(i, new Color(i % 4 === 0 ? PALETTE.gold : i % 3 ? PALETTE.violet : PALETTE.time));
      return { angle: random() * Math.PI * 2, lift: 0.3 + random() * 4.4, reach: 0.7 + random() * 1.1, size: 0.45 + random() * 1.1, spin: 0.4 + random() * 1.4 };
    });
    this.root.add(this.#plane, this.#light, this.#shards);
  }

  /** `open` de 0 (fechada) a 1. `there` de 0 (ainda não rasgou) a 1. */
  update(time: number, open: number, there = 1): void {
    this.root.visible = there > 0.001;
    if (!this.root.visible) return;
    this.#material.uniforms.uTime!.value = time;
    this.#material.uniforms.uOpen!.value = open;
    const size = this.#size;
    this.#plane.scale.set((0.42 + 0.58 * smoothstep(open)) * size * there ** 2, (0.86 + 0.14 * open) * size * Math.min(1, there * 1.6), 1);
    this.#light.intensity = (14 + 20 * open + Math.sin(time * 3) * 4) * there * size ** 2;
    this.#placeShards(time, open, there);
  }

  dispose(): void {
    this.#plane.geometry.dispose();
    this.#material.dispose();
    this.#shards.geometry.dispose();
    this.#shards.dispose();
    this.#light.dispose();
  }

  #placeShards(time: number, open: number, there: number): void {
    const [matrix, turn, tilt] = [new Matrix4(), new Quaternion(), new Vector3(0.3, 1, 0.2).normalize()];
    this.#orbits.forEach(({ angle, lift, reach, size, spin }, i) => {
      const a = angle + time * spin * lerp(0.12, 0.5, open);
      const d = reach * lerp(0.75, 1.45, open) * this.#size;
      const at = new Vector3(Math.cos(a) * d, (lift + Math.sin(time * 0.8 + angle * 3) * 0.16) * this.#size, Math.sin(a) * d);
      matrix.compose(at, turn.setFromAxisAngle(tilt, time * spin + angle), new Vector3().setScalar(size * this.#size * there));
      this.#shards.setMatrixAt(i, matrix);
    });
    this.#shards.instanceMatrix.needsUpdate = true;
  }
}

/** Uma fenda no ar: por dentro vê-se fundo, na borda o tempo arde. */
function riftMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uDeep: { value: new Color(0x140b3a) },
      uViolet: { value: new Color(PALETTE.violet) },
      uGold: { value: new Color(PALETTE.gold) },
      uBlue: { value: new Color(PALETTE.timeBright) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpen; uniform vec3 uDeep, uViolet, uGold, uBlue;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        // Arestas retas, como vidro partido, que saltam de vez em quando.
        float row = vUv.y * 4.5 + noise(vec2(floor(uTime * 2.0), 3.0)) * 0.4;
        float jag = mix(noise(vec2(floor(row), 1.0)), noise(vec2(floor(row) + 1.0, 1.0)), fract(row)) - 0.5;
        jag += (noise(vec2(vUv.y * 19.0, uTime * 1.3)) - 0.5) * 0.16;
        float width = pow(max(1.0 - abs(vUv.y), 0.0), 0.62) * 0.6;
        float d = abs(vUv.x + jag * 0.42) / max(width, 0.001);

        // Três camadas de fundo que andam a ritmos diferentes.
        vec2 p = vec2(vUv.x * 1.3 + jag * 0.4, vUv.y * 1.7);
        float far = fbm(p * 1.4 + vec2(0.0, uTime * 0.12));
        float near = fbm(p * 2.6 + vec2(uTime * 0.05, uTime * 0.34) + far);
        vec3 inside = mix(uDeep, uViolet * 0.8, smoothstep(0.35, 0.75, far));
        inside += uBlue * smoothstep(0.62, 0.86, near) * 0.8;
        float star = step(0.985, hash(floor(vUv * vec2(26.0, 44.0)))) * (0.5 + 0.5 * sin(uTime * 3.0 + vUv.y * 40.0));
        inside += uGold * star * 1.4;

        float rim = smoothstep(0.7, 0.96, d);
        float halo = exp(-max(d - 1.0, 0.0) * 5.0) * (1.0 - abs(vUv.y)) * step(1.0, d);
        vec3 edge = mix(uViolet * 1.6, mix(uGold, uBlue, 0.4) * 2.6, smoothstep(0.78, 1.0, d));
        vec3 color = mix(inside, edge, rim) * (0.8 + 0.5 * uOpen);
        float alpha = d < 1.0 ? 1.0 : halo * (0.35 + 0.35 * uOpen);
        if (d >= 1.0) color = mix(uViolet, uGold, 0.25) * 1.3;
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}
