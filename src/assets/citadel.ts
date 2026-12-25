import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry } from 'three';
import { bevelBox, bevelPrism, part } from './geometry.ts';
import { PALETTE } from './palette.ts';
import { clockFaceGeometry, clockHandGeometry } from './props.ts';
import { clockTower, townHouse } from './town.ts';

type Random = () => number;

const WALL = { height: 3, thick: 1 };
const LIT = 0xffc46a;
/** As casas lá dentro: a que ângulo, e a quantos metros do meio. As que ficam para o fundo são as primeiras a voltar. */
const HOMES: readonly (readonly [turn: number, by: number])[] = [[2.75, 7.6], [-2.75, 7.6], [2, 9.4], [-2, 9.4], [1.25, 10], [-1.25, 10], [0.62, 11], [-0.62, 11]];
const RUINS: readonly (readonly [turn: number, by: number])[] = [[1.62, 12.4], [-1.62, 12.4], [2.42, 12.2], [-2.42, 12.2], [0.95, 6], [-0.95, 6]];

/** Põe uma peça à roda da cidade: `turn` conta-se a partir da porta, que está em +Z. */
const around = (piece: BufferGeometry, turn: number, by: number, face = turn): BufferGeometry => piece.rotateY(face).translate(Math.sin(turn) * by, 0, Math.cos(turn) * by);

/**
 * Evenfall vista de fora: a muralha com doze torres, uma por hora, e os telhados lá dentro. `homes`: quantas casas já
 * têm luz. A porta fica virada para +Z.
 */
export function citadel(radius: number, homes: number, random: Random): BufferGeometry[] {
  const pieces: BufferGeometry[] = [part(new CylinderGeometry(radius, radius + 0.6, 1, 40), PALETTE.stoneDark, { at: [0, 0.1, 0], top: PALETTE.stone[1] })];
  const stone = (): number => PALETTE.stone[Math.floor(random() * 3)]!;
  const steps = 48;
  const wide = (radius * Math.PI * 2) / steps + 0.06;
  for (let i = 0; i < steps; i++) {
    const turn = ((i + 0.5) / steps) * Math.PI * 2;
    // A porta ocupa o lugar de três panos de muralha.
    if (Math.cos(turn) > 0.985) continue;
    pieces.push(
      around(part(bevelBox(wide, WALL.height, WALL.thick, 0.05), stone(), { at: [0, WALL.height / 2, 0], top: PALETTE.stone[2] }), turn, radius),
      around(part(bevelBox(wide * 0.52, 0.55, WALL.thick * 0.55, 0.05), stone(), { at: [0, WALL.height + 0.24, WALL.thick * 0.24], top: PALETTE.stone[2] }), turn, radius),
    );
  }
  for (let hour = 0; hour < 12; hour++) {
    // Às seis está a porta: a torre dessa hora são as duas que a ladeiam.
    const turns = hour === 6 ? [-0.17, 0.17] : [Math.PI - (hour * Math.PI) / 6];
    const lit = hour > 0 && hour <= homes;
    for (const turn of turns) {
      const tall = hour === 6 ? 5 : 4.2;
      pieces.push(
        around(part(new CylinderGeometry(1.15, 1.32, tall, 10), stone(), { at: [0, tall / 2, 0], top: PALETTE.stone[2] }), turn, radius),
        around(part(new CylinderGeometry(1.42, 1.3, 0.42, 10), PALETTE.stoneDark, { at: [0, tall + 0.1, 0] }), turn, radius),
        around(part(new ConeGeometry(1.62, 2.1, 10), PALETTE.roof, { at: [0, tall + 1.32, 0], top: PALETTE.roofLight, flat: true }), turn, radius),
        around(part(new BoxGeometry(0.42, 0.72, 0.1), lit ? LIT : 0x2f2c57, { at: [0, tall - 1, 1.2], glow: lit ? 0.85 : 0.08, top: lit ? 0xffe2a0 : 0x2f2c57 }), turn, radius),
      );
    }
  }
  // A porta: um arco de pedra, com luz do outro lado.
  pieces.push(
    part(bevelBox(4.4, 1.1, 1.3, 0.08), PALETTE.stone[1]!, { at: [0, 3.9, radius], top: PALETTE.stone[2] }),
    part(bevelPrism([[-1.35, 0], [1.35, 0], [1.35, 2.3], [0.78, 3.1], [0, 3.4], [-0.78, 3.1], [-1.35, 2.3]], 0.12, 0.02), LIT, { at: [0, 0.5, radius - 0.2], glow: 0.55, top: 0xffe2a0 }),
  );
  HOMES.forEach(([turn, by], i) => pieces.push(around(townHouse(random, i >= homes).scale(0.9, 0.78, 0.9), turn, by, turn * 0.25).translate(0, 0.5, 0)));
  RUINS.forEach(([turn, by]) => pieces.push(around(townHouse(random, true).scale(0.8, 0.5 + random() * 0.16, 0.8), turn, by, turn * 0.25).translate(0, 0.5, 0)));
  // O relógio dela está sempre à vista, a marcar um minuto para as oito.
  const hand = (hour: number, length: number, width: number): BufferGeometry => clockHandGeometry(length, width).rotateZ((-hour * Math.PI) / 6).translate(0, 9.2, 0.42);
  pieces.push(...[clockTower(9.2, 2.7, random), clockFaceGeometry(2.7, random, true).translate(0, 9.2, 0.2), hand(7.98, 1.35, 0.2), hand(11.8, 2.05, 0.15)].map((piece) => piece.scale(0.66, 0.66, 0.66).translate(0, 0.5, 2)));
  return pieces;
}
