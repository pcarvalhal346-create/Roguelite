import { AdditiveBlending, BoxGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, type Sprite, TorusGeometry } from 'three';
import { capturePose, PoseGhost } from '../assets/character-model.ts';
import { arcOutline, bevelBox, bevelPrism, lathe, part } from '../assets/geometry.ts';
import { createCharacter } from '../assets/index.ts';
import { hologramMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { angleOf, clamp, damp, distance, lerpVec, sub, type Vec2 } from '../core/math.ts';
import type { World } from '../world/world.ts';
import { CharacterView } from './character-view.ts';
import { glowTexture } from './glow.ts';
import { Landmark, Plea } from './landmarks.ts';
import { Keepsake } from './tokens.ts';

const TURN = Math.PI * 2;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;
const light = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });

/** O que ficou de quem passou: a única pista acesa é a que se segue. */
class Trace extends Landmark {
  readonly #ring: Mesh<TorusGeometry, MeshBasicMaterial>;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #glow: Sprite;
  #on = 0;

  constructor(at: Vec2) {
    super(at, Math.PI / 4);
    const page = this.build([
      part(bevelPrism([[-0.19, -0.26], [0.14, -0.27], [0.2, -0.2], [0.17, -0.06], [0.2, 0.08], [0.17, 0.27], [-0.19, 0.26]], 0.03, 0.006), 0xf4e8cf, { at: [0.22, 0.1, 0.1], rotate: [-Math.PI / 2 + 0.12, 0, 0.5] }),
      part(bevelBox(0.5, 0.2, 0.4, 0.05), PALETTE.stoneDark, { at: [-0.1, 0.08, -0.05], rotate: [0, 0.3, 0], top: PALETTE.stone[2] }),
      part(new TorusGeometry(0.17, 0.03, 6, 18), PALETTE.brass, { ...BRASS, at: [-0.12, 0.25, -0.05], rotate: [-Math.PI / 2 + 0.3, 0, 0] }),
      part(new BoxGeometry(0.03, 0.02, 0.15), PALETTE.goldBright, { at: [-0.12, 0.27, 0], rotate: [0, 0.6, 0] }),
    ], 0.016);
    this.#ring = new Mesh(new TorusGeometry(0.85, 0.028, 6, 48, TURN * 0.82).rotateX(Math.PI / 2), light(PALETTE.timeBright, 0.8));
    this.#ring.position.y = 0.16;
    this.#pool = new Mesh(new PlaneGeometry(4, 4).rotateX(-Math.PI / 2), light(PALETTE.time, 0.4));
    this.#pool.material.map = glowTexture();
    this.#pool.position.y = 0.12;
    this.#glow = this.glow(PALETTE.time, 2.2, 0.5, 0.5);
    this.waste.push(this.#ring.geometry, this.#ring.material, this.#pool.geometry, this.#pool.material);
    this.root.add(page, this.#ring, this.#pool, this.#glow);
  }

  /** `next`: é esta que se procura. `read`: já se leu. */
  update(time: number, dt: number, next: boolean, read: boolean): void {
    this.#on += ((next ? 1 : read ? 0.12 : 0) - this.#on) * damp(4, dt);
    this.root.visible = next || read;
    // Anda para trás, como tudo o que é do tempo de Lucius.
    this.#ring.rotation.y = time * 0.7;
    this.#ring.material.opacity = 0.8 * this.#on;
    this.#pool.material.opacity = (0.34 + 0.1 * Math.sin(time * 2.4)) * this.#on;
    this.#glow.material.opacity = (0.42 + 0.12 * Math.sin(time * 2.4)) * this.#on;
  }
}

/** Um mecanismo de dar corda: a chave roda enquanto trabalha, e o aro conta o que lhe falta. */
class SpringView extends Landmark {
  readonly #key: Group;
  readonly #drum: Group;
  readonly #ring: Mesh[] = [];
  readonly #lit: MeshBasicMaterial;
  readonly #glow: Sprite;
  #speed = 0;
  #kick = 0;

  constructor(at: Vec2, secret: boolean) {
    super(at, Math.PI / 4);
    const wood = { top: secret ? 0x6a5a86 : 0xa9744a } as const;
    const body = secret ? 0x35294f : 0x6b4030;
    const metal = secret ? 0x7fa39a : PALETTE.brass;
    const shine = secret ? { metal: 0.9, top: 0x9fd8c8 } : BRASS;
    const frame = this.build([
      part(bevelBox(1.02, 0.2, 0.86, 0.05), PALETTE.stoneDark, { at: [0, 0.08, 0], top: PALETTE.stone[1] }),
      part(bevelBox(0.8, 0.62, 0.62, 0.07), body, { at: [0, 0.48, 0], ...wood }),
      part(bevelBox(0.9, 0.09, 0.72, 0.03), metal, { ...shine, at: [0, 0.8, 0] }),
      part(bevelBox(0.9, 0.07, 0.72, 0.03), metal, { ...shine, at: [0, 0.21, 0] }),
      part(new CylinderGeometry(0.21, 0.21, 0.05, 22), 0xe6d8c2, { at: [0, 0.5, 0.32], rotate: [Math.PI / 2, 0, 0] }),
      part(new TorusGeometry(0.215, 0.032, 6, 24), metal, { ...shine, at: [0, 0.5, 0.33] }),
      ...[-0.3, 0.3].map((x) => part(lathe([[0.05, 0], [0.05, 0.34], [0.08, 0.38], [0.05, 0.42], [0, 0.44]], 10), metal, { ...shine, at: [x, 0.82, 0] })),
    ], 0.02);
    // O tambor com os seus pinos, que se vê girar por cima.
    this.#drum = this.build([
      part(new CylinderGeometry(0.15, 0.15, 0.5, 16), metal, { ...shine, rotate: [0, 0, Math.PI / 2] }),
      ...Array.from({ length: 18 }, (_, i) => part(new BoxGeometry(0.03, 0.05, 0.03), PALETTE.goldBright, { at: [-0.2 + (i % 6) * 0.08, Math.cos((i / 18) * TURN) * 0.165, Math.sin((i / 18) * TURN) * 0.165], rotate: [(i / 18) * TURN, 0, 0] })),
    ], 0.012);
    this.#drum.position.y = 1.08;
    // A chave: dois olhos e uma haste.
    this.#key = this.build([
      part(new CylinderGeometry(0.035, 0.035, 0.3, 8), PALETTE.gold, { ...BRASS, at: [0, 0, 0.1], rotate: [Math.PI / 2, 0, 0] }),
      ...[-1, 1].map((side) => part(new TorusGeometry(0.12, 0.036, 7, 18), PALETTE.gold, { ...BRASS, at: [side * 0.14, 0, 0.25] })),
    ], 0.014);
    this.#key.position.set(0.4, 0.5, 0.24);
    this.#key.rotation.y = 0.5;
    this.#key.rotation.order = 'YXZ';
    this.#lit = light(PALETTE.timeBright, 0);
    const beat = arcOutline(0.95, 1.06, 0.04, TURN / 12 - 0.04, 4);
    for (let i = 0; i < 12; i++) {
      const mark = new Mesh(bevelPrism(beat, 0.01, 0.002).rotateX(-Math.PI / 2), this.#lit);
      mark.rotation.y = -(i / 12) * TURN;
      mark.position.y = 0.14;
      this.#ring.push(mark);
      this.waste.push(mark.geometry);
    }
    this.#glow = this.glow(PALETTE.time, 3, 0, 0.9);
    this.waste.push(this.#lit);
    this.root.add(frame, this.#drum, this.#key, this.#glow, ...this.#ring);
  }

  wind(): void {
    this.#kick = 1;
  }

  /** `left`: de 1 a 0 enquanto trabalha; 1 para sempre quando ficou feito. */
  update(time: number, dt: number, left: number): void {
    const running = left > 0;
    this.#kick = Math.max(0, this.#kick - dt * 1.6);
    this.#speed += ((running ? 1.4 + 1.2 * left : 0) - this.#speed) * damp(running ? 8 : 3, dt);
    // Enquanto se dá corda roda para um lado; depois desenrola-se para o outro.
    this.#key.rotation.z += (this.#kick * 11 - this.#speed * (1 - this.#kick)) * dt;
    this.#drum.rotation.x += this.#speed * dt * 1.8;
    const short = running && left < 0.25 ? 0.55 + 0.45 * Math.sin(time * 12) : 1;
    this.#lit.opacity += ((running ? 0.85 * short : 0) - this.#lit.opacity) * damp(10, dt);
    this.#ring.forEach((mark, i) => (mark.visible = this.#lit.opacity > 0.02 && i < Math.ceil(left * 12)));
    this.#glow.material.opacity = 0.4 * Math.min(1, this.#speed) * short;
  }
}

/** O eco que vai à frente. */
class GuideView {
  readonly #view: CharacterView;
  readonly #hologram = hologramMaterial();
  readonly #ghost: PoseGhost;
  #shown = 0;

  constructor(parent: Object3D, model: string) {
    this.#view = new CharacterView(createCharacter(model), 0);
    this.#ghost = new PoseGhost(this.#view.rig.body, this.#hologram.material);
    this.#ghost.mesh.renderOrder = 3;
    this.#ghost.mesh.visible = false;
    parent.add(this.#view.rig.root, this.#ghost.mesh);
    this.#view.visible = false;
  }

  update(time: number, dt: number, alpha: number, { errands: { guide } }: World): void {
    this.#shown += ((guide ? 1 : 0) - this.#shown) * damp(guide ? 3 : 6, dt);
    const seen = this.#shown > 0.02;
    this.#ghost.mesh.visible = seen;
    if (!seen) return;
    const { rig } = this.#view;
    if (guide) {
      // Quando reaparece noutro sítio, não atravessa o mapa a deslizar.
      const jumped = distance(guide.prevPos, guide.pos) > 1;
      this.#view.place(jumped ? guide.pos : guide.prevPos, guide.pos, alpha, guide.facing, 8, dt);
      rig.update({ action: 'move', progress: 0, speed: guide.moving ? 0.8 : 0, forward: 1 }, dt);
    }
    rig.root.updateWorldMatrix(true, true);
    this.#ghost.show(capturePose(rig.body));
    const { uTime, uShown } = this.#hologram.uniforms;
    uTime.value = time;
    uShown.value = this.#shown;
  }

  dispose(): void {
    this.#ghost.dispose();
    this.#hologram.material.dispose();
    this.#view.rig.dispose();
  }
}

/** Quem pede alguma coisa num mapa, e tudo o que o pedido dele põe no mundo. */
export class PleaView {
  readonly #world: World;
  readonly #view: CharacterView;
  readonly #marks: { at: Vec2; mark: Plea }[];
  readonly #sought: Keepsake | null;
  readonly #traces: Trace[] = [];
  readonly #springs: SpringView[] = [];
  readonly #guide: GuideView | null;
  readonly #root = new Group();

  constructor(parent: Object3D, world: World, view: CharacterView, height: number) {
    const { config, springs } = world.errands;
    const { at, target, kind, meets, stops = [], trace, model } = config!;
    this.#world = world;
    this.#view = view;
    const { where } = world.errands;
    view.place(where, where, 1, (config!.facing * Math.PI) / 180, 1000, 1);
    this.#marks = [at, ...(meets ? [meets] : [])].map((spot) => ({ at: spot, mark: new Plea(spot, height) }));
    this.#sought = kind === 'find' ? new Keepsake({ at: target }) : null;
    if (kind === 'trail') this.#traces = stops.map((stop) => new Trace(stop));
    this.#springs = springs.map((spring) => new SpringView(spring.at, spring.secret));
    for (const thing of this.#things) this.#root.add(thing.root);
    this.#guide = kind === 'trail' ? new GuideView(this.#root, trace ?? model) : null;
    parent.add(this.#root);
  }

  get #things(): (Plea | Keepsake | Trace | SpringView)[] {
    return [...this.#marks.map(({ mark }) => mark), ...(this.#sought ? [this.#sought] : []), ...this.#traces, ...this.#springs];
  }

  /** Alguém deu corda a um deles. */
  wound(index: number): void {
    this.#springs[index]?.wind();
  }

  update(time: number, dt: number, alpha: number, player: Vec2, sight: number): void {
    const { errands, chart: { state } } = this.#world;
    const { facing, target, seconds = 1 } = errands.config!;
    const { where } = errands;
    const near = distance(where, player);
    const view = this.#view;
    // Quem vinha atrás chega sem se ver chegar: já lá está.
    const moved = distance(view.position, where) > 0.5;
    view.place(where, where, 1, near < 4.5 ? angleOf(sub(player, where)) : (facing * Math.PI) / 180, moved ? 1000 : 5, dt);
    view.visible = near < sight;
    if (view.visible) view.rig.update({ action: 'move', progress: 0, speed: 0, forward: 1 }, dt);
    const mood = state.errand === 'asked' && state.deed ? 'ready' : state.errand;
    for (const { at, mark } of this.#marks) mark.update(time, dt, at === where ? mood : 'kept');
    // Só está lá para quem a foi procurar.
    if (this.#sought) {
      this.#sought.update(time, dt, distance(target, player) < 30, state.deed);
      this.#sought.root.visible &&= state.errand !== 'new';
    }
    this.#traces.forEach((trace, i) => trace.update(time, dt, errands.trailing && i === state.step, i < state.step));
    this.#springs.forEach((spring, i) => {
      const { left } = errands.springs[i]!;
      spring.update(time, dt, left === Infinity ? 1 : clamp(left / seconds, 0, 1));
    });
    this.#guide?.update(time, dt, alpha, this.#world);
  }

  /** Onde se desenha agora o eco que vai à frente. */
  leadAt(alpha: number): Vec2 | null {
    const { guide } = this.#world.errands;
    return guide && lerpVec(guide.prevPos, guide.pos, alpha);
  }

  dispose(): void {
    this.#guide?.dispose();
    for (const thing of this.#things) thing.dispose();
    this.#view.rig.dispose();
    this.#root.removeFromParent();
  }
}
