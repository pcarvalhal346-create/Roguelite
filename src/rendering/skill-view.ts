import { AdditiveBlending, DoubleSide, type Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { Field } from '../combat/skills.ts';
import { add, angleOf, clamp, distance, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
import type { Effects } from './effects.ts';
import { glowTexture } from './glow.ts';
import type { LuciusFx } from './lucius-fx.ts';
import { AGED, CHEST, MINT } from './lucius-fx.ts';
import { PALETTE } from '../assets/palette.ts';
import { Pillar } from './vfx/pillar.ts';
import { Sigil } from './vfx/sigil.ts';

/** Quanto tempo demora um círculo a abrir-se, e a desfazer-se. */
const [OPENS, CLOSES] = [0.35, 0.5];
const LOOKS = {
  room: { rim: PALETTE.goldBright, core: PALETTE.time, spin: 0.25, pool: 0.75, force: 0.8 },
  autumn: { rim: AGED, core: MINT, spin: -0.9, pool: 0.7, force: 0.75 },
};
const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);

/** Um círculo no chão que dura o que a habilidade durar, e que pode crescer ou andar. */
class Circle {
  readonly #sigil: Sigil;
  readonly #wall: Pillar | null;
  readonly #kind: keyof typeof LOOKS;
  #radius = 0;
  #gone = 0;
  #next = 0;
  readonly #at = vec();

  constructor(parent: Group, kind: keyof typeof LOOKS) {
    this.#kind = kind;
    this.#sigil = new Sigil().dress(LOOKS[kind]);
    this.#wall = kind === 'room' ? new Pillar(PALETTE.timeBright, PALETTE.time, 0.8) : null;
    parent.add(this.#sigil.mesh);
    if (this.#wall) parent.add(this.#wall.mesh);
  }

  /** `field` é `null` quando já acabou. Devolve se ainda se vê. */
  update(field: Field | null, time: number, dt: number, fx: Effects): boolean {
    if (field) {
      Object.assign(this.#at, { x: field.at.x, z: field.at.z });
      this.#radius += (field.radius - this.#radius) * Math.min(1, this.#radius ? dt * 7 : 1);
    } else this.#gone += dt / CLOSES;
    const open = field ? 1 - (1 - clamp(field.time / OPENS, 0, 1)) ** 3 : 1;
    const { x, z } = this.#at;
    const size = this.#radius * (0.8 + 0.2 * open);
    this.#sigil.mesh.position.set(x, 0.14, z);
    this.#sigil.mesh.scale.setScalar(size);
    this.#sigil.show(open, clamp(this.#gone, 0, 1), dt);
    this.#wall?.mesh.position.set(x, 0, z);
    this.#wall?.show(time * 0.35, size * 0.985, 1.5 * open, 0.7 * open * (1 - clamp(this.#gone, 0, 1)));
    if (field && dt > 0) this.#shed(fx, dt);
    return this.#gone < 1;
  }

  #shed({ particles }: Effects, dt: number): void {
    if ((this.#next -= dt) > 0) return;
    const { x, z } = this.#at;
    if (this.#kind === 'room') {
      this.#next = 0.12;
      particles.emit({ at: { x, y: 0.2, z }, shape: 'glow', count: 1, color: PALETTE.goldBright, fade: PALETTE.time, force: 1.1, size: [0.05, 0.12], grow: 0.4, life: [1, 1.8], radius: this.#radius * 0.9, speed: [0.02, 0.1], gravity: -0.5 });
      return;
    }
    // Folhas que caem, e poeira que se levanta de quem lá está.
    this.#next = 0.05;
    particles.emit({ at: { x, y: 2.7, z }, shape: 'shard', count: 1, color: Math.random() < 0.6 ? AGED : MINT, fade: AGED, force: 1, size: [0.12, 0.24], grow: 0.7, life: [1, 1.5], radius: this.#radius * 0.85, speed: [0.2, 0.8], gravity: 1.7, swirl: 1.7, drag: 0.6 });
    if (Math.random() < 0.3) particles.emit({ at: { x, y: 0.25, z }, shape: 'smoke', count: 1, color: MINT, fade: AGED, force: 0.16, size: [0.7, 1.3], grow: 1.7, life: [0.8, 1.4], radius: this.#radius * 0.8, speed: [0.1, 0.4], gravity: -0.3 });
  }

  dispose(): void {
    this.#sigil.dispose();
    this.#wall?.dispose();
  }
}

/** Por onde a linha vai passar: acende-se do lado de Lucius para fora. */
class Aim {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;

  constructor(parent: Group) {
    this.mesh = new Mesh(strip, new MeshBasicMaterial({ map: glowTexture(), color: PALETTE.goldBright, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }

  update({ at, line, time, duration, radius }: Field): void {
    const share = clamp(time / duration, 0, 1);
    this.mesh.position.set(at.x, 0.15, at.z);
    this.mesh.rotation.y = angleOf(line!.dir);
    this.mesh.scale.set(radius * (3.4 - 2.2 * share), 1, line!.reach * (0.25 + 0.85 * share ** 0.6));
    this.mesh.material.opacity = 0.25 + 0.75 * share ** 2;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

/** Um fio esticado entre dois sítios, à altura do peito: uma linha clara dentro de um brilho. */
class Thread {
  readonly #lines: Mesh<PlaneGeometry, MeshBasicMaterial>[];

  constructor(parent: Group) {
    this.#lines = [PALETTE.violet, PALETTE.timeBright].map((color) => {
      const line = new Mesh(strip, new MeshBasicMaterial({ map: glowTexture(), color, transparent: true, blending: AdditiveBlending, depthWrite: false, depthTest: false, side: DoubleSide }));
      line.renderOrder = 5;
      parent.add(line);
      return line;
    });
  }

  update(from: Vec2, to: Vec2, time: number, force: number): void {
    const length = distance(from, to);
    this.#lines.forEach((line, i) => {
      // A textura apaga-se nas pontas: estica-se para lá delas, senão o fio não chegava a ninguém.
      const spare = length * 0.3;
      const dir = angleOf(sub(to, from));
      line.position.set(from.x - Math.sin(dir) * spare, CHEST, from.z - Math.cos(dir) * spare);
      line.rotation.y = dir;
      line.scale.set((i ? 0.16 : 0.75) * (1 + 0.25 * Math.sin(time * 9 + length)), 1, Math.max(0.1, length + spare * 2));
      line.material.opacity = force * (i ? 1 : 0.85);
    });
  }

  dispose(): void {
    for (const line of this.#lines) {
      line.removeFromParent();
      line.material.dispose();
    }
  }
}

/** O que as habilidades deixam no mundo enquanto duram: círculos, linhas à espera, fios, e o que Lucius traz à volta dele. */
export class SkillView {
  readonly #fx: Effects;
  readonly #magic: LuciusFx;
  readonly #parent: Group;
  readonly #circles = new Map<Field, Circle>();
  readonly #aims = new Map<Field, Aim>();
  readonly #threads: Thread[] = [];
  #ward: Sigil | null = null;
  #step = 0;

  constructor(fx: Effects, magic: LuciusFx, parent: Group) {
    this.#fx = fx;
    this.#magic = magic;
    this.#parent = parent;
  }

  clear(): void {
    for (const thing of [...this.#circles.values(), ...this.#aims.values(), ...this.#threads, ...(this.#ward ? [this.#ward] : [])]) thing.dispose();
    this.#circles.clear();
    this.#aims.clear();
    this.#threads.length = 0;
    this.#ward = null;
  }

  update({ fields, knot, player }: World, me: Vec2, time: number, dt: number, positionOf: (enemy: Enemy) => Vec2, moving: boolean): void {
    for (const field of fields) {
      if ((field.kind === 'room' || field.kind === 'autumn') && !this.#circles.has(field)) this.#circles.set(field, new Circle(this.#parent, field.kind));
      if (field.kind !== 'lance') continue;
      if (!this.#aims.has(field)) this.#aims.set(field, new Aim(this.#parent));
      this.#aims.get(field)!.update(field);
    }
    for (const [field, circle] of this.#circles) {
      if (circle.update(fields.includes(field) ? field : null, time, dt, this.#fx)) continue;
      circle.dispose();
      this.#circles.delete(field);
    }
    for (const [field, aim] of this.#aims) {
      if (fields.includes(field)) continue;
      aim.dispose();
      this.#aims.delete(field);
    }
    this.#tie(knot && [...knot.held].filter(({ alive }) => alive).map(positionOf), knot?.left ?? 0, time);
    this.#guard(player.guard, me, dt);
    if (dt === 0 || !player.alive) return;
    if ((this.#step -= dt) > 0) return;
    this.#step = 0.085;
    if (player.quickLeft > 0) this.#magic.quick(moving);
    if (player.stitches) this.#magic.stitching();
  }

  /** Um fio de cada um até ao meio de todos. */
  #tie(held: readonly Vec2[] | null, left: number, time: number): void {
    const wanted = held && held.length > 1 ? held.length : 0;
    while (this.#threads.length > wanted) this.#threads.pop()!.dispose();
    while (this.#threads.length < wanted) this.#threads.push(new Thread(this.#parent));
    if (!wanted) return;
    const middle = scale(held!.reduce((sum, at) => add(sum, at), vec()), 1 / wanted);
    held!.forEach((at, i) => this.#threads[i]!.update(middle, at, time, Math.min(1, left * 2)));
  }

  /** Enquanto espera pelo golpe, traz um mostrador à altura do peito: um por cada golpe que ainda para. */
  #guard(guard: { left: number; blows: number } | null, me: Vec2, dt: number): void {
    if (!guard) {
      this.#ward?.dispose();
      this.#ward = null;
      return;
    }
    if (!this.#ward) {
      this.#ward = new Sigil().dress({ rim: PALETTE.goldBright, core: PALETTE.time, spin: 3.2, pool: 0.25, force: 0.85 });
      this.#parent.add(this.#ward.mesh);
    }
    this.#ward.mesh.position.set(me.x, CHEST, me.z);
    this.#ward.mesh.scale.setScalar(1.1 + 0.16 * guard.blows);
    this.#ward.show(1, clamp(1 - guard.left / 0.25, 0, 1), dt);
  }
}
