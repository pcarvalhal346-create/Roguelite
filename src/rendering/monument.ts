import {
  AdditiveBlending, Color, DoubleSide, Group, InstancedMesh, type Material, Matrix4, Mesh, PlaneGeometry, PointLight, Quaternion,
  ShaderMaterial, Vector3,
} from 'three';
import { merge, withOutlineNormals } from '../assets/geometry.ts';
import { NOISE_GLSL, outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { clockFaceGeometry, clockHandGeometry, gear, shardGeometry } from '../assets/props.ts';
import type { ZoneConfig } from '../config/index.ts';
import { lerp, smoothstep } from '../core/math.ts';
import { glowSprite } from './glow.ts';

const SHARDS = 26;
/** Horas a que o relógio parou. */
const STOPPED = { hour: 0.62, minute: -0.95 };

interface Shard {
  angle: number;
  lift: number;
  reach: number;
  size: number;
  spin: number;
}

/** O relógio partido e a Fratura: parados até a zona ficar segura, vivos a partir daí. */
export class Monument {
  readonly root = new Group();
  readonly #hour: Mesh;
  readonly #minute: Mesh;
  readonly #gears: Mesh[] = [];
  readonly #rift: Mesh;
  readonly #riftMaterial: ShaderMaterial;
  readonly #light: PointLight;
  readonly #shards: InstancedMesh;
  readonly #orbits: Shard[];
  #open = 0;

  constructor({ exit, scenery }: ZoneConfig, solid: Material, random: () => number) {
    const { x, y, z, radius } = scenery.clock;
    const face = new Group();
    face.position.set(x, y, z);
    face.rotation.set(-0.3, Math.PI / 4, 0.13, 'YXZ');
    const brass = toonMaterial({ rim: PALETTE.goldBright, rimStrength: 0.5 });
    const line = outlineMaterial(0.045);
    const add = (geometry: Parameters<typeof withOutlineNormals>[0], material: Material, depth: number): Mesh => {
      const mesh = new Mesh(withOutlineNormals(geometry), material);
      mesh.position.z = depth;
      mesh.castShadow = true;
      mesh.add(new Mesh(mesh.geometry, line));
      face.add(mesh);
      return mesh;
    };
    add(clockFaceGeometry(radius, random), solid, 0);
    this.#hour = add(clockHandGeometry(radius * 0.5, radius * 0.045), brass, 0.42);
    this.#minute = add(clockHandGeometry(radius * 0.78, radius * 0.034), brass, 0.62);
    // Maquinaria à vista por trás do mostrador.
    for (const [gx, gy, size, teeth] of [[-0.2, -0.16, 0.42, 20], [0.3, 0.12, 0.27, 14], [-0.02, 0.44, 0.24, 12]] as const) {
      const wheel = add(merge(gear(radius * size, radius * 0.07, teeth, PALETTE.brass, { metal: 0.8 })), solid, -radius * 0.17);
      wheel.position.x = gx * radius;
      wheel.position.y = gy * radius;
      this.#gears.push(wheel);
    }
    const halo = glowSprite(PALETTE.violet, radius * 4.2, 0.4);
    halo.position.z = -2.4;
    face.add(halo);
    this.root.add(face);

    this.#riftMaterial = riftMaterial();
    this.#rift = new Mesh(new PlaneGeometry(3.4, 5.6), this.#riftMaterial);
    this.#rift.position.set(exit.x, 2.55, exit.z);
    this.#rift.rotation.y = Math.PI / 4;
    this.#light = new PointLight(PALETTE.violet, 14, 14, 1.6);
    this.#light.position.set(exit.x + 0.8, 2.2, exit.z + 0.8);

    const glass = toonMaterial({ rim: PALETTE.timeBright, rimStrength: 1.1 });
    this.#shards = new InstancedMesh(shardGeometry(), glass, SHARDS);
    this.#shards.frustumCulled = false;
    this.#orbits = Array.from({ length: SHARDS }, (_, i) => {
      this.#shards.setColorAt(i, new Color(i % 4 === 0 ? PALETTE.gold : i % 3 ? PALETTE.violet : PALETTE.time));
      return { angle: random() * Math.PI * 2, lift: 0.3 + random() * 4.4, reach: 0.7 + random() * 1.1, size: 0.45 + random() * 1.1, spin: 0.4 + random() * 1.4 };
    });
    this.root.add(this.#rift, this.#light, this.#shards);
    this.reset();
  }

  /** De 0, fechada, a 1, aberta. */
  get open(): number {
    return this.#open;
  }

  update(time: number, dt: number, exitOpen: boolean): void {
    this.#open += ((exitOpen ? 1 : 0) - this.#open) * Math.min(1, dt * 1.8);
    const open = this.#open;
    // O relógio está parado. Quando o caminho abre, anda para trás.
    const pace = dt * open;
    this.#hour.rotation.z += pace * 0.6;
    this.#minute.rotation.z += pace * 3.4;
    this.#gears.forEach((wheel, i) => (wheel.rotation.z += pace * [0.7, -1.05, 1.2][i]!));
    // Um ponteiro que tenta andar e não consegue.
    this.#minute.rotation.z += (1 - open) * Math.sin(time * 2.1) ** 15 * dt * 1.4 * Math.cos(time * 9);

    this.#riftMaterial.uniforms.uTime!.value = time;
    this.#riftMaterial.uniforms.uOpen!.value = open;
    this.#rift.scale.set(0.42 + 0.58 * smoothstep(open), 0.86 + 0.14 * open, 1);
    this.#light.intensity = 14 + 20 * open + Math.sin(time * 3) * 4;
    this.#placeShards(time);
  }

  reset(): void {
    this.#open = 0;
    this.#hour.rotation.z = STOPPED.hour;
    this.#minute.rotation.z = STOPPED.minute;
  }

  #placeShards(time: number): void {
    const [matrix, turn, tilt] = [new Matrix4(), new Quaternion(), new Vector3(0.3, 1, 0.2).normalize()];
    const { x, z } = this.#rift.position;
    this.#orbits.forEach(({ angle, lift, reach, size, spin }, i) => {
      const a = angle + time * spin * lerp(0.12, 0.5, this.#open);
      const d = reach * lerp(0.75, 1.45, this.#open);
      const at = new Vector3(x + Math.cos(a) * d, lift + Math.sin(time * 0.8 + angle * 3) * 0.16, z + Math.sin(a) * d);
      matrix.compose(at, turn.setFromAxisAngle(tilt, time * spin + angle), new Vector3(size, size, size));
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

/** Poeira de tempo suspensa no ar, à volta de quem joga. */
export function createMotes(count = 150): { mesh: Mesh; update(time: number, x: number, z: number): void } {
  const material = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFocus: { value: { x: 0, y: 0 } }, uGold: { value: new Color(PALETTE.gold) }, uBlue: { value: new Color(PALETTE.time) } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec2 uFocus;
      varying vec2 vUv; varying float vLight; varying float vKind;
      ${NOISE_GLSL}
      void main() {
        vUv = uv * 2.0 - 1.0;
        float id = float(gl_InstanceID);
        vec3 seed = vec3(hash(vec2(id, 1.0)), hash(vec2(id, 2.0)), hash(vec2(id, 3.0)));
        vec3 drift = vec3(uTime * 0.22 + sin(uTime * 0.4 + id) * 0.5, uTime * 0.12, uTime * 0.13 + cos(uTime * 0.3 + id) * 0.5);
        const vec3 BOX = vec3(30.0, 5.5, 30.0);
        // A caixa segue o jogador, mas cada grão fica no seu lugar do mundo.
        vec3 at = mod(seed * BOX + drift - vec3(uFocus.x, 0.0, uFocus.y) + BOX * vec3(0.5, 0.0, 0.5), BOX) - BOX * vec3(0.5, 0.0, 0.5);
        at += vec3(uFocus.x, 0.2, uFocus.y);
        float edge = smoothstep(0.0, 0.8, at.y) * smoothstep(5.6, 4.0, at.y);
        vLight = edge * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.6 + seed.x) + id * 2.0), 3.0));
        vKind = step(0.6, seed.y);
        vec4 view = viewMatrix * vec4(at, 1.0);
        view.xy += position.xy * (0.045 + 0.06 * seed.z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uGold, uBlue; varying vec2 vUv; varying float vLight; varying float vKind;
      void main() {
        float d = length(vUv);
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(mix(uGold, uBlue, vKind) * (1.0 + 1.5 * a), a * a * vLight);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, count);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(time, x, z) {
      material.uniforms.uTime!.value = time;
      material.uniforms.uFocus!.value = { x, y: z };
    },
  };
}
