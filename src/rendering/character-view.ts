import type { CharacterPose, CharacterRig } from '../assets/rig.ts';
import { clamp, dot, fromAngle, length, lerpAngle, lerpVec, damp, normalize, type Vec2, vec } from '../core/math.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { Player } from '../entities/player.ts';

/** Liga uma entidade ao seu modelo: posição interpolada, rotação suave e pose. */
export class CharacterView {
  readonly rig: CharacterRig;
  /** Posição desenhada neste frame. */
  position: Vec2 = vec();
  #facing: number;
  #feet: number;
  /** Quanto o corpo cede a um golpe, para que lado do mundo, e a que velocidade. */
  readonly #lean = vec();
  readonly #leaning = vec();

  constructor(rig: CharacterRig, facing: number) {
    this.rig = rig;
    this.#facing = facing;
    this.#feet = this.#planted;
    rig.root.rotation.order = 'YXZ';
  }

  get #planted(): number {
    return Math.floor((this.rig.gait ?? 0) / Math.PI - 0.5);
  }

  /** Assentou um pé desde a última vez que se perguntou? */
  stepped(): boolean {
    const feet = this.#planted;
    const landed = feet !== this.#feet;
    this.#feet = feet;
    return landed;
  }

  /** Um golpe que vem de trás de `dir` dobra-o para a frente, e ele endireita-se. */
  jolt({ x, z }: Vec2, force: number): void {
    this.#leaning.x += x * force * JOLT;
    this.#leaning.z += z * force * JOLT;
  }

  /** Fora do ecrã não se desenha nem se anima. */
  set visible(visible: boolean) {
    this.rig.root.visible = visible;
    if (this.rig.loose) this.rig.loose.visible = visible;
  }

  get visible(): boolean {
    return this.rig.root.visible;
  }

  place(prev: Vec2, pos: Vec2, alpha: number, facing: number, turnRate: number, dt: number): void {
    this.position = lerpVec(prev, pos, alpha);
    this.#facing = lerpAngle(this.#facing, facing, damp(turnRate, dt));
    this.rig.root.position.set(this.position.x, 0, this.position.z);
    this.#sway(dt);
  }

  #sway(dt: number): void {
    const [lean, going] = [this.#lean, this.#leaning];
    for (const axis of ['x', 'z'] as const) {
      going[axis] += (-lean[axis] * STIFF - going[axis] * DAMPED) * Math.min(dt, 0.03);
      lean[axis] = clamp(lean[axis] + going[axis] * Math.min(dt, 0.03), -MAX_LEAN, MAX_LEAN);
    }
    const ahead = fromAngle(this.#facing);
    this.rig.root.rotation.set(dot(lean, ahead), this.#facing, lean.x * -ahead.z + lean.z * ahead.x);
  }
}

/** Rapidez com que cede, e a mola que o endireita. */
const JOLT = 5.2;
const [STIFF, DAMPED] = [260, 21];
const MAX_LEAN = 0.42;

function movement(velocity: Vec2, facing: number, topSpeed: number): Pick<CharacterPose, 'speed' | 'forward'> {
  const speed = length(velocity);
  return {
    speed: clamp(speed / topSpeed, 0, 1),
    forward: speed > 0.1 ? dot(normalize(velocity), fromAngle(facing)) : 1,
  };
}

export function playerPose(player: Player): CharacterPose {
  const move = movement(player.velocity, player.facing, player.config.moveSpeed);
  if (!player.alive) return { ...move, action: 'dead', progress: 1 };
  if (player.dodging) return { ...move, action: 'dodge', progress: 1 - player.dodgeLeft / player.config.dodge.duration };
  return { ...move, haste: player.stride * move.speed, action: 'move', progress: 0 };
}

export function enemyPose(enemy: Enemy): CharacterPose {
  const move = { ...movement(enemy.velocity, enemy.facing, enemy.config.chaseSpeed), phase: enemy.phase };
  const { attack } = enemy;
  if (attack) {
    const { config } = attack;
    const { windup, recover, reach } = config;
    const tolling =
      config.kind === 'chimes' ? attack.time / (config.count * config.every)
      : config.kind === 'shot' ? attack.time / Math.max(0.1, (config.volleys ?? 1) * (config.every ?? 0.3))
      : attack.travelled / reach;
    const progress = {
      windup: attack.time / windup,
      strike: tolling,
      recover: attack.time / recover,
    }[attack.phase];
    return { ...move, action: attack.phase, attackId: attack.config.id, progress: clamp(progress, 0, 1) };
  }
  if (enemy.state === 'dead') return { ...move, action: 'dead', progress: clamp(enemy.stateTime / enemy.config.dyingTime, 0, 1) };
  if (enemy.state === 'turning') {
    const progress = clamp(enemy.stateTime / (enemy.stateTime + enemy.turnLeft), 0, 1);
    return { ...move, action: enemy.config.boss ? 'turning' : 'rising', progress };
  }
  if (enemy.state === 'stunned') return { ...move, action: 'stunned', progress: 0 };
  return { ...move, action: 'move', progress: 0 };
}

