import type { ActorKey, CameraKey, Cue, Line, Script } from './script.ts';

/**
 * Uma conversa em Evenfall, filmada a partir só das falas. Conta-se do sítio de quem fala com Lucius,
 * com z para Lucius: `staged` põe-na no mapa. Quem escreve a fala dirige a cena sem saber: `…` no início
 * é alguém a quem custa falar, e a última fala é a que fica.
 */
export interface Partner {
  name: string;
  /** Altura dos olhos, em metros. */
  eyes: number;
}

export interface Direction {
  /** `ask`: pedem-lhe uma coisa. `kept`: traz o que encontrou, e a cena respira mais. */
  kind: 'ask' | 'kept';
  /** Volta a melodia dela. */
  theme?: boolean;
  /** Quem fica ao lado dos dois depois da última fala. */
  echo?: string | undefined;
  /** Larga-se um bando de pássaros de papel nesta fala. */
  flock?: number | undefined;
}

/** A que distância ficam um do outro. */
export const APART = 2.1;
const LUCIUS_EYES = 1.72;
/** Letras por segundo, e o tempo de perceber que alguém falou. */
const READING = 14.5;
const NOTICE = 0.85;

type Shot = 'wide' | 'half' | 'close' | 'eyes';
/** Largura, ângulo e lente de cada plano, do princípio ao fim: a câmara nunca está bem parada. */
const SHOTS: Record<Exclude<Shot, 'wide'>, { size: [number, number]; yaw: [number, number]; drop: number; lens: number }> = {
  half: { size: [0.98, 0.88], yaw: [30, 25], drop: 0.2, lens: 30 },
  close: { size: [0.52, 0.45], yaw: [17, 11], drop: 0.02, lens: 28 },
  eyes: { size: [0.3, 0.25], yaw: [9, 5], drop: -0.02, lens: 25 },
};

const round = (n: number): number => Math.round(n * 100) / 100;
export const spoken = (text: string): number => Math.max(1.9, text.length / READING + NOTICE);

/** `Tamsin: Cold iron.` → quem, e o quê. */
export function parted(line: string): { who: string; text: string } {
  const at = line.indexOf(': ');
  return at < 0 ? { who: '', text: line } : { who: line.slice(0, at), text: line.slice(at + 2) };
}

/** A câmara fica sempre do mesmo lado dos dois: assim olham um para o outro, e não para fora. */
function framing(shot: Shot, lucius: boolean, eyes: number, from: number, until: number, cut: boolean): CameraKey[] {
  if (shot === 'wide') {
    const y = (eyes + LUCIUS_EYES) * 0.36;
    return [{ at: from, x: 0, y, z: APART / 2, yaw: 66, pitch: 8, size: 1.62, lens: 34, ...(cut ? { cut } : {}) }, { at: until, x: 0, y: y + 0.05, z: APART / 2, yaw: 56, pitch: 6, size: 1.46, lens: 34 }];
  }
  const { size, yaw, drop, lens } = SHOTS[shot];
  const y = (lucius ? LUCIUS_EYES : eyes) - drop;
  const z = lucius ? APART : 0;
  const turned = (angle: number) => (lucius ? 180 - angle : angle);
  return [
    { at: from, x: 0, y, z, yaw: turned(yaw[0]), pitch: 2, size: size[0], lens, ...(cut ? { cut } : {}) },
    { at: until, x: 0, y: y + 0.015, z, yaw: turned(yaw[1]), pitch: 1, size: size[1], lens },
  ];
}

export function conversation(said: readonly string[], { eyes }: Partner, { kind, theme, echo, flock }: Direction): Script {
  const camera: CameraKey[] = [];
  const lines: Line[] = [];
  const cues: Cue[] = [{ at: 0, do: 'hush', amount: 1 }];
  const kept = kind === 'kept';
  let now = 0;
  let before = '';
  let shot: Shot = 'wide';
  let flown = 0;
  said.forEach((line, i) => {
    const { who, text } = parted(line);
    const last = i === said.length - 1;
    const heavy = text.startsWith('…');
    const from = now;
    // O silêncio antes de uma fala diz quanto ela custa.
    now += i === 0 ? 0.9 : heavy ? 1.35 : last && kept ? 1.2 : 0.32;
    if (flock === i) flown = now;
    const until = now + spoken(text);
    lines.push({ at: round(now), until: round(until), text, ...(who ? { who } : {}) });
    now = until + (last ? (kept ? 1.9 : 0.8) : heavy ? 0.7 : 0.22);
    const same = who === before;
    const previous = shot;
    shot = i === 0 ? 'wide' : heavy ? 'eyes' : last && kept ? 'close' : same ? (previous === 'half' ? 'close' : previous === 'wide' ? 'half' : previous) : 'half';
    // Quem continua a falar é a câmara que se chega; a vez do outro é um corte.
    const glide = same && i > 0 && previous !== 'wide' && previous !== shot;
    camera.push(...framing(shot, who === 'Lucius', eyes, round(from), round(now), i > 0 && !glide));
    before = who;
  });
  const cast: Script['cast'] = [];
  if (echo) {
    // Depois de tudo dito, vê-se quem falta.
    const from = round(now);
    now += 4.2;
    camera.push(...framing('wide', false, eyes, from, round(now), true));
    cast.push({ model: echo, ghost: echo === 'wren', from: from + 0.5, until: round(now - 0.4), keys: [{ at: 0, x: -0.95, z: APART / 2, facing: 90 }] });
    cues.push({ at: round(from + 0.4), do: 'sound', name: 'rest' });
  }
  const end = round(now);
  camera.push({ at: round(end + 1.3), game: true });
  if (theme) cues.push({ at: 0.2, do: 'score', name: 'lembranca' });
  cues.push({ at: end, do: 'hush', amount: 0 });
  const lucius: ActorKey[] = [
    { at: 0, x: 0, z: APART, facing: 180, ...(kept ? { act: 'offer' as const } : {}) },
    { at: lines[0]!.until, x: 0, z: APART, facing: 180 },
    { at: round(end + 1.3), x: 0, z: APART, facing: 180 },
  ];
  return {
    length: round(end + 1.3), camera, lines, lucius, cues: cues.sort((a, b) => a.at - b.at),
    tracks: { mood: [[0, 0.4], [round(end * 0.6), 1], [end, 0.6]], drift: [[0, kept ? 0.7 : 0.25], [round(end * 0.7), kept ? 1 : 0.25]], dark: [[0, 0.8], [0.7, 0]] },
    ...(cast.length ? { cast } : {}),
    ...(flown ? { flock: { at: round(flown), x: 0.3, y: 1.25, z: APART / 2, facing: 70 } } : {}),
  };
}
