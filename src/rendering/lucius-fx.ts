import type { SkinnedMesh } from 'three';
import { capturePose, type PoseSnapshot } from '../assets/character-model.ts';
import { PALETTE } from '../assets/palette.ts';
import type { Guise } from '../assets/unbound.ts';
import { add, distance, fromAngle, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Source } from '../world/harvest.ts';
import type { Effects } from './effects.ts';
import { RARITY_LIGHT } from './loot.ts';

type Tones = readonly [blue: number, white: number, violet: number, gold: number, paleGold: number];
const OWN: Tones = [PALETTE.time, PALETTE.timeBright, PALETTE.violet, PALETTE.gold, PALETTE.goldBright];
/** De mão dada a magia perde o ouro e o violeta; quando a mão aquece, fica marfim. Ouro cheio, somado a um chão roxo, dava laranja: a cor do perigo. */
const TONES: Record<Guise, Tones> = {
  cold: [0x8fd8ff, 0xf2fbff, 0x4a6fc0, 0xd4e8ff, 0xf4faff],
  warm: [0xe9e6ff, 0xfffdf6, 0xc4adff, 0xfff0b8, 0xfffaea],
};
let [BLUE, WHITE, VIOLET, GOLD, PALE_GOLD] = OWN;
/** O verde do cobre à chuva: a única cor de Lucius que não é luz, é tempo que passou. */
const VERDIGRIS = 0x5fd6b8;
/** O outono: folha velha, e verdete claro. Sem laranja, que é a cor do perigo. */
export const AGED = 0xcdb56a;
export const MINT = 0x9fe8cf;
/** Altura do peito, de onde sai a magia. */
export const CHEST = 1.05;

const at3 = ({ x, z }: Vec2, y: number) => ({ x, y, z });
const flatDir = ({ x, z }: Vec2, y = 0) => ({ x, y, z });

/**
 * A coreografia da magia de Lucius. Cada gesto tem três tempos: um aviso (a luz junta-se), o golpe
 * (clarão, onda e luz a sério) e o que fica no ar depois.
 */
export class LuciusFx {
  readonly #fx: Effects;
  readonly #body: () => SkinnedMesh;
  readonly #where: () => Vec2;
  #mote = 0;
  readonly #wisps = new WeakMap<object, number>();

  constructor(fx: Effects, body: () => SkinnedMesh, where: () => Vec2) {
    this.#fx = fx;
    this.#body = body;
    this.#where = where;
  }

  /** Poeira de tempo que lhe sobe dos ombros: mais quanto mais mana tem. */
  idle(dt: number, share: number): void {
    this.#mote -= dt * (0.25 + share);
    if (this.#mote > 0) return;
    this.#mote = 0.16;
    const { particles } = this.#fx;
    particles.emit({
      at: at3(this.#where(), 0.9), shape: Math.random() < 0.3 ? 'shard' : 'glow', count: 1, color: Math.random() < 0.55 ? GOLD : BLUE, fade: VIOLET, force: 1.5,
      size: [0.05, 0.1], grow: 0.4, life: [0.9, 1.6], radius: 0.65, speed: [0.05, 0.2], gravity: -0.7, swirl: 1.6,
    });
  }

  /** De quem é a magia agora. */
  set guise(guise: Guise | undefined) {
    [BLUE, WHITE, VIOLET, GOLD, PALE_GOLD] = guise ? TONES[guise] : OWN;
    this.#guise = guise;
  }

  #guise: Guise | undefined;
  #frost = 0;
  #air = 0;

  /**
   * Dá a mão: tudo à volta corre para a palma esquerda, estala, e o que sai dali já não é ele. As
   * cores novas têm de estar postas antes.
   */
  take(at: Vec2, radius: number): void {
    const { particles } = this.#fx;
    this.#fx.flash(at, CHEST, WHITE, 4, 0.26);
    this.#fx.pillar(at, 0.9, 13, WHITE, BLUE, 1.1, 1.2);
    this.#fx.light(at, 2.4, BLUE, 10, 15, 1.1);
    this.#fx.ripple(at, 0.9, radius * 3, 0.05, 0.9);
    this.#fx.wave(at, radius * 1.5, WHITE, BLUE, 0.6);
    this.#fx.wave(at, radius * 2.6, BLUE, VIOLET, 1, { force: 0.5 });
    this.#fx.sigil(at, { radius: radius * 1.15, life: 1.6, rim: WHITE, core: BLUE, draw: 0.05, fade: 0.7, from: 0.35, spin: -9, pool: 0.5 });
    this.#fx.sigil(at, { radius: 2.2, life: 1.1, height: 1.5, rim: WHITE, core: VIOLET, draw: 0.1, fade: 0.8, from: 1.5, to: 0.2, spin: 14, pool: 0, force: 0.8 });
    // A roupa dele parte-se como vidro, e fica um instante suspensa.
    particles.emit({ at: at3(at, 1.1), shape: 'shard', count: 60, color: WHITE, fade: BLUE, force: 1.6, size: [0.1, 0.34], grow: 0.5, life: [0.7, 1.5], radius: 0.4, speed: [7, 22], drag: 7, flat: 0.75, swirl: -1.4 });
    particles.emit({ at: at3(at, 1.1), shape: 'spark', count: 44, color: WHITE, fade: BLUE, force: 2, size: [0.12, 0.26], life: [0.3, 0.7], speed: [10, 26], flat: 0.5, drag: 4.5 });
    particles.emit({ at: at3(at, 0.3), shape: 'smoke', count: 16, color: VIOLET, fade: BLUE, force: 0.4, size: [1.2, 2.1], grow: 2.2, life: [0.7, 1.3], speed: [4, 9], flat: 0.1, drag: 3.2 });
    // Doze ponteiros cravados no chão.
    for (let hour = 0; hour < 12; hour++) {
      const dir = { x: Math.cos((hour / 12) * Math.PI * 2), z: Math.sin((hour / 12) * Math.PI * 2) };
      this.#fx.streak(add(at, scale(dir, 0.4)), add(at, scale(dir, radius * (hour % 3 ? 1.05 : 1.6))), 0.3, { core: WHITE, edge: BLUE, thread: WHITE, width: hour % 3 ? 0.4 : 0.75, force: 0.9 }, 0.5);
    }
  }

  /** Larga a mão: o outro desfaz-se em neve e fica Lucius. */
  release(at: Vec2, chosen: boolean): void {
    const { particles } = this.#fx;
    this.#fx.flash(at, CHEST, WHITE, 2.4, 0.2);
    this.#fx.wave(at, 5, WHITE, BLUE, 0.7, { inward: !chosen, force: 0.8 });
    this.#fx.ripple(at, 0.8, 5, 0.022, 0.6);
    this.#fx.light(at, 1.6, chosen ? GOLD : BLUE, 7, 8, 0.8);
    this.#fx.sigil(at, { radius: 2.4, life: 1.2, rim: chosen ? PALETTE.gold : WHITE, core: BLUE, draw: 0.1, fade: 0.7, spin: chosen ? 3 : -5, pool: 0.6 });
    particles.emit({ at: at3(at, 1.2), shape: 'shard', count: 46, color: WHITE, fade: PALETTE.time, force: 1.4, size: [0.08, 0.26], grow: 0.3, life: [0.8, 1.7], radius: 0.45, speed: [2, 8], drag: 3, gravity: 5, flat: 0.8 });
    particles.emit({ at: at3(at, 1.4), shape: 'glow', count: 26, color: WHITE, fade: PALETTE.time, force: 1.1, size: [0.05, 0.13], grow: 0.5, life: [1.2, 2.4], radius: 0.8, speed: [0.2, 0.9], gravity: 0.7, swirl: 0.8 });
  }

  /** Enquanto dura: o frio sobe-lhe da mão, e cada passada deixa geada. */
  unbound(dt: number, moving: boolean): void {
    if ((this.#frost -= dt) > 0) return;
    this.#frost = 0.07;
    const { particles } = this.#fx;
    const at = this.#where();
    particles.emit({ at: at3(at, 0.9), shape: 'shard', count: 1, color: WHITE, fade: BLUE, force: 1.5, size: [0.05, 0.15], grow: 0.4, life: [0.6, 1.1], radius: 0.6, speed: [0.3, 1], gravity: -2.4, swirl: -2.2 });
    particles.emit({ at: at3(at, 0.6), shape: 'smoke', count: 1, color: VIOLET, fade: BLUE, force: 0.3, size: [0.5, 0.95], grow: 1.8, life: [0.5, 0.9], radius: 0.35, speed: [0.2, 0.6], gravity: -1.4 });
    if (moving) this.#fx.ghost(this.#body(), this.#guise === 'warm' ? GOLD : VIOLET, { life: 0.28, opacity: 0.5 });
  }

  /** De passada larga: fios de ar que ficam para trás, cada vez mais compridos. */
  stride(dt: number, amount: number): void {
    if (amount < 0.25 || (this.#air -= dt) > 0) return;
    this.#air = 0.13 - 0.06 * amount;
    const at = this.#where();
    this.#fx.particles.emit({ at: at3(at, 0.25 + Math.random() * 1.2), shape: 'spark', count: 1, color: Math.random() < 0.4 ? PALETTE.goldBright : WHITE, fade: BLUE, force: 0.55 * amount, size: [0.04, 0.08], grow: 0.4, life: [0.28, 0.5], radius: 0.5, speed: [0.2, 0.7], drag: 2 });
  }

  /** Quem vai à frente bate: rasga o ar até ao inimigo e corta de uma ponta à outra. */
  vanguard(from: Vec2, at: Vec2, dir: Vec2, struck: number, finisher: boolean, pose: PoseSnapshot | undefined): void {
    const { particles } = this.#fx;
    const side = (this.#side = -this.#side);
    const reach = finisher ? 2.9 : 2.3;
    if (distance(from, at) > 0.8) {
      this.#fx.streak(from, at, 0.95, { core: WHITE, edge: BLUE, thread: WHITE, width: 0.85, force: 0.8 }, 0.3);
      if (pose) this.#fx.ghost(this.#body(), BLUE, { pose, life: 0.24, opacity: 0.6 });
    }
    this.#fx.crescent(at, dir, reach, { edge: WHITE, body: BLUE, height: CHEST, life: 0.26, from: -1.9 * side, to: 1.9 * side, tilt: 0.22 * side, thick: 0.34 });
    if (!struck) return;
    const point = at3(add(at, scale(dir, 0.9)), CHEST);
    particles.emit({ at: point, shape: 'spark', count: 14, color: WHITE, fade: BLUE, force: 1.9, size: [0.1, 0.22], life: [0.16, 0.36], speed: [7, 17], dir: flatDir(dir, 0.2), spread: 0.9, drag: 5 });
    particles.emit({ at: point, shape: 'shard', count: 7, color: WHITE, fade: VIOLET, force: 1.4, size: [0.07, 0.17], grow: 0.4, life: [0.35, 0.7], speed: [3, 8], spread: 1, drag: 3, gravity: 7 });
    if (finisher) this.#fx.wave(at, 3.4, WHITE, BLUE, 0.34, { force: 0.7 });
  }

  #side = 1;

  /** O instante parado estala com quem lá está dentro. */
  shatter(at: Vec2, radius: number): void {
    this.#fx.flash(at, 1, WHITE, 3, 0.2);
    this.#fx.ripple(at, 0.7, radius * 2.2, 0.04, 0.6);
    this.#fx.light(at, 2.2, BLUE, 9, radius * 3, 0.5);
    this.#fx.wave(at, radius * 1.6, WHITE, BLUE, 0.5);
    this.#fx.particles.emit({ at: at3(at, 1), shape: 'shard', count: 60, color: WHITE, fade: BLUE, force: 1.7, size: [0.12, 0.36], grow: 0.4, life: [0.5, 1.2], radius: radius * 0.6, speed: [6, 17], flat: 0.7, drag: 3, gravity: 8 });
  }

  /** A cor da luz da arma que traz na mão. */
  glow: number = BLUE;

  /** Um instante antes do golpe: a luz corre para o gume. */
  cast(): void {
    this.#fx.particles.emit({ at: at3(this.#where(), CHEST), shape: 'spark', count: 6, color: WHITE, fade: this.glow, force: 1.3, size: [0.06, 0.12], life: [0.08, 0.15], gather: [0.7, 1.5], flat: 0.4, swirl: 2 });
  }

  /** O golpe: um crescente com a cor da arma, e o que ele levanta. `side` diz de que mão vem. */
  cut(dir: Vec2, { reach, angle }: { reach: number; angle: number }, side: 1 | -1, struck: number, both: boolean, finisher = false): void {
    const at = this.#where();
    const { particles } = this.#fx;
    const half = Math.min(Math.PI, (angle * Math.PI) / 360) + 0.12;
    const look = { edge: WHITE, body: this.glow, height: CHEST, life: 0.3 };
    this.#fx.crescent(at, dir, reach + 0.3, { ...look, from: -half * side, to: half * side, tilt: 0.16 * side });
    if (both) this.#fx.crescent(at, dir, reach + 0.1, { ...look, from: half * side, to: -half * side, tilt: -0.24 * side, height: CHEST - 0.12, thick: 0.42 });
    const from = add(at, scale(dir, 0.9));
    particles.emit({ at: at3(from, CHEST), shape: 'spark', count: 8, color: WHITE, fade: this.glow, force: 1.5, size: [0.08, 0.15], life: [0.14, 0.28], speed: [6, 13], dir: flatDir(dir), spread: 0.7, drag: 5, flat: 0.4 });
    particles.emit({ at: at3(from, CHEST), shape: 'glow', count: 1, color: this.glow, force: 0.9, size: [0.8, 0.8], grow: 1.5, life: [0.12, 0.12] });
    if (struck > 0) this.#fx.ripple(from, CHEST, 1.6, 0.012, 0.22);
    if (!finisher) return;
    // O último da sequência leva o dobro da lâmina, e o chão sente-o.
    const wide = Math.min(Math.PI, half + 0.35);
    this.#fx.crescent(at, dir, reach + 0.7, { edge: PALE_GOLD, body: GOLD, height: CHEST - 0.25, life: 0.42, from: -wide * side, to: wide * side, tilt: -0.1 * side, thick: 0.4 });
    this.#fx.sigil(from, { radius: Math.min(2.6, reach * 0.8), life: 0.55, rim: GOLD, core: this.glow, draw: 0.08, fade: 0.7, spin: 7 * side, pool: 0.5 });
    this.#fx.wave(at, reach + 1, PALE_GOLD, this.glow, 0.34, { force: 0.8 });
    this.#fx.ripple(from, 0.6, reach * 1.6, 0.022, 0.32);
    this.#fx.light(from, 1.2, GOLD, 5, 7, 0.28);
    particles.emit({ at: at3(from, 0.4), shape: 'shard', count: 18, color: GOLD, fade: this.glow, force: 1.6, size: [0.09, 0.2], grow: 0.3, life: [0.3, 0.7], speed: [4, 12], dir: flatDir(dir, 0.4), spread: 1, drag: 3, gravity: 9 });
  }

  /** O que o projétil deixa pelo caminho. */
  boltTrail(at: Vec2, dir: Vec2): void {
    const back = flatDir(scale(dir, -1));
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'glow', count: 1, color: BLUE, fade: VIOLET, force: 0.9, size: [0.1, 0.22], grow: 0.2, life: [0.3, 0.55], radius: 0.14, speed: [0.3, 1.4], dir: back, spread: 0.7, drag: 2 });
    if (Math.random() < 0.45) this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 1, color: GOLD, force: 1.6, size: [0.05, 0.09], grow: 0.3, life: [0.35, 0.7], radius: 0.18, speed: [0.4, 1.2], drag: 1.5, gravity: 1.6 });
  }

  boltHit(at: Vec2, dir: Vec2, flesh: boolean): void {
    const back = scale(dir, -1);
    const point = at3(at, CHEST);
    const { particles } = this.#fx;
    const size = flesh ? 1 : 0.65;
    this.#fx.flash(at, CHEST, BLUE, 1.7 * size, 0.17);
    this.#fx.sigil(at, { radius: 1.05 * size, life: 0.34, height: CHEST, facing: dir, rim: flesh ? GOLD : BLUE, core: BLUE, draw: 0.2, fade: 0.7, from: 0.35, to: 1.2, spin: 5, pool: 0.5 });
    particles.emit({ at: point, shape: 'spark', count: 14 * size, color: WHITE, fade: BLUE, force: 2, size: [0.13, 0.26], life: [0.2, 0.42], speed: [7, 18], dir: flatDir(back, 0.45), spread: 1.1, drag: 5 });
    particles.emit({ at: point, shape: 'shard', count: 8 * size, color: flesh ? GOLD : BLUE, fade: VIOLET, force: 1.7, size: [0.09, 0.18], grow: 0.3, life: [0.4, 0.8], speed: [3, 7], dir: flatDir(back, 0.7), spread: 0.9, drag: 2, gravity: 11 });
    particles.emit({ at: point, shape: 'smoke', count: 2, color: BLUE, fade: VIOLET, force: 0.7, size: [0.5, 0.8], grow: 1.9, life: [0.35, 0.55], speed: [0.4, 1.2] });
    if (flesh) this.#fx.light(at, 1.5, BLUE, 5, 5, 0.24);
  }

  boltFade(at: Vec2, dir: Vec2): void {
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'glow', count: 5, color: BLUE, fade: VIOLET, size: [0.08, 0.2], grow: 0.2, life: [0.3, 0.6], speed: [1, 4], dir: flatDir(dir), spread: 0.5, drag: 3 });
  }

  /** Time Skip: salta o segundo que ia gastar a lá chegar. Fica aqui parado em ouro, e já está ali. */
  skip(from: Vec2, to: Vec2, dir: Vec2): void {
    const { particles } = this.#fx;
    const body = this.#body();
    const way = sub(to, from);
    // O que está desenhado ainda é a partida.
    const pose = capturePose(body);
    this.#fx.ghost(body, PALE_GOLD, { pose, life: 0.5, opacity: 0.95 });
    for (const [i, share] of [0.36, 0.68].entries()) this.#fx.ghost(body, i ? BLUE : VIOLET, { pose: shifted(pose, scale(way, share)), delay: 0.02 + i * 0.025, life: 0.2, opacity: 0.45 });
    this.#fx.streak(from, to, 0.95, { core: WHITE, edge: BLUE, thread: GOLD, width: 0.6, force: 0.85 }, 0.3);
    // Partida: um rasgão de pé que se fecha atrás dele, e o ar que corre a encher o sítio vazio.
    this.#fx.sigil(from, { radius: 1.15, life: 0.42, height: CHEST, facing: dir, rim: GOLD, core: VIOLET, draw: 0.06, fade: 0.75, from: 1.1, to: 0.2, spin: 10, pool: 0.4 });
    this.#fx.wave(from, 1.8, VIOLET, BLUE, 0.3, { inward: true, force: 0.8 });
    particles.emit({ at: at3(from, 1), shape: 'shard', count: 12, color: PALE_GOLD, fade: VIOLET, force: 1.3, size: [0.07, 0.16], grow: 0.4, life: [0.4, 0.8], radius: 0.35, speed: [0.4, 1.8], drag: 2.5, gravity: 3.5, delay: [0.1, 0.3] });
    // Chegada: um golpe seco de luz, sem o tapar.
    this.#fx.flash(to, CHEST, BLUE, 1.3, 0.14);
    this.#fx.wave(to, 1.9, WHITE, BLUE, 0.32, { force: 0.7 });
    this.#fx.sigil(to, { radius: 1.2, life: 0.5, rim: GOLD, core: BLUE, draw: 0.12, fade: 0.65, from: 0.4, spin: 6, pool: 0.5 });
    particles.emit({ at: at3(to, 0.8), shape: 'spark', count: 12, color: WHITE, fade: BLUE, force: 1.6, size: [0.09, 0.17], life: [0.16, 0.34], speed: [6, 13], dir: flatDir(dir, 0.1), spread: 0.7, drag: 5 });
  }

  /** Borrowed Time: um ponteiro dá a volta a quem lá está, e a partir daí conta-se. */
  lend(from: Vec2, at: Vec2, radius: number, facing: number): void {
    this.#fx.streak(from, at, CHEST, { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.45, force: 0.8 }, 0.2);
    this.#fx.clock(at, radius, { facing, rim: GOLD, edge: WHITE, trail: VIOLET });
    this.#fx.light(at, 1.8, VIOLET, 5, radius * 2, 0.9);
    this.#fx.particles.emit({ at: at3(at, 0.2), shape: 'glow', count: 18, color: GOLD, fade: VIOLET, force: 1.2, size: [0.05, 0.12], grow: 0.4, life: [0.6, 1.2], radius: radius * 0.9, speed: [0.1, 0.5], gravity: -1.8 });
  }

  /** Quem vive de tempo emprestado vai-o largando, em fios que sobem. */
  owing(who: object, at: Vec2, height: number, dt: number): void {
    const left = (this.#wisps.get(who) ?? 0) - dt;
    this.#wisps.set(who, left > 0 ? left : 0.09);
    if (left > 0) return;
    this.#fx.particles.emit({ at: at3(at, height * 0.25), shape: Math.random() < 0.35 ? 'shard' : 'glow', count: 1, color: PALE_GOLD, fade: VIOLET, force: 1.5, size: [0.07, 0.15], grow: 0.3, life: [0.6, 1.1], radius: 0.55, speed: [0.1, 0.4], gravity: -2.6, swirl: 2.2 });
  }

  /** Verdete: lascas de cobre velho que caem de quem o tem. */
  rusting(who: object, at: Vec2, height: number, dt: number): void {
    const left = (this.#wisps.get(who) ?? 0) - dt;
    this.#wisps.set(who, left > 0 ? left : 0.12);
    if (left > 0) return;
    this.#fx.particles.emit({ at: at3(at, height * 0.55), shape: Math.random() < 0.5 ? 'shard' : 'glow', count: 1, color: VERDIGRIS, fade: BLUE, force: 1.2, size: [0.06, 0.14], grow: 0.5, life: [0.5, 0.9], radius: 0.5, speed: [0.1, 0.5], gravity: 3 });
  }

  bite(at: Vec2, height: number): void {
    this.#fx.particles.emit({ at: at3(at, height * 0.5), shape: 'shard', count: 5, color: VERDIGRIS, fade: BLUE, force: 1.4, size: [0.07, 0.17], grow: 0.4, life: [0.3, 0.55], speed: [1.5, 4], gravity: 8, drag: 2 });
  }

  /** Ficou alguém no sítio de onde ele saiu, e vai continuar a conversa. */
  standIn(at: Vec2, seconds: number, pose: PoseSnapshot, away: Vec2): void {
    this.#fx.ghost(this.#body(), BLUE, { pose: shifted(pose, away), life: seconds, hold: 0.8, opacity: 0.55 });
    this.#fx.sigil(at, { radius: 0.95, life: seconds, rim: GOLD, core: BLUE, draw: 0.08, fade: 0.15, from: 0.8, spin: 1.6, pool: 0.35, force: 0.7 });
  }

  /** O golpe pesado soa como um sino: a onda sai do chão, à volta dele. */
  ring(at: Vec2, radius: number): void {
    this.#fx.wave(at, radius, WHITE, BLUE, 0.42, { force: 0.9 });
    this.#fx.ripple(at, 0.6, radius * 1.1, 0.02, 0.4);
    this.#fx.particles.emit({ at: at3(at, 0.25), shape: 'spark', count: 16, color: PALE_GOLD, fade: VIOLET, force: 1.3, size: [0.08, 0.16], life: [0.25, 0.45], speed: [8, 13], flat: 1, drag: 4 });
  }

  /** O casaco responde a quem lhe tocou. */
  answer(at: Vec2, radius: number): void {
    this.#fx.wave(at, radius, WHITE, VIOLET, 0.3, { height: 0.6, force: 0.9 });
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 20, color: WHITE, fade: VIOLET, force: 1.5, size: [0.1, 0.24], grow: 0.3, life: [0.22, 0.42], radius: 0.4, speed: [7, 12], flat: 0.85, drag: 4 });
  }

  /** O golpe parou a um palmo dele. */
  stop(): void {
    const at = this.#where();
    this.#fx.sigil(at, { radius: 1.25, life: 0.6, height: CHEST, rim: GOLD, core: WHITE, draw: 0.06, fade: 0.7, from: 1.15, spin: 0, pool: 0.3, follow: this.#where });
    this.#fx.flash(at, CHEST, PALE_GOLD, 1.6, 0.16);
    this.#fx.ripple(at, CHEST, 2.6, 0.022, 0.35);
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 14, color: PALE_GOLD, fade: GOLD, force: 1.4, size: [0.08, 0.2], life: [0.35, 0.7], speed: [2, 6], gravity: 8, drag: 2 });
  }

  /** Volta a haver um golpe que não vai acontecer. */
  guard(): void {
    this.#fx.sigil(this.#where(), { radius: 0.9, life: 0.7, rim: GOLD, core: WHITE, draw: 0.5, fade: 0.4, from: 1.6, to: 0.9, spin: 2, pool: 0.2, force: 0.8, follow: this.#where });
  }

  /** O fio acaba aqui. */
  cutShort(at: Vec2, height: number): void {
    const way = fromAngle(Math.random() * Math.PI);
    this.#fx.streak(add(at, scale(way, -2.2)), add(at, scale(way, 2.2)), height * 0.55, { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.5, force: 1 }, 0.28);
    this.#fx.flash(at, height * 0.55, WHITE, 1.8, 0.14);
  }

  /** A dívida muda de mãos. */
  handOver(from: Vec2, to: () => Vec2): void {
    this.#fx.streak(from, to, CHEST, { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.45, force: 0.8 }, 0.3);
  }

  /** O buraco volta a abrir-se onde já esteve. */
  collapseAgain(at: Vec2, radius: number, windup: number): void {
    this.#fx.during(0.12, () => {}, () => this.collapse(at, radius, windup - 0.12));
  }

  /** Um golpe passou por ele sem lhe tocar. */
  evade(): void {
    const at = this.#where();
    this.#fx.sigil(at, { radius: 1.5, life: 0.45, height: CHEST, rim: GOLD, core: VIOLET, draw: 0.2, fade: 0.7, spin: 6, pool: 0.2 });
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 14, color: PALE_GOLD, fade: GOLD, force: 1.5, size: [0.08, 0.13], life: [0.25, 0.5], speed: [4, 8], flat: 0.4, drag: 3.5 });
  }

  /** O instante parte-se: o mundo fica suspenso à volta do sítio onde o golpe ia acertar. */
  perfectDodge(from: Vec2): void {
    const { particles } = this.#fx;
    const point = at3(from, CHEST);
    this.#fx.flash(from, CHEST, WHITE, 3, 0.2);
    this.#fx.light(from, 2.4, GOLD, 9, 11, 0.55);
    this.#fx.ripple(from, 0.6, 9, 0.03, 0.75);
    this.#fx.wave(from, 7.5, WHITE, BLUE, 0.7, { force: 0.55 });
    this.#fx.sigil(from, { radius: 3.3, life: 1.15, rim: GOLD, core: BLUE, draw: 0.22, fade: 0.5, from: 0.55, spin: -5, pool: 0.5 });
    this.#fx.sigil(from, { radius: 1.6, life: 0.8, height: 1.5, rim: WHITE, core: GOLD, draw: 0.3, fade: 0.7, from: 0.3, to: 1.5, spin: 8, pool: 0, force: 0.6 });
    // Vidro que salta depressa e fica pendurado no ar.
    particles.emit({ at: point, shape: 'shard', count: 34, color: WHITE, fade: BLUE, force: 1.5, size: [0.09, 0.26], grow: 0.5, life: [0.7, 1.25], speed: [9, 24], drag: 7, flat: 0.65, swirl: -0.5 });
    particles.emit({ at: point, shape: 'spark', count: 22, color: PALE_GOLD, fade: GOLD, force: 1.7, size: [0.1, 0.18], life: [0.3, 0.6], speed: [9, 19], drag: 5, flat: 0.45 });
    particles.emit({ at: point, shape: 'glow', count: 16, color: GOLD, fade: VIOLET, force: 1.3, size: [0.07, 0.16], grow: 0.3, life: [0.9, 1.6], radius: 2.6, speed: [0.1, 0.5], gravity: -0.4 });
    this.#fx.ghost(this.#body(), GOLD, { life: 0.8, opacity: 1 });
  }

  /**
   * Rewind, primeiro tempo: Lucius estala como vidro e o que resta corre para trás pelo caminho.
   * `poses` são o caminho desfeito, do mais recente para o mais antigo.
   */
  rewindAway(from: Vec2, to: Vec2, poses: PoseSnapshot[], travel: number, radius: number): void {
    const { particles } = this.#fx;
    const body = this.#body();
    this.#wake = { ...from };
    poses.forEach((pose, i) => {
      // O mesmo compasso da viagem, que começa devagar e acaba a correr.
      const delay = travel * (i / Math.max(1, poses.length - 1)) ** (2 / 3);
      this.#fx.ghost(body, i ? (i % 2 ? VIOLET : BLUE) : PALE_GOLD, { pose, delay, life: i ? 0.4 : 0.32, opacity: i ? 0.85 : 1 });
    });
    this.#fx.flash(from, CHEST, PALE_GOLD, 2.4, 0.16);
    this.#fx.light(from, 1.8, GOLD, 8, 7, 0.35);
    this.#fx.wave(from, 3, GOLD, VIOLET, travel * 1.2, { inward: true });
    this.#fx.sigil(from, { radius: 1.7, life: travel + 0.3, rim: GOLD, core: VIOLET, draw: 0.1, fade: 0.8, to: 0.3, from: 1, spin: -14, pool: 0.6 });
    particles.emit({ at: at3(from, 1), shape: 'shard', count: 30, color: PALE_GOLD, fade: VIOLET, force: 1.6, size: [0.09, 0.22], grow: 0.4, life: [0.5, 1], radius: 0.35, speed: [2, 9], drag: 6, flat: 0.8, swirl: -2 });
    particles.emit({ at: at3(from, 1), shape: 'spark', count: 16, color: WHITE, fade: GOLD, force: 1.8, size: [0.1, 0.18], life: [0.18, 0.36], speed: [6, 14], drag: 5 });
    // No destino, tudo se junta: o aviso de que vai rebentar.
    this.#fx.sigil(to, { radius, life: travel + 0.1, rim: GOLD, core: BLUE, draw: 0.75, fade: 0.05, from: 1.12, to: 0.94, spin: -11, pool: 0.65 });
    this.#fx.wave(to, radius * 1.1, GOLD, BLUE, travel, { inward: true });
    particles.emit({ at: at3(to, 0.9), shape: 'spark', count: 46, color: GOLD, fade: WHITE, force: 1.7, size: [0.1, 0.18], life: [travel * 0.6, travel], gather: [1.5, radius * 1.3], flat: 0.55, swirl: -2.8 });
  }

  #wake: Vec2 = { x: 0, z: 0 };

  /** Durante a viagem, é só uma ponta de luz a abrir caminho para trás. */
  rewinding(): void {
    const at = this.#where();
    const { particles } = this.#fx;
    if (distance(at, this.#wake) > 0.25) {
      this.#fx.streak(this.#wake, at, 1, { core: WHITE, edge: BLUE, thread: GOLD, width: 1, force: 0.75 }, 0.42);
      particles.emit({ at: at3(at, 0.9), shape: 'shard', count: 3, color: GOLD, fade: BLUE, force: 1.5, size: [0.07, 0.15], grow: 0.4, life: [0.35, 0.8], radius: 0.35, speed: [0.5, 2.5], drag: 2, swirl: -2 });
      this.#wake = { ...at };
    }
    particles.emit({ at: at3(at, 1), shape: 'glow', count: 1, color: PALE_GOLD, fade: BLUE, force: 1.6, size: [0.9, 1.1], grow: 0.4, life: [0.09, 0.14] });
  }

  /** Segundo tempo: os segundos desfeitos rebentam todos à volta de onde ele estava. */
  rewindBurst(at: Vec2, radius: number): void {
    const { particles } = this.#fx;
    const body = this.#body();
    this.#fx.flash(at, 1.2, BLUE, 2.3, 0.16);
    this.#fx.light(at, 2.6, GOLD, 5.5, radius * 3.2, 0.7);
    this.#fx.ripple(at, 0.7, radius * 2.4, 0.04, 0.65);
    this.#fx.wave(at, radius * 1.5, WHITE, GOLD, 0.55, { force: 0.7 });
    this.#fx.wave(at, radius, PALE_GOLD, BLUE, 0.4, { height: 0.35, force: 0.35 });
    // Dois mostradores a correr ao contrário um do outro: o de fora volta atrás, o de dentro recomeça.
    this.#fx.sigil(at, { radius: radius * 1.12, life: 1.6, rim: GOLD, core: BLUE, draw: 0.06, fade: 0.75, from: 0.45, spin: -5.5, pool: 0.35 });
    this.#fx.sigil(at, { radius: 1.5, life: 0.95, height: CHEST, rim: WHITE, core: GOLD, draw: 0.1, fade: 0.8, from: 0.3, to: 1.7, spin: 9, pool: 0, force: 0.7 });
    // Ponteiros de luz cravados em roda, um por hora.
    for (let hour = 0; hour < 12; hour++) {
      const dir = { x: Math.cos((hour / 12) * Math.PI * 2), z: Math.sin((hour / 12) * Math.PI * 2) };
      this.#fx.streak(add(at, scale(dir, 0.5)), add(at, scale(dir, radius * (hour % 3 ? 0.95 : 1.3))), 0.45, { core: WHITE, edge: hour % 3 ? BLUE : GOLD, thread: GOLD, width: hour % 3 ? 0.3 : 0.5, force: 0.8 }, 0.32);
    }
    particles.emit({ at: at3(at, 0.9), shape: 'spark', count: 54, color: WHITE, fade: GOLD, force: 1.9, size: [0.12, 0.26], life: [0.26, 0.58], speed: [9, 23], flat: 0.45, drag: 4.2 });
    particles.emit({ at: at3(at, 0.9), shape: 'shard', count: 44, color: PALE_GOLD, fade: BLUE, force: 1.6, size: [0.09, 0.25], grow: 0.4, life: [0.7, 1.4], speed: [4, 13], flat: 0.75, drag: 2.6, gravity: 6 });
    particles.emit({ at: at3(at, 0.3), shape: 'smoke', count: 10, color: BLUE, fade: VIOLET, force: 0.38, size: [0.9, 1.6], grow: 2, life: [0.45, 0.85], speed: [3, 6], flat: 0.12, drag: 3 });
    particles.emit({ at: at3(at, 0.2), shape: 'glow', count: 26, color: GOLD, fade: BLUE, force: 1.4, size: [0.07, 0.18], grow: 0.2, life: [0.8, 1.6], radius: radius * 0.6, speed: [0.2, 0.7], gravity: -3, swirl: -3.2, delay: [0.1, 0.5] });
    this.#fx.ghost(body, GOLD, { life: 0.6, opacity: 1 });
  }

  /** Um inimigo desfaz-se: o que dele resta sobe e entra no mostrador. */
  kill(at: Vec2): void {
    const { particles } = this.#fx;
    this.#fx.sigil(at, { radius: 1.9, life: 1.1, rim: VIOLET, core: BLUE, draw: 0.25, fade: 0.5, spin: 2.5, pool: 0.9 });
    this.#fx.wave(at, 2.7, WHITE, VIOLET, 0.42);
    this.#fx.light(at, 1.8, VIOLET, 9, 7, 0.45);
    particles.emit({ at: at3(at, 1), shape: 'shard', count: 20, color: VIOLET, fade: BLUE, force: 1.5, size: [0.08, 0.2], grow: 0.3, life: [0.7, 1.5], radius: 0.6, speed: [0.4, 1.8], gravity: -4.2, swirl: 3 });
    particles.emit({ at: at3(at, 1), shape: 'smoke', count: 5, color: VIOLET, force: 0.6, size: [0.7, 1.2], grow: 1.6, life: [0.6, 1], radius: 0.5, speed: [0.3, 0.9], gravity: -1.4 });
    particles.emit({ at: at3(at, 1.1), shape: 'spark', count: 12, color: WHITE, fade: VIOLET, force: 1.5, size: [0.09, 0.15], life: [0.22, 0.45], speed: [5, 11], drag: 4 });
  }

  /** Um golpe que apanhou o sítio certo: uma estrela seca, e as faíscas saem do outro lado. */
  critical(at: Vec2, height: number, dir: Vec2): void {
    const { particles } = this.#fx;
    const point = at3(at, height * 0.6);
    this.#fx.flash(at, height * 0.6, PALE_GOLD, 1.5, 0.13);
    this.#fx.ripple(at, height * 0.5, 2.2, 0.014, 0.3);
    particles.emit({ at: point, shape: 'spark', count: 16, color: PALE_GOLD, fade: GOLD, force: 1.7, size: [0.1, 0.2], life: [0.2, 0.42], speed: [7, 16], dir: flatDir(dir, 0.25), spread: 0.55, drag: 4.5 });
  }

  /** Saque: uma luz da cor da peça levanta-se de onde estava e vem ter com ele. Materiais são só poeira. */
  loot(at: Vec2, rarity: number): void {
    const { particles } = this.#fx;
    const color = RARITY_LIGHT[Math.max(0, rarity)]!;
    const precious = rarity >= 2;
    for (let i = 0; i < (rarity < 0 ? 1 : 1 + rarity); i++) {
      this.#fx.during(0.12 + i * 0.09, () => {}, () => this.#fx.streak(add(at, scale(fromAngle(Math.random() * 7), 0.4)), this.#where, CHEST * (0.8 + Math.random() * 0.4), { core: WHITE, edge: color, thread: color, width: rarity < 0 ? 0.16 : 0.3, force: 0.9 }, 0.42));
    }
    if (rarity < 0) return;
    this.#fx.light(at, 1.4, color, precious ? 9 : 4, precious ? 8 : 5, 0.7);
    particles.emit({ at: at3(at, 0.4), shape: 'star', count: precious ? 12 : 5, color: WHITE, fade: color, force: 1.5, size: [0.12, 0.26], life: [0.4, 0.8], speed: [1, 3.5], drag: 2.5, gravity: -2 });
    if (!precious) return;
    this.#fx.pillar(at, 0.4 + rarity * 0.08, 4 + rarity * 2, WHITE, color, 1.1, 0.8);
    this.#fx.wave(at, 2.6 + rarity * 0.4, WHITE, color, 0.6);
  }

  /** Cada golpe num ladrão sacode-lhe mais uns minutos do saco. */
  spill(at: Vec2): void {
    this.#fx.particles.emit({ at: at3(at, 1.1), shape: 'star', count: 9, color: WHITE, fade: PALE_GOLD, force: 1.6, size: [0.1, 0.22], life: [0.5, 0.95], speed: [2, 5], gravity: 11 });
  }

  /** Quem escapa fecha a porta atrás de si. */
  slipAway(at: Vec2): void {
    const { particles } = this.#fx;
    this.#fx.wave(at, 2.4, PALE_GOLD, BLUE, 0.4, { inward: true });
    this.#fx.pillar(at, 0.4, 4, WHITE, PALE_GOLD, 0.45, 0.7);
    particles.emit({ at: at3(at, 0.9), shape: 'star', count: 16, color: WHITE, fade: PALE_GOLD, force: 1.4, size: [0.1, 0.22], life: [0.4, 0.8], gather: [0.6, 2], swirl: 4 });
  }

  /** A fenda fecha-se: quanto mais se aguentou, maior o estoiro. */
  shut(at: Vec2, worth: number): void {
    const force = 1 + Math.max(0, worth);
    this.#fx.wave(at, 4 + force * 2.4, WHITE, BLUE, 0.7);
    this.#fx.ripple(at, 1, 5 + force * 3, 0.03, 0.6);
    this.#fx.pillar(at, 0.8, 6 + force * 2, WHITE, BLUE, 0.8, 0.9);
    this.#fx.light(at, 1.6, BLUE, 8, 12, 0.7);
    this.#fx.particles.emit({ at: at3(at, 1.4), shape: 'shard', count: 20 + 12 * force, color: WHITE, fade: BLUE, force: 1.4, size: [0.08, 0.22], life: [0.5, 1.1], speed: [3, 9], gravity: 7 });
  }

  /** Um nível a mais: o tempo sobe-lhe pelos pés. */
  grow(): void {
    const at = this.#where();
    this.#fx.sigil(at, { radius: 2.3, life: 1.6, rim: PALE_GOLD, core: BLUE, draw: 0.2, fade: 0.55, from: 0.3, spin: 4, pool: 0.7, follow: this.#where });
    this.#fx.pillar(at, 0.9, 9, WHITE, BLUE, 1.2, 0.75);
    this.#fx.wave(at, 4.6, WHITE, PALE_GOLD, 0.8, { force: 0.8 });
    this.#fx.light(at, 2, PALE_GOLD, 9, 11, 1.1);
    this.#fx.particles.emit({ at: at3(at, 0.2), shape: 'shard', count: 34, color: PALE_GOLD, fade: BLUE, force: 1.5, size: [0.07, 0.18], grow: 0.3, life: [0.9, 1.8], radius: 1, speed: [0.4, 1.6], gravity: -5, swirl: 3.4 });
  }

  /** Uma memória volta: o estilhaço desfaz-se e entra-lhe no peito. */
  memory(at: Vec2): void {
    const { particles } = this.#fx;
    const me = this.#where();
    this.#fx.pillar(at, 0.9, 11, WHITE, BLUE, 1.5, 1.1);
    this.#fx.wave(at, 6.5, WHITE, BLUE, 0.9);
    this.#fx.ripple(at, 1.4, 7, 0.022, 0.8);
    this.#fx.light(at, 2.2, BLUE, 10, 13, 1.4);
    this.#fx.sigil(at, { radius: 3.4, life: 3, rim: GOLD, core: BLUE, draw: 0.25, fade: 0.5, spin: 1.6, pool: 0.7 });
    this.#fx.streak(at, () => this.#where(), 1.4, { core: WHITE, edge: BLUE, thread: GOLD, width: 0.7 }, 0.55);
    particles.emit({ at: at3(me, CHEST), shape: 'spark', count: 70, color: WHITE, fade: BLUE, force: 1.7, size: [0.09, 0.18], life: [0.4, 0.8], gather: [1.4, 5], flat: 0.7, swirl: 2.6, delay: [0, 0.9] });
    particles.emit({ at: at3(me, CHEST), shape: 'shard', count: 36, color: GOLD, fade: VIOLET, force: 1.4, size: [0.08, 0.17], life: [0.5, 0.9], gather: [1.2, 4], flat: 0.8, swirl: -2, delay: [0.1, 1] });
  }

  /** Mais um golpe da ferramenta: salta o que lá havia. `woolly`: não parte nada, só voa. */
  chip(at: Vec2, color: number, source: Source): void {
    const { particles } = this.#fx;
    const soft = source === 'bloom' || source === 'woolback';
    const height = source === 'tree' ? 0.95 : 0.6;
    if (soft) {
      particles.emit({ at: at3(at, height), shape: 'glow', count: 9, color: WHITE, fade: color, force: 0.75, size: [0.16, 0.34], grow: 0.6, life: [0.5, 1.1], radius: 0.4, speed: [0.8, 2.6], drag: 3, gravity: -0.5, swirl: 1.2 });
      return;
    }
    particles.emit({ at: at3(at, height), shape: 'shard', count: 12, color, fade: WHITE, force: 1.25, size: [0.07, 0.17], life: [0.35, 0.75], radius: 0.25, speed: [2.5, 6.5], drag: 1.6, gravity: 9 });
    particles.emit({ at: at3(at, height), shape: 'spark', count: 9, color: WHITE, fade: PALE_GOLD, force: 1.6, size: [0.06, 0.12], life: [0.14, 0.32], radius: 0.12, speed: [4, 9], drag: 4 });
    particles.emit({ at: at3(at, 0.35), shape: 'smoke', count: 2, color: 0xd9cfe0, fade: 0x9a90b0, force: 0.25, size: [0.35, 0.7], grow: 1.8, life: [0.4, 0.8], radius: 0.3, speed: [0.3, 1], drag: 2 });
    this.#fx.light(at, height, color, 2.4, 4, 0.18);
  }

  /** Uma árvore de vidro a bater no chão. */
  timber(at: Vec2, from: Vec2): void {
    const { particles } = this.#fx;
    const way = normalize(sub(at, from), vec(0, 1));
    this.#fx.during(0.6, () => {}, () => {
      for (const far of [1.2, 2.1, 2.9]) {
        const x = at.x + way.x * far;
        const z = at.z + way.z * far;
        particles.emit({ at: { x, y: 0.4, z }, shape: 'shard', count: 16, color: 0x9ad8ff, fade: WHITE, force: 1.3, size: [0.09, 0.24], life: [0.5, 1.2], radius: 0.6, speed: [1.5, 5.5], drag: 1.8, gravity: 7 });
        particles.emit({ at: { x, y: 0.2, z }, shape: 'smoke', count: 3, color: 0xe2dcec, fade: 0xa9a2bd, force: 0.3, size: [0.6, 1.2], grow: 2, life: [0.6, 1.1], radius: 0.6, speed: [0.5, 1.6], drag: 2 });
      }
      this.#fx.ripple(add(at, scale(way, 2)), 0.8, 4, 0.016, 0.5);
    });
  }

  /** O que se recolheu desfaz-se e vem ter com ele. */
  reap(at: Vec2, color: number): void {
    const { particles } = this.#fx;
    this.#fx.burst({ at, height: 0.5, color, count: 12, speed: 4.5, life: 0.5 });
    this.#fx.ripple(at, 0.4, 2.2, 0.012, 0.4);
    particles.emit({ at: at3(this.#where(), CHEST), shape: 'star', count: 9, color: WHITE, fade: color, force: 1.5, size: [0.16, 0.3], life: [0.35, 0.6], gather: [1, 1.9], flat: 0.5, swirl: 1.6, delay: [0, 0.3] });
  }

  /** Um sino de rua que volta a tocar: a onda leva tudo à volta. */
  toll(at: Vec2): void {
    const { particles } = this.#fx;
    for (let i = 0; i < 3; i++) this.#fx.during(0.01 + i * 0.34, () => {}, () => this.#fx.wave(at, 9 + i * 5, PALETTE.goldBright, i % 2 ? BLUE : GOLD, 1, { force: 0.8 }));
    this.#fx.sigil(at, { radius: 5, life: 2.2, rim: GOLD, core: BLUE, draw: 0.2, fade: 0.6, spin: 2, pool: 0.6 });
    this.#fx.ripple(at, 2, 12, 0.03, 0.9);
    this.#fx.light(at, 2.6, GOLD, 9, 16, 1.4);
    particles.emit({ at: at3(at, 2), shape: 'spark', count: 50, color: WHITE, fade: GOLD, force: 1.5, size: [0.1, 0.22], life: [0.6, 1.4], radius: 0.8, speed: [2, 9], drag: 2.2, gravity: -1.2 });
  }

  /** Uma arca a abrir: a luz sai para cima e o que lá estava vem para ele. */
  coffer(at: Vec2, worth: number): void {
    const { particles } = this.#fx;
    const color = worth === 2 ? VIOLET : GOLD;
    this.#fx.pillar(at, 0.55 + worth * 0.12, 5 + worth * 2, WHITE, color, 1.1, 0.8);
    this.#fx.light(at, 1.2, color, 8, 9, 0.9);
    this.#fx.sigil(at, { radius: 1.8 + worth * 0.4, life: 1.4, rim: GOLD, core: color, draw: 0.3, fade: 0.5, spin: 1.4 });
    particles.emit({ at: at3(at, 0.9), shape: 'spark', count: 26 + worth * 14, color: WHITE, fade: color, force: 1.7, size: [0.08, 0.17], life: [0.5, 1], speed: [3, 7], dir: { x: 0, y: 1, z: 0 }, spread: 0.45, gravity: 7 });
    particles.emit({ at: at3(this.#where(), CHEST), shape: 'star', count: 14, color: GOLD, fade: color, force: 1.5, size: [0.14, 0.28], life: [0.4, 0.7], gather: [1, 2.6], flat: 0.6, swirl: 1.8, delay: [0.35, 0.9] });
  }

  /** Doze ponteiros a sair-lhe do peito. */
  hands(at: Vec2, orbit: boolean): void {
    this.#fx.flash(at, CHEST, PALE_GOLD, 1.7, 0.16);
    this.#fx.wave(at, orbit ? 2.6 : 3.6, WHITE, GOLD, 0.35, { force: 0.8 });
    this.#fx.sigil(at, { radius: 1.7, life: 0.7, rim: GOLD, core: BLUE, draw: 0.08, fade: 0.7, from: 0.3, to: 1.25, spin: 9, pool: 0.4 });
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 26, color: WHITE, fade: GOLD, force: 1.7, size: [0.08, 0.18], life: [0.2, 0.4], speed: [8, 15], flat: 0.9, drag: 4 });
  }

  /** O ponteiro cortou-o, a passar. */
  handTrail(at: Vec2, dir: Vec2): void {
    if (Math.random() < 0.5) this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 1, color: PALE_GOLD, fade: BLUE, force: 1.2, size: [0.05, 0.1], life: [0.2, 0.4], radius: 0.12, speed: [0.4, 1.6], dir: flatDir(scale(dir, -1)), spread: 0.6, drag: 2 });
  }

  /** Long Second, primeiro tempo: junta-se tudo na ponta da mão. */
  aim(from: Vec2, windup: number): void {
    this.#fx.sigil(from, { radius: 1.15, life: windup + 0.2, height: CHEST, rim: GOLD, core: WHITE, draw: 0.5, fade: 0.3, from: 1.3, to: 0.6, spin: 12, pool: 0.2, follow: this.#where });
    this.#fx.particles.emit({ at: at3(from, CHEST), shape: 'spark', count: 26, color: PALE_GOLD, fade: WHITE, force: 1.5, size: [0.07, 0.15], life: [windup * 0.5, windup], gather: [0.8, 2.6], flat: 0.5, swirl: 1.8 });
  }

  /** Segundo tempo: a linha inteira, de uma ponta à outra, no mesmo instante. */
  lance(from: Vec2, dir: Vec2, reach: number, width: number, again: boolean): void {
    const { particles } = this.#fx;
    const end = add(from, scale(dir, reach));
    const force = again ? 0.7 : 1;
    // Um rasto tem ponta e cauda: com dois, um de cada lado, a linha fica igual de ponta a ponta.
    for (const [a, b] of [[from, end], [end, from]] as const) this.#fx.streak(a, b, CHEST, { core: WHITE, edge: PALE_GOLD, thread: BLUE, width: width * 1.05, force: 0.85 * force }, 0.42);
    this.#fx.streak(add(from, scale(dir, 0.6)), end, 0.3, { core: WHITE, edge: BLUE, thread: GOLD, width: width * 0.8, force: 0.6 * force }, 0.6);
    this.#fx.flash(from, CHEST, PALE_GOLD, 1.9 * force, 0.14);
    this.#fx.flash(end, CHEST, WHITE, 1.4 * force, 0.18);
    this.#fx.light(add(from, scale(dir, reach / 2)), 1.6, GOLD, 7 * force, reach, 0.35);
    for (let d = 1; d < reach; d += 1.1) {
      const at = add(from, scale(dir, d));
      particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 4, color: WHITE, fade: GOLD, force: 1.7, size: [0.08, 0.18], life: [0.16, 0.4], radius: width * 0.5, speed: [2, 8], dir: flatDir(dir, 0.15), spread: 0.8, drag: 4 });
      particles.emit({ at: at3(at, 0.5), shape: 'shard', count: 2, color: PALE_GOLD, fade: BLUE, force: 1.3, size: [0.07, 0.16], grow: 0.4, life: [0.5, 1], radius: width, speed: [0.3, 1.5], gravity: -1.6 });
    }
  }

  /** Quicken: o relógio dele passa a bater mais depressa do que o dos outros. */
  quicken(at: Vec2, toll: boolean): void {
    this.#fx.flash(at, CHEST, BLUE, 1.9, 0.16);
    this.#fx.wave(at, 3.4, WHITE, BLUE, 0.4, { force: 0.8 });
    this.#fx.sigil(at, { radius: 1.5, life: 0.9, height: 0.16, rim: WHITE, core: BLUE, draw: 0.08, fade: 0.6, from: 1.4, to: 0.8, spin: 26, pool: 0.5, follow: this.#where });
    this.#fx.pillar(at, 0.6, 5, WHITE, BLUE, 0.5, 0.8);
    this.#fx.particles.emit({ at: at3(at, 0.6), shape: 'spark', count: 22, color: WHITE, fade: BLUE, force: 1.7, size: [0.08, 0.17], life: [0.25, 0.5], radius: 0.4, speed: [2, 6], gravity: -7, swirl: 5 });
    // O que se paga em sangue sai em vidro escuro, e não em vermelho: o vermelho é dos outros.
    if (toll) this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 26, color: VIOLET, fade: BLUE, force: 1.3, size: [0.09, 0.22], grow: 0.3, life: [0.5, 1], speed: [3, 9], drag: 3, gravity: 6 });
  }

  /** Enquanto dura, a imagem dele chega sempre um pouco atrasada. */
  quick(moving: boolean): void {
    this.#fx.ghost(this.#body(), moving ? BLUE : PALE_GOLD, { life: 0.26, opacity: moving ? 0.5 : 0.22 });
    this.#fx.particles.emit({ at: at3(this.#where(), 0.2), shape: 'spark', count: 1, color: WHITE, fade: BLUE, force: 1.4, size: [0.06, 0.12], life: [0.25, 0.45], radius: 0.5, speed: [0.5, 1.5], gravity: -6, swirl: 5 });
  }

  /** Quiet Room: uma porta que se fecha devagar, e lá fora fica o resto. */
  room(at: Vec2, radius: number): void {
    this.#fx.wave(at, radius * 1.25, PALE_GOLD, BLUE, 0.7, { force: 0.8 });
    this.#fx.ripple(at, 0.6, radius * 1.4, 0.014, 0.6);
    this.#fx.light(at, 2.4, GOLD, 5, radius * 2.6, 1);
    this.#fx.particles.emit({ at: at3(at, 0.3), shape: 'glow', count: 26, color: PALE_GOLD, fade: BLUE, force: 1.2, size: [0.05, 0.13], grow: 0.4, life: [0.9, 1.7], radius: radius * 0.9, speed: [0.05, 0.3], gravity: -0.9 });
  }

  /** Uma flecha chegou à parede do quarto e deu meia volta. */
  turnArrow(at: Vec2, dir: Vec2): void {
    this.#fx.flash(at, CHEST, WHITE, 1.4, 0.14);
    this.#fx.sigil(at, { radius: 0.8, life: 0.35, height: CHEST, facing: dir, rim: WHITE, core: BLUE, draw: 0.1, fade: 0.7, from: 0.4, spin: 8, pool: 0.4 });
  }

  /** Not Yet: fica à espera. */
  ready(at: Vec2, pull: number): void {
    this.#fx.flash(at, CHEST, PALE_GOLD, 1.2, 0.14);
    this.#fx.wave(at, 2.2, PALE_GOLD, BLUE, 0.35, { inward: true, force: 0.8 });
    if (pull <= 0) return;
    for (let i = 0; i < 2; i++) this.#fx.during(0.02 + i * 0.12, () => {}, () => this.#fx.wave(at, pull, VIOLET, GOLD, 0.34, { inward: true, force: 0.9 }));
    this.#fx.particles.emit({ at: at3(at, 0.9), shape: 'spark', count: 44, color: GOLD, fade: WHITE, force: 1.6, size: [0.08, 0.17], life: [0.22, 0.4], gather: [1.4, pull], flat: 0.7, swirl: 1.4 });
  }

  /** O golpe não aconteceu. A resposta, sim. */
  parry(at: Vec2, radius: number): void {
    this.#fx.flash(at, CHEST, WHITE, 3, 0.18);
    this.#fx.ripple(at, CHEST, radius * 1.9, 0.035, 0.5);
    this.#fx.wave(at, radius * 1.3, WHITE, GOLD, 0.42);
    this.#fx.light(at, 2, GOLD, 9, radius * 2.6, 0.45);
    this.#fx.sigil(at, { radius: radius * 0.95, life: 0.8, rim: GOLD, core: BLUE, draw: 0.05, fade: 0.75, from: 0.3, spin: -6, pool: 0.5 });
    for (let hour = 0; hour < 12; hour += 2) {
      const dir = fromAngle((hour / 12) * Math.PI * 2);
      this.#fx.streak(add(at, scale(dir, 0.5)), add(at, scale(dir, radius)), CHEST * 0.8, { core: WHITE, edge: GOLD, thread: BLUE, width: 0.42, force: 0.85 }, 0.28);
    }
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 34, color: PALE_GOLD, fade: BLUE, force: 1.6, size: [0.09, 0.24], grow: 0.4, life: [0.4, 0.9], speed: [6, 16], flat: 0.7, drag: 3.4, gravity: 6 });
  }

  /** Unhurt: o que lhe fizeram desfaz-se. `radius`: até onde o sentiram os outros. */
  mend(at: Vec2, radius: number): void {
    const { particles } = this.#fx;
    this.#fx.flash(at, CHEST, MINT, 1.8, 0.2);
    this.#fx.light(at, 1.8, MINT, 6, 7, 0.7);
    this.#fx.sigil(at, { radius: 1.6, life: 1.1, rim: PALE_GOLD, core: MINT, draw: 0.12, fade: 0.6, from: 1.3, to: 0.8, spin: -8, pool: 0.6, follow: this.#where });
    this.#fx.ghost(this.#body(), MINT, { life: 0.7, opacity: 0.9 });
    particles.emit({ at: at3(at, CHEST), shape: 'shard', count: 34, color: MINT, fade: WHITE, force: 1.4, size: [0.08, 0.2], life: [0.35, 0.7], gather: [1, 3], flat: 0.6, swirl: -2.4 });
    if (radius <= 0) return;
    this.#fx.wave(at, radius * 1.2, WHITE, VIOLET, 0.45);
    this.#fx.ripple(at, 0.7, radius * 1.8, 0.03, 0.5);
    particles.emit({ at: at3(at, 0.9), shape: 'spark', count: 44, color: WHITE, fade: VIOLET, force: 1.8, size: [0.1, 0.22], life: [0.25, 0.5], speed: [8, 19], flat: 0.7, drag: 4 });
  }

  /** Ponto a ponto. */
  stitching(): void {
    this.#fx.particles.emit({ at: at3(this.#where(), CHEST), shape: 'shard', count: 2, color: MINT, fade: PALE_GOLD, force: 1.3, size: [0.06, 0.13], life: [0.35, 0.6], gather: [0.5, 1.3], flat: 0.4, swirl: -2.6 });
  }

  /** O outro foi-se, e levou quem lhe estava a bater. */
  doubleBurst(at: Vec2, radius: number): void {
    this.#fx.flash(at, CHEST, BLUE, 2.8, 0.2);
    this.#fx.ripple(at, 0.8, radius * 2, 0.035, 0.55);
    this.#fx.wave(at, radius * 1.35, WHITE, BLUE, 0.5);
    this.#fx.light(at, 2, BLUE, 9, radius * 2.8, 0.5);
    this.#fx.particles.emit({ at: at3(at, 1), shape: 'shard', count: 46, color: WHITE, fade: BLUE, force: 1.6, size: [0.1, 0.3], grow: 0.4, life: [0.5, 1.1], radius: 0.4, speed: [5, 16], flat: 0.7, drag: 3, gravity: 7 });
  }

  /** Aqui está quem eles procuram. */
  bait(at: Vec2, within: number): void {
    for (let i = 0; i < 2; i++) this.#fx.during(0.02 + i * 0.3, () => {}, () => this.#fx.wave(at, within, WHITE, BLUE, 0.7, { inward: true, force: 0.6 }));
  }

  /** Tangle: um fio passa por todos e aperta. */
  tangle(from: Vec2, at: Vec2, radius: number): void {
    this.#fx.streak(from, at, CHEST, { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.5, force: 0.8 }, 0.22);
    this.#fx.wave(at, radius, WHITE, VIOLET, 0.45, { inward: true });
    this.#fx.sigil(at, { radius, life: 0.8, rim: VIOLET, core: GOLD, draw: 0.25, fade: 0.6, from: 1.05, to: 0.7, spin: 7, pool: 0.4 });
    this.#fx.light(at, 2, VIOLET, 6, radius * 2, 0.6);
    this.#fx.particles.emit({ at: at3(at, CHEST), shape: 'spark', count: 30, color: PALE_GOLD, fade: VIOLET, force: 1.5, size: [0.07, 0.15], life: [0.3, 0.5], gather: [1.2, radius], flat: 0.8, swirl: 2.4 });
  }

  /** Autumn: passam ali os anos todos de uma vez. */
  autumn(from: Vec2, at: Vec2, radius: number): void {
    this.#fx.streak(from, at, CHEST, { core: WHITE, edge: MINT, thread: AGED, width: 0.5, force: 0.8 }, 0.24);
    this.#fx.wave(at, radius * 1.2, AGED, MINT, 0.6);
    this.#fx.light(at, 2.2, MINT, 5, radius * 2.4, 1);
    this.#fx.particles.emit({ at: at3(at, 2.2), shape: 'shard', count: 40, color: AGED, fade: MINT, force: 1.1, size: [0.12, 0.26], grow: 0.7, life: [0.8, 1.5], radius: radius * 0.8, speed: [0.5, 2.2], gravity: 2.6, swirl: 2.6 });
  }

  /** Stasis: o ar fecha-se em vidro, os ponteiros param, e fica poeira presa a meio da queda. */
  stasis(at: Vec2, radius: number, life: number): void {
    const { particles } = this.#fx;
    this.#fx.dome(at, radius, life);
    this.#fx.sigil(at, { radius, life: life + 0.35, rim: GOLD, core: BLUE, draw: 0.1, fade: 0.14, from: 0.92, spin: 0, pool: 0.6, force: 0.75, follow: () => at });
    this.#fx.wave(at, radius * 1.35, WHITE, BLUE, 0.5);
    this.#fx.ripple(at, 0.6, radius * 1.5, 0.018, 0.5);
    this.#fx.light(at, 2.6, BLUE, 8, radius * 3, 0.9);
    this.#fx.streak(this.#where(), at, CHEST, { core: WHITE, edge: BLUE, thread: GOLD, width: 0.6, force: 0.8 }, 0.3);
    particles.emit({ at: at3(at, 0.9), shape: 'glow', count: 46, color: WHITE, fade: BLUE, force: 1.1, size: [0.05, 0.13], life: [life * 0.7, life], radius: radius * 0.82, speed: [0, 0.05], delay: [0, 0.25] });
    particles.emit({ at: at3(at, 1.1), shape: 'shard', count: 18, color: BLUE, fade: GOLD, force: 1.2, size: [0.09, 0.2], grow: 0.8, life: [life * 0.8, life], radius: radius * 0.75, speed: [0, 0.04], delay: [0.05, 0.25] });
    // Fim: o vidro estala e o tempo volta de repente.
    particles.emit({ at: at3(at, 0.8), shape: 'shard', count: 34, color: WHITE, fade: BLUE, force: 1.5, size: [0.1, 0.24], grow: 0.3, life: [0.4, 0.8], radius: radius * 0.8, speed: [2, 6], gravity: 9, drag: 1.5, delay: [life, life + 0.08] });
    this.#fx.during(life, () => {}, () => this.#fx.wave(at, radius * 1.3, BLUE, VIOLET, 0.4, { force: 0.7 }));
  }

  /** Um golpe em quem está parado: as lascas ficam no ar até o tempo voltar. */
  hang(at: Vec2, height: number, dir: Vec2): void {
    const side = { x: -dir.z, z: dir.x };
    const point = at3(add(at, scale(side, (Math.random() - 0.5) * 0.9)), height * (0.35 + Math.random() * 0.4));
    this.#fx.particles.emit({ at: point, shape: 'shard', count: 5, color: WHITE, fade: BLUE, force: 1.4, size: [0.08, 0.2], grow: 1, life: [1.2, 1.6], radius: 0.32, speed: [0, 0.03] });
  }

  /** Acabou o prazo: todos os golpes que ele devia caem ao mesmo tempo. `taken`: e levam-no. */
  due(at: Vec2, height: number, hits: number, taken: boolean, heavy: boolean): void {
    const { particles } = this.#fx;
    const middle = height * 0.5;
    const cuts = Math.min(6, 2 + hits);
    const size = heavy ? 1.5 : 1;
    for (let i = 0; i < cuts; i++) {
      const way = fromAngle((i / cuts) * Math.PI + Math.random() * 0.5);
      const reach = 1.9 * size * (0.75 + Math.random() * 0.5);
      this.#fx.during(0.01 + i * 0.024, () => {}, () => this.#fx.streak(add(at, scale(way, -reach)), add(at, scale(way, reach)), middle * (0.7 + Math.random() * 0.6), { core: WHITE, edge: VIOLET, thread: GOLD, width: 0.34 * size, force: 0.8 }, 0.24));
    }
    this.#fx.flash(at, middle, VIOLET, 1.5 * size, 0.16);
    this.#fx.wave(at, 2.6 * size, WHITE, VIOLET, 0.4, { force: 0.8 });
    this.#fx.ripple(at, middle, 3.4 * size, 0.018 * size, 0.45);
    particles.emit({ at: at3(at, middle), shape: 'shard', count: 12 + Math.min(18, hits * 2), color: PALE_GOLD, fade: VIOLET, force: 1.5, size: [0.09, 0.24], grow: 0.4, life: [0.4, 0.9], radius: 0.4, speed: [4, 11], drag: 3, gravity: 7, flat: 0.75 });
    if (!taken) return;
    // Bate a última hora dele: o mostrador abre-se por baixo e a luz leva-o para cima.
    this.#fx.sigil(at, { radius: 1.7 * size, life: 0.95, rim: GOLD, core: VIOLET, draw: 0.12, fade: 0.55, from: 1.25, spin: -9, pool: 0.7 });
    this.#fx.pillar(at, 0.55 * size, 6.5, WHITE, VIOLET, 0.75, 0.85);
    this.#fx.light(at, 2, VIOLET, 8, 9, 0.7);
    particles.emit({ at: at3(at, 0.3), shape: 'glow', count: 26, color: PALE_GOLD, fade: VIOLET, force: 1.5, size: [0.06, 0.16], grow: 0.3, life: [0.7, 1.4], radius: 0.7, speed: [0.3, 1.4], gravity: -5, swirl: 3 });
  }

  /** Time Collapse, primeiro tempo: tudo o que há à volta é puxado para um ponto sem luz. */
  collapse(at: Vec2, radius: number, windup: number): void {
    const { particles } = this.#fx;
    this.#fx.orb(at, 1.9, 2.1, windup);
    this.#fx.sigil(at, { radius, life: windup + 0.12, rim: GOLD, core: VIOLET, draw: 0.35, fade: 0.12, from: 1.06, to: 0.9, spin: -13, pool: 0.75 });
    this.#fx.sigil(at, { radius: radius * 0.5, life: windup, height: 0.7, rim: VIOLET, core: BLUE, draw: 0.3, fade: 0.2, from: 1.2, to: 0.35, spin: 16, pool: 0, force: 0.8 });
    for (let i = 0; i < 3; i++) {
      this.#fx.during(0.02 + i * windup * 0.27, () => {}, () => this.#fx.wave(at, radius * 1.02, VIOLET, BLUE, windup * 0.55, { inward: true, force: 0.75 }));
    }
    particles.emit({ at: at3(at, 1.3), shape: 'spark', count: 70, color: BLUE, fade: WHITE, force: 1.7, size: [0.1, 0.2], life: [0.28, 0.5], gather: [2, radius * 1.15], flat: 0.5, swirl: -1.8, delay: [0, windup * 0.6] });
    particles.emit({ at: at3(at, 1.2), shape: 'shard', count: 38, color: GOLD, fade: VIOLET, force: 1.5, size: [0.09, 0.2], life: [0.35, 0.6], gather: [1.6, radius], flat: 0.7, swirl: -2.6, delay: [0, windup * 0.5] });
    this.#fx.light(at, 2, VIOLET, 10, radius * 2.4, windup * 1.6);
  }

  /** Segundo tempo: o ponto devolve tudo de uma vez. */
  collapseBurst(at: Vec2, radius: number): void {
    const { particles } = this.#fx;
    this.#fx.flash(at, 1.5, BLUE, 3.2, 0.18);
    this.#fx.pillar(at, radius * 0.3, 9, WHITE, VIOLET, 0.7, 1.1);
    this.#fx.wave(at, radius * 1.75, WHITE, VIOLET, 0.62, { force: 0.8 });
    this.#fx.wave(at, radius * 1.1, PALE_GOLD, GOLD, 0.45, { height: 0.3, force: 0.5 });
    this.#fx.ripple(at, 0.8, radius * 2.3, 0.045, 0.7);
    this.#fx.light(at, 2.6, BLUE, 8, radius * 3, 0.6);
    this.#fx.sigil(at, { radius: radius * 1.2, life: 1.5, rim: GOLD, core: BLUE, draw: 0.05, fade: 0.8, from: 0.5, spin: 3.4, pool: 0.45, force: 0.8 });
    particles.emit({ at: at3(at, 1), shape: 'spark', count: 64, color: WHITE, fade: VIOLET, force: 2, size: [0.14, 0.3], life: [0.28, 0.65], speed: [10, 26], flat: 0.45, drag: 4 });
    particles.emit({ at: at3(at, 1), shape: 'shard', count: 54, color: GOLD, fade: BLUE, force: 1.7, size: [0.1, 0.28], grow: 0.4, life: [0.7, 1.5], speed: [4, 15], flat: 0.8, drag: 2.6, gravity: 5 });
    particles.emit({ at: at3(at, 0.4), shape: 'smoke', count: 14, color: VIOLET, fade: BLUE, force: 0.38, size: [1.1, 1.9], grow: 2, life: [0.55, 1.05], speed: [3, 7], flat: 0.15, drag: 3 });
    particles.emit({ at: at3(at, 0.3), shape: 'glow', count: 30, color: GOLD, fade: VIOLET, force: 1.3, size: [0.07, 0.17], grow: 0.3, life: [1, 2], radius: radius * 0.7, speed: [0.2, 0.8], gravity: -1.8, swirl: 1.5, delay: [0.1, 0.6] });
  }
}

/** A mesma pose, noutro sítio. */
function shifted(pose: PoseSnapshot, by: Vec2): PoseSnapshot {
  const moved = pose.slice();
  for (let i = 0; i < moved.length; i += 16) {
    moved[i + 12]! += by.x;
    moved[i + 14]! += by.z;
  }
  return moved;
}
