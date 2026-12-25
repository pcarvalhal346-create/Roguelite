import { lookGlsl } from './looks.ts';

/** Alcance das distâncias guardadas no mapa do chão, em metros. */
export const ROAD_RANGE = 5;
export const EDGE_RANGE = 4;

/** Pintura do chão, partilhada com a relva: a base de cada tufo tem a cor do sítio onde nasce. */
export const PAINT_GLSL = /* glsl */ `
  uniform sampler2D uLand; uniform vec4 uLandRect; uniform vec3 uFracture, uLantern; uniform float uBrim, uDrift, uClouds;
  ${lookGlsl('grassDeep', 'grassMid', 'grassLight', 'grassTip', 'dirt', 'dirtLight', 'pebble', 'faded', 'fadedLight', 'rockDark', 'rock', 'rockLight')}
  // Manchas largas, de contorno pincelado; quase sem contraste dentro de cada uma.
  float toneAt(float big, float mid, float small) { return big * 0.62 + mid * 0.38 + (small - 0.5) * 0.16; }
  vec3 grassOf(float tone) {
    return mix(mix(uGrassDeep, uGrassMid, smoothstep(0.38, 0.45, tone)), uGrassLight, smoothstep(0.55, 0.63, tone) * 0.62);
  }
  // Sombras largas de nuvens, que atravessam o campo devagar.
  vec3 clouded(vec3 color, vec2 p) {
    vec2 q = p * 0.0115 + vec2(uDrift * 0.0016, -uDrift * 0.0011);
    float cloud = texture2D(uNoise, q).r * 0.7 + texture2D(uNoise, q * 2.3 + 0.4).g * 0.3;
    return color * mix(vec3(1.0), vec3(0.66, 0.66, 0.84), smoothstep(0.5, 0.6, cloud) * uClouds);
  }
  vec3 turfAt(vec2 p) {
    return clouded(grassOf(toneAt(texture2D(uNoise, p * 0.023).r, texture2D(uNoise, p * 0.071 + 0.37).g, texture2D(uNoise, p * 0.27).r)), p);
  }
  float fadedAt(vec2 p, float mid) {
    return 1.0 - smoothstep(3.0, 12.5, distance(p, uFracture.xy) + (mid - 0.5) * 6.0);
  }
  vec3 paintGround(vec2 p, out float faded, out float bare) {
    vec4 land = texture2D(uLand, (p - uLandRect.xy) / uLandRect.zw);
    float big = texture2D(uNoise, p * 0.023).r;
    float mid = texture2D(uNoise, p * 0.071 + 0.37).g;
    float small = texture2D(uNoise, p * 0.27).r;
    faded = fadedAt(p, mid);

    float tone = toneAt(big, mid, small);
    vec3 grass = grassOf(tone);
    vec3 grey = mix(uFaded, uFadedLight, smoothstep(0.42, 0.62, tone));
    grass = mix(grass, grey, smoothstep(0.25, 0.75, faded) * 0.92);

    float road = land.r * ${ROAD_RANGE.toFixed(1)} + (mid - 0.5) * 2.6 + (small - 0.5) * 0.9;
    bare = 1.0 - smoothstep(1.62, 1.72, road);
    float pebble = smoothstep(0.24, 0.16, texture2D(uNoise, p * 0.115).b) * smoothstep(0.5, 0.6, small);
    vec3 dirt = mix(uDirt, uDirtLight, smoothstep(0.44, 0.58, small * 0.6 + big * 0.4));
    dirt = mix(dirt, uPebble, pebble * 0.55);
    dirt = mix(dirt, uFaded * 0.9, smoothstep(0.2, 0.8, faded) * 0.8);
    // A relva faz sombra na terra, junto à orla.
    dirt *= mix(vec3(0.62, 0.6, 0.68), vec3(1.0), smoothstep(1.72, 1.3, road));
    vec3 color = mix(grass, dirt, bare);

    float margin = land.g * ${EDGE_RANGE.toFixed(1)};
    color *= mix(mix(vec3(1.0), vec3(0.58, 0.64, 0.8), uBrim), vec3(1.0), smoothstep(0.1, 1.9, margin + (mid - 0.5) * 1.2));
    return clouded(color, p) * mix(vec3(0.4, 0.41, 0.56), vec3(1.0), land.b);
  }`;

/** Pinceladas largas, para nenhuma cor ser lisa. */
export const BRUSH_GLSL = /* glsl */ `
  vec3 brushed(vec3 color, vec2 p) {
    float stroke = texture2D(uNoise, vec2((p.x + p.y) * 0.31 + (p.x - p.y) * 0.07, (p.x - p.y) * 0.1)).a;
    float dab = texture2D(uNoise, vec2((p.x - p.y) * 0.24, (p.x + p.y) * 0.11 + (p.x - p.y) * 0.05) + 0.31).a;
    return color * (0.88 + 0.13 * smoothstep(0.25, 0.75, stroke) + 0.11 * smoothstep(0.35, 0.8, dab));
  }`;

/** O que caiu ao chão: junta-se debaixo das copas, nas bermas e em manchas. */
export const LITTER_GLSL = /* glsl */ `
  uniform vec3 uLitter[2]; uniform vec2 uLittered;
  vec3 littered(vec3 color, vec2 p, float shade) {
    float patches = texture2D(uNoise, p * 0.053 + 0.6).r;
    float much = uLittered.x * (smoothstep(0.5, 0.74, patches) * 0.42 + (1.0 - shade) * 0.75);
    if (much < 0.02) return color;
    for (int k = 0; k < 2; k++) {
      vec2 q = p * (k == 0 ? 2.7 : 3.6) + float(k) * 7.3;
      vec2 cell = floor(q);
      float pick = hash(cell), turn = hash(cell + 19.0) * 6.283;
      if (pick > much) continue;
      vec2 at = fract(q) - 0.5 - (vec2(hash(cell + 5.0), hash(cell + 11.0)) - 0.5) * 0.42;
      vec2 leaf = vec2(cos(turn) * at.x + sin(turn) * at.y, cos(turn) * at.y - sin(turn) * at.x);
      float body = length(vec2(leaf.x, leaf.y * uLittered.y * (1.0 + 1.6 * abs(leaf.x))));
      vec3 tint = mix(uLitter[0], uLitter[1], step(0.5, fract(pick * 57.0))) * (0.62 + 0.5 * fract(pick * 91.0)) * mix(0.62, 1.0, shade);
      // Uma sombra curta por baixo, e uma metade mais clara do que a outra.
      color *= 1.0 - 0.34 * smoothstep(0.34, 0.2, length(vec2(leaf.x + 0.03, (leaf.y + 0.05) * uLittered.y)));
      color = mix(color, tint * (leaf.y > 0.0 ? 1.12 : 0.84), smoothstep(0.27, 0.235, body));
    }
    return color;
  }`;

/** Rocha em camadas. `up` é a altura em metros. */
export const ROCK_GLSL = /* glsl */ `
  float warp = texture2D(uNoise, p * 0.09).r;
  float layer = texture2D(uNoise, vec2(0.21, vWorld.y * 0.105 + warp * 0.12)).r;
  vec3 rock = mix(uRockDark, uRock, smoothstep(0.36, 0.4, layer));
  rock = mix(rock, uRockLight, smoothstep(0.55, 0.59, layer) * 0.8);
  rock *= 0.8 + 0.22 * texture2D(uNoise, vec2(p.x - p.y, vWorld.y * 2.0) * 0.12).g + 0.2 * smoothstep(0.3, 0.7, texture2D(uNoise, vec2((p.x - p.y) * 0.5, vWorld.y * 0.16 + p.x * 0.05)).a);`;
