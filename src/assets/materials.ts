import {
  AdditiveBlending, BackSide, Color, DataTexture, DoubleSide, GreaterDepth, type IUniform, KeepStencilOp, LinearFilter, type Material, MeshBasicMaterial,
  MeshToonMaterial, NotEqualStencilFunc, RedFormat, ReplaceStencilOp, type Side,
} from 'three';
import { smoothstep } from '../core/math.ts';
import { PALETTE } from './palette.ts';

export const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
    return v;
  }`;

/** Vento comum a relva, árvores e flores. O tempo é atualizado uma vez por frame. */
export const windUniforms = { uWindTime: { value: 0 } };

const SWAY_GLSL = /* glsl */ `
  if (uSway > 0.0) {
    vec3 origin = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
      origin = instanceMatrix[3].xyz;
    #endif
    float gust = sin(uWindTime * 1.3 + origin.x * 0.35 + origin.z * 0.2) + 0.5 * sin(uWindTime * 2.9 + position.y * 1.7 + origin.x);
    transformed.xz += vec2(0.8, 0.45) * gust * uSway * max(position.y - uSwayFrom, 0.0);
  }`;

let ramp: DataTexture | undefined;

/** Três tons com passagens curtas: sombra, meio-tom e luz. É isto que dá o ar de animação. */
function toonRamp(): DataTexture {
  if (ramp) return ramp;
  const size = 128;
  const data = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const t = i / (size - 1);
    const level = 0.2 + 0.4 * smoothstep((t - 0.38) / 0.2) + 0.4 * smoothstep((t - 0.58) / 0.27);
    data[i] = Math.round(level * 255);
  }
  ramp = new DataTexture(data, size, 1, RedFormat);
  ramp.minFilter = ramp.magFilter = LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

export interface ToonOptions {
  side?: Side;
  /** Folhas: vê-se dos dois lados, e a luz é a da copa e não a de cada face. */
  leafy?: boolean;
  /** Cor da luz de recorte na silhueta; 0 desliga. */
  rim?: number;
  rimStrength?: number;
  /** Quanto o vento move os vértices, por metro de altura. */
  sway?: number;
  /** Altura a partir da qual o vento se faz sentir. */
  swayFrom?: number;
}

export interface ToonUniforms {
  /** Multiplica as partes com luz própria. */
  uHeat: IUniform<number>;
  /** 0 = inteiro, 1 = desfeito. */
  uDissolve: IUniform<number>;
  /** Parado em Stasis: perde a cor e fica vidrado. */
  uChill: IUniform<number>;
}

type Shader = Parameters<Material['onBeforeCompile']>[0];

/**
 * Acrescenta uma alteração ao shader sem perder as anteriores. `key` tem de ser única por alteração:
 * é por ela que o Three.js sabe que dois materiais podem partilhar o mesmo programa.
 */
export function patchShader<M extends Material>(material: M, key: string, patch: (shader: Shader) => void): M {
  const previous = material.onBeforeCompile.bind(material);
  const previousKey = material.customProgramCacheKey.bind(material);
  const chained = Object.hasOwn(material, 'customProgramCacheKey') ? previousKey() : '';
  material.onBeforeCompile = (shader, renderer) => {
    previous(shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${chained}|${key}`;
  return material;
}

export type ToonMaterial = MeshToonMaterial & { toon: ToonUniforms };

/** Material base de tudo o que é sólido: tons lisos, recorte luminoso, metal e luz própria por vértice. */
export function toonMaterial({ side, leafy = false, rim = 0x9fb4ff, rimStrength = 0.55, sway = 0, swayFrom = 0.4 }: ToonOptions = {}): ToonMaterial {
  const material = new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }) as ToonMaterial;
  if (side !== undefined) material.side = side;
  if (leafy) material.side = DoubleSide;
  material.toon = { uHeat: { value: 1 }, uDissolve: { value: 0 }, uChill: { value: 0 } };
  const uniforms = {
    ...material.toon,
    ...windUniforms,
    uRim: { value: new Color(rim).multiplyScalar(rimStrength) },
    uSway: { value: sway },
    uSwayFrom: { value: swayFrom },
  };
  return patchShader(material, leafy ? 'toon-leafy' : 'toon', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aFx;
        varying vec2 vFx;
        varying vec3 vRest;
        uniform float uSway, uSwayFrom, uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFx = aFx;
        vRest = position;
        ${SWAY_GLSL}`,
      );
    // O Three.js vira as normais das costas; numa folha isso pintava metade de preto.
    if (leafy) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vFx;
        varying vec3 vRest;
        uniform float uHeat, uDissolve, uChill;
        uniform vec3 uRim;
        ${NOISE_GLSL}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dissolveEdge = 0.0;
        if (uDissolve > 0.0) {
          float grain = noise(vRest.xy * 7.0 + vRest.z * 5.0) * 0.6 + noise(vRest.zy * 15.0) * 0.25;
          // Desfaz-se de baixo para cima, como areia ao contrário.
          float gone = uDissolve * 1.75 - vRest.y * 0.28;
          if (grain < gone) discard;
          dissolveEdge = 1.0 - smoothstep(0.0, 0.13, grain - gone);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        // Câmara ortográfica: o olhar é sempre o eixo Z da vista.
        float facing = 1.0 - abs(normal.z);
        float lit = smoothstep(-0.3, 0.7, normal.y + normal.x * -0.4);
        outgoingLight += uRim * smoothstep(0.52, 0.78, facing) * lit * (0.4 + diffuseColor.rgb);
        #if NUM_DIR_LIGHTS > 0
          float shine = dot(normal, normalize(directionalLights[0].direction + vec3(0.0, 0.0, 1.0)));
          outgoingLight += max(vFx.y, 0.0) * (0.75 * smoothstep(0.93, 0.965, shine) + 0.2 * smoothstep(0.7, 0.76, shine)) * (diffuseColor.rgb + 0.15);
        #endif
        // Rosto: quase sem sombra, para os traços se lerem de longe.
        if (vFx.y < 0.0) outgoingLight = mix(outgoingLight, diffuseColor.rgb * (0.9 + 0.12 * normal.y) + totalEmissiveRadiance, -0.8 * vFx.y);
        outgoingLight = mix(outgoingLight, diffuseColor.rgb * 2.4 * uHeat, vFx.x);
        outgoingLight = mix(outgoingLight, vec3(1.5, 1.0, 3.6), dissolveEdge);
        if (uChill > 0.0) {
          float grey = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
          vec3 glass = vec3(0.16, 0.34, 0.62) + grey * vec3(0.62, 0.95, 1.3) + vec3(0.35, 0.8, 1.5) * pow(facing, 2.0);
          outgoingLight = mix(outgoingLight, glass, uChill * 0.85);
        }
        #include <opaque_fragment>`,
      );
  });
}

/**
 * Contorno: a mesma malha, virada do avesso e um pouco mais gorda. Não é tinta preta: é a cor da própria
 * peça, muito escurecida, como num quadro pintado.
 */
export function outlineMaterial(width: number, color: number = PALETTE.outline): Material {
  const material = new MeshBasicMaterial({ color, side: BackSide, vertexColors: true });
  return patchShader(material, 'outline', (shader) => {
    shader.uniforms.uWidth = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aSmooth, aFx;\nuniform float uWidth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aSmooth * uWidth * aFx.z;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * vColor.rgb * 0.55, 0.62);');
  });
}

/** O mesmo vento do `toonMaterial`, para o contorno acompanhar a copa. */
export function swayWithWind<M extends Material>(material: M, sway: number, swayFrom = 0.4): M {
  return patchShader(material, 'sway', (shader) => {
    Object.assign(shader.uniforms, windUniforms, { uSway: { value: sway }, uSwayFrom: { value: swayFrom } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSway, uSwayFrom, uWindTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY_GLSL}`);
  });
}

const CHARACTER_STENCIL = 1;

export function markInStencil(material: Material): void {
  material.stencilWrite = true;
  material.stencilRef = CHARACTER_STENCIL;
  material.stencilZPass = ReplaceStencilOp;
}

/** Camada das silhuetas. Só a câmara do jogo a vê: numa cena, quem está atrás de uma caixa está atrás de uma caixa. */
export const BEHIND = 1;

/** Vê-se só onde algo tapa a personagem, e nunca por cima dela própria. */
export function silhouetteMaterial(color: number): Material {
  return new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.5,
    depthFunc: GreaterDepth,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: CHARACTER_STENCIL,
    stencilFunc: NotEqualStencilFunc,
    stencilZPass: ReplaceStencilOp,
    stencilFail: KeepStencilOp,
  });
}

/** Corpo translúcido de um eco: quase vazio por dentro, aceso no contorno. */
export function echoMaterial(color: number, opacity: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false });
  return patchShader(material, 'echo', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEdge = 1.0 - abs(transformedNormal.z) / max(length(transformedNormal), 1e-4);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <opaque_fragment>', `// Em triângulos muito finos o valor interpolado foge da escala, e dava pontos pretos.
        float edge = clamp(vEdge, 0.0, 1.0);
        outgoingLight *= 1.0 + 1.2 * edge;
        diffuseColor.a *= 0.16 + 0.84 * edge * edge;
        #include <opaque_fragment>`);
  });
}

export interface HologramUniforms {
  uTime: IUniform<number>;
  /** Presença, de 0 a 1. */
  uShown: IUniform<number>;
  /** 1 com mana para voltar, 0 sem ela: fica apagado e cinzento. */
  uAble: IUniform<number>;
}

/** Corpo do holograma do Rewind: vidro azul aceso no contorno, com o tempo a escorrer por ele para trás. */
export function hologramMaterial({ glass, edge, sand }: { glass: number; edge: number; sand: number } = { glass: 0x2f6fd8, edge: PALETTE.timeBright, sand: PALETTE.gold }): { material: MeshBasicMaterial; uniforms: HologramUniforms } {
  const material = new MeshBasicMaterial({ transparent: true });
  const uniforms: HologramUniforms = { uTime: { value: 0 }, uShown: { value: 0 }, uAble: { value: 1 } };
  const colors = { uGlass: { value: new Color(glass) }, uEdge: { value: new Color(edge) }, uSand: { value: new Color(sand) }, uDull: { value: new Color(PALETTE.violet) } };
  patchShader(material, 'hologram', (shader) => {
    Object.assign(shader.uniforms, uniforms, colors);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vEdge; varying vec3 vRest;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvEdge = 1.0 - abs(transformedNormal.z) / max(length(transformedNormal), 1e-4);\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vEdge; varying vec3 vRest;
        uniform float uTime, uShown, uAble; uniform vec3 uGlass, uEdge, uSand, uDull;
        ${NOISE_GLSL}`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // Aparece e desaparece grão a grão, como areia.
        float grain = noise(vRest.xy * 16.0 + vRest.z * 9.0);
        if (grain > uShown * 1.1) discard;
        float rim = smoothstep(0.35, 0.95, clamp(vEdge, 0.0, 1.0));
        float lines = smoothstep(0.25, 0.5, abs(fract(vRest.y * 13.0 - uTime * 0.9) - 0.5));
        // Uma faixa dourada que o percorre de cima a baixo.
        float sweep = smoothstep(0.16, 0.0, abs(fract(vRest.y * 0.42 + uTime * 0.55) - 0.5));
        float lift = smoothstep(0.0, 1.9, vRest.y);
        vec3 color = uGlass * (0.95 + 1.1 * lift) + uEdge * (rim * 2.1 + lines * 0.4) + uSand * sweep * (1.1 + rim);
        color = mix(uDull * (0.4 + rim), color, 0.25 + 0.75 * uAble);
        outgoingLight = color;
        diffuseColor.a = clamp(0.62 + 0.4 * rim + 0.1 * lines + 0.3 * sweep, 0.0, 0.97) * mix(0.45, 1.0, uAble);
        #include <opaque_fragment>`);
  });
  return { material, uniforms };
}
