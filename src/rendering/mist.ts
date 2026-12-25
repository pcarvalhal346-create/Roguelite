import { BackSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, type Material, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry } from 'three';
import { NOISE_GLSL, patchShader, windUniforms } from '../assets/materials.ts';
import { noiseTexture } from '../assets/noise.ts';
import { lookGlsl, lookUniforms } from './looks.ts';

const MIST_LEVEL = -13;
/** Farrapos soltos à frente das falésias: é o que dá profundidade ao vazio. */
const WISP_LEVEL = -4.2;
/** Altura a que as falésias já desapareceram por completo na névoa. */
const HIDDEN_AT = -7.5;

const MIST_GLSL = /* glsl */ `
  uniform sampler2D uNoise; uniform float uWindTime;
  ${lookGlsl('mistDeep', 'mistLight', 'mistWarm')}
  float mistBody(vec2 world, float pace) {
    vec2 drift = vec2(uWindTime * 0.0012, -uWindTime * 0.002) * pace;
    float warp = texture2D(uNoise, world * 0.0125 + drift).r;
    float wide = texture2D(uNoise, world * 0.009 + warp * 0.17 - drift * 0.6).g;
    float crest = texture2D(uNoise, world * 0.026 + warp * 0.25 + drift * 1.6).r;
    return wide * 0.68 + crest * 0.32;
  }
  vec3 mistColor(vec2 world) {
    float body = mistBody(world, 1.0);
    vec3 color = mix(uMistDeep, uMistLight, smoothstep(0.3, 0.7, body));
    return mix(color, uMistWarm, smoothstep(0.56, 0.78, body) * 0.55);
  }`;

const uniforms = { uNoise: { value: noiseTexture() }, ...windUniforms, ...lookUniforms };

const plane = (y: number, body: string, transparent: boolean): Mesh => {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vPos, vCentre;
      void main() {
        vCentre = modelMatrix[3].xz;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPos = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vPos, vCentre;
      ${lookGlsl('horizon')}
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

/** Céu de noite, ou o escuro do teto de uma caverna. A câmara do jogo nunca o vê: só o título e as cutscenes. */
function createSky(open: boolean): Mesh {
  const material = new ShaderMaterial({
    uniforms: lookUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${lookGlsl('horizon', 'skyLow', 'skyMid', 'skyTop', 'cloud')}
      ${NOISE_GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        float up = dir.y;
        vec3 color = mix(uHorizon, uSkyLow, smoothstep(-0.12, 0.05, up));
        color = mix(color, uSkyMid, smoothstep(0.03, 0.3, up));
        color = mix(color, uSkyTop, smoothstep(0.25, 0.8, up));
        // A costura do céu fica virada para onde nenhuma câmara olha.
        vec2 sphere = vec2(atan(dir.x + dir.z, dir.z - dir.x) * 1.6, up * 3.0);
        color = mix(color, uCloud, smoothstep(0.52, 0.8, fbm(sphere * vec2(1.6, 4.0))) * smoothstep(-0.05, 0.12, up) * smoothstep(0.6, 0.15, up) * 0.45);
        ${open ? /* glsl */ `
        vec2 cell = floor(sphere * 34.0);
        vec2 spot = fract(sphere * 34.0) - 0.5 - (vec2(hash(cell), hash(cell + 7.0)) - 0.5) * 0.7;
        float bright = step(0.9, hash(cell + 3.0)) * hash(cell + 11.0);
        color += vec3(0.95, 0.92, 1.0) * bright * smoothstep(0.09, 0.0, length(spot)) * smoothstep(0.04, 0.3, up) * 1.6;` : /* glsl */ `
        // Camadas de rocha, quase sem luz.
        float strata = fbm(vec2(up * 9.0 + fbm(sphere * 1.3) * 1.6, sphere.x * 0.35));
        color = mix(uHorizon, uCloud * 2.6, smoothstep(0.42, 0.72, strata) * smoothstep(0.75, 0.05, up));`}
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
    side: BackSide,
    depthWrite: false,
  });
  const sky = new Mesh(new SphereGeometry(90, 32, 20), material);
  sky.renderOrder = -20;
  sky.visible = false;
  return sky;
}

/** Mar de névoa por baixo das ilhas, em duas alturas que se movem a ritmos diferentes. */
export function createMist(open = true): { root: Group; sky: Mesh; update(x: number, z: number): void } {
  const root = new Group();
  // Ao longe, o mar de névoa funde-se com o céu, para não se ver onde acaba.
  const sea = plane(MIST_LEVEL, `gl_FragColor = vec4(mix(mistColor(vPos), uHorizon, smoothstep(30.0, 62.0, distance(vPos, vCentre))), 1.0);`, false);
  sea.renderOrder = -10;
  const wisps = plane(
    WISP_LEVEL,
    `float body = mistBody(vPos * 1.7 + 31.0, 3.2);
     vec3 color = mix(uMistLight, uMistWarm, smoothstep(0.55, 0.8, body) * 0.7);
     gl_FragColor = vec4(color, smoothstep(0.46, 0.8, body) * 0.62);`,
    true,
  );
  wisps.renderOrder = -5;
  const sky = createSky(open);
  root.add(sky, sea);
  if (open) root.add(wisps);
  return {
    root,
    sky,
    update(x, z) {
      root.position.set(x, 0, z);
    },
  };
}

const BANKS = 15;
/**
 * Um banco de névoa ao fundo de uma estrada: não se vê onde ela vai dar. Os farrapos viram-se para a câmara e são
 * cada vez mais espessos com a distância.
 */
export function createBank(reach: number, random: () => number, thick = 1): { mesh: Mesh; update(open: number): void } {
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, uThick: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      varying vec2 vUv, vWorld; varying float vFar, vSeed;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vFar = aPlace.w; vSeed = aPlace.x * 3.7 + aPlace.z;
        vec4 world = modelMatrix * vec4(aPlace.xyz, 1.0);
        vWorld = world.xz + position.xy * 0.6;
        vec4 view = viewMatrix * world;
        float size = mix(2.6, 5.2, vFar);
        view.xy += position.xy * vec2(size * 1.5, size);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uThick;
      varying vec2 vUv, vWorld; varying float vFar, vSeed;
      ${MIST_GLSL}
      void main() {
        float puff = texture2D(uNoise, vUv * 0.16 + vSeed * 0.13 + vec2(uWindTime * 0.006, 0.0)).r;
        float shape = smoothstep(1.0, 0.12, length(vUv * vec2(1.0, 1.15)) + (puff - 0.5) * 0.75);
        vec3 color = mix(uMistLight, uMistWarm, smoothstep(0.45, 0.75, puff) * 0.5);
        gl_FragColor = vec4(color, shape * mix(0.16, 0.62, vFar) * uThick);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  const geometry = new InstancedBufferGeometry();
  const flat = new PlaneGeometry(2, 2);
  geometry.index = flat.index;
  for (const name of ['position', 'uv']) geometry.setAttribute(name, flat.getAttribute(name));
  const places = Array.from({ length: BANKS }, (_, i) => {
    const far = i / (BANKS - 1);
    return [(random() - 0.5) * (3 + 7 * far), 0.2 + random() * 1.1, reach * (0.38 + 0.72 * far), far];
  });
  geometry.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(places.flat()), 4));
  geometry.instanceCount = BANKS;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return {
    mesh,
    update(open) {
      material.uniforms.uThick!.value = (1.35 - 0.45 * open) * thick;
    },
  };
}

export interface AirOptions {
  /** Pinceladas de cor e escurecimento junto ao chão, para nada parecer pousado por cima. */
  painted?: boolean;
  grounded?: boolean;
  /** Pedra lavrada: fendas finas e a borda gasta. */
  worn?: boolean;
  /** Numa caverna, a cor do vértice diz quanto a rocha já se meteu no escuro. */
  cave?: boolean;
}

/**
 * Mete um material no ar da zona: sombras de nuvens, e a névoa a engolir o que desce. A névoa usa a cor
 * exata do que está por trás de cada píxel, por isso o fundo das falésias não deixa recorte.
 */
export function inTheAir<M extends Material>(material: M, { painted = false, grounded = false, worn = false, cave = false }: AirOptions = {}): M {
  return patchShader(material, `air${painted ? '-painted' : ''}${worn ? '-worn' : ''}${grounded ? '-grounded' : ''}${cave ? '-cave' : ''}`, (shader) => {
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
        diffuseColor.rgb *= mix(vec3(0.82, 0.83, 0.93), vec3(1.12, 1.08, 1.0), smoothstep(0.36, 0.62, blot));
        float stroke = texture2D(uNoise, vec2((vWorld.x + vWorld.z) * 0.17 + vWorld.y * 0.9, (vWorld.x - vWorld.z) * 0.6 + vWorld.y * 0.12)).a;
        diffuseColor.rgb *= 0.9 + 0.18 * smoothstep(0.28, 0.75, stroke);` : ''}
        ${worn ? /* glsl */ `
        vec2 slab = vWorld.xz;
        float vein = texture2D(uNoise, slab * 0.19 + 0.5).g;
        float crack = smoothstep(0.012, 0.004, abs(vein - 0.5)) * smoothstep(0.45, 0.6, texture2D(uNoise, slab * 0.31).r);
        diffuseColor.rgb *= 1.0 - 0.42 * crack;
        diffuseColor.rgb *= 0.94 + 0.14 * step(0.62, texture2D(uNoise, slab * 0.83).a);` : ''}
        ${grounded ? /* glsl */ `
        diffuseColor.rgb *= mix(vec3(0.5, 0.49, 0.62), vec3(1.0), smoothstep(-0.15, 0.9, vWorld.y));` : ''}`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float cloud = smoothstep(0.4, 0.62, texture2D(uNoise, vWorld.xz * 0.013 + uWindTime * vec2(0.0036, 0.0017)).g);
        outgoingLight *= mix(vec3(0.76, 0.79, 0.91), vec3(1.0), cloud);
        float mistAmount = smoothstep(-0.8, ${HIDDEN_AT.toFixed(1)}, vWorld.y);
        ${cave ? 'mistAmount = max(mistAmount, 1.0 - vColor.r);' : ''}
        if (mistAmount > 0.0) {
          // No jogo o raio de visão tem a mesma direção em todo o ecrã; nas cutscenes não.
          vec3 ray = isOrthographic ? vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z) : cameraPosition - vWorld;
          vec2 behind = vWorld.xz - ray.xz / max(ray.y, 0.02) * (vWorld.y - ${MIST_LEVEL.toFixed(1)});
          outgoingLight = mix(outgoingLight, mistColor(behind), mistAmount);
        }
        #include <opaque_fragment>`,
      );
  });
}
