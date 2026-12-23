import { Color, Group, type Material, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { patchShader, windUniforms } from '../assets/materials.ts';
import { noiseTexture } from '../assets/noise.ts';
import { PALETTE } from '../assets/palette.ts';

const MIST_LEVEL = -13;
/** Farrapos soltos à frente das falésias: é o que dá profundidade ao vazio. */
const WISP_LEVEL = -4.2;
/** Altura a que as falésias já desapareceram por completo na névoa. */
const HIDDEN_AT = -7.5;

/** Cor para dentro do shader, já em espaço linear. */
export const glslColor = (hex: number): string => `vec3(${new Color(hex).toArray().map((v) => v.toFixed(4)).join(', ')})`;

const MIST_GLSL = /* glsl */ `
  uniform sampler2D uNoise; uniform float uWindTime;
  float mistBody(vec2 world, float pace) {
    vec2 drift = vec2(uWindTime * 0.0012, -uWindTime * 0.002) * pace;
    float warp = texture2D(uNoise, world * 0.0125 + drift).r;
    float wide = texture2D(uNoise, world * 0.009 + warp * 0.17 - drift * 0.6).g;
    float crest = texture2D(uNoise, world * 0.026 + warp * 0.25 + drift * 1.6).r;
    return wide * 0.68 + crest * 0.32;
  }
  vec3 mistColor(vec2 world) {
    float body = mistBody(world, 1.0);
    vec3 color = mix(${glslColor(PALETTE.mistDeep)}, ${glslColor(PALETTE.mistLight)}, smoothstep(0.3, 0.7, body));
    return mix(color, ${glslColor(PALETTE.mistWarm)}, smoothstep(0.56, 0.78, body) * 0.55);
  }`;

const uniforms = { uNoise: { value: noiseTexture() }, ...windUniforms };

const plane = (y: number, body: string, transparent: boolean): Mesh => {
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
      ${MIST_GLSL}
      void main() {
        ${body}
        #include <colorspace_fragment>
      }`,
    transparent,
    depthWrite: false,
  });
  const mesh = new Mesh(new PlaneGeometry(130, 130).rotateX(-Math.PI / 2), material);
  mesh.position.y = y;
  return mesh;
};

/** Mar de névoa por baixo das ilhas, em duas alturas que se movem a ritmos diferentes. */
export function createMist(): { root: Group; update(x: number, z: number): void } {
  const root = new Group();
  const sea = plane(MIST_LEVEL, 'gl_FragColor = vec4(mistColor(vPos), 1.0);', false);
  sea.renderOrder = -10;
  const wisps = plane(
    WISP_LEVEL,
    `float body = mistBody(vPos * 1.7 + 31.0, 3.2);
     vec3 color = mix(${glslColor(PALETTE.mistLight)}, ${glslColor(PALETTE.mistWarm)}, smoothstep(0.55, 0.8, body) * 0.7);
     gl_FragColor = vec4(color, smoothstep(0.46, 0.8, body) * 0.62);`,
    true,
  );
  wisps.renderOrder = -5;
  root.add(sea, wisps);
  return {
    root,
    update(x, z) {
      root.position.set(x, 0, z);
    },
  };
}

export interface AirOptions {
  /** Pinceladas de cor e escurecimento junto ao chão, para nada parecer pousado por cima. */
  painted?: boolean;
  grounded?: boolean;
}

/**
 * Mete um material no ar da zona: sombras de nuvens, e a névoa a engolir o que desce. A névoa usa a cor
 * exata do que está por trás de cada píxel, por isso o fundo das falésias não deixa recorte.
 */
export function inTheAir<M extends Material>(material: M, { painted = false, grounded = false }: AirOptions = {}): M {
  return patchShader(material, `air${painted ? '-painted' : ''}${grounded ? '-grounded' : ''}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        vWorld = (modelMatrix * placed).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vWorld;\n${MIST_GLSL}\nvoid main() {`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${painted ? /* glsl */ `
        float blot = texture2D(uNoise, (vWorld.xz + vWorld.y * vec2(0.8, 0.6)) * 0.21).r;
        diffuseColor.rgb *= mix(vec3(0.86, 0.84, 0.95), vec3(1.1, 1.09, 1.03), smoothstep(0.36, 0.62, blot));` : ''}
        ${grounded ? /* glsl */ `
        diffuseColor.rgb *= mix(vec3(0.6, 0.56, 0.78), vec3(1.0), smoothstep(-0.15, 0.85, vWorld.y));` : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float cloud = smoothstep(0.4, 0.62, texture2D(uNoise, vWorld.xz * 0.013 + uWindTime * vec2(0.0036, 0.0017)).g);
        outgoingLight *= mix(vec3(0.8, 0.79, 0.93), vec3(1.0), cloud);
        float mistAmount = smoothstep(-0.8, ${HIDDEN_AT.toFixed(1)}, vWorld.y);
        if (mistAmount > 0.0) {
          // Câmara ortográfica: o raio de visão tem a mesma direção em todo o ecrã.
          vec3 ray = vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z);
          vec2 behind = vWorld.xz - ray.xz / ray.y * (vWorld.y - ${MIST_LEVEL.toFixed(1)});
          outgoingLight = mix(outgoingLight, mistColor(behind), mistAmount);
        }
        #include <opaque_fragment>`,
      );
  });
}
