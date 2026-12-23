import { Color, type Material, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { NOISE_GLSL, patchShader } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';

const MIST_LEVEL = -13;
/** Altura a que as falésias já desapareceram por completo na névoa. */
const HIDDEN_AT = -6;

const MIST_GLSL = /* glsl */ `
  uniform float uMistTime; uniform vec3 uMistDeep; uniform vec3 uMistLight;
  vec3 mistColor(vec2 world) {
    vec2 p = world * 0.07;
    vec2 drift = vec2(uMistTime * 0.012, -uMistTime * 0.02);
    float warp = fbm(p * 1.3 + drift);
    float n = fbm(p + warp * 1.6 - drift * 0.6);
    return mix(uMistDeep, uMistLight, smoothstep(0.34, 0.74, n) * 0.75);
  }`;

const uniforms = {
  uMistTime: { value: 0 },
  uMistDeep: { value: new Color(PALETTE.mistDeep) },
  uMistLight: { value: new Color(PALETTE.mistLight) },
};

/** Mar de névoa por baixo das ilhas. */
export function createMist(): { mesh: Mesh; update(time: number, x: number, z: number): void } {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPos = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vPos;
      ${NOISE_GLSL}
      ${MIST_GLSL}
      void main() {
        gl_FragColor = vec4(mistColor(vPos), 1.0);
        #include <colorspace_fragment>
      }`,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2), material);
  mesh.position.y = MIST_LEVEL;
  mesh.renderOrder = -10;
  return {
    mesh,
    update(time, x, z) {
      uniforms.uMistTime.value = time;
      mesh.position.x = x;
      mesh.position.z = z;
    },
  };
}

/**
 * Faz um `toonMaterial` desvanecer-se na névoa à medida que desce. Usa a cor exata da névoa que
 * está por trás de cada píxel, por isso o fundo das falésias não deixa recorte.
 */
export function fadeIntoMist<M extends Material>(material: M): M {
  return patchShader(material, 'mist', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMistPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 mistPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mistPos = instanceMatrix * mistPos;
        #endif
        vMistPos = (modelMatrix * mistPos).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vMistPos;\n${MIST_GLSL}\nvoid main() {`)
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float mistAmount = smoothstep(-0.4, ${HIDDEN_AT.toFixed(1)}, vMistPos.y);
        if (mistAmount > 0.0) {
          // Câmara ortográfica: o raio de visão tem a mesma direção em todo o ecrã.
          vec3 ray = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
          vec2 behind = vMistPos.xz - ray.xz / ray.y * (vMistPos.y - ${MIST_LEVEL.toFixed(1)});
          outgoingLight = mix(outgoingLight, mistColor(behind), mistAmount);
        }
        #include <opaque_fragment>`,
      );
  });
}
