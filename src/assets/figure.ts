import { type BufferGeometry, SphereGeometry } from 'three';
import { part, taperedTube, type Triple } from './geometry.ts';
import { blendOf, measure, type Slice } from './sculpt.ts';

/** Medidas das pernas: as peças desenham-se com 0.42 em cada osso e esticam até aqui. */
export const LEGS = { hips: 1.044, drop: 0.02, thigh: 0.485, shin: 0.485, sole: 0.07 };
export const LONG = LEGS.thigh / 0.42;
/** Meia largura de ombros: largos para a cintura, mas é um homem esguio. */
export const SHOULDER = 0.232;
/** Estica peças de perna, desenhadas curtas, até à medida dela. */
export const stretched = (parts: BufferGeometry[]): BufferGeometry[] => parts.map((piece) => piece.scale(1, LONG, 1));

/** O tronco por dentro do casaco: cintura estreita, peito largo e trapézios até ao pescoço. */
export const TORSO: readonly Slice[] = [
  [-0.13, 0.146, 0.1, 0.106], [-0.05, 0.138, 0.098, 0.096], [0.03, 0.128, 0.092, 0.088], [0.1, 0.133, 0.098, 0.092], [0.19, 0.166, 0.118, 0.11], [0.27, 0.198, 0.136, 0.124],
  [0.34, 0.214, 0.134, 0.128], [0.39, 0.207, 0.118, 0.12], [0.43, 0.166, 0.096, 0.102], [0.465, 0.106, 0.078, 0.084], [0.5, 0.08, 0.071, 0.074], [0.535, 0.076, 0.072, 0.072],
];
const bodyAt = measure(TORSO);
/** Peitorais, a linha do meio e as omoplatas, a adivinharem-se por baixo do pano. */
export const muscle = (x: number, y: number, back: boolean): number => {
  const side = Math.abs(x);
  const lump = (cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((side - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  return back ? 0.012 * lump(0.086, 0.32, 0.055, 0.07) - 0.01 * lump(0, 0.26, 0.022, 0.16) : 0.017 * lump(0.074, 0.315, 0.06, 0.048) - 0.008 * lump(0, 0.3, 0.02, 0.09) - 0.004 * lump(0, 0.12, 0.02, 0.1);
};
/** Um ponto na frente do peito, `lift` metros por fora do pano. */
export const onChest = (x: number, y: number, lift = 0.004): Triple => {
  const [wide, front] = bodyAt(y);
  return [x, y, front * (1 - Math.min(1, Math.abs(x) / wide) ** 2.5) ** 0.4 + muscle(x, y, false) + lift];
};

/** Mão grande, com dedos: fechada à volta do que traz, ou aberta e descansada. O pulso fica em y = -0.21. */
export function hand(side: 1 | -1, closed: boolean, skin: number): BufferGeometry[] {
  const deep = blendOf(skin, 0x8a3a3a, 0.4);
  const finger = (points: Triple[], r: number) => part(taperedTube(points, (t) => r * (1.04 - 0.26 * t), { segments: 3, sides: 5 }), deep, { top: skin, line: 0.5, face: 0.3 });
  const palm = part(new SphereGeometry(0.052, 10, 7), skin, { at: [0, -0.248, 0.004], scale: [0.66, closed ? 0.95 : 1.06, 1], line: 0.8, face: 0.3 });
  // As costas da mão ficam para fora; os dedos dobram para dentro.
  const row = [-0.033, -0.011, 0.012, 0.034];
  if (closed) {
    return [
      palm,
      ...row.map((z, i) => finger([[side * 0.026, -0.27, z], [side * 0.016, -0.31 + 0.003 * Math.abs(i - 1), z + 0.002], [-side * 0.026, -0.31, z + 0.002], [-side * 0.044, -0.268, z]], 0.0152)),
      finger([[-side * 0.014, -0.23, 0.046], [-side * 0.038, -0.262, 0.06], [-side * 0.04, -0.298, 0.038]], 0.0165),
    ];
  }
  return [
    palm,
    ...row.map((z, i) => finger([[side * 0.006, -0.282, z * 0.95], [side * 0.008, -0.33 - 0.008 * Number(i === 1 || i === 2), z * 1.06], [-side * 0.016, -0.372 - 0.014 * Number(i === 1 || i === 2), z * 1.04]], 0.0138)),
    finger([[-side * 0.004, -0.234, 0.046], [-side * 0.014, -0.276, 0.072], [-side * 0.02, -0.316, 0.066]], 0.0152),
  ];
}

/** Grossura de um membro a partir de uma lista de raios, do princípio ao fim. */
export const along = (radii: readonly number[], times = 1) => (t: number): number => {
  const at = t * (radii.length - 1);
  const from = Math.min(radii.length - 2, Math.floor(at));
  return (radii[from]! + (radii[from + 1]! - radii[from]!) * (at - from)) * times;
};
