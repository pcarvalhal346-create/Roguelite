import { BackSide, BufferAttribute, BufferGeometry, Color, FrontSide, Group, Mesh, type Object3D, Vector3 } from 'three';
import { patchShader, toonMaterial, type ToonMaterial } from './materials.ts';

export interface CapeOptions {
  /** Osso a que a capa está presa. */
  anchor: Object3D;
  /** Centro da gola no espaço do osso. */
  offset: Vector3;
  radius: { x: number; z: number };
  /** Abertura à volta das costas, em radianos. */
  arc: number;
  length: number;
  /** Quanto alarga até à bainha. */
  flare: number;
  colors: { outer: number; lining: number; hem: number };
  /** Rasgada em baixo. */
  torn?: boolean;
}

const COLUMNS = 13;
const ROWS = 10;
const ITERATIONS = 4;
const MAX_STEP = 1 / 50;
/** Metros por segundo: mais do que isto já não é vento, é erro. */
const FASTEST = 14;
/** Um salto maior do que isto é um recomeço, não um movimento. */
const TELEPORT = 2.5;
/** Virar mais do que isto num só fotograma é um corte, não é virar-se. */
const FLIP = Math.cos(1.7);
/** Até onde a capa passa para a frente do corpo, em metros. */
const FRONT = 0.06;
/** O dorso de um animal: um rolo deitado, do assento para trás. */
const BACK = { long: 0.86, round: 0.31 };

/** Capa com física: pontos ligados por fios, presos à gola, que não atravessam o corpo nem o chão. */
export class Cape {
  readonly root = new Group();
  readonly #options: CapeOptions;
  readonly #points: Vector3[] = [];
  readonly #previous: Vector3[] = [];
  readonly #links: [number, number, number][] = [];
  readonly #geometry = new BufferGeometry();
  readonly #materials: [ToonMaterial, ToonMaterial];
  readonly #body = new Vector3();
  readonly #ahead = new Vector3();
  readonly #scratch = new Vector3();
  #time = 0;
  #ready = false;
  /** Montado, a altura do meio do animal: a capa assenta-lhe em cima. */
  astride: number | null = null;

  constructor(options: CapeOptions) {
    this.#options = options;
    const count = COLUMNS * ROWS;
    for (let i = 0; i < count; i++) {
      this.#points.push(new Vector3());
      this.#previous.push(new Vector3());
    }
    const { outer, lining, hem } = options.colors;
    const { torn = false } = options;
    this.#materials = [
      withHem(toonMaterial({ side: FrontSide }), outer, hem, torn),
      withHem(toonMaterial({ side: BackSide, rimStrength: 0.2 }), lining, hem, torn),
    ];
    const cloth = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) cloth.set([(i % COLUMNS) / (COLUMNS - 1), Math.floor(i / COLUMNS) / (ROWS - 1)], i * 2);
    const index: number[] = [];
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLUMNS - 1; c++) {
        const i = r * COLUMNS + c;
        index.push(i, i + COLUMNS, i + 1, i + 1, i + COLUMNS, i + COLUMNS + 1);
      }
    }
    this.#geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    this.#geometry.setAttribute('normal', new BufferAttribute(new Float32Array(count * 3), 3));
    this.#geometry.setAttribute('aFx', new BufferAttribute(new Float32Array(count * 2), 2));
    this.#geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    this.#geometry.setAttribute('aCloth', new BufferAttribute(cloth, 2));
    this.#geometry.setIndex(index);
    this.#materials.forEach((material, i) => {
      const mesh = new Mesh(this.#geometry, material);
      mesh.frustumCulled = false;
      mesh.castShadow = i === 0;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    });
  }

  /** `scale` é o tamanho do modelo; a capa vive em coordenadas do mundo. */
  update(dt: number, scale: number): void {
    this.#options.anchor.updateWorldMatrix(true, false);
    this.#body.set(0, 0, 0).applyMatrix4(this.#options.anchor.matrixWorld);
    const { elements: e } = this.#options.anchor.matrixWorld;
    const long = Math.hypot(e[8]!, e[10]!) || 1;
    const [ax, az] = [e[8]! / long, e[10]! / long];
    // Um corte de câmara vira-o de repente: a capa vira com ele, em vez de lhe ficar à frente.
    const flipped = ax * this.#ahead.x + az * this.#ahead.z < FLIP;
    this.#ahead.set(ax, 0, az);
    if (!this.#ready || flipped || this.#body.distanceTo(this.#points[Math.floor(COLUMNS / 2)]!) > TELEPORT) this.#settle(scale);
    const steps = Math.min(5, Math.ceil(dt / MAX_STEP));
    for (let i = 0; i < steps; i++) this.#step(dt / steps, scale);
    if (dt > 0) this.#upload();
  }

  flash(emissive: { r: number; g: number; b: number }, intensity: number): void {
    for (const m of this.#materials) {
      m.emissive.setRGB(emissive.r, emissive.g, emissive.b);
      m.emissiveIntensity = intensity;
    }
  }

  tint(color: string): void {
    for (const m of this.#materials) m.color.set(color);
  }

  dissolve(amount: number): void {
    for (const m of this.#materials) m.toon.uDissolve.value = amount;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.#geometry.dispose();
    for (const m of this.#materials) m.dispose();
  }

  /** Posição de repouso de um ponto, em coordenadas do mundo. */
  #rest(row: number, column: number, out: Vector3): Vector3 {
    const { anchor, offset, radius, arc, length, flare } = this.#options;
    const t = row / (ROWS - 1);
    const angle = Math.PI + (column / (COLUMNS - 1) - 0.5) * arc;
    const grow = 1 + flare * t;
    // Pregas: o pano ondula para dentro e para fora ao longo da bainha.
    const fold = 1 + 0.1 * t * Math.cos(column * 2.1);
    out.set(
      offset.x + Math.sin(angle) * radius.x * grow * fold,
      offset.y - length * t,
      offset.z + Math.cos(angle) * radius.z * grow * fold,
    );
    return out.applyMatrix4(anchor.matrixWorld);
  }

  #settle(scale: number): void {
    this.#links.length = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        const i = r * COLUMNS + c;
        this.#rest(r, c, this.#points[i]!);
        this.#previous[i]!.copy(this.#points[i]!);
      }
    }
    const link = (a: number, b: number) => this.#links.push([a, b, this.#points[a]!.distanceTo(this.#points[b]!)]);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLUMNS; c++) {
        const i = r * COLUMNS + c;
        if (r + 1 < ROWS) link(i, i + COLUMNS);
        if (c + 1 < COLUMNS && r > 0) link(i, i + 1);
        if (r + 1 < ROWS && c + 1 < COLUMNS) link(i, i + COLUMNS + 1);
        if (r + 1 < ROWS && c > 0) link(i, i + COLUMNS - 1);
        if (c + 2 < COLUMNS && r > 0) link(i, i + 2);
      }
    }
    this.#ready = scale > 0;
  }

  /** Duração do passo anterior. */
  #last = 0;

  #step(dt: number, scale: number): void {
    if (dt <= 0) return;
    this.#time += dt;
    // A velocidade guarda-se como caminho do último passo: se este é mais curto, o caminho também. Sem isto, um soluço de imagem atirava a capa ao ar.
    const carry = Math.exp(-3.2 * dt) * Math.min(2, dt / (this.#last || dt));
    this.#last = dt;
    for (let i = 0; i < this.#points.length; i++) {
      const p = this.#points[i]!;
      const old = this.#previous[i]!;
      if (i < COLUMNS) {
        this.#rest(0, i, p);
        old.copy(p);
        continue;
      }
      const t = Math.floor(i / COLUMNS) / (ROWS - 1);
      const gust = 0.9 + Math.sin(this.#time * 1.7 + p.x) * 0.7 + Math.sin(this.#time * 4.3 + i * 0.7) * 0.5;
      this.#scratch.copy(p).sub(old).multiplyScalar(carry).clampLength(0, FASTEST * dt);
      old.copy(p);
      p.add(this.#scratch);
      p.y -= 12.5 * dt * dt;
      p.x += 2.6 * gust * t * dt * dt;
      p.z += 1.5 * gust * t * dt * dt;
    }
    for (let k = 0; k < ITERATIONS; k++) {
      for (const [a, b, length] of this.#links) {
        const [pa, pb] = [this.#points[a]!, this.#points[b]!];
        const delta = this.#scratch.copy(pb).sub(pa);
        const gap = delta.length() || 1e-5;
        const stretch = (gap - length) / gap;
        const fixed = a < COLUMNS;
        if (!fixed) pa.addScaledVector(delta, stretch * 0.5);
        if (b >= COLUMNS) pb.addScaledVector(delta, -stretch * (fixed ? 1 : 0.5));
      }
      this.#collide(scale);
    }
  }

  /** O corpo é um cone vertical à volta da âncora. */
  #collide(scale: number): void {
    for (let i = COLUMNS; i < this.#points.length; i++) {
      const p = this.#points[i]!;
      const below = Math.max(0, this.#body.y - p.y);
      const radius = (0.2 + below * 0.13) * scale;
      const [dx, dz] = [p.x - this.#body.x, p.z - this.#body.z];
      const d = Math.hypot(dx, dz) || 1e-5;
      if (d < radius) {
        p.x += (dx / d) * (radius - d);
        p.z += (dz / d) * (radius - d);
      }
      // Pode vir para os lados com o vento; para a frente do peito, não.
      const front = (p.x - this.#body.x) * this.#ahead.x + (p.z - this.#body.z) * this.#ahead.z - FRONT * scale;
      if (front > 0) {
        p.x -= this.#ahead.x * front * 0.45;
        p.z -= this.#ahead.z * front * 0.45;
      }
      if (this.astride !== null) this.#drape(p, this.astride);
      if (p.y < 0.04) p.y = 0.04;
    }
  }

  #drape(p: Vector3, height: number): void {
    const [x, z, { x: ax, z: az }] = [p.x - this.#body.x, p.z - this.#body.z, this.#ahead];
    const behind = Math.min(BACK.long, Math.max(0, -(x * ax + z * az)));
    const [ox, oy, oz] = [x + ax * behind, p.y - height, z + az * behind];
    const away = Math.hypot(ox, oy, oz) || 1e-5;
    if (away >= BACK.round) return;
    const push = (BACK.round - away) / away;
    p.x += ox * push;
    p.y += oy * push;
    p.z += oz * push;
  }

  #upload(): void {
    const position = this.#geometry.getAttribute('position') as BufferAttribute;
    this.#points.forEach((p, i) => position.setXYZ(i, p.x, p.y, p.z));
    position.needsUpdate = true;
    this.#geometry.computeVertexNormals();
    (this.#geometry.getAttribute('normal') as BufferAttribute).needsUpdate = true;
  }
}

/** Bainha e emblema desenhados por píxel: nítidos por mais que o pano dobre. */
function withHem(material: ToonMaterial, cloth: number, hem: number, torn: boolean): ToonMaterial {
  return patchShader(material, torn ? 'cape-torn' : 'cape', (shader) => {
    shader.uniforms.uCloth = { value: new Color(cloth) };
    shader.uniforms.uHem = { value: new Color(hem) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCloth;\nvarying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = aCloth;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;\nuniform vec3 uCloth, uHem;')
      .replace(
        '#include <color_fragment>',
        `
        float side = min(vCloth.x, 1.0 - vCloth.x);
        float trim = max(step(side, 0.028), step(0.945, vCloth.y));
        trim = max(trim, step(abs(vCloth.y - 0.905), 0.006) * step(0.05, side));
        // Mostrador sem um quarto, bordado nas costas.
        vec2 p = (vCloth - vec2(0.5, 0.56)) * vec2(1.35, 1.0);
        float r = length(p), a = atan(p.x, -p.y);
        float ring = step(abs(r - 0.17), 0.011) + step(abs(r - 0.128), 0.005);
        float hours = step(abs(r - 0.15), 0.022) * step(abs(fract(a / 6.28318 * 12.0 + 0.5) - 0.5), 0.06);
        float hands = step(abs(p.x), 0.007) * step(p.y, 0.0) * step(-0.12, p.y) + step(abs(p.y), 0.007) * step(0.0, p.x) * step(p.x, 0.08);
        float gap = step(0.12, a) * step(a, 1.35);
        trim = max(trim, min(1.0, (ring + hours) * (1.0 - gap) + hands));
        ${torn ? `// Rasgões fundos, e a luz a comer a borda de cada um.
        float x = vCloth.x * 9.0;
        float notch = abs(fract(x) - 0.5) * 2.0;
        float depth = 0.16 + 0.34 * fract(sin(floor(x) * 12.9898) * 43758.5453);
        float rag = 1.0 - depth * pow(max(0.0, notch), 1.6) - 0.03 * sin(vCloth.x * 71.0);
        if (vCloth.y > rag) discard;
        trim = max(trim * step(vCloth.y, 0.6), smoothstep(rag - 0.03, rag - 0.008, vCloth.y));` : ''}
        diffuseColor.rgb = mix(uCloth * (1.08 - 0.3 * vCloth.y), uHem, trim);`,
      );
  });
}
