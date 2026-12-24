import {
  BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, Euler, LatheGeometry, Matrix4, Quaternion,
  BufferGeometry as Geometry, Shape, ShapeGeometry, ShapeUtils, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Triple = readonly [number, number, number];

export interface PartOptions {
  at?: Triple;
  rotate?: Triple;
  scale?: number | Triple;
  /** Luz própria, 0 a 1. Acima de 0 a peça brilha e ignora sombras. */
  glow?: number;
  /** Reflexo metálico, 0 a 1. */
  metal?: number;
  /** Faces planas em vez de superfície suave. */
  flat?: boolean;
  /** Pele do rosto: não apanha sombras. */
  face?: boolean;
  /** Cor no topo da peça: degradê vertical a partir da cor base. */
  top?: number;
}

/** Pinta e posiciona uma primitiva. Várias juntas formam uma só malha: menos chamadas de desenho. */
export function part(geometry: BufferGeometry, color: number, options: PartOptions = {}): BufferGeometry {
  const { at = [0, 0, 0], rotate = [0, 0, 0], scale = 1, glow = 0, metal = 0, flat = false, top = color, face = false } = options;
  const result = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(result.attributes)) {
    if (name !== 'position' && name !== 'normal') result.deleteAttribute(name);
  }
  result.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...rotate)),
      typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
    ),
  );
  if (flat) result.computeVertexNormals();
  const position = result.getAttribute('position');
  const { count } = position;
  const colors = new Float32Array(count * 3);
  const fx = new Float32Array(count * 2);
  result.computeBoundingBox();
  const { min, max } = result.boundingBox!;
  const [low, high, mixed] = [new Color(color), new Color(top), new Color()];
  for (let i = 0; i < count; i++) {
    const t = max.y > min.y ? (position.getY(i) - min.y) / (max.y - min.y) : 0;
    mixed.lerpColors(low, high, t).toArray(colors, i * 3);
    fx.set([glow, face ? -1 : metal], i * 2);
  }
  result.setAttribute('color', new BufferAttribute(colors, 3));
  result.setAttribute('aFx', new BufferAttribute(fx, 2));
  return result;
}

export function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('Peças com atributos diferentes não se podem juntar');
  return merged;
}

/**
 * Acrescenta a normal média de cada ponto. O contorno engorda a malha nessa direção:
 * com as normais originais abria fendas nas arestas.
 */
export function withOutlineNormals(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const sums = new Map<number, Vector3>();
  // Meio milímetro de folga. Os três juntos cabem num número certo, que se procura muito mais depressa do que um texto.
  const cut = (metres: number, bits: number) => Math.round(metres * 2000) & ((1 << bits) - 1);
  const keyOf = (i: number) => (cut(position.getX(i), 18) * 2 ** 18 + cut(position.getZ(i), 18)) * 2 ** 16 + cut(position.getY(i), 16);
  for (let i = 0; i < position.count; i++) {
    const key = keyOf(i);
    const sum = sums.get(key) ?? new Vector3();
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
    sums.set(key, sum);
  }
  for (const sum of sums.values()) sum.normalize();
  const smooth = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) sums.get(keyOf(i))!.toArray(smooth, i * 3);
  geometry.setAttribute('aSmooth', new BufferAttribute(smooth, 3));
  return geometry;
}

/** Tubo que segue uma curva com raio variável: madeixas, chifres, ramos, braços. */
export function taperedTube(
  points: readonly Triple[],
  radius: (t: number) => number,
  { segments = 9, sides = 7, squash = 1 } = {},
): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const centre = curve.getPoint(t);
    const r = Math.max(radius(t), 0.0005);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const p = centre
        .clone()
        .addScaledVector(frames.normals[i]!, Math.cos(a) * r)
        .addScaledVector(frames.binormals[i]!, Math.sin(a) * r * squash);
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let k = 0; k < sides; k++) {
      const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  // Tampas nas duas pontas.
  for (let k = 1; k < sides - 1; k++) {
    const last = segments * sides;
    index.push(0, k + 1, k, last, last + k, last + k + 1);
  }
  const geometry = new Geometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Superfície de revolução a partir de pares [raio, altura], de baixo para cima. */
export function lathe(profile: readonly (readonly [number, number])[], sides = 16, start = 0, sweep = Math.PI * 2): BufferGeometry {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides, start, sweep);
}

/** Desenho plano colado à frente de um elipsoide: é assim que se fazem os olhos, sem texturas. */
export function faceDecal(
  outline: readonly (readonly [number, number])[],
  head: { centre: Triple; radii: Triple },
  lift: number,
): BufferGeometry {
  const shape = new Shape();
  outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const geometry = new ShapeGeometry(shape);
  const position = geometry.getAttribute('position');
  const [rx, ry, rz] = head.radii;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2)) * rz + lift;
    position.setXYZ(i, x + head.centre[0], y + head.centre[1], z + head.centre[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, count = 18): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
}

/** Malha de triângulos soltos, com faces planas. */
export function facets(positions: number[]): BufferGeometry {
  const geometry = new Geometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Pedra talhada: caixa com todas as arestas cortadas. `chip` desvia os cantos, para nenhuma sair igual. */
export function bevelBox(width: number, height: number, depth: number, bevel = 0.04, chip = 0, random: () => number = Math.random): BufferGeometry {
  const half = [width / 2, height / 2, depth / 2] as const;
  const b = Math.min(bevel, ...half.map((v) => v * 0.8));
  const points: Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const sign = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1] as const;
    const nudge = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(chip * 2);
    for (let axis = 0; axis < 3; axis++) {
      points.push(new Vector3(...(half.map((v, k) => sign[k]! * (k === axis ? v : v - b)) as [number, number, number])).add(nudge));
    }
  }
  const positions: number[] = [];
  const normal = new Vector3();
  const triangle = (a: Vector3, c: Vector3, d: Vector3) => {
    normal.crossVectors(c.clone().sub(a), d.clone().sub(a));
    // A caixa é convexa à volta da origem: isso chega para saber que lado é o de fora.
    const outward = normal.dot(a.clone().add(c).add(d)) > 0;
    for (const p of outward ? [a, c, d] : [a, d, c]) positions.push(p.x, p.y, p.z);
  };
  const at = (corner: number, axis: number) => points[corner * 3 + axis]!;
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [1 << (axis + 1) % 3, 1 << (axis + 2) % 3];
    for (const side of [0, 1 << axis]) {
      const face = [side, side | u, side | u | v, side | v].map((c) => at(c, axis));
      triangle(face[0]!, face[1]!, face[2]!);
      triangle(face[0]!, face[2]!, face[3]!);
      // Aresta entre esta face e a do eixo seguinte.
      const next = (axis + 1) % 3;
      for (const other of [0, u]) {
        const [p, q] = [side | other, side | other | v];
        triangle(at(p, axis), at(q, axis), at(q, next));
        triangle(at(p, axis), at(q, next), at(p, next));
      }
    }
  }
  for (let i = 0; i < 8; i++) triangle(at(i, 0), at(i, 1), at(i, 2));
  return facets(positions);
}

/** Placa com o contorno dado (plano XY) e a face da frente biselada, de z = 0 a z = `depth`. Não tem fundo. */
export function bevelPrism(outline: readonly (readonly [number, number])[], depth: number, bevel = 0.03): BufferGeometry {
  let points = outline.map(([x, y]) => new Vector2(x, y));
  if (ShapeUtils.area(points) < 0) points = points.reverse();
  const count = points.length;
  const edge = (i: number) => {
    const d = points[(i + 1) % count]!.clone().sub(points[i]!).normalize();
    return new Vector2(-d.y, d.x);
  };
  const inner = points.map((p, i) => {
    const [a, b] = [edge((i + count - 1) % count), edge(i)];
    const direction = a.clone().add(b);
    return p.clone().addScaledVector(direction, bevel / Math.max(0.5, 1 + a.dot(b)));
  });
  const positions: number[] = [];
  const quad = (a: Vector2, b: Vector2, za: number, c: Vector2, d: Vector2, zc: number) =>
    positions.push(a.x, a.y, za, b.x, b.y, za, d.x, d.y, zc, a.x, a.y, za, d.x, d.y, zc, c.x, c.y, zc);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    quad(points[i]!, points[j]!, 0, points[i]!, points[j]!, depth - bevel);
    quad(points[i]!, points[j]!, depth - bevel, inner[i]!, inner[j]!, depth);
  }
  for (const face of ShapeUtils.triangulateShape(inner, [])) {
    for (const i of face) positions.push(inner[i!]!.x, inner[i!]!.y, depth);
  }
  return facets(positions);
}

/** Pedaço de anel entre dois raios, para `bevelPrism`. Os ângulos medem-se a partir do eixo X. */
export function arcOutline(inner: number, outer: number, from: number, to: number, steps = 4): [number, number][] {
  const arc = (r: number, a: number, b: number) =>
    Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const t = a + ((b - a) * i) / steps;
      return [Math.cos(t) * r, Math.sin(t) * r];
    });
  return [...arc(outer, from, to), ...arc(inner, to, from)];
}

/**
 * Peça torneada em que cada anel pode variar com o ângulo: caneluras, topos partidos, rochas.
 * Os anéis vão de baixo para cima e as faces são planas.
 */
export function turned(rings: readonly ((angle: number, k: number) => readonly [radius: number, y: number])[], sides: number, capped = true): BufferGeometry {
  const points = rings.map((ring) =>
    Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      const [r, y] = ring(a, k);
      return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    }),
  );
  const positions: number[] = [];
  const push = (...corners: Vector3[]) => corners.forEach((p) => positions.push(p.x, p.y, p.z));
  for (let j = 0; j + 1 < points.length; j++) {
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      const [a, b, c, d] = [points[j]![k]!, points[j]![n]!, points[j + 1]![k]!, points[j + 1]![n]!];
      push(a, c, b, b, c, d);
    }
  }
  if (capped) {
    const top = points.at(-1)!;
    const middle = top.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(sides);
    for (let k = 0; k < sides; k++) push(middle, top[(k + 1) % sides]!, top[k]!);
  }
  return facets(positions);
}
