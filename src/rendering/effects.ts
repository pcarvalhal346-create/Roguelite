import {
  AdditiveBlending, BoxGeometry, type BufferGeometry, Color, DoubleSide, DynamicDrawUsage, type Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, Quaternion, RingGeometry, type SkinnedMesh, TetrahedronGeometry, Vector3,
} from 'three';
import { capturePose, PoseGhost, type PoseSnapshot } from '../assets/character-model.ts';
import { merge, part } from '../assets/geometry.ts';
import { echoMaterial } from '../assets/materials.ts';
import { angleOf, clamp, fromAngle, smoothstep, type Vec2 } from '../core/math.ts';
import { PALETTE } from '../assets/palette.ts';
import { glowSprite } from './glow.ts';

interface Particle {
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  readonly pos: Vector3;
  readonly velocity: Vector3;
  readonly spin: Vector3;
}

export interface Burst {
  at: Vec2;
  height: number;
  color: number;
  count: number;
  speed: number;
  size?: number;
  life?: number;
  /** Direção principal; sem ela, espalha em todas. */
  dir?: Vec2;
  /** Negativa = sobe. */
  gravity?: number;
}

interface GhostOptions {
  life?: number;
  /** Espera antes de aparecer, para encadear vários. */
  delay?: number;
  opacity?: number;
  pose?: PoseSnapshot;
}

interface Timed {
  age: number;
  life: number;
  update(t: number): void;
  end(): void;
}

const MAX_PARTICLES = 320;
const MAX_GHOSTS = 14;

/** Efeitos de curta duração. Nada aqui influencia o jogo. */
export class Effects {
  readonly #parent: Group;
  readonly #particles: Particle[] = [];
  readonly #cloud: InstancedMesh;
  readonly #timed = new Set<Timed>();
  /** Mostrador deitado, partilhado com o eco do Rewind. */
  readonly dialShape = dialGeometry();
  readonly #matrix = new Matrix4();
  readonly #quaternion = new Quaternion();
  readonly #scale = new Vector3();
  #next = 0;
  #ghosts = 0;

  constructor(parent: Group) {
    this.#parent = parent;
    this.#cloud = new InstancedMesh(new TetrahedronGeometry(0.13), new MeshBasicMaterial(), MAX_PARTICLES);
    this.#cloud.instanceMatrix.setUsage(DynamicDrawUsage);
    this.#cloud.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.#particles.push({
        life: 0, maxLife: 1, size: 1, gravity: 0, pos: new Vector3(), velocity: new Vector3(), spin: new Vector3(),
      });
      this.#cloud.setMatrixAt(i, this.#matrix.makeScale(0, 0, 0));
      this.#cloud.setColorAt(i, new Color());
    }
    parent.add(this.#cloud);
  }

  burst({ at, height, color, count, speed, size = 1, life = 0.45, dir, gravity = 9 }: Burst): void {
    const base = new Color(color);
    for (let i = 0; i < count; i++) {
      const index = this.#next;
      const p = this.#particles[index]!;
      this.#next = (this.#next + 1) % MAX_PARTICLES;
      const angle = dir ? angleOf(dir) + (Math.random() - 0.5) * 1.8 : Math.random() * Math.PI * 2;
      const out = fromAngle(angle);
      const force = speed * (0.35 + Math.random() * 0.65);
      p.pos.set(at.x, height, at.z);
      p.velocity.set(out.x * force, (Math.random() - 0.15) * speed * 0.6, out.z * force);
      p.spin.set(Math.random() * 14, Math.random() * 14, 0);
      p.maxLife = p.life = life * (0.6 + Math.random() * 0.6);
      p.size = size * (0.6 + Math.random() * 0.8);
      p.gravity = gravity;
      this.#cloud.setColorAt(index, base.clone().multiplyScalar(0.9 + Math.random() * 1.1));
    }
    if (this.#cloud.instanceColor) this.#cloud.instanceColor.needsUpdate = true;
  }

  /** Mostrador que se abre no chão: a assinatura visual da magia do tempo. */
  dial(at: Vec2, height: number, color: number, radius: number, life = 0.35): void {
    const material = new MeshBasicMaterial({
      color: new Color(color).multiplyScalar(1.5), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    });
    const mesh = new Mesh(this.dialShape, material);
    mesh.position.set(at.x, height, at.z);
    const spin = Math.random() * 6;
    this.#run(mesh, life, (t) => {
      const grow = 1 - (1 - t) ** 3;
      mesh.scale.setScalar(radius * (0.25 + 0.75 * grow));
      mesh.rotation.y = spin - grow * 1.3;
      material.opacity = 0.9 * (1 - t);
    });
  }

  /** Rasto da espada, com a forma exata da área atingida. */
  slash(at: Vec2, dir: Vec2, reach: number, angleDeg: number): void {
    const angle = (angleDeg * Math.PI) / 180;
    const geometry = new RingGeometry(reach * 0.45, reach, 20, 1, Math.PI / 2 - angle / 2, angle).rotateX(Math.PI / 2);
    const material = new MeshBasicMaterial({
      color: PALETTE.dangerBright, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(at.x, 0.9, at.z);
    mesh.rotation.y = angleOf(dir);
    this.#run(mesh, 0.2, (t) => {
      material.opacity = 0.75 * (1 - t) ** 1.5;
      mesh.scale.setScalar(0.92 + 0.1 * t);
    }, () => geometry.dispose());
  }

  /** Clarão redondo e breve no ponto de um impacto. */
  flash(at: Vec2, height: number, color: number, size: number, life = 0.16): void {
    const sprite = glowSprite(color, size, 1);
    sprite.material.color.multiplyScalar(1.8);
    sprite.position.set(at.x, height, at.z);
    sprite.renderOrder = 4;
    this.#parent.add(sprite);
    this.#timed.add({
      age: 0,
      life,
      update: (t) => {
        sprite.material.opacity = (1 - t) ** 1.5;
        sprite.scale.setScalar(size * (0.6 + 0.6 * t));
      },
      end: () => {
        sprite.removeFromParent();
        sprite.material.dispose();
      },
    });
  }

  /** Eco: uma cópia imóvel de uma pose que se apaga. Sem `pose`, usa a atual. */
  ghost(body: SkinnedMesh, color: number, { life = 0.42, delay = 0, opacity = 0.75, pose }: GhostOptions = {}): void {
    if (this.#ghosts >= MAX_GHOSTS) return;
    this.#ghosts++;
    const material = echoMaterial(color, 0);
    const ghost = new PoseGhost(body, material);
    ghost.show(pose ?? capturePose(body));
    ghost.mesh.renderOrder = 3;
    this.#parent.add(ghost.mesh);
    const total = life + delay;
    this.#timed.add({
      age: 0,
      life: total,
      update: (t) => {
        const age = t * total - delay;
        material.opacity = age < 0 ? 0 : opacity * (1 - smoothstep(age / life));
      },
      end: () => {
        ghost.dispose();
        material.dispose();
        this.#ghosts--;
      },
    });
  }

  update(dt: number): void {
    for (const effect of this.#timed) {
      effect.age += dt;
      effect.update(clamp(effect.age / effect.life, 0, 1));
      if (effect.age < effect.life) continue;
      effect.end();
      this.#timed.delete(effect);
    }

    this.#particles.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= dt;
      p.velocity.y -= p.gravity * dt;
      p.velocity.multiplyScalar(1 - Math.min(1, dt * 2.2));
      p.pos.addScaledVector(p.velocity, dt);
      if (p.gravity > 0 && p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.velocity.y *= -0.35;
      }
      const left = Math.max(0, p.life / p.maxLife);
      this.#quaternion.setFromAxisAngle(this.#scale.copy(p.spin).normalize(), p.life * p.spin.length());
      this.#cloud.setMatrixAt(i, this.#matrix.compose(p.pos, this.#quaternion, this.#scale.setScalar(p.size * left)));
    });
    this.#cloud.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    for (const effect of this.#timed) effect.end();
    this.#timed.clear();
    this.#particles.forEach((p, i) => {
      p.life = 0;
      this.#cloud.setMatrixAt(i, this.#matrix.makeScale(0, 0, 0));
    });
  }

  #run(mesh: Mesh, life: number, update: (t: number) => void, end?: () => void): void {
    mesh.renderOrder = 3;
    this.#parent.add(mesh);
    update(0);
    this.#timed.add({
      age: 0,
      life,
      update,
      end: () => {
        mesh.removeFromParent();
        (mesh.material as MeshBasicMaterial).dispose();
        end?.();
      },
    });
  }
}

function dialGeometry(): BufferGeometry {
  const ring = part(new RingGeometry(0.94, 1, 40).rotateX(-Math.PI / 2), 0xffffff);
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 3 === 0 ? 0.2 : 0.1;
    return part(new BoxGeometry(0.035, 0.01, long), 0xffffff, {
      at: [Math.sin(a) * (0.9 - long / 2), 0, Math.cos(a) * (0.9 - long / 2)],
      rotate: [0, a, 0],
    });
  });
  return merge([ring, ...ticks]);
}
