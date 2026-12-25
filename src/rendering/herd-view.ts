import type { Object3D } from 'three';
import type { Shearable } from '../assets/beast.ts';
import { BrasshornRig } from '../assets/stag.ts';
import { WoolbackRig } from '../assets/woolback.ts';
import { damp, distance, length, type Vec2 } from '../core/math.ts';
import { type Grazer, SPECIES } from '../entities/grazer.ts';
import type { GatherNode } from '../world/harvest.ts';
import { CharacterView } from './character-view.ts';

/** Quanto demora a lã a sair, em golpes por segundo. */
const SHEARS = 7;

interface Beast { view: CharacterView; rig: Shearable; gone: number }

/** Os bichos que pastam nos mapas. */
export class HerdView {
  readonly #parent: Object3D;
  readonly #beasts = new Map<GatherNode, Beast>();

  constructor(parent: Object3D) {
    this.#parent = parent;
  }

  attach(nodes: readonly GatherNode[]): void {
    for (const { rig } of this.#beasts.values()) rig.dispose();
    this.#beasts.clear();
    for (const node of nodes) {
      if (!node.grazer) continue;
      const rig = node.grazer.species === 'woolback' ? new WoolbackRig() : new BrasshornRig();
      const view = new CharacterView(rig, node.grazer.facing);
      this.#parent.add(rig.root);
      rig.shear(node.progress);
      this.#beasts.set(node, { view, rig, gone: node.progress });
    }
  }

  /** Quem está longe não se desenha nem se anima. */
  update(dt: number, alpha: number, from: Vec2, reach: number, hidden: boolean): void {
    for (const [node, beast] of this.#beasts) {
      const { view, rig } = beast;
      const grazer = node.grazer!;
      view.place(grazer.prevPos, grazer.pos, alpha, grazer.facing, 14, dt);
      view.visible = !hidden && distance(grazer.pos, from) < reach;
      if (!view.visible) continue;
      // A lã desce aos bocados, com cada golpe, e as hastes caem de uma vez.
      const gone = grazer.species === 'woolback' ? Math.floor(node.progress * 3 + 1e-6) / 3 : node.progress >= 1 ? 1 : 0;
      beast.gone += (gone - beast.gone) * damp(SHEARS, dt);
      rig.shear(beast.gone);
      rig.update(poseOf(grazer), dt * (1 - grazer.held));
    }
  }

  /** Um golpe de tesoura: o bicho estremece. */
  nudge(node: GatherNode, dir: Vec2): void {
    this.#beasts.get(node)?.view.jolt(dir, 0.16);
  }
}

function poseOf({ species, state, velocity }: Grazer): Parameters<Shearable['update']>[0] {
  const speed = Math.min(1.1, length(velocity) / SPECIES[species].flee);
  // De boca no chão enquanto pasta; cansado, fica de cabeça levantada.
  return { action: state === 'graze' && speed < 0.02 ? 'reach' : 'move', progress: 0, speed, forward: 1 };
}
