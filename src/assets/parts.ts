import {
  BufferAttribute, type BufferGeometry, Color, Euler, type Material, Matrix4, Mesh, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface PartOptions {
  at?: [number, number, number];
  rotate?: [number, number, number];
  scale?: number | [number, number, number];
}

/** Pinta e posiciona uma primitiva. Várias juntas formam uma só malha: menos chamadas de desenho. */
export function part(geometry: BufferGeometry, color: number, options: PartOptions = {}): BufferGeometry {
  const { at = [0, 0, 0], rotate = [0, 0, 0], scale = 1 } = options;
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.applyMatrix4(
    new Matrix4().compose(
      new Vector3(...at),
      new Quaternion().setFromEuler(new Euler(...rotate)),
      typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale),
    ),
  );
  const { r, g, b } = new Color(color);
  const colors = new Float32Array(flat.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

export const merge = (parts: BufferGeometry[]): BufferGeometry => {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error('Peças com atributos diferentes não se podem juntar');
  return merged;
};

export function mesh(material: Material, parts: BufferGeometry[]): Mesh {
  const result = new Mesh(merge(parts), material);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}
