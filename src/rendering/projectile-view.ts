import {
  AdditiveBlending, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  OctahedronGeometry, PlaneGeometry, SphereGeometry, TorusGeometry,
} from 'three';
import { merge, part } from '../assets/geometry.ts';
import { PALETTE } from '../assets/palette.ts';
import { angleOf, copy, distance, lerpVec, type Vec2, vec } from '../core/math.ts';
import type { Projectile } from '../entities/projectile.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { Comet } from './vfx/comet.ts';

export const BOLT_HEIGHT = 1.05;

/** Cor acima de 1: o brilho transborda no pós-processamento. */
const bright = (color: number, force: number): Color => new Color(color).multiplyScalar(force);
const solid = new MeshBasicMaterial({ vertexColors: true });

/** Rasto: uma mancha de luz esticada para trás. */
const streakGeometry = (width: number, length: number): BufferGeometry =>
  new PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(0, 0, -length * 0.42);

function streak(geometry: BufferGeometry, color: number, force: number): Mesh {
  const mesh = new Mesh(geometry, streakMaterials.get(color) ?? newStreakMaterial(color, force));
  mesh.renderOrder = 4;
  return mesh;
}
const streakMaterials = new Map<number, MeshBasicMaterial>();
function newStreakMaterial(color: number, force: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    map: glowTexture(), color: bright(color, force), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  });
  streakMaterials.set(color, material);
  return material;
}

/** Cristal de tempo com um aro partido a girar à volta. */
const crystal = part(new OctahedronGeometry(0.15).scale(0.75, 0.75, 2.3), PALETTE.timeBright);
const halo = merge([
  part(new TorusGeometry(0.25, 0.018, 5, 24, Math.PI * 1.55), PALETTE.gold),
  part(new CylinderGeometry(0.014, 0.014, 0.16, 4), PALETTE.gold, { at: [0, 0.08, 0] }),
]);

/** Flecha dos inimigos: quente, para nunca se confundir com a magia de Lucius. */
const arrow = merge([
  part(new CylinderGeometry(0.025, 0.025, 0.95, 5), 0xd9d2de, { rotate: [Math.PI / 2, 0, 0], at: [0, 0, -0.2] }),
  part(new ConeGeometry(0.075, 0.26, 4), PALETTE.dangerBright, { rotate: [Math.PI / 2, 0, 0], at: [0, 0, 0.36] }),
  ...[0, 1, 2].map((i) =>
    part(new ConeGeometry(0.07, 0.24, 3), PALETTE.danger, { rotate: [Math.PI / 2, 0, (i / 3) * Math.PI * 2], at: [0, 0, -0.62], scale: [1, 1, 1] }),
  ),
]);
const arrowStreak = streakGeometry(0.5, 3.6);

/** O que não é flecha é uma brasa: um miolo claro dentro de uma casca vermelha. */
const ember = merge([
  part(new SphereGeometry(0.62, 10, 8), 0xfff0c8),
  part(new TorusGeometry(0.86, 0.13, 6, 18), PALETTE.dangerBright, { rotate: [Math.PI / 2, 0, 0] }),
]);
const emberStreak = streakGeometry(2.4, 5);

/** Um ponteiro de relógio: uma lâmina comprida, com a espiga para trás. */
const hand = merge([
  part(new OctahedronGeometry(0.2).scale(0.8, 0.28, 3.4), PALETTE.goldBright, { at: [0, 0, 0.1] }),
  part(new OctahedronGeometry(0.1).scale(0.7, 0.5, 5.2), PALETTE.timeBright, { at: [0, 0.02, 0.05] }),
  part(new TorusGeometry(0.12, 0.034, 5, 14), PALETTE.gold, { rotate: [Math.PI / 2, 0, 0], at: [0, 0, -0.62] }),
]);
const handStreak = streakGeometry(0.62, 2.6);

type Kind = 'bolt' | 'arrow' | 'ember' | 'hand';
const kindOf = ({ hostile, blow, hand: his }: Projectile): Kind => (his ? 'hand' : !hostile ? 'bolt' : blow!.config.id === 'arrow' ? 'arrow' : 'ember');

interface Model {
  root: Group;
  kind: Kind;
  spin: Mesh | null;
  comet: Comet | null;
  /** Quando deixa a próxima faísca pelo caminho. */
  next: number;
  /** De onde saiu: o rasto não pode ser mais comprido do que o caminho feito. */
  from: Vec2;
}

const TRAIL_EVERY = 0.028;
const BOLT_TRAIL = 3.4;

/** Desenha os projéteis vivos, reutilizando os modelos dos que já acabaram. */
export class ProjectileLayer {
  readonly #parent: Group;
  readonly #active = new Map<number, Model>();
  readonly #pool: Model[] = [];
  readonly #onTrail: (at: Vec2, dir: Vec2, hand: boolean) => void;

  constructor(parent: Group, onTrail: (at: Vec2, dir: Vec2, hand: boolean) => void) {
    this.#parent = parent;
    this.#onTrail = onTrail;
  }

  update(projectiles: readonly Projectile[], alpha: number, time: number): void {
    const live = new Set<number>();
    for (const p of projectiles) {
      live.add(p.id);
      let model = this.#active.get(p.id);
      if (!model) {
        const kind = kindOf(p);
        const spare = this.#pool.findIndex((m) => m.kind === kind);
        model = spare >= 0 ? this.#pool.splice(spare, 1)[0]! : CREATE[kind]();
        model.from = copy(vec(), p.prevPos);
        model.next = time;
        if (kind === 'ember') model.root.scale.setScalar(p.config.radius);
        this.#active.set(p.id, model);
        this.#parent.add(model.root);
      }
      const at = lerpVec(p.prevPos, p.pos, alpha);
      model.root.position.set(at.x, BOLT_HEIGHT, at.z);
      model.root.rotation.y = angleOf(p.dir);
      if (model.spin) model.spin.rotation.z = -time * 16;
      if (p.hand && time >= model.next) {
        model.next = time + TRAIL_EVERY * 2;
        this.#onTrail(at, p.dir, true);
      }
      if (!model.comet) continue;
      model.comet.length = Math.max(0.3, Math.min(BOLT_TRAIL, distance(model.from, at) + 0.4));
      model.comet.update(time);
      if (time < model.next) continue;
      model.next = time + TRAIL_EVERY;
      this.#onTrail(at, p.dir, false);
    }
    for (const [id, model] of this.#active) {
      if (live.has(id)) continue;
      model.root.removeFromParent();
      this.#pool.push(model);
      this.#active.delete(id);
    }
  }
}

function createBolt(): Model {
  const root = new Group();
  const spin = new Mesh(halo, solid);
  const comet = new Comet({ core: PALETTE.timeBright, edge: PALETTE.time, thread: PALETTE.gold, length: 1, width: 0.62 });
  root.add(new Mesh(crystal, solid), spin, comet.mesh, glowSprite(PALETTE.time, 1.7, 0.7));
  return { root, kind: 'bolt', spin, comet, next: 0, from: vec() };
}

function createArrow(): Model {
  const root = new Group();
  root.add(new Mesh(arrow, solid), streak(arrowStreak, PALETTE.danger, 1.5), glowSprite(PALETTE.danger, 1.1, 0.7));
  return { root, kind: 'arrow', spin: null, comet: null, next: 0, from: vec() };
}

function createEmber(): Model {
  const root = new Group();
  const spin = new Mesh(ember, solid);
  root.add(spin, streak(emberStreak, PALETTE.danger, 1.5), glowSprite(PALETTE.danger, 4.6, 0.8));
  return { root, kind: 'ember', spin, comet: null, next: 0, from: vec() };
}

function createHand(): Model {
  const root = new Group();
  root.add(new Mesh(hand, solid), streak(handStreak, PALETTE.goldBright, 0.9), glowSprite(PALETTE.gold, 1.2, 0.5));
  return { root, kind: 'hand', spin: null, comet: null, next: 0, from: vec() };
}

const CREATE: Record<Kind, () => Model> = { hand: createHand, bolt: createBolt, arrow: createArrow, ember: createEmber };
