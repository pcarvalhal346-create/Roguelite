import type { Script } from './script.ts';
import { spoken } from './talk.ts';

/**
 * Uma obra a levantar-se. Conta-se do meio da casa, com z para a praça: vê-se a casa por cima
 * dos ombros dos dois, e depois a cara de quem lá mora. `x` é o lado para onde está essa pessoa.
 */
export function raising({ who, name, eyes, x }: { who: string; name: string; eyes: number; x: number }, line: string): Script {
  const side = x > 0 ? 1 : -1;
  const RISES = 1.15;
  const TURN = 3.5;
  const until = TURN + 0.35 + spoken(line);
  const end = until + 1;
  return {
    length: end + 1.1,
    camera: [
      { at: 0, x: 0, y: 1.75, z: 1.6, yaw: -24 * side, pitch: 13, size: 3.1, lens: 32 },
      { at: TURN, x: 0, y: 1.8, z: 1.4, yaw: -13 * side, pitch: 11, size: 2.75, lens: 32 },
      { at: TURN, cut: true, x, y: eyes - 0.18, z: 4.2, yaw: -20 * side, pitch: 3, size: 0.96, lens: 30 },
      { at: end, x, y: eyes - 0.16, z: 4.2, yaw: -14 * side, pitch: 2, size: 0.84, lens: 30 },
      { at: end + 1.1, game: true },
    ],
    lines: [{ at: TURN + 0.35, until, who: name, text: line }],
    lucius: [{ at: 0, x: -x * 1.5, z: 5.8, facing: 180, act: 'offer' }, { at: 2.6, x: -x * 1.5, z: 5.8, facing: 180 }, { at: end + 1.1, x: -x * 1.5, z: 5.8, facing: 180 }],
    tracks: { mood: [[0, 0.5], [RISES, 1], [end, 0.6]], drift: [[0, 0.2], [RISES, 0.8], [end, 0.3]], dark: [[0, 1], [0.5, 0]] },
    cues: [
      { at: 0, do: 'hush', amount: 1 }, { at: RISES - 0.25, do: 'sound', name: 'craft' }, { at: RISES, do: 'build', name: who }, { at: RISES, do: 'shake', amount: 0.25 },
      { at: RISES + 0.55, do: 'sound', name: 'chime' }, { at: end, do: 'hush', amount: 0 },
    ],
  };
}

/** A cidade está inteira. Fogo de artifício, não: foi assim que tudo começou. */
export const wholeAgain: Script = {
  length: 34,
  frame: 'dial',
  camera: [
    { at: 0, x: 0, y: 1.6, z: 1, yaw: 205, pitch: 34, size: 9.5, lens: 34 },
    { at: 6.6, x: 0, y: 1.8, z: 1, yaw: 192, pitch: 24, size: 7.6, lens: 34 },
    { at: 6.6, cut: true, x: 0, y: 1.7, z: 0, yaw: 28, pitch: 2, size: 0.92, lens: 30 },
    { at: 10.2, x: 0, y: 1.72, z: 0, yaw: 20, pitch: 1, size: 0.8, lens: 30 },
    { at: 10.2, cut: true, x: 0, y: 3.4, z: 3, yaw: 182, pitch: -5, size: 3.7, lens: 44 },
    { at: 17.2, x: 0, y: 4.6, z: 4, yaw: 178, pitch: -11, size: 4.2, lens: 44 },
    { at: 17.2, cut: true, x: 0, y: 1.72, z: 0, yaw: 10, pitch: 0, size: 0.34, lens: 25 },
    { at: 24.4, x: 0, y: 1.73, z: 0, yaw: 5, pitch: 0, size: 0.28, lens: 25 },
    { at: 24.4, cut: true, x: 0.3, y: 1.35, z: 0, yaw: 196, pitch: 5, size: 1.9, lens: 36 },
    { at: 32.4, x: 0.3, y: 1.6, z: 0, yaw: 184, pitch: 3, size: 2.5, lens: 36 },
    { at: 34, game: true },
  ],
  lines: [
    { at: 1.4, until: 3.9, who: 'Tick', text: 'Is that it? Is that all of it?' },
    { at: 4.3, until: 6.5, who: 'Pell', text: 'No fireworks this time, right?' },
    { at: 7.4, until: 9.9, who: 'Lucius', text: 'No. Birds. Quiet ones.' },
    { at: 18.4, until: 20.9, who: 'Maren', text: 'It’s not how it was.' },
    { at: 21.7, until: 22.9, who: 'Lucius', text: '…No.' },
    { at: 26, until: 28.9, who: 'Maren', text: 'Good. That one didn’t have us in it.' },
  ],
  lucius: [{ at: 0, x: 0, z: 0, facing: 0 }, { at: 34, x: 0, z: 0, facing: 0 }],
  cast: [{ model: 'wren', ghost: true, from: 25, until: 32, keys: [{ at: 0, x: 0.78, z: 0.1, facing: 0, act: 'hold' }] }],
  flock: { at: 10.6, x: 0, y: 1.2, z: 1, facing: 0 },
  tracks: { mood: [[0, 0.6], [10, 1]], drift: [[0, 0.4], [10.6, 1], [30, 0.8]], dark: [[0, 1], [1, 0]] },
  cues: [{ at: 0, do: 'hush', amount: 1 }, { at: 6.8, do: 'score', name: 'lembranca' }, { at: 25.2, do: 'sound', name: 'rest' }, { at: 32.4, do: 'hush', amount: 0 }],
};
