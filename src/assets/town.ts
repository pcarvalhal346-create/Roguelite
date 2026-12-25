import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, TorusGeometry } from 'three';
import { bevelBox, bevelPrism, merge, part, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { finialGeometry, gear } from './props.ts';

/** A cidade antes da Fratura. Só se vê nas cutscenes. */
type Random = () => number;

const WALLS = [PALETTE.plaster, 0xd9c2c4, 0xc3b9da, 0xd6c7a6, 0xb9c3d8];
const ROOFS = [PALETTE.roof, 0x5a4fa6, 0x44679e];
const LIT = 0xffb95c;
const UNLIT = 0x2f2c57;
const STOREY = 2.1;
const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]!;

/** Casa alta e estreita de relojoeiro, com a fachada virada para +Z. */
export function townHouse(random: Random, dark = false): BufferGeometry {
  const width = 3.3 + random() * 0.9;
  const depth = 3.4;
  const floors = random() < 0.5 ? 3 : 2;
  const wall = pick(WALLS, random);
  const roof = pick(ROOFS, random);
  const beam = (size: Triple, at: Triple, lean = 0) => part(new BoxGeometry(...size), PALETTE.timber, { at, rotate: [0, 0, lean] });
  const pieces = [part(bevelBox(width + 0.16, 0.5, depth + 0.16, 0.06), PALETTE.stoneDark, { at: [0, 0.25, 0] })];
  const pane = (x: number, y: number, z: number, w: number, h: number) => {
    const lit = random() < 0.74 && !dark;
    pieces.push(
      part(new BoxGeometry(w, h, 0.06), lit ? LIT : UNLIT, { at: [x, y, z], glow: lit ? 0.85 : 0.1, top: lit ? 0xffe2a0 : UNLIT }),
      beam([w + 0.2, 0.09, 0.12], [x, y - h / 2, z + 0.03]),
      beam([w + 0.2, 0.09, 0.12], [x, y + h / 2, z + 0.03]),
      beam([0.05, h, 0.09], [x, y, z + 0.03]),
      beam([w, 0.05, 0.09], [x, y + 0.05, z + 0.03]),
    );
  };

  let front = 0;
  let wide = width;
  for (let floor = 0; floor < floors; floor++) {
    // Cada andar avança um pouco sobre a rua.
    const jut = floor * 0.2;
    const y = 0.5 + floor * STOREY;
    wide = width + jut;
    front = (depth + jut) / 2;
    pieces.push(part(bevelBox(wide, STOREY, depth + jut, 0.05), wall, { at: [0, y + STOREY / 2, 0] }), beam([wide + 0.12, 0.2, 0.16], [0, y + 0.06, front]));
    for (const side of [-1, 1]) {
      pieces.push(beam([0.2, STOREY, 0.16], [side * (wide / 2 - 0.09), y + STOREY / 2, front]), beam([0.14, STOREY * 0.62, 0.12], [side * wide * 0.36, y + STOREY * 0.36, front], side * 0.55));
    }
    if (floor === 0) {
      pieces.push(part(new BoxGeometry(0.86, 1.5, 0.1), 0x4a3244, { at: [-wide * 0.2, 1.25, front], top: 0x6d4a52 }), beam([1.1, 0.14, 0.2], [-wide * 0.2, 2.05, front]));
      pane(wide * 0.2, 1.55, front + 0.02, 1.05, 0.95);
    } else for (const side of [-1, 1]) pane(side * wide * 0.2, y + 1.12, front + 0.02, 0.62, 0.95);
  }

  const eaves = 0.5 + floors * STOREY;
  const half = wide / 2 + 0.34;
  const rise = half * (1.15 + random() * 0.35);
  const slope = Math.atan2(rise, half);
  pieces.push(part(bevelPrism([[-wide / 2, 0], [wide / 2, 0], [0, rise * 0.94]], depth, 0.04), wall, { at: [0, eaves, front - depth] }));
  for (const side of [-1, 1]) {
    // Telhado em fiadas de tábuas sobrepostas.
    const long = Math.hypot(half, rise) / 5;
    for (let row = 0; row < 5; row++) {
      const t = (row + 0.5) / 5;
      pieces.push(
        part(new BoxGeometry(long + 0.12, 0.09, depth + 0.7), row % 2 ? roof : PALETTE.roofLight, {
          at: [side * half * (1 - t), eaves + rise * t + 0.02, front - depth / 2 + 0.05],
          rotate: [0, 0, -side * (slope - 0.1)],
          top: roof,
        }),
      );
    }
    pieces.push(beam([0.14, Math.hypot(half, rise), 0.14], [side * half * 0.5, eaves + rise * 0.5 - 0.04, front + 0.33], side * (Math.PI / 2 - slope)));
  }
  // No sótão há sempre um relógio: é a rua deles.
  pieces.push(
    part(new CylinderGeometry(0.42, 0.42, 0.1, 16), LIT, { at: [0, eaves + rise * 0.34, front + 0.03], rotate: [Math.PI / 2, 0, 0], glow: 0.55, top: 0xfff0c4 }),
    part(new TorusGeometry(0.44, 0.07, 6, 18), PALETTE.brass, { at: [0, eaves + rise * 0.34, front + 0.08], metal: 0.9 }),
    part(new BoxGeometry(0.05, 0.32, 0.05), PALETTE.iron, { at: [0, eaves + rise * 0.34 + 0.13, front + 0.12] }),
    part(new BoxGeometry(0.2, 0.05, 0.05), PALETTE.iron, { at: [-0.09, eaves + rise * 0.34, front + 0.12] }),
    part(bevelBox(0.6, 1.7, 0.6, 0.05), PALETTE.stoneDark, { at: [(random() < 0.5 ? -1 : 1) * wide * 0.24, eaves + rise * 0.72, -0.5], top: PALETTE.stone[1] }),
  );
  if (random() < 0.6) {
    // Tabuleta: uma roda dentada pendurada de um braço de ferro.
    pieces.push(part(new BoxGeometry(0.06, 0.06, 1), PALETTE.iron, { at: [wide * 0.42, 2.9, front + 0.5] }));
    for (const g of gear(0.34, 0.07, 10, PALETTE.brass, { metal: 0.9 })) pieces.push(g.rotateY(Math.PI / 2).translate(wide * 0.42, 2.48, front + 0.72));
  }
  return merge(pieces);
}

/** Torre do relógio, com a frente em z = 0 e o centro do mostrador à altura `clock`. */
export function clockTower(clock: number, radius: number, random: Random): BufferGeometry {
  const wide = radius * 2.35;
  const tall = clock + radius * 1.5;
  const pieces = [
    part(bevelBox(wide + 0.9, 1.1, wide * 0.8 + 0.9, 0.16), PALETTE.stoneDark, { at: [0, 0.55, -wide * 0.4] }),
    part(bevelBox(wide, tall, wide * 0.8, 0.14), PALETTE.stone[1], { at: [0, tall / 2, -wide * 0.4], top: PALETTE.stone[2] }),
    part(bevelBox(wide + 0.7, 0.5, wide * 0.8 + 0.7, 0.12), PALETTE.stoneDark, { at: [0, tall, -wide * 0.4] }),
    part(bevelBox(wide + 0.4, 0.34, wide * 0.8 + 0.4, 0.1), PALETTE.stoneDark, { at: [0, clock - radius * 1.28, -wide * 0.4] }),
  ];
  // Cunhais em pedra alternada.
  for (let row = 0; row < Math.floor(tall / 0.9); row++) {
    for (const side of [-1, 1]) {
      const w = row % 2 ? 1.15 : 0.75;
      pieces.push(part(bevelBox(w, 0.8, 0.3, 0.06), pick(PALETTE.stone, random), { at: [side * (wide / 2 - w / 2 + 0.08), 0.55 + row * 0.9, 0.06] }));
    }
  }
  const spire = radius * 3.1;
  pieces.push(
    part(new ConeGeometry(wide * 0.78, spire, 4), PALETTE.roof, { at: [0, tall + 0.2 + spire / 2, -wide * 0.4], rotate: [0, Math.PI / 4, 0], scale: [1, 1, 0.86], top: PALETTE.roofLight, flat: true }),
    finialGeometry(1.5).translate(0, tall + spire, -wide * 0.4),
    // Porta alta, acesa por dentro.
    part(bevelPrism([[-1.1, 0], [1.1, 0], [1.1, 2], [0.62, 2.8], [0, 3.1], [-0.62, 2.8], [-1.1, 2]], 0.24, 0.05), PALETTE.stoneDark, { at: [0, 0, 0.02] }),
    part(bevelPrism([[-0.8, 0], [0.8, 0], [0.8, 1.9], [0.45, 2.5], [0, 2.75], [-0.45, 2.5], [-0.8, 1.9]], 0.05, 0.01), LIT, { at: [0, 0, 0.27], glow: 0.7 }),
  );
  return merge(pieces);
}
