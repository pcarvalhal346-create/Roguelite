import { AdditiveBlending, Color, DoubleSide, Group, InstancedMesh, type Material, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { merge, withOutlineNormals } from '../assets/geometry.ts';
import { NOISE_GLSL, outlineMaterial, toonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { clockFaceGeometry, clockHandGeometry, gear } from '../assets/props.ts';
import type { ZoneConfig } from '../config/index.ts';
import type { Exit } from './gateway.ts';
import { glowSprite } from './glow.ts';
import { Rift } from './rift.ts';

/** Horas a que o relógio parou. */
const STOPPED = { hour: 0.62, minute: -0.95 };

/** O relógio partido e a Fratura: parados até a zona ficar segura, vivos a partir daí. */
export class Monument implements Exit {
  readonly root = new Group();
  readonly #hour: Mesh;
  readonly #minute: Mesh;
  readonly #gears: Mesh[] = [];
  readonly #rift: Rift;
  #open = 0;

  constructor({ exit, scenery, below }: ZoneConfig, solid: Material, random: () => number) {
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
    // Debaixo de terra não há céu onde o pendurar.
    face.visible = !below;
    this.root.add(face);

    this.#rift = new Rift(exit, random);
    this.root.add(this.#rift.root);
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

    this.#rift.update(time, open);
  }

  reset(): void {
    this.#open = 0;
    this.#hour.rotation.z = STOPPED.hour;
    this.#minute.rotation.z = STOPPED.minute;
  }
}

/** Poeira de tempo suspensa no ar, à volta de quem joga. */
export function createMotes([gold, blue]: readonly [number, number], count = 150): { mesh: Mesh; update(time: number, x: number, z: number): void } {
  const material = new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFocus: { value: { x: 0, y: 0 } }, uGold: { value: new Color(gold) }, uBlue: { value: new Color(blue) } },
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
        vLight = edge * (0.35 + 0.65 * pow(max(0.0, 0.5 + 0.5 * sin(uTime * (0.6 + seed.x) + id * 2.0)), 3.0));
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

/**
 * Chuva que ficou no ar. À volta de Lucius ainda cai, devagar; quando o caminho se abre, cai toda.
 */
export function createRain(count = 420): { mesh: Mesh; update(dt: number, x: number, z: number, falling: number): void } {
  const material = new ShaderMaterial({
    uniforms: { uFall: { value: 0 }, uNear: { value: 0 }, uFocus: { value: { x: 0, y: 0 } } },
    vertexShader: /* glsl */ `
      uniform float uFall; uniform float uNear; uniform vec2 uFocus;
      varying vec2 vUv; varying float vLight;
      ${NOISE_GLSL}
      void main() {
        vUv = uv * 2.0 - 1.0;
        float id = float(gl_InstanceID);
        vec3 seed = vec3(hash(vec2(id, 4.0)), hash(vec2(id, 5.0)), hash(vec2(id, 6.0)));
        const vec3 BOX = vec3(30.0, 8.0, 30.0);
        vec3 at = mod(seed * BOX - vec3(uFocus.x, 0.0, uFocus.y) + BOX * vec3(0.5, 0.0, 0.5), BOX) - BOX * vec3(0.5, 0.0, 0.5);
        // Quem traz tempo consigo fá-la cair à sua volta.
        float close = smoothstep(4.6, 1.6, length(at.xz));
        at.y = mod(at.y - uFall - uNear * close, BOX.y);
        at += vec3(uFocus.x, 0.1, uFocus.y);
        vLight = smoothstep(0.0, 0.5, at.y) * smoothstep(8.0, 6.0, at.y) * (0.45 + 0.55 * seed.x) + close * 0.25;
        vec4 view = viewMatrix * vec4(at, 1.0);
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        view.xyz += up * position.y * (0.15 + 0.16 * seed.z) + vec3(position.x * 0.021, 0.0, 0.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vLight;
      void main() {
        float drop = smoothstep(1.0, 0.2, abs(vUv.x)) * smoothstep(1.0, 0.1, abs(vUv.y));
        gl_FragColor = vec4(vec3(0.82, 0.93, 1.0), drop * vLight * 1.15);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, count);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(dt, x, z, falling) {
      material.uniforms.uFall!.value += dt * 9 * falling;
      material.uniforms.uNear!.value += dt * 3.2;
      material.uniforms.uFocus!.value = { x, y: z };
    },
  };
}

/**
 * Folhas que ficaram paradas a meio da queda. Lucius traz tempo consigo: as que estão perto dele
 * rodam e afastam-se. Quando o caminho se abre, caem todas.
 */
export function createLeaves(colors: readonly number[], count = 260): { mesh: Mesh; update(dt: number, x: number, z: number, falling: number): void } {
  const tints = Array.from({ length: 4 }, (_, i) => new Color(colors[i % colors.length]!));
  const material = new ShaderMaterial({
    uniforms: { uFall: { value: 0 }, uFocus: { value: { x: 0, y: 0 } }, uTints: { value: tints } },
    vertexShader: /* glsl */ `
      uniform float uFall; uniform vec2 uFocus; uniform vec3 uTints[4];
      varying vec2 vUv; varying vec3 vTint; varying float vShade;
      ${NOISE_GLSL}
      mat3 turn(vec3 axis, float a) {
        float s = sin(a), c = cos(a), k = 1.0 - c;
        return mat3(k * axis.x * axis.x + c, k * axis.x * axis.y + axis.z * s, k * axis.x * axis.z - axis.y * s,
          k * axis.x * axis.y - axis.z * s, k * axis.y * axis.y + c, k * axis.y * axis.z + axis.x * s,
          k * axis.x * axis.z + axis.y * s, k * axis.y * axis.z - axis.x * s, k * axis.z * axis.z + c);
      }
      void main() {
        vUv = uv * 2.0 - 1.0;
        float id = float(gl_InstanceID);
        vec3 seed = vec3(hash(vec2(id, 5.0)), hash(vec2(id, 6.0)), hash(vec2(id, 7.0)));
        const vec3 BOX = vec3(34.0, 7.0, 34.0);
        float fall = uFall * (0.55 + 0.5 * seed.x);
        vec3 at = seed * BOX - vec3(uFocus.x, fall, uFocus.y);
        at.xz += vec2(sin(fall * 1.6 + id), cos(fall * 1.3 + id * 2.0)) * 0.4;
        at = mod(at + BOX * vec3(0.5, 0.0, 0.5), BOX) - BOX * vec3(0.5, 0.0, 0.5);
        float near = smoothstep(3.2, 0.5, length(at.xz)) * smoothstep(4.0, 1.5, at.y);
        at.xz += normalize(at.xz + 0.001) * near * 0.7;
        float spin = id * 2.4 + fall * 2.2 + near * 3.0;
        mat3 pose = turn(normalize(seed - 0.45), spin);
        float size = (0.1 + 0.07 * seed.z) * smoothstep(0.05, 0.6, at.y) * smoothstep(7.0, 6.2, at.y);
        vec3 normal = pose * vec3(0.0, 0.0, 1.0);
        vShade = 0.72 + 0.5 * abs(normal.y) + near * 0.5;
        vTint = uTints[int(mod(id, 4.0))];
        vec3 world = at + vec3(uFocus.x, 0.1, uFocus.y) + pose * (position * vec3(0.62, 1.0, 1.0) * size);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vTint; varying float vShade;
      void main() {
        // Folha em lança, com a nervura mais clara.
        float wide = 0.92 * (1.0 - vUv.y * vUv.y) * (1.0 - 0.28 * vUv.y);
        if (abs(vUv.x) > wide) discard;
        float vein = smoothstep(0.1, 0.0, abs(vUv.x));
        gl_FragColor = vec4(vTint * (vShade + vein * 0.35), 1.0);
        #include <colorspace_fragment>
      }`,
    side: DoubleSide,
  });
  const mesh = new InstancedMesh(new PlaneGeometry(2, 2), material, count);
  mesh.frustumCulled = false;
  return {
    mesh,
    update(dt, x, z, falling) {
      material.uniforms.uFall!.value += dt * falling;
      material.uniforms.uFocus!.value = { x, y: z };
    },
  };
}
