import { angleDelta, clamp, lerp, lerpAngle, smoothstep } from '../core/math.ts';

/**
 * Guião de uma cutscene, tal como está em `src/data/cutscenes`. Aqui só se lê o guião num
 * instante: quem o põe em cena é `rendering/cutscene.ts`. Para uma cena nova da campanha basta
 * um ficheiro novo.
 */
export interface Script {
  length: number;
  /** A música desta cena continua depois dela. */
  lingers?: boolean;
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
  /** De onde se contam os sítios e os ângulos. Sem isto são os do mapa; uma zona gerada precisa. */
  frame?: Frame;
  /** Mais gente em cena. */
  cast?: ExtraConfig[];
  props?: PropConfig[];
  /** Um bando de pássaros de papel que levanta voo daqui, neste instante, para onde diz `facing`. */
  flock?: { at: number; x: number; y: number; z: number; facing: number };
  /** Com que gesto se prepara o guardião na faixa `raise`. */
  gesture?: string;
  /** Só para quem encontrou todos os pássaros de papel. */
  whole?: { cast?: ExtraConfig[]; lines?: Line[] };
  /** O guião que vem logo a seguir. */
  next?: string;
}

/**
 * `start`: onde Lucius chega, com o eixo z ao longo da estrada. `duel`: o guardião, com z para Lucius.
 * `exit`: a passagem, com z para lá dela. `lucius`: ele próprio, com z para onde está virado.
 * `dial`: o meio da praça da cidade de antes, com z para a torre.
 */
export type Frame = 'start' | 'duel' | 'exit' | 'lucius' | 'dial';

export interface ExtraConfig {
  /** Nome do modelo, como nos inimigos. */
  model: string;
  keys: ActorKey[];
  /** Só um eco do passado: vê-se como o holograma. */
  ghost?: boolean;
  /** Tamanho em relação ao do modelo: um guardião vencido volta à altura de gente. */
  size?: number;
  from?: number;
  until?: number;
}

export type PropKind = 'page' | 'bird' | 'bell' | 'mitten' | 'apple' | 'ticket' | 'slate' | 'steps';

export interface PropConfig {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  facing?: number;
  size?: number;
  from?: number;
  until?: number;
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
  /** O que se diz se quem joga nunca voltou atrás; ver `recounted`. */
  none?: string;
}

/** Há falas que contam os Rewinds de quem joga: `{rewinds}` é o número deles. */
export function recounted(script: Script, rewinds: number): Script {
  if (!script.lines.some(({ text }) => text.includes('{rewinds}'))) return script;
  return { ...script, lines: script.lines.map((line) => ({ ...line, text: rewinds || line.none === undefined ? line.text.replace('{rewinds}', rewinds.toLocaleString('en-US')) : line.none })) };
}

export type TrackName = 'city' | 'dark' | 'white' | 'grey' | 'clock' | 'tear' | 'erase' | 'fall' | 'open' | 'stranger' | 'mood' | 'visitor' | 'raise' | 'drift' | 'snow' | 'wind';
export type CueName = 'sound' | 'hush' | 'shake' | 'shield' | 'depart' | 'arrive' | 'flash' | 'leap' | 'clock' | 'still' | 'toll' | 'score' | 'build' | 'unbound';

export interface Cue {
  at: number;
  do: CueName;
  name?: string;
  amount?: number;
  /** Para onde, no `leap`. */
  x?: number;
  z?: number;
}

/** `hold` é dar a mão: a esquerda de um adulto, a direita de uma criança. */
export type Act = 'stand' | 'brace' | 'raise' | 'land' | 'hidden' | 'hold' | 'kneel' | 'offer' | 'reach';

export interface ActorKey {
  at: number;
  x: number;
  z: number;
  /** Graus. Sem ele, olha para onde anda. */
  facing?: number;
  act?: Act;
  cut?: boolean;
  /** Quanto se apressa: 1 é a correr. */
  haste?: number;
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
  haste: number;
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

/** Passa um guião do seu próprio referencial para o mapa. `heading` é para onde aponta o eixo z, em radianos. */
export function staged(script: Script, origin: { x: number; z: number }, heading: number): Script {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const turn = (heading * 180) / Math.PI;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const spot = <T extends { x?: number; z?: number }>(thing: T, from = origin): T => {
    if (thing.x === undefined && thing.z === undefined) return thing;
    const { x = 0, z = 0 } = thing;
    return { ...thing, x: round(from.x + x * cos + z * sin), z: round(from.z + z * cos - x * sin) };
  };
  const facing = <T extends { facing?: number }>(thing: T): T => (thing.facing === undefined ? thing : { ...thing, facing: thing.facing + turn });
  const actor = <T extends { x: number; z: number; facing?: number }>(thing: T): T => facing(spot(thing));
  const extras = (cast: ExtraConfig[]) => cast.map((extra) => ({ ...extra, keys: extra.keys.map(actor) }));
  const { camera, lucius, visitor, cues, cast, props, flock, whole } = script;
  return {
    ...script,
    camera: camera.map((key) => {
      // As que se contam a partir de alguém só rodam.
      const placed = key.on ? spot(key, { x: 0, z: 0 }) : spot(key);
      return key.yaw === undefined ? placed : { ...placed, yaw: key.yaw + turn };
    }),
    ...(lucius ? { lucius: lucius.map(actor) } : {}),
    ...(visitor ? { visitor: actor(visitor) } : {}),
    ...(cues ? { cues: cues.map((cue) => spot(cue)) } : {}),
    ...(cast ? { cast: extras(cast) } : {}),
    ...(props ? { props: props.map(actor) } : {}),
    ...(flock ? { flock: actor(flock) } : {}),
    ...(whole?.cast ? { whole: { ...whole, cast: extras(whole.cast) } } : {}),
  };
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
  const haste = from.haste ?? 0;
  if (!to || to.cut) return { x: from.x, z: from.z, facing, vx: 0, vz: 0, act, haste };
  const span = to.at - from.at;
  const t = clamp((time - from.at) / span, 0, 1);
  const turned = facing !== null && to.facing !== undefined ? lerpAngle(facing, (to.facing * Math.PI) / 180, smoothstep(t)) : facing;
  // A andar o passo é constante: a acelerar, os pés escorregavam.
  return { x: lerp(from.x, to.x, t), z: lerp(from.z, to.z, t), facing: turned, vx: (to.x - from.x) / span, vz: (to.z - from.z) / span, act, haste };
}
