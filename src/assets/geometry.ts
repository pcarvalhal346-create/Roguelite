import {
  BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, Euler, LatheGeometry, Matrix4, Quaternion,
  BufferGeometry as Geometry, Shape, ShapeGeometry, Vector2, Vector3,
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
  const sums = new Map<string, Vector3>();
  const keyOf = (i: number) =>
    `${Math.round(position.getX(i) * 2000)},${Math.round(position.getY(i) * 2000)},${Math.round(position.getZ(i) * 2000)}`;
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
