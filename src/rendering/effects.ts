import {
  AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, type Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PointLight, Quaternion,
  RingGeometry, type SkinnedMesh, TetrahedronGeometry, Vector3,
} from 'three';
import { capturePose, PoseGhost, type PoseSnapshot } from '../assets/character-model.ts';
import { echoMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { angleOf, clamp, distance, fromAngle, lerpVec, smoothstep, sub, type Vec2 } from '../core/math.ts';
import { ClockHand } from './vfx/clock-hand.ts';
import { Comet, type CometLook } from './vfx/comet.ts';
import { Crescent } from './vfx/crescent.ts';
import { Dome } from './vfx/dome.ts';
import { Orb } from './vfx/orb.ts';
import { Particles } from './vfx/particles.ts';
import { Pillar } from './vfx/pillar.ts';
import { Sigil, type SigilLook } from './vfx/sigil.ts';
import { Wave } from './vfx/wave.ts';

/** Quanto demora o ponteiro do Borrowed Time a dar a volta, e o mostrador a apagar-se. */
const [CLOCK_LAP, CLOCK_FADE] = [0.6, 0.55];

interface Debris {
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  readonly pos: Vector3;
  readonly velocity: Vector3;
  readonly spin: Vector3;
}

/** Bocados sólidos: pedra, metal e madeira. A luz é das partículas. */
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

export interface SigilOptions extends SigilLook {
  radius: number;
  life: number;
  height?: number;
  /** Parte da vida em que se desenha, e parte em que se desfaz. */
  draw?: number;
  fade?: number;
  /** Tamanho com que começa e com que acaba, em relação a `radius`. */
  from?: number;
  to?: number;
  /** De pé, virado para esta direção. */
  facing?: Vec2;
  /** Vai atrás de quem o fez. */
  follow?: () => Vec2;
}

interface GhostOptions {
  life?: number;
  /** Espera antes de aparecer, para encadear vários. */
  delay?: number;
  opacity?: number;
  /** Que parte da vida fica inteiro, antes de se começar a apagar. */
  hold?: number;
  pose?: PoseSnapshot;
}

/** Onda que dobra a imagem, em coordenadas do mundo. O pós-processamento desenha-a. */
export interface Ripple {
  at: Vec2;
  height: number;
  radius: number;
  strength: number;
}

interface Timed {
  age: number;
  life: number;
  update(t: number, dt: number): void;
  end(): void;
}

const MAX_DEBRIS = 160;
const MAX_GHOSTS = 16;
/** Sempre as mesmas luzes: mudar o número delas obrigava a refazer todos os materiais. */
const LIGHTS = 2;
/** Quanto demora uma cúpula a estalar. */
const DOME_BREAK = 0.45;

/** Efeitos de curta duração. Nada aqui influencia o jogo. */
interface CrescentOptions {
  from: number;
  to: number;
  edge: number;
  body: number;
  height?: number;
  tilt?: number;
  /** Quanto do raio é lâmina, de 0 a 1. */
  thick?: number;
  life?: number;
}

export class Effects {
  readonly particles = new Particles();
  readonly ripples = new Set<Ripple>();
  readonly #parent: Group;
  readonly #debris: Debris[] = [];
  readonly #cloud: InstancedMesh;
  readonly #timed = new Set<Timed>();
  readonly #lights: { lamp: PointLight; left: number; life: number; strength: number }[] = [];
  readonly #matrix = new Matrix4();
  readonly #quaternion = new Quaternion();
  readonly #scale = new Vector3();
  #next = 0;
  #ghosts = 0;
  #time = 0;

  constructor(parent: Group) {
    this.#parent = parent;
    this.#cloud = new InstancedMesh(new TetrahedronGeometry(0.13), new MeshBasicMaterial(), MAX_DEBRIS);
    this.#cloud.instanceMatrix.setUsage(DynamicDrawUsage);
    this.#cloud.frustumCulled = false;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.#debris.push({
        life: 0, maxLife: 1, size: 1, gravity: 0, pos: new Vector3(), velocity: new Vector3(), spin: new Vector3(),
      });
      this.#cloud.setMatrixAt(i, this.#matrix.makeScale(0, 0, 0));
      this.#cloud.setColorAt(i, new Color());
    }
    for (let i = 0; i < LIGHTS; i++) {
      const lamp = new PointLight(PALETTE.time, 0, 8, 1.5);
      this.#lights.push({ lamp, left: 0, life: 1, strength: 0 });
      parent.add(lamp);
    }
    parent.add(this.#cloud, this.particles.mesh);
  }

  /** Em aparelhos fracos há menos partículas e nenhuma luz própria. */
  set richness(value: number) {
    this.particles.density = value;
    for (const { lamp } of this.#lights) lamp.visible = value > 0.5;
  }

  burst({ at, height, color, count, speed, size = 1, life = 0.45, dir, gravity = 9 }: Burst): void {
    const base = new Color(color);
    for (let i = 0; i < count; i++) {
      const index = this.#next;
      const p = this.#debris[index]!;
      this.#next = (this.#next + 1) % MAX_DEBRIS;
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

  /** Mostrador que se desenha no chão ou no ar: a assinatura visual da magia do tempo. */
  sigil(at: Vec2, { radius, life, height = 0.13, draw = 0.25, fade = 0.45, from = 0.75, to = 1, facing, follow, ...look }: SigilOptions): void {
    const sigil = new Sigil().dress(look);
    const { mesh } = sigil;
    if (facing) {
      mesh.rotation.order = 'YXZ';
      mesh.rotation.set(Math.PI / 2, angleOf(facing), 0);
    }
    mesh.position.set(at.x, height, at.z);
    this.#parent.add(mesh);
    this.#run({
      life,
      update: (t, dt) => {
        if (follow) {
          const { x, z } = follow();
          mesh.position.set(x, height, z);
        }
        const open = 1 - (1 - clamp(t / Math.max(draw, 0.01), 0, 1)) ** 3;
        mesh.scale.setScalar(radius * (from + (to - from) * (1 - (1 - t) ** 3)));
        sigil.show(open, clamp((t - 1 + fade) / fade, 0, 1), dt);
      },
      end: () => sigil.dispose(),
    });
  }

  /** Atalho para um mostrador breve numa só cor. */
  dial(at: Vec2, height: number, color: number, radius: number, life = 0.35): void {
    const core = color === PALETTE.gold ? PALETTE.violet : PALETTE.time;
    this.sigil(at, { radius, life, height, rim: color, core, draw: 0.35, fade: 0.6, spin: 2.4 });
  }

  /** Anel de choque rente ao chão. Com `inward`, fecha-se em vez de abrir. */
  wave(at: Vec2, radius: number, front: number, trail: number, life: number, { inward = false, height = 0.16, force = 1 } = {}): void {
    const wave = new Wave().dress(front, trail, inward, force);
    wave.mesh.position.set(at.x, height, at.z);
    wave.mesh.scale.setScalar(radius);
    this.#parent.add(wave.mesh);
    this.#run({ life, update: (t) => wave.show(t), end: () => wave.dispose() });
  }

  /** Dobra a imagem à volta de um ponto, como calor. */
  ripple(at: Vec2, height: number, radius: number, strength: number, life: number): void {
    const ripple: Ripple = { at, height, radius: 0, strength: 0 };
    this.ripples.add(ripple);
    this.#run({
      life,
      update: (t) => {
        ripple.radius = radius * (1 - (1 - t) ** 2.4);
        ripple.strength = strength * (1 - t) ** 1.5;
      },
      end: () => this.ripples.delete(ripple),
    });
  }

  /** Um mostrador no chão, e um ponteiro de luz que lhe dá uma volta inteira e o apaga ao fechar. */
  clock(at: Vec2, radius: number, { facing, ...colors }: { facing: number; rim: number; edge: number; trail: number }): void {
    const clock = new ClockHand(radius, facing, colors);
    clock.root.position.set(at.x, 0, at.z);
    this.#parent.add(clock.root);
    const total = CLOCK_LAP + CLOCK_FADE;
    this.#run({
      life: total,
      update: (t) => {
        const time = t * total;
        const swept = Math.min(1, time / CLOCK_LAP) * Math.PI * 2;
        clock.show(swept, Math.min(1, Math.max(0, (time - CLOCK_LAP) / CLOCK_FADE)), this.#time);
        if (time >= CLOCK_LAP) return;
        const angle = facing - swept;
        const tip = { x: at.x + Math.sin(angle) * radius * 0.94, y: 0.85, z: at.z + Math.cos(angle) * radius * 0.94 };
        this.particles.emit({ at: tip, shape: 'spark', count: 2, color: colors.edge, fade: colors.trail, force: 1.7, size: [0.08, 0.17], life: [0.18, 0.4], speed: [2, 7], dir: { x: -Math.cos(angle), y: 0.12, z: Math.sin(angle) }, spread: 0.4, drag: 4 });
      },
      end: () => clock.dispose(),
    });
    this.#run({ life: CLOCK_LAP, update: () => {}, end: () => this.wave(at, radius * 1.15, colors.edge, colors.trail, 0.4, { force: 0.8 }) });
  }

  /** Risco de energia entre dois pontos, que se recolhe atrás de quem passou. */
  streak(from: Vec2, to: Vec2 | (() => Vec2), height: number, look: Omit<CometLook, 'length'>, life: number): void {
    const comet = new Comet({ ...look, length: 0.1 });
    this.#parent.add(comet.mesh);
    const head = typeof to === 'function' ? to : () => to;
    this.#run({
      life,
      update: (t) => {
        const end = head();
        const tail = lerpVec(from, end, smoothstep((t - 0.35) / 0.65) * 0.9);
        comet.mesh.position.set(end.x, height, end.z);
        comet.mesh.rotation.y = angleOf(sub(end, tail));
        comet.length = Math.max(0.1, distance(end, tail));
        comet.update(this.#time, (1 - t) ** 1.2);
      },
      end: () => comet.dispose(),
    });
  }

  /** Luz verdadeira, que pinta o chão e quem estiver perto. */
  light(at: Vec2, height: number, color: number, strength: number, reach: number, life: number): void {
    const spare = this.#lights.reduce((a, b) => (b.left * b.strength < a.left * a.strength ? b : a));
    spare.lamp.position.set(at.x, height, at.z);
    spare.lamp.color.setHex(color);
    spare.lamp.distance = reach;
    spare.left = spare.life = life;
    spare.strength = strength;
  }

  /** O rasto da arma de Lucius. Os ângulos são em radianos a partir da frente; `tilt` inclina o plano do golpe. */
  crescent(at: Vec2, dir: Vec2, reach: number, { from, to, edge, body, height = 1, tilt = 0, thick = 0.58, life = 0.3 }: CrescentOptions): void {
    const crescent = new Crescent().dress(from, to, edge, body, thick);
    crescent.mesh.position.set(at.x, height, at.z);
    crescent.mesh.rotation.set(0, angleOf(dir), tilt, 'YXZ');
    this.#parent.add(crescent.mesh);
    this.#run({
      life,
      update: (t) => {
        crescent.show(t);
        crescent.mesh.scale.setScalar(reach * (0.94 + 0.1 * t));
      },
      end: () => crescent.dispose(),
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
    mesh.renderOrder = 3;
    mesh.position.set(at.x, 0.9, at.z);
    mesh.rotation.y = angleOf(dir);
    this.#parent.add(mesh);
    this.#run({
      life: 0.2,
      update: (t) => {
        material.opacity = 0.75 * (1 - t) ** 1.5;
        mesh.scale.setScalar(0.92 + 0.1 * t);
      },
      end: () => {
        mesh.removeFromParent();
        material.dispose();
        geometry.dispose();
      },
    });
  }

  /** Clarão com pontas no sítio de um impacto. */
  flash(at: Vec2, height: number, color: number, size: number, life = 0.16): void {
    const point = { x: at.x, y: height, z: at.z };
    this.particles.emit({ at: point, shape: 'star', count: 1, color, force: 2.2, size: [size, size], grow: 1.25, life: [life, life] });
    this.particles.emit({ at: point, shape: 'glow', count: 1, color, force: 0.6, size: [size * 0.7, size * 0.7], grow: 1.5, life: [life * 1.4, life * 1.4] });
  }

  /** Eco: uma cópia imóvel de uma pose que se apaga. Sem `pose`, usa a atual. */
  ghost(body: SkinnedMesh, color: number, { life = 0.42, delay = 0, opacity = 0.75, hold = 0, pose }: GhostOptions = {}): void {
    if (this.#ghosts >= MAX_GHOSTS) return;
    this.#ghosts++;
    const material = echoMaterial(color, 0);
    const ghost = new PoseGhost(body, material);
    ghost.show(pose ?? capturePose(body));
    ghost.mesh.renderOrder = 3;
    this.#parent.add(ghost.mesh);
    const total = life + delay;
    this.#run({
      life: total,
      update: (t) => {
        const age = t * total - delay;
        material.opacity = age < 0 ? 0 : opacity * (1 - smoothstep((age / life - hold) / (1 - hold)));
      },
      end: () => {
        ghost.dispose();
        material.dispose();
        this.#ghosts--;
      },
    });
  }

  /** Cúpula que se ergue, fica, e estala no fim. */
  dome(at: Vec2, radius: number, life: number): void {
    const dome = new Dome();
    dome.mesh.position.set(at.x, 0.05, at.z);
    // Achatada: de cima, uma meia esfera inteira tapava o que está lá dentro.
    dome.mesh.scale.set(radius, radius * 0.72, radius);
    this.#parent.add(dome.mesh);
    const total = life + DOME_BREAK;
    this.#run({
      life: total,
      update: (t) => {
        const age = t * total;
        // Há uma Stasis que anda com Lucius: `at` é o próprio centro dela.
        dome.mesh.position.set(at.x, 0.05, at.z);
        dome.show(this.#time, 1 - (1 - clamp(age / 0.3, 0, 1)) ** 3, clamp((age - life) / DOME_BREAK, 0, 1));
      },
      end: () => dome.dispose(),
    });
  }

  /** Buraco no tempo, que cresce até ao instante em que rebenta. */
  orb(at: Vec2, height: number, size: number, life: number): void {
    const orb = new Orb();
    orb.mesh.position.set(at.x, height, at.z);
    this.#parent.add(orb.mesh);
    this.#run({
      life,
      // No último instante encolhe: é a puxada antes do rebentamento.
      update: (t) => orb.show(this.#time, size * smoothstep(t * 1.7) * (1 - smoothstep((t - 0.86) / 0.14) * 0.8), 0.7 + t * 0.9),
      end: () => orb.dispose(),
    });
  }

  pillar(at: Vec2, radius: number, height: number, core: number, edge: number, life: number, force = 1): void {
    const pillar = new Pillar(core, edge, force);
    pillar.mesh.position.set(at.x, 0, at.z);
    this.#parent.add(pillar.mesh);
    this.#run({
      life,
      update: (t) => pillar.show(this.#time, radius * (0.35 + 0.65 * (1 - (1 - t) ** 4)), height * (0.4 + 0.6 * Math.min(1, t * 5)), (1 - t) ** 1.6),
      end: () => pillar.dispose(),
    });
  }

  /** Corre uma função em cada imagem durante `life` segundos. */
  during(life: number, update: (t: number, dt: number) => void, end: () => void = () => {}): void {
    this.#run({ life, update, end });
  }

  update(dt: number): void {
    this.#time += dt;
    this.particles.update(dt);
    for (const effect of this.#timed) {
      effect.age += dt;
      effect.update(clamp(effect.age / effect.life, 0, 1), dt);
      if (effect.age < effect.life) continue;
      effect.end();
      this.#timed.delete(effect);
    }
    for (const light of this.#lights) {
      light.left = Math.max(0, light.left - dt);
      light.lamp.intensity = light.strength * (light.left / light.life) ** 2;
    }
    this.#moveDebris(dt);
  }

  clear(): void {
    for (const effect of this.#timed) effect.end();
    this.#timed.clear();
    this.particles.clear();
    for (const light of this.#lights) light.left = light.lamp.intensity = 0;
    this.#debris.forEach((p, i) => {
      p.life = 0;
      this.#cloud.setMatrixAt(i, this.#matrix.makeScale(0, 0, 0));
    });
    this.#cloud.instanceMatrix.needsUpdate = true;
  }

  #moveDebris(dt: number): void {
    let moved = false;
    this.#debris.forEach((p, i) => {
      if (p.life <= 0) return;
      moved = true;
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
    if (moved) this.#cloud.instanceMatrix.needsUpdate = true;
  }

  #run(effect: Omit<Timed, 'age'>): void {
    effect.update(0, 0);
    this.#timed.add({ ...effect, age: 0 });
  }
}
