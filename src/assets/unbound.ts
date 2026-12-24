import { BoxGeometry, type BufferGeometry, CylinderGeometry, OctahedronGeometry, SphereGeometry } from 'three';
import { clamp } from '../core/math.ts';
import { armsOf, type Look } from './arms.ts';
import type { CapeOptions } from './cape.ts';
import type { CharacterBlueprint } from './character-model.ts';
import { feature, HEAD, lock } from './face.ts';
import { arcOutline, bevelPrism, faceDecal, lathe, part, type PartOptions, taperedTube, type Triple } from './geometry.ts';

/** `cold`: o Lucius que nunca largou. `warm`: o mesmo poder, depois de o Pai descansar. */
export type Guise = 'cold' | 'warm';

interface Tones {
  skin: number;
  hair: number;
  hairShade: number;
  coat: number;
  coatDark: number;
  leg: number;
  /** O que cobre o braço esquerdo. */
  shell: number;
  shellTop: number;
  ruff: number;
  metal: number;
  /** A luz que lhe sai das fendas. */
  light: number;
  line: number;
  cape: CapeOptions['colors'];
}

export const GUISES: Record<Guise, Tones> = {
  cold: {
    skin: 0xd3dcf2, hair: 0xf3f7ff, hairShade: 0xaec4ee, coat: 0x25224a, coatDark: 0x181531, leg: 0x2b2748, shell: 0x141226, shellTop: 0x3c4770, ruff: 0x24223e, metal: 0xb9cbe8, light: 0x93dcff, line: 0x05040c,
    cape: { outer: 0x141126, lining: 0x7fb4e8, hem: 0xcdeeff },
  },
  warm: {
    skin: 0xffe2c8, hair: 0xfff1c4, hairShade: 0xffcf6b, coat: 0xf4ecff, coatDark: 0xd8ccf2, leg: 0xefe6fa, shell: 0xffe2a0, shellTop: 0xfff6d8, ruff: 0xffffff, metal: 0xffcf6b, light: 0xffe9a8, line: 0x4a3a70,
    cape: { outer: 0xfff4dc, lining: 0xffcf6b, hem: 0xffd97a },
  },
};

const TURN = Math.PI * 2;

/** Ponteiro de relógio antigo: fino, com uma folha a meio e ponta de agulha. Aponta para +y. */
const pointer = (length: number, width: number, color: number, options: PartOptions): BufferGeometry[] => {
  const half: [number, number][] = [[width * 0.28, 0], [width * 0.24, length * 0.42], [width, length * 0.6], [width * 0.3, length * 0.74], [0, length]];
  const outline = [...half, ...half.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  const { rotate = [0, 0, 0], at = [0, 0, 0], ...look } = options;
  return [0, Math.PI].map((turn) => part(bevelPrism(outline, width * 0.3, width * 0.12).rotateY(turn), color, { ...look, rotate, at }));
};

/** Uma fenda na pele: um risco que se parte em ângulos. */
const crack = (points: readonly (readonly [number, number])[], width: number, color: number): BufferGeometry[] =>
  points.slice(1).map(([x, y], i) => {
    const [px, py] = points[i]!;
    const [dx, dy] = [x - px, y - py];
    const far = Math.hypot(dx, dy) || 1;
    const [a, b] = [width * (1 - i / points.length), width * (1 - (i + 1) / points.length)];
    const [nx, ny] = [-dy / far, dx / far];
    return feature(faceDecal([[px + nx * a, py + ny * a], [x + nx * b, y + ny * b], [x - nx * b, y - ny * b], [px - nx * a, py - ny * a]], HEAD, 0.007), color, { glow: 0.95 });
  });

function head({ skin, light, hair, hairShade }: Tones, guise: Guise): BufferGeometry[] {
  const pieces = [
    part(new CylinderGeometry(0.052, 0.058, 0.13, 12), skin, { at: [0, 0, -0.005] }),
    part(new SphereGeometry(1, 26, 20), skin, { face: true, at: HEAD.centre, scale: HEAD.radii }),
    part(new SphereGeometry(0.09, 14, 10), skin, { face: true, at: [0, 0.072, 0.062], scale: [0.92, 0.84, 1] }),
    ...[-1, 1].map((side) => part(new SphereGeometry(0.034, 10, 8), skin, { at: [side * 0.166, 0.17, -0.01], scale: [0.5, 1.15, 0.85] })),
    feature(faceDecal([[-0.004, -0.062], [0.013, -0.06], [0.004, -0.042]], HEAD, 0.004), hairShade),
  ];
  for (const side of [1, -1]) {
    const [x, y] = [0.069 * side, -0.024];
    const point = (points: readonly (readonly [number, number])[]) => points.map(([a, b]) => [x + a * side, y + b] as const);
    pieces.push(
      // Olhos em lâmina, acesos por dentro, sem íris nenhuma.
      feature(faceDecal(point([[-0.05, -0.012], [-0.02, 0.022], [0.03, 0.036], [0.064, 0.044], [0.046, 0.006], [0.02, -0.022], [-0.018, -0.026]]), HEAD, 0.004), guise === 'cold' ? 0x0d0b18 : 0x7a4d1f),
      feature(faceDecal(point([[-0.04, -0.01], [-0.014, 0.016], [0.028, 0.027], [0.052, 0.033], [0.038, 0.004], [0.016, -0.015], [-0.014, -0.019]]), HEAD, 0.008), light, { glow: 1 }),
      feature(faceDecal(point([[-0.05, 0.05], [0.016, 0.078], [0.07, 0.104], [0.016, 0.063]]), HEAD, 0.009), hairShade),
    );
  }
  // As fendas descem do olho esquerdo, o do lado da mão.
  pieces.push(
    ...crack([[0.075, -0.05], [0.09, -0.082], [0.068, -0.108], [0.082, -0.142]], 0.0075, light),
    ...crack([[0.09, -0.082], [0.12, -0.1], [0.122, -0.128]], 0.005, light),
    ...crack([[0.085, 0.03], [0.1, 0.07], [0.082, 0.1], [0.098, 0.135]], 0.0065, light),
    feature(faceDecal([[-0.032, -0.106], [0.002, -0.1], [0.034, -0.109], [0.002, -0.111]], HEAD, 0.006), guise === 'cold' ? 0x4a5680 : 0x9c4a42),
  );
  return [...pieces, ...mane(hair, hairShade)];
}

/** O cabelo solta-se e sobe, como se ele estivesse a cair há muito tempo. */
function mane(light: number, shade: number): BufferGeometry[] {
  const locks: BufferGeometry[] = [part(new SphereGeometry(1, 22, 16, 0, TURN, 0, Math.PI * 0.62), shade, { at: [0, 0.225, -0.02], scale: [0.182, 0.202, 0.192], rotate: [-0.38, 0, 0] })];
  const tone = (i: number) => (i % 3 === 1 ? shade : light);
  for (let i = 0; i < 13; i++) {
    const across = ((i - 6) / 6) * 1.42;
    const [sin, cos] = [Math.sin(across), Math.cos(across)];
    const wave = Math.sin(i * 2.4);
    // As do meio sobem mais; as dos lados abrem.
    const rise = 0.06 + 0.17 * cos + 0.06 * wave;
    locks.push(lock([
      [sin * 0.105, 0.235 + cos * 0.125, 0.115],
      [sin * 0.172, 0.24 + cos * 0.212, 0.02],
      [sin * 0.2, 0.25 + cos * 0.24, -0.12],
      [sin * 0.27 + wave * 0.02, 0.23 + cos * 0.2 + rise * 0.5, -0.31],
      [sin * 0.31 + wave * 0.05, 0.2 + cos * 0.17 + rise * 0.7, -0.48],
      [sin * 0.36 + wave * 0.07, 0.24 + cos * 0.16 + rise * 1.5, -0.64 - 0.09 * Math.cos(i * 1.7)],
    ], 0.06, tone(i)));
  }
  for (const side of [1, -1] as const) {
    // Duas fileiras compridas para trás, até ao meio das costas.
    for (let k = 0; k < 4; k++) {
      const down = k * 0.055;
      locks.push(lock([
        [0.15 * side, 0.27 - down, -0.03 - k * 0.03],
        [(0.21 - k * 0.012) * side, 0.17 - down, -0.14],
        [(0.24 - k * 0.03) * side, 0.09 - down * 1.4, -0.3],
        [(0.31 - k * 0.055) * side, 0.1 - down * 1.8, -0.47],
        [(0.36 - k * 0.07) * side, 0.17 - down * 2.2, -0.62 + k * 0.03],
      ], 0.058, tone(k + (side > 0 ? 1 : 0))));
    }
    locks.push(
      lock([[0.12 * side, 0.36, 0.115], [0.178 * side, 0.29, 0.15], [0.2 * side, 0.17, 0.14], [0.184 * side, 0.04, 0.165], [0.2 * side, -0.05, 0.15]], 0.032, light),
    );
  }
  locks.push(
    lock([[0.02, 0.4, 0.08], [-0.05, 0.42, 0.17], [-0.105, 0.31, 0.21], [-0.1, 0.2, 0.185]], 0.036, light),
    lock([[0.0, 0.405, 0.08], [0.012, 0.43, 0.18], [-0.012, 0.32, 0.222], [-0.02, 0.225, 0.2]], 0.026, shade),
    lock([[0.04, 0.4, 0.07], [0.09, 0.42, 0.15], [0.12, 0.35, 0.185], [0.135, 0.265, 0.165]], 0.032, light),
  );
  return locks;
}

/** O relógio das costas. Frio, está partido e aberto; quente, está inteiro. */
function clock({ metal, light }: Tones, guise: Guise): BufferGeometry[] {
  const pieces: BufferGeometry[] = [];
  const band = (inner: number, outer: number, from: number, to: number, glow: number, z = 0) =>
    [0, Math.PI].forEach((turn) => pieces.push(part(bevelPrism(arcOutline(inner, outer, turn ? Math.PI - to : from, turn ? Math.PI - from : to, Math.max(8, Math.ceil((to - from) * 7))), 0.016, 0.006).rotateY(turn), glow > 0.5 ? light : metal, { metal: glow > 0.5 ? 0 : 1, glow, at: [0, 0, z] })));
  if (guise === 'warm') {
    band(0.5, 0.535, 0, TURN - 1e-3, 0);
    band(0.44, 0.45, 0, TURN - 1e-3, 0.9);
    for (let i = 0; i < 12; i++) pieces.push(...pointer(i % 3 ? 0.13 : 0.24, i % 3 ? 0.022 : 0.036, i % 3 ? metal : light, { rotate: [0, 0, (i / 12) * TURN], at: [-Math.sin((i / 12) * TURN) * 0.53, Math.cos((i / 12) * TURN) * 0.53, 0], glow: i % 3 ? 0.35 : 0.9 }));
    return pieces;
  }
  // Três pedaços de aro, cada um a cair para o seu lado.
  band(0.5, 0.55, 0.25, 1.35, 0);
  band(0.53, 0.575, 1.75, 2.75, 0, -0.02);
  band(0.49, 0.53, 3.25, 4.1, 0, 0.02);
  band(0.465, 0.475, 0.1, 1.5, 0.95);
  band(0.485, 0.495, 1.85, 3.0, 0.95, -0.02);
  // Os ponteiros que sobraram abrem-se em leque, desiguais: nenhum marca a mesma hora.
  const hands: [angle: number, length: number, width: number][] = [[-1.32, 0.4, 0.04], [-0.82, 0.62, 0.05], [-0.3, 0.44, 0.036], [0.2, 0.78, 0.056], [0.66, 0.5, 0.04], [1.14, 0.66, 0.05], [1.68, 0.34, 0.034]];
  hands.forEach(([angle, length, width], i) => pieces.push(...pointer(length, width, i % 2 ? light : metal, { rotate: [i % 2 ? -0.16 : 0.1, 0, angle], at: [-Math.sin(angle) * 0.34, Math.cos(angle) * 0.34, i % 2 ? 0.02 : -0.02], ...(i % 2 ? { glow: 0.85 } : { metal: 1 }) })));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    pieces.push(part(new OctahedronGeometry(0.02 + (i % 3) * 0.01).scale(0.6, 1.5, 0.5), i % 2 ? metal : light, { at: [Math.cos(a) * (0.6 + (i % 4) * 0.05), Math.sin(a) * (0.58 + (i % 3) * 0.07) + 0.05, 0.03 * ((i % 3) - 1)], rotate: [0, 0, a], flat: true, glow: i % 2 ? 0.2 : 0.8 }));
  }
  return pieces;
}

/** O braço esquerdo: o que ficou estendido. Uma casca escura, fendas acesas, e cinco ponteiros em vez de dedos. */
function claw({ shell, shellTop, light, metal }: Tones): { upper: BufferGeometry[]; fore: BufferGeometry[] } {
  const spike = (points: Triple[], width: number, color = shell) => part(taperedTube(points, (t) => width * (1 - t) ** 0.8, { segments: 6, sides: 5, squash: 0.6 }), color, { flat: true, top: shellTop });
  const upper = [
    part(new SphereGeometry(0.115, 9, 7), shell, { at: [0.03, 0.01, 0], scale: [1, 0.95, 1.05], flat: true, top: shellTop }),
    spike([[0.04, 0.05, 0.02], [0.14, 0.15, 0], [0.17, 0.3, -0.05]], 0.055),
    spike([[0.07, 0, -0.03], [0.19, 0.06, -0.05], [0.26, 0.17, -0.1]], 0.045),
    spike([[0.06, -0.06, 0.02], [0.17, -0.04, 0.01], [0.24, 0.03, -0.02]], 0.035),
    ...[0.6, -0.5].map((turn) => part(taperedTube([[0.09 * Math.cos(turn), -0.03, 0.09 * Math.sin(turn) + 0.03], [0.085, -0.13, 0.05 * Math.sin(turn)], [0.075, -0.24, 0.03]], () => 0.007, { sides: 4 }), light, { glow: 0.95 })),
  ];
  const fore: BufferGeometry[] = [
    part(taperedTube([[0, 0.05, 0], [0.012, -0.08, 0.004], [0.01, -0.2, 0.01], [0, -0.29, 0.012]], (t) => 0.078 + 0.022 * Math.sin(t * 3.1) + 0.012 * t, { segments: 8, sides: 8 }), shell, { flat: true, top: shellTop }),
    spike([[0.05, -0.02, -0.04], [0.12, 0.03, -0.12], [0.13, 0.15, -0.19]], 0.045),
    part(new SphereGeometry(0.082, 8, 6), shell, { at: [0, -0.33, 0.015], scale: [0.85, 1, 1.15], flat: true, top: shellTop }),
    part(taperedTube([[0.095, -0.02, 0.03], [0.075, -0.1, 0.075], [0.1, -0.17, 0.03], [0.075, -0.26, 0.07]], () => 0.007, { segments: 9, sides: 4 }), light, { glow: 0.95 }),
    part(taperedTube([[-0.05, -0.05, 0.075], [-0.02, -0.15, 0.1], [-0.05, -0.24, 0.08]], () => 0.006, { sides: 4 }), light, { glow: 0.95 }),
    part(new OctahedronGeometry(0.036), light, { at: [0.055, -0.335, 0.05], glow: 1, flat: true }),
  ];
  // Polegar à frente, quatro dedos a abrir para baixo.
  const fingers: [z: number, spread: number, length: number, bend: number][] = [[0.085, 0.75, 0.24, -0.5], [0.055, 0.3, 0.34, -0.22], [0.012, 0.06, 0.4, -0.12], [-0.032, -0.18, 0.37, -0.12], [-0.07, -0.42, 0.29, -0.16]];
  fingers.forEach(([z, spread, length, bend], i) => {
    fore.push(
      ...pointer(length, 0.026, i % 2 ? metal : shellTop, { at: [0.012, -0.37, z], rotate: [Math.PI - spread, 0, bend], metal: 1 }),
      part(new SphereGeometry(0.024, 7, 5), shell, { at: [0.012, -0.375, z], flat: true }),
      part(new BoxGeometry(0.008, length * 0.5, 0.008).translate(0, length * 0.3, 0.012), light, { at: [0.018, -0.37, z], rotate: [Math.PI - spread, 0, bend], glow: 1 }),
    );
  });
  return { upper, fore };
}

/** Veste o esqueleto de Lucius com o outro. A arma que traz na mão direita continua a ser a dele. */
export function sewUnbound(blueprint: CharacterBlueprint, guise: Guise, weapon: Look | undefined): CharacterBlueprint {
  const tones = GUISES[guise];
  const { coat, coatDark, leg, metal, light, ruff, skin } = tones;
  blueprint.add('head', head(tones, guise));
  blueprint.add('dial', clock(tones, guise));

  // Tronco: o colete rasgou-se no peito, e do rasgão sai luz.
  const seam = (points: Triple[], width: number) => part(taperedTube(points, (t) => width * Math.sin(Math.PI * clamp(t * 0.9 + 0.08, 0, 1)), { segments: 10, sides: 4 }), light, { glow: 0.95 });
  blueprint.add('spine', [
    part(lathe([[0.15, -0.12], [0.14, -0.04], [0.118, 0.06], [0.128, 0.16], [0.164, 0.28], [0.172, 0.36], [0.144, 0.43], [0.062, 0.47], [0.052, 0.53]], 20), coat, { scale: [1, 1, 0.78] }),
    part(lathe([[0.143, -0.02], [0.147, 0], [0.142, 0.045], [0.132, 0.055]], 20), metal, { scale: [1.02, 1, 0.82], metal: 0.9 }),
    seam([[0.075, 0.41, 0.1], [0.03, 0.33, 0.135], [0.06, 0.25, 0.128], [0.01, 0.17, 0.112], [0.035, 0.08, 0.1]], 0.015),
    seam([[0.045, 0.29, 0.13], [0.1, 0.27, 0.108], [0.135, 0.2, 0.06]], 0.009),
    seam([[0.035, 0.21, 0.118], [-0.04, 0.19, 0.112], [-0.07, 0.12, 0.09]], 0.008),
    part(new OctahedronGeometry(0.03), light, { at: [0.045, 0.31, 0.142], scale: [1, 1.5, 0.6], glow: 1, flat: true }),
  ]);
  // Gola: em vez de pelo, penas de vidro em pé.
  const quills: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const angle = 0.5 + (i / 25) * (TURN - 1);
    const back = (1 - Math.cos(angle)) / 2;
    const tall = 0.1 + 0.15 * back + (i % 3) * 0.022;
    quills.push(part(new OctahedronGeometry(1).scale(0.03, tall, 0.018), ruff, { at: [Math.sin(angle) * 0.2, 0.2 + tall * 0.55, Math.cos(angle) * 0.16], rotate: [-Math.cos(angle) * -0.42, angle, -Math.sin(angle) * 0.42], flat: true, top: i % 4 === 0 ? light : tones.shellTop }));
  }
  blueprint.add('chest', quills);

  // Abas compridas, rasgadas em tiras desiguais.
  const strips: BufferGeometry[] = [part(lathe([[0.216, -0.24], [0.15, 0.02]], 22, 0.7, TURN - 1.4), coatDark, { scale: [1, 1, 0.92] })];
  for (let i = 0; i < 13; i++) {
    const angle = 0.78 + (i / 12) * (TURN - 1.56);
    const long = 0.4 + 0.2 * Math.abs(Math.sin(i * 2.3)) + 0.12 * (1 - Math.cos(angle)) / 2;
    const [w, x, z] = [0.068, Math.sin(angle) * 0.2, Math.cos(angle) * 0.184];
    for (const turn of [0, Math.PI]) {
      if (!turn && i % 2) strips.push(part(taperedTube([[0, 0, 0.012], [0, -long * 0.5, 0.014], [w * 0.28, -long * 0.96, 0.012]], () => 0.006, { segments: 5, sides: 4 }), metal, { rotate: [-0.2, angle, 0], at: [x, -0.16, z], metal: 1 }));
      strips.push(part(bevelPrism([[-w, 0], [w, 0], [w * 0.95, -long * 0.6], [w * 0.3, -long], [-w * 0.2, -long * 0.72], [-w * 0.7, -long * 0.88]], 0.012, 0.004).rotateY(turn), turn ? tones.shell : coatDark, { rotate: [-0.2, angle, 0], at: [x, -0.16, z] }));
    }
  }
  blueprint.add('skirt', strips);

  const { upper, fore } = claw(tones);
  blueprint.add('armL', upper);
  blueprint.add('armL', [part(taperedTube([[0, 0.03, 0], [0.006, -0.13, 0], [0, -0.26, 0], [0, -0.36, 0]], () => 0.074, { segments: 10, sides: 8 }), tones.shell, { flat: true })], { bone: 'foreL', weight: (_x, y) => clamp((-y - 0.2) / 0.12, 0, 1) });
  blueprint.add('foreL', fore);
  blueprint.add('armR', [part(taperedTube([[0, 0.03, 0], [0, -0.13, 0], [0, -0.26, 0], [0, -0.4, 0], [0, -0.45, 0]], (t) => 0.07 - 0.02 * t, { segments: 12, sides: 10 }), coat)], { bone: 'foreR', weight: (_x, y) => clamp((-y - 0.2) / 0.12, 0, 1) });
  blueprint.add('foreR', [
    part(lathe([[0.05, -0.215], [0.066, -0.19], [0.07, -0.08], [0.06, -0.04]], 12), metal, { metal: 1 }),
    part(new SphereGeometry(0.047, 12, 10), skin, { at: [0, -0.255, 0.004], scale: [0.72, 1.15, 1] }),
    part(taperedTube([[0, -0.27, 0.03], [0, -0.31, 0.035], [0, -0.335, 0.025]], (t) => 0.018 * (1 - t * 0.5), { segments: 4, sides: 6 }), skin),
  ]);
  for (const side of ['L', 'R'] as const) {
    blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.05, 0], [0, -0.2, 0.008], [0, -0.42, 0.004], [0, -0.56, 0]], (t) => 0.094 - 0.034 * t, { segments: 12, sides: 11 }), leg)], { bone: `shin${side}`, weight: (_x, y) => clamp((-y - 0.36) / 0.12, 0, 1) });
    blueprint.add(`shin${side}`, [
      part(lathe([[0.052, -0.44], [0.058, -0.34], [0.074, -0.18], [0.084, -0.03], [0.1, 0.05]], 9), coatDark, { flat: true }),
      ...pointer(0.34, 0.034, metal, { at: [0, -0.32, 0.078], rotate: [0.1, 0, 0], metal: 1 }),
    ]);
    blueprint.add(`foot${side}`, [
      part(new SphereGeometry(0.06, 12, 9), coatDark, { at: [0, -0.025, 0.045], scale: [0.92, 0.62, 1.85] }),
      part(new BoxGeometry(0.075, 0.03, 0.18), tones.line, { at: [0, -0.055, 0.04] }),
    ]);
  }
  if (weapon) {
    const { right, left } = armsOf(weapon);
    blueprint.add('weapon', right);
    if (left.length > 0) blueprint.add('offhand', left);
  }
  return blueprint;
}
