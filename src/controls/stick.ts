import { clamp, normalize, sub, type Vec2, vec } from '../core/math.ts';

/** O que os controlos precisam da câmara: saber que ponto do chão está debaixo de um píxel. */
export interface GroundPicker {
  screenToGround(x: number, y: number, height?: number): Vec2;
}

/** Posição no ecrã, em píxeis de CSS. */
export interface Point {
  x: number;
  y: number;
}

/** Medidas do manípulo, em píxeis. */
export const STICK_RADIUS = 52;
/** Até aqui é tremor do polegar, não é ordem. */
const DEAD_ZONE = 10;
/** Corre a toda a velocidade antes do limite: ninguém tem de esticar o polegar. */
const FULL_TILT = 38;
/** Folga antes de a base ir atrás do dedo. */
const TRAIL = STICK_RADIUS * 1.25;

/** Intensidade de 0 a 1 para um desvio em píxeis. */
export const tilt = (dx: number, dy: number): number =>
  clamp((Math.hypot(dx, dy) - DEAD_ZONE) / (FULL_TILT - DEAD_ZONE), 0, 1);

/**
 * Direção no chão que, vista no ecrã, aponta para (dx, dy).
 * Pergunta à câmara em vez de rodar 45°: a perspetiva isométrica achata a vertical,
 * e uma simples rotação faria as diagonais saírem tortas.
 */
export const groundDirection = (picker: GroundPicker, dx: number, dy: number): Vec2 =>
  normalize(sub(picker.screenToGround(dx, dy), picker.screenToGround(0, 0)));

/** Vetor de movimento no plano do mundo, ou `null` dentro da zona morta. */
export function stickHeading(picker: GroundPicker, base: Point, thumb: Point): Vec2 | null {
  const [dx, dy] = [thumb.x - base.x, thumb.y - base.y];
  const strength = tilt(dx, dy);
  if (strength === 0) return null;
  const dir = groundDirection(picker, dx, dy);
  return vec(dir.x * strength, dir.z * strength);
}

/** A base vai atrás do dedo quando ele foge, para inverter o sentido ser sempre um gesto curto. */
export function trailBase(base: Point, thumb: Point): void {
  const gap = Math.hypot(thumb.x - base.x, thumb.y - base.y);
  if (gap <= TRAIL) return;
  const pull = 1 - TRAIL / gap;
  base.x += (thumb.x - base.x) * pull;
  base.y += (thumb.y - base.y) * pull;
}
