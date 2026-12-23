import { angleDelta, clamp, lerp, lerpAngle, smoothstep } from '../core/math.ts';

/**
 * Guião de uma cutscene, tal como está em `src/data/cutscenes`. Aqui só se lê o guião num
 * instante: quem o põe em cena é `rendering/cutscene.ts`. Para uma cena nova da campanha basta
 * um ficheiro novo.
 */
export interface Script {
  length: number;
  /** O mundo continua a andar por baixo, sem o jogador lhe tocar. */
  live?: boolean;
  camera: CameraKey[];
  lines: Line[];
  /** Faixas de valores ao longo do tempo: cada uma é uma lista de [instante, valor]. */
  tracks?: Partial<Record<TrackName, [number, number][]>>;
  /** Momentos em que alguma coisa acontece. */
  cues?: Cue[];
  /** Lucius em cena. Sem isto, fica onde está. */
  lucius?: ActorKey[];
  /** Gestos de quem fica onde está: [instante, gesto]. */
  acts?: [number, Act][];
  /** Mostra também os inimigos da zona, ainda à espera. */
  foes?: boolean;
  /** Onde aparece a figura sem cara; a faixa `visitor` diz quando. */
  visitor?: { x: number; z: number; facing: number };
}

export interface CameraView {
  /** Para onde olha. */
  x: number;
  y: number;
  z: number;
  /** Graus: 45 é a direção da câmara do jogo. */
  yaw: number;
  pitch: number;
  /** Metade da altura visível no ponto para onde olha, em metros. */
  size: number;
  /** Abertura em graus. Quase zero é uma vista isométrica, como a do jogo. */
  lens: number;
  /** Quanto alarga o ângulo em ecrãs estreitos, sem mexer a câmara do sítio. */
  spread: number;
}

export type CameraKey = Partial<Omit<CameraView, 'spread'>> & {
  at: number;
  /** Corte: não vem a deslizar da posição anterior. */
  cut?: boolean;
  /** Chega exatamente à câmara do jogo. */
  game?: boolean;
  /** `x` e `z` contam-se a partir desta personagem. */
  on?: 'lucius' | 'boss';
};

export interface Line {
  at: number;
  until: number;
  text: string;
  /** Quem fala, se não for Lucius a contar. */
  who?: string;
}

export type TrackName = 'city' | 'dark' | 'white' | 'grey' | 'clock' | 'tear' | 'erase' | 'fall' | 'open' | 'stranger' | 'mood' | 'visitor' | 'raise';
export type CueName = 'sound' | 'hush' | 'shake' | 'shield' | 'depart' | 'arrive' | 'flash' | 'leap' | 'still' | 'toll';

export interface Cue {
  at: number;
  do: CueName;
  name?: string;
  amount?: number;
  /** Para onde, no `leap`. */
  x?: number;
  z?: number;
}

export type Act = 'stand' | 'brace' | 'raise' | 'land' | 'hidden';

export interface ActorKey {
  at: number;
  x: number;
  z: number;
  /** Graus. Sem ele, olha para onde anda. */
  facing?: number;
  act?: Act;
  cut?: boolean;
}

export interface ActorState {
  x: number;
  z: number;
  /** Radianos; `null` se for para onde anda. */
  facing: number | null;
  /** Metros por segundo. */
  vx: number;
  vz: number;
  act: Act;
}

const VIEW: (keyof CameraView)[] = ['x', 'y', 'z', 'pitch', 'size', 'spread'];

/** Índice da última chave que já começou. */
function current(keys: readonly { at: number }[], time: number): number {
  let index = 0;
  while (index + 1 < keys.length && keys[index + 1]!.at <= time) index++;
  return index;
}

/**
 * Completa cada chave com o que herda da anterior. `game` é a vista atual da câmara do jogo e
 * `spread` o que este ecrã precisa de alargar.
 */
export function cameraAt(keys: readonly CameraKey[], time: number, game: CameraView, spread = 1): CameraView {
  const full: CameraView[] = [];
  for (const key of keys) {
    full.push(key.game ? game : { ...(full.at(-1) ?? game), ...stripped(key), spread });
  }
  const i = current(keys, time);
  const [from, to, next] = [full[i]!, full[i + 1], keys[i + 1]];
  if (!to || next!.cut) return from;
  const t = smoothstep((time - keys[i]!.at) / (next!.at - keys[i]!.at));
  const view = { ...from, yaw: from.yaw + (angleDelta((from.yaw * Math.PI) / 180, (to.yaw * Math.PI) / 180) * 180 * t) / Math.PI };
  for (const name of VIEW) view[name] = lerp(from[name], to[name], t);
  // A distância à cena varia com o inverso da lente: assim o fecho para isométrico é uniforme.
  view.lens = 1 / lerp(1 / from.lens, 1 / to.lens, t);
  return view;
}

const stripped = ({ at: _, cut: __, game: ___, on: ____, ...view }: CameraKey): Partial<CameraView> => view;

export function trackAt(keys: readonly [number, number][] | undefined, time: number, otherwise = 0): number {
  if (!keys?.length) return otherwise;
  if (time <= keys[0]![0]) return keys[0]![1];
  for (let i = 0; i + 1 < keys.length; i++) {
    const [[a, from], [b, to]] = [keys[i]!, keys[i + 1]!];
    if (time < b) return lerp(from, to, smoothstep((time - a) / (b - a)));
  }
  return keys.at(-1)![1];
}

/** Troca as chaves contadas a partir de alguém por sítios no mapa. */
export const anchored = (keys: readonly CameraKey[], where: Record<'lucius' | 'boss', { x: number; z: number }>): CameraKey[] =>
  keys.map((key) => (key.on ? { ...key, x: where[key.on].x + (key.x ?? 0), z: where[key.on].z + (key.z ?? 0) } : key));

export function lineAt(lines: readonly Line[], time: number): Line | null {
  return lines.find(({ at, until }) => time >= at && time < until) ?? null;
}

export function actorAt(keys: readonly ActorKey[], time: number): ActorState {
  const i = current(keys, time);
  const [from, to] = [keys[i]!, keys[i + 1]];
  const act = from.act ?? 'stand';
  const facing = from.facing === undefined ? null : (from.facing * Math.PI) / 180;
  if (!to || to.cut) return { x: from.x, z: from.z, facing, vx: 0, vz: 0, act };
  const span = to.at - from.at;
  const t = clamp((time - from.at) / span, 0, 1);
  const turned = facing !== null && to.facing !== undefined ? lerpAngle(facing, (to.facing * Math.PI) / 180, smoothstep(t)) : facing;
  // A andar o passo é constante: a acelerar, os pés escorregavam.
  return { x: lerp(from.x, to.x, t), z: lerp(from.z, to.z, t), facing: turned, vx: (to.x - from.x) / span, vz: (to.z - from.z) / span, act };
}
