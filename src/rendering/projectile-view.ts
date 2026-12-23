import {
  AdditiveBlending, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  OctahedronGeometry, PlaneGeometry, TorusGeometry,
} from 'three';
import { merge, part } from '../assets/geometry.ts';
import { PALETTE } from '../assets/palette.ts';
import { angleOf, lerpVec } from '../core/math.ts';
import type { Projectile } from '../entities/projectile.ts';
import { glowSprite, glowTexture } from './glow.ts';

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
const boltStreak = streakGeometry(0.62, 3.2);

/** Flecha dos inimigos: quente, para nunca se confundir com a magia de Lucius. */
const arrow = merge([
  part(new CylinderGeometry(0.025, 0.025, 0.95, 5), 0xd9d2de, { rotate: [Math.PI / 2, 0, 0], at: [0, 0, -0.2] }),
  part(new ConeGeometry(0.075, 0.26, 4), PALETTE.dangerBright, { rotate: [Math.PI / 2, 0, 0], at: [0, 0, 0.36] }),
  ...[0, 1, 2].map((i) =>
    part(new ConeGeometry(0.07, 0.24, 3), PALETTE.danger, { rotate: [Math.PI / 2, 0, (i / 3) * Math.PI * 2], at: [0, 0, -0.62], scale: [1, 1, 1] }),
  ),
]);
const arrowStreak = streakGeometry(0.5, 3.6);

interface Model {
  root: Group;
  hostile: boolean;
  spin: Mesh | null;
}

/** Desenha os projéteis vivos, reutilizando os modelos dos que já acabaram. */
export class ProjectileLayer {
  readonly #parent: Group;
  readonly #active = new Map<number, Model>();
  readonly #pool: Model[] = [];

  constructor(parent: Group) {
    this.#parent = parent;
  }

  update(projectiles: readonly Projectile[], alpha: number, time: number): void {
    const live = new Set<number>();
    for (const p of projectiles) {
      live.add(p.id);
      let model = this.#active.get(p.id);
      if (!model) {
        const spare = this.#pool.findIndex((m) => m.hostile === p.hostile);
        model = spare >= 0 ? this.#pool.splice(spare, 1)[0]! : p.hostile ? createArrow() : createBolt();
        this.#active.set(p.id, model);
        this.#parent.add(model.root);
      }
      const at = lerpVec(p.prevPos, p.pos, alpha);
      model.root.position.set(at.x, BOLT_HEIGHT, at.z);
      model.root.rotation.y = angleOf(p.dir);
      if (model.spin) model.spin.rotation.z = -time * 16;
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
  root.add(new Mesh(crystal, solid), spin, streak(boltStreak, PALETTE.time, 1.6), glowSprite(PALETTE.time, 1.6, 0.75));
  return { root, hostile: false, spin };
}

function createArrow(): Model {
  const root = new Group();
  root.add(new Mesh(arrow, solid), streak(arrowStreak, PALETTE.danger, 1.5), glowSprite(PALETTE.danger, 1.1, 0.7));
  return { root, hostile: true, spin: null };
}
