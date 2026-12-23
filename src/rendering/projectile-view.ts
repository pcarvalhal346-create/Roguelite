import { BoxGeometry, type Group, Mesh, MeshBasicMaterial, OctahedronGeometry, Group as ThreeGroup, AdditiveBlending } from 'three';
import { angleOf, lerpVec } from '../core/math.ts';
import type { Projectile } from '../entities/projectile.ts';
import { glowSprite } from './glow.ts';
import { PALETTE } from '../assets/palette.ts';

export const BOLT_HEIGHT = 1.05;

const core = new OctahedronGeometry(0.2).scale(0.7, 0.7, 1.9);
const tail = new BoxGeometry(0.1, 0.1, 1.5).translate(0, 0, -0.95);
const coreMaterial = new MeshBasicMaterial({ color: PALETTE.timeBright });
const tailMaterial = new MeshBasicMaterial({
  color: PALETTE.time, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false,
});

/** Desenha os projéteis vivos, reutilizando os modelos dos que já acabaram. */
export class ProjectileLayer {
  readonly #parent: Group;
  readonly #active = new Map<number, ThreeGroup>();
  readonly #pool: ThreeGroup[] = [];

  constructor(parent: Group) {
    this.#parent = parent;
  }

  update(projectiles: readonly Projectile[], alpha: number): void {
    const live = new Set<number>();
    for (const p of projectiles) {
      live.add(p.id);
      let model = this.#active.get(p.id);
      if (!model) {
        model = this.#pool.pop() ?? createBolt();
        this.#active.set(p.id, model);
        this.#parent.add(model);
      }
      const at = lerpVec(p.prevPos, p.pos, alpha);
      model.position.set(at.x, BOLT_HEIGHT, at.z);
      model.rotation.y = angleOf(p.dir);
    }
    for (const [id, model] of this.#active) {
      if (live.has(id)) continue;
      model.removeFromParent();
      this.#pool.push(model);
      this.#active.delete(id);
    }
  }
}

function createBolt(): ThreeGroup {
  const group = new ThreeGroup();
  group.add(new Mesh(core, coreMaterial), new Mesh(tail, tailMaterial), glowSprite(PALETTE.time, 1.7, 0.8));
  return group;
}
