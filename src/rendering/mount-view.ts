import type { Group } from 'three';
import { PALETTE } from '../assets/palette.ts';
import { SEAT, StagRig } from '../assets/stag.ts';
import { add, clamp, copy, fromAngle, length, lerp, lerpAngle, scale, smoothstep, vec, damp } from '../core/math.ts';
import { CALL_TIME, RIDE_PACE } from '../entities/mount.ts';
import type { Player } from '../entities/player.ts';
import type { CharacterView } from './character-view.ts';
import type { Effects } from './effects.ts';

/** De quantos metros atrás vem quando o chamam, e em quanto tempo Lucius salta para cima. */
const COMES_FROM = 11;
const HOP = 0.24;
/** Ao descer, ele segue caminho e desfaz-se. */
const LEAVES = 0.75;

/** Tock no ecrã: vem a galope de trás, leva Lucius, e depois segue sozinho até se desfazer em luz. */
export class MountView {
  readonly #parent: Group;
  readonly #fx: Effects;
  /** Só se faz da primeira vez que é preciso. */
  #stag: StagRig | null = null;
  #state: 'away' | 'coming' | 'under' | 'leaving' = 'away';
  /** Segundos neste estado. */
  #time = 0;
  readonly #at = vec();
  #facing = 0;
  #speed = 0;
  #dust = 0;

  constructor(parent: Group, fx: Effects) {
    this.#parent = parent;
    this.#fx = fx;
  }

  dispose(): void {
    this.#stag?.dispose();
    this.#stag = null;
    this.#state = 'away';
  }

  /** `hidden`: uma cena ou um retrato, onde ele não entra. Devolve onde Lucius vai sentado, se for. */
  update(player: Player, rider: CharacterView, dt: number, hidden: boolean): { height: number; pitch: number } | null {
    const { mount } = player;
    const wanted = hidden ? 'away' : mount.riding ? 'under' : mount.calling !== null ? 'coming' : this.#state === 'away' || this.#state === 'leaving' ? this.#state : 'leaving';
    if (wanted !== this.#state) this.#turn(wanted, rider, player);
    if (this.#state === 'away') return null;
    const stag = this.#stag!;
    this.#time += dt;
    const { position } = rider;
    const turned = rider.rig.root.rotation.y;
    if (this.#state === 'coming') {
      // Corre mais do que ele, por isso chega sempre, mesmo que Lucius continue a andar.
      const t = clamp((mount.calling ?? 0) / CALL_TIME, 0, 1);
      const gap = COMES_FROM * (1 - t) ** 1.25;
      const from = add(position, scale(fromAngle(this.#facing), -gap));
      copy(this.#at, from);
      this.#facing = lerpAngle(this.#facing, turned, damp(5 * t, dt));
      this.#speed = 1;
      stag.dissolve(Math.max(0, 1 - t * 1.9));
    } else if (this.#state === 'under') {
      copy(this.#at, position);
      this.#facing = turned;
      const pace = clamp(length(player.velocity) / (player.config.moveSpeed * RIDE_PACE), 0, 1.15);
      this.#speed = lerp(this.#speed, pace, damp(9, dt));
      stag.dissolve(0);
    } else {
      const t = this.#time / LEAVES;
      copy(this.#at, add(this.#at, scale(fromAngle(this.#facing), dt * lerp(9.5, 5, t))));
      this.#speed = lerp(this.#speed, 0.9, damp(6, dt));
      stag.dissolve(smoothstep(t));
      if (t >= 1) {
        this.#turn('away', rider, player);
        return null;
      }
    }
    stag.root.position.set(this.#at.x, 0, this.#at.z);
    stag.root.rotation.set(0, this.#facing, 0);
    stag.update({ action: 'move', progress: 0, speed: this.#speed, forward: 1 }, dt);
    this.#trail(dt);
    if (this.#state !== 'under') return null;
    const up = smoothstep(clamp(this.#time / HOP, 0, 1));
    const seat = SEAT + stag.bob;
    // Salta para cima: passa um pouco da sela e assenta.
    return { height: lerp(0.95, seat, up) + 0.55 * Math.sin(up * Math.PI) * (1 - up * 0.4), pitch: stag.pitch * up };
  }

  #turn(next: 'away' | 'coming' | 'under' | 'leaving', rider: CharacterView, player: Player): void {
    const before = this.#state;
    this.#state = next;
    this.#time = 0;
    if (next === 'away') {
      if (this.#stag) this.#stag.root.visible = false;
      return;
    }
    if (!this.#stag) {
      this.#stag = new StagRig();
      this.#stag.root.rotation.order = 'YXZ';
      this.#parent.add(this.#stag.root);
    }
    this.#stag.root.visible = true;
    const at = rider.position;
    if (next === 'coming') {
      this.#facing = player.facing;
      this.#fx.sigil(at, { radius: 1.7, life: CALL_TIME + 0.5, rim: PALETTE.gold, core: PALETTE.time, draw: 0.5, fade: 0.35, from: 0.6, spin: 2.6, pool: 0.4, force: 0.8, follow: () => rider.position });
    } else if (next === 'under') {
      // Quem atravessa de um mapa para o outro já vem montado.
      if (before === 'away') this.#time = HOP;
      else {
        this.#fx.wave(at, 3.6, PALETTE.goldBright, PALETTE.time, 0.5, { force: 0.8 });
        this.#fx.light(at, 1.4, PALETTE.gold, 5, 7, 0.5);
        this.#fx.particles.emit({ at: { x: at.x, y: 0.9, z: at.z }, shape: 'star', count: 14, color: PALETTE.goldBright, fade: PALETTE.time, force: 1.4, size: [0.1, 0.22], grow: 0.4, life: [0.35, 0.8], radius: 0.7, speed: [1.5, 5], drag: 3 });
      }
      this.#speed = clamp(length(player.velocity) / (player.config.moveSpeed * RIDE_PACE), 0, 1);
    } else {
      const { x, z } = this.#at;
      this.#fx.particles.emit({ at: { x, y: 1.1, z }, shape: 'shard', count: 16, color: PALETTE.timeBright, fade: PALETTE.gold, force: 1.2, size: [0.07, 0.18], grow: 0.4, life: [0.5, 1.1], radius: 0.7, speed: [1, 4], drag: 2.5, gravity: -0.8 });
    }
  }

  /** Uma faísca de ouro a cada passada, e mais quando vai a galope. */
  #trail(dt: number): void {
    if (this.#speed < 0.35 || (this.#dust -= dt) > 0) return;
    this.#dust = 0.085 - 0.035 * this.#speed;
    const back = add(this.#at, scale(fromAngle(this.#facing), -0.55));
    const { particles } = this.#fx;
    particles.emit({ at: { x: back.x, y: 0.12, z: back.z }, shape: Math.random() < 0.35 ? 'star' : 'spark', count: 1, color: PALETTE.goldBright, fade: PALETTE.time, force: 0.9 * this.#speed, size: [0.06, 0.13], grow: 0.4, life: [0.35, 0.75], radius: 0.35, speed: [0.4, 1.6], drag: 2.5, gravity: -0.6 });
    particles.emit({ at: { x: back.x, y: 0.15, z: back.z }, shape: 'smoke', count: 1, color: 0xe8dcc4, fade: 0xb9ad9c, force: 0.22 * this.#speed, size: [0.35, 0.7], grow: 1.9, life: [0.4, 0.8], radius: 0.3, speed: [0.3, 0.9], drag: 2, gravity: -0.3 });
  }
}

