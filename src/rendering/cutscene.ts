import { Color, type DirectionalLight, type HemisphereLight, type Scene } from 'three';
import { capturePose, type PoseSnapshot } from '../assets/character-model.ts';
import { PALETTE } from '../assets/palette.ts';
import type { CharacterPose } from '../assets/rig.ts';
import { add, angleOf, clamp, copy, fromAngle, lerpVec, scale, sub, type Vec2, vec } from '../core/math.ts';
import type { ZoneConfig } from '../config/index.ts';
import { type Act, type ActorState, actorAt, anchored, type CameraKey, cameraAt, type CameraView, type Cue, type Line, lineAt, type Script, staged, type TrackName, trackAt } from '../story/script.ts';
import type { World } from '../world/world.ts';
import type { CameraRig } from './camera-rig.ts';
import type { CharacterView } from './character-view.ts';
import { City } from './city.ts';
import type { Effects } from './effects.ts';
import { Extra, Flock, Prop, Snow } from './extras.ts';
import { NIGHT } from './memory.ts';
import type { PostProcess } from './post.ts';
import { ClockHand } from './vfx/clock-hand.ts';
import { Visitor } from './visitor.ts';
import type { ZoneView } from './zone-view.ts';

/** Tudo o que se pode mexer num plano. */
export interface Crew {
  world: World;
  scene: Scene;
  zone: ZoneView;
  camera: CameraRig;
  effects: Effects;
  post: PostProcess;
  sun: DirectionalLight;
  sky: HemisphereLight;
  lucius: CharacterView;
  /** Já se encontraram todos os pássaros de papel. */
  whole: boolean;
  onSound(name: string): void;
  onHush(on: boolean): void;
  onScore(name: string): void;
  /** Lucius troca de corpo, ou volta ao seu. */
  onUnbound(on: boolean): void;
}

/** Passo com que as pernas de Lucius acompanham o caminho. */
const WALK = 0.55;
/** Na memória o ponteiro anda mais devagar do que no jogo, para se ver a volta; e o que demora a apagar-se. */
const [LAP, AFTER] = [1, 0.7];

/** De onde se conta um guião, e para onde aponta o seu eixo z. */
function frameOf({ frame }: Script, { zone, player, boss }: World): [Vec2, number] | null {
  const along = (from: Vec2, to: Vec2): [Vec2, number] => [from, angleOf(sub(to, from))];
  const { road, exit, scenery } = zone as ZoneConfig;
  if (frame === 'start') return along(zone.playerStart, road[2] ?? exit);
  if (frame === 'exit') return [exit, angleOf(sub(road.at(-1)!, road.at(-2)!))];
  if (frame === 'dial') return along(scenery.dial, scenery.clock);
  if (frame === 'duel') return along((boss ?? player).pos, boss ? player.pos : exit);
  return frame === 'lucius' ? [{ ...player.pos }, player.facing] : null;
}

/** Põe um guião em cena. Não decide nada: em cada instante, aplica o que o guião diz. */
export class Cutscene {
  time = 0;
  readonly script: Script;
  readonly #crew: Crew;
  readonly #cues: Cue[];
  readonly #daylight: { sun: Color; sunStrength: number; sky: number };
  readonly #keys: CameraKey[];
  #city: City | null = null;
  #visitor: Visitor | null = null;
  readonly #cast: Extra[];
  readonly #props: Prop[];
  readonly #flock: Flock | null;
  readonly #snow: Snow | null;
  /** Pétalas por nascer: menos de uma de cada vez. */
  #owed = 0;
  #act: Act = 'stand';
  #shot: CameraView;

  constructor(raw: Script, crew: Crew) {
    const frame = frameOf(raw, crew.world);
    const placed = frame ? staged(raw, ...frame) : raw;
    const bonus = crew.whole ? placed.whole : undefined;
    const script = { ...placed, lines: [...placed.lines, ...(bonus?.lines ?? [])].sort((a, b) => a.at - b.at) };
    this.script = script;
    this.#crew = crew;
    this.#cues = [...(script.cues ?? [])].sort((a, b) => a.at - b.at);
    this.#daylight = { sun: crew.sun.color.clone(), sunStrength: crew.sun.intensity, sky: crew.sky.intensity };
    const { player, boss } = crew.world;
    // A cena pode apanhá-lo a correr ou a meio de uma esquiva.
    crew.world.halt();
    if (raw.frame === 'duel' && boss) {
      // Antes de lutar, olham um para o outro.
      boss.facing = angleOf(sub(player.pos, boss.pos));
      player.facing = angleOf(sub(boss.pos, player.pos));
    }
    this.#cast = [...(script.cast ?? []), ...(bonus?.cast ?? [])].map((extra) => new Extra(crew.scene, extra));
    this.#props = (script.props ?? []).map((prop) => new Prop(crew.scene, prop));
    this.#flock = script.flock ? new Flock(crew.scene, script.flock) : null;
    this.#snow = script.tracks?.snow ? new Snow(crew.scene) : null;
    this.#keys = anchored(script.camera, { lucius: { ...player.pos }, boss: { ...(boss ?? player).pos } });
    if (script.visitor) crew.scene.add((this.#visitor = new Visitor(script.visitor)).root);
    const last = script.lucius?.at(-1);
    // A câmara do jogo espera já no sítio onde o guião vai acabar.
    if (last) crew.camera.snapTo(vec(last.x, last.z));
    if (script.tracks?.city) {
      this.#city = new City(crew.world.zone);
      this.#city.onTick = () => this.#track('clock') > 0.5 && crew.onSound('tock');
      crew.scene.add(this.#city.root);
    }
    this.#shot = this.#frame();
    this.#stage(0);
  }

  get finished(): boolean {
    return this.time >= this.script.length;
  }

  get line(): Line | null {
    return lineAt(this.script.lines, this.time);
  }

  /** Se a passagem no fim da rua já se abriu. Sem indicação, é o jogo que o diz. */
  get opened(): boolean | null {
    return this.script.tracks?.open ? this.#track('open') > 0.5 : null;
  }

  /** Para onde a câmara olha: é aí que têm de estar as sombras e a poeira. */
  get focus(): CameraView {
    return this.#shot;
  }

  update(dt: number): void {
    this.time = Math.min(this.script.length, this.time + dt);
    while (this.#cues.length && this.#cues[0]!.at <= this.time) this.#perform(this.#cues.shift()!);
    this.#stage(dt);
  }

  /** Acaba agora, até a meio: fica tudo como o guião deixa no fim, e o jogo recebe o palco de volta. */
  finish(): void {
    const { camera, effects, sun, sky, zone, post, onHush } = this.#crew;
    this.time = this.script.length;
    this.#stage(0);
    this.#city?.dispose();
    this.#city = null;
    this.#visitor?.dispose();
    this.#visitor = null;
    for (const thing of [...this.#cast, ...this.#props]) thing.dispose();
    this.#flock?.dispose();
    this.#snow?.dispose();
    this.#crew.onUnbound(false);
    zone.present.visible = true;
    sun.color.copy(this.#daylight.sun);
    sun.intensity = this.#daylight.sunStrength;
    sky.intensity = this.#daylight.sky;
    post.dark = post.white = 0;
    camera.shoot(null);
    this.#crew.lucius.visible = this.#act !== 'hidden';
    if (this.script.lucius) effects.clear();
    onHush(false);
  }

  pose(pose: CharacterPose): CharacterPose {
    const mood = this.#track('mood');
    if (this.#act === 'hold') return { ...pose, mood, hand: 1 };
    return this.#act !== 'stand' && this.#act !== 'hidden' ? { ...pose, mood, action: this.#act, progress: 1, speed: 0 } : { ...pose, mood };
  }

  /** Os inimigos também obedecem ao guião, enquanto o combate não começa. */
  foePose(pose: CharacterPose): CharacterPose {
    const raise = this.#track('raise');
    return raise > 0 ? { ...pose, action: 'windup', attackId: this.script.gesture ?? 'hammer', progress: raise } : pose;
  }

  #track(name: TrackName, otherwise = 0): number {
    return trackAt(this.script.tracks?.[name], this.time, otherwise);
  }

  #frame(): CameraView {
    const { camera } = this.#crew;
    return cameraAt(this.#keys, this.time, camera.gameView, camera.filmSpread);
  }

  #stage(dt: number): void {
    const { camera, post, zone, sun, sky } = this.#crew;
    this.#shot = this.#frame();
    camera.shoot(this.#shot, dt);
    post.dark = this.#track('dark');
    post.white = this.#track('white');
    if (this.#city) {
      const past = this.#track('city') > 0.5;
      this.#city.root.visible = past;
      zone.present.visible = !past;
      const light = past ? NIGHT : this.#daylight;
      sun.color.copy(light.sun);
      sun.intensity = light.sunStrength;
      sky.intensity = light.sky;
      if (past) {
        this.#city.update(this.time, dt, {
          clock: this.#track('clock'), tear: this.#track('tear'), erase: this.#track('erase'), fall: this.#track('fall'), stranger: this.#track('stranger'),
        });
      }
    }
    this.#visitor?.show(this.#track('visitor'), this.time);
    for (const extra of this.#cast) extra.update(this.time, dt);
    for (const prop of this.#props) prop.update(this.time);
    this.#flock?.update(this.time);
    this.#drift(dt);
    this.#snow?.update(dt, this.#shot, this.#track('snow'), this.#track('wind', 1));
    for (const [at, act] of this.script.acts ?? []) if (this.time >= at) this.#act = act;
    if (this.script.lucius) this.#direct(actorAt(this.script.lucius, this.time));
  }

  /** Folhas e papéis que o vento traz ao fim da tarde, entre a câmara e quem fala. */
  #drift(dt: number): void {
    this.#owed += this.#track('drift') * dt * 9;
    const { x, y, z } = this.#shot;
    for (; this.#owed >= 1; this.#owed--) {
      const [across, up] = [(Math.random() - 0.5) * 5, Math.random() * 2.2];
      this.#crew.effects.particles.emit({
        at: { x: x + 1.6 + across * 0.6, y: y + up - 0.4, z: z - 1.2 - across * 0.6 }, shape: 'shard', count: 1, color: Math.random() < 0.5 ? 0xffdca0 : 0xf2c6ff, fade: 0xb79cff, force: 0.75,
        size: [0.022, 0.05], grow: 0.8, life: [3.2, 5], dir: { x: -1, y: -0.16, z: 0.75 }, spread: 0.18, speed: [0.45, 0.95], gravity: 0.05, swirl: 0.35,
      });
    }
  }

  #direct({ x, z, facing, vx, vz, act, haste }: ActorState): void {
    const { player } = this.#crew.world;
    copy(player.prevPos, copy(player.pos, vec(x, z)));
    const walking = Math.hypot(vx, vz) > 0.05;
    copy(player.velocity, walking ? scale(fromAngle(angleOf(vec(vx, vz))), player.config.moveSpeed * (WALK + (1 - WALK) * haste)) : vec());
    if (facing !== null) player.facing = facing;
    else if (walking) player.facing = angleOf(vec(vx, vz));
    this.#act = act;
    this.#crew.lucius.visible = act !== 'hidden';
  }

  #perform({ do: action, name = '', amount = 1, x = 0, z = 0 }: Cue): void {
    const { camera, effects: fx, world, onSound, onHush, onScore } = this.#crew;
    const at = world.player.pos;
    if (action === 'sound') onSound(name);
    if (action === 'hush') onHush(amount > 0);
    if (action === 'score') onScore(name);
    if (action === 'shake') camera.shake(amount);
    if (action === 'flash') fx.flash(at, 1.2, PALETTE.timeBright, 7 * amount, 0.5);
    if (action === 'shield') {
      [1.5, 2.3].forEach((radius, i) => fx.dial(at, 0.2 + i * 0.05, i ? PALETTE.gold : PALETTE.time, radius * amount, 1.7));
      fx.wave(at, 3.2 * amount, PALETTE.goldBright, PALETTE.gold, 0.8, { force: 0.7 });
      fx.particles.emit({ at: { x: at.x, y: 0.2, z: at.z }, shape: 'glow', count: 14, color: PALETTE.gold, fade: PALETTE.time, force: 1.3, size: [0.05, 0.13], grow: 0.3, life: [0.9, 1.6], radius: 1.4, speed: [0.2, 0.8], gravity: -1.6, swirl: 2 });
    }
    if (action === 'still') {
      fx.dome(at, 3.4 * amount, 3.2);
      fx.wave(at, 5, PALETTE.timeBright, PALETTE.time, 0.8);
      fx.sigil(at, { radius: 3.4 * amount, life: 3.4, rim: PALETTE.gold, core: PALETTE.time, draw: 0.1, fade: 0.2, spin: 0, pool: 0.6 });
    }
    if (action === 'unbound') {
      this.#crew.onUnbound(amount > 0);
      if (amount > 0) {
        const palm = { x: at.x, y: 1.3, z: at.z };
        fx.flash(at, 1.3, PALETTE.timeBright, 5, 0.5);
        fx.light(at, 2, 0x8fd8ff, 9, 13, 2.2);
        fx.wave(at, 7, 0xf2fbff, 0x8fd8ff, 1.3, { force: 0.8 });
        fx.ripple(at, 1.1, 9, 0.045, 1.1);
        fx.pillar(at, 0.9, 13, 0xf2fbff, 0x8fd8ff, 1.6, 0.9);
        fx.particles.emit({ at: palm, shape: 'shard', count: 70, color: 0xf2fbff, fade: 0x8fd8ff, force: 1.5, size: [0.05, 0.17], grow: 0.5, life: [1.2, 2.6], radius: 0.4, speed: [2, 8], drag: 3.4, gravity: -1.1, swirl: -1.4, flat: 0.5 });
      }
    }
    if (action === 'leap') this.#leap(vec(x, z));
    if (action === 'circle') this.#circle(4.1 * amount);
    if (action === 'toll') {
      const from = world.boss?.pos ?? at;
      fx.wave(from, 12 * amount, PALETTE.dangerBright, PALETTE.danger, 1.1, { force: 0.8 });
      fx.ripple(from, 2, 13 * amount, 0.04, 0.9);
      camera.shake(0.4 * amount);
    }
    if (action === 'build') {
      const home = this.#crew.zone.raise(name);
      if (home) {
        fx.pillar(home, 2.6, 9, PALETTE.timeBright, PALETTE.time, 1.5, 0.7);
        fx.wave(home, 8, PALETTE.goldBright, PALETTE.time, 1.1, { force: 0.8 });
        fx.light(home, 3, PALETTE.gold, 9, 15, 1.6);
        // As peças vêm de toda a parte para o sítio delas: é o tempo a andar para trás.
        fx.particles.emit({ at: { x: home.x, y: 1.4, z: home.z }, shape: 'shard', count: 60, color: PALETTE.goldBright, fade: PALETTE.time, force: 1.4, size: [0.1, 0.26], life: [0.5, 1], gather: [2.5, 6], flat: 0.8, swirl: 2, delay: [0, 0.35] });
      }
    }
    if (action === 'depart') this.#scatter(1);
    if (action === 'arrive') this.#scatter(-1);
  }

  /** O ponteiro dá uma volta inteira aos pés dele. */
  #circle(radius: number): void {
    const { effects: fx, world, scene } = this.#crew;
    const { pos, facing } = world.player;
    const hand = new ClockHand(radius, facing, { rim: PALETTE.gold, edge: PALETTE.timeBright, trail: PALETTE.time });
    hand.root.position.set(pos.x, 0, pos.z);
    scene.add(hand.root);
    fx.during(LAP + AFTER, (t) => {
      const time = t * (LAP + AFTER);
      const swept = Math.min(1, time / LAP) * Math.PI * 2;
      hand.show(swept, clamp((time - LAP) / AFTER, 0, 1), time);
      const tip = add(pos, scale(fromAngle(facing - swept), radius * 0.94));
      if (time < LAP) fx.particles.emit({ at: { x: tip.x, y: 0.85, z: tip.z }, shape: 'spark', count: 1, color: PALETTE.timeBright, fade: PALETTE.time, force: 1.6, size: [0.07, 0.15], life: [0.25, 0.5], speed: [1, 4], drag: 3 });
    }, () => hand.dispose());
    fx.during(LAP, () => {}, () => fx.wave(pos, radius * 1.3, PALETTE.timeBright, PALETTE.time, 0.6));
    fx.light(pos, 1.6, PALETTE.time, 6, radius * 2, LAP + 0.6);
  }

  /** Um Lucius de outro dia corre e aparece do outro lado, sem passar pelo meio. */
  #leap(to: Vec2): void {
    const { effects: fx, lucius, world } = this.#crew;
    const from = world.player.pos;
    const { body } = lucius.rig;
    body.updateWorldMatrix(true, true);
    const still = capturePose(body);
    const moved = (t: number): PoseSnapshot => {
      const pose = still.slice();
      const by = sub(lerpVec(from, to, t), from);
      for (let bone = 0; bone < pose.length; bone += 16) {
        pose[bone + 12]! += by.x;
        pose[bone + 14]! += by.z;
      }
      return pose;
    };
    [0.06, 0.16, 0.26].forEach((t, i) => fx.ghost(body, PALETTE.time, { pose: moved(t), delay: i * 0.09, life: 0.5, opacity: 0.8 }));
    fx.during(0.36, () => {}, () => {
      fx.streak(lerpVec(from, to, 0.28), to, 1, { core: PALETTE.timeBright, edge: PALETTE.time, thread: PALETTE.gold, width: 0.9 }, 0.5);
      fx.wave(to, 2.6, PALETTE.timeBright, PALETTE.time, 0.5);
      fx.sigil(to, { radius: 1.6, life: 1.2, rim: PALETTE.gold, core: PALETTE.time, draw: 0.2, fade: 0.5, spin: 3, pool: 0.8 });
      fx.ghost(body, PALETTE.gold, { pose: moved(1), life: 1.1, opacity: 1 });
    });
  }

  /** Lucius desfaz-se em ecos que sobem, ou junta-se a partir deles. */
  #scatter(way: 1 | -1): void {
    const { effects: fx, lucius, world } = this.#crew;
    const at = world.player.pos;
    const { body } = lucius.rig;
    body.updateWorldMatrix(true, true);
    const count = 9;
    for (let i = 0; i < count; i++) {
      const step = way > 0 ? i : count - 1 - i;
      const pose = capturePose(body);
      const [reach, angle] = [step * 0.34, step * 0.95];
      for (let bone = 0; bone < pose.length; bone += 16) {
        pose[bone + 12]! += Math.cos(angle) * reach;
        pose[bone + 13]! += step * 0.24;
        pose[bone + 14]! += Math.sin(angle) * reach;
      }
      fx.ghost(body, step % 2 ? PALETTE.violet : PALETTE.time, { pose, delay: i * 0.055, life: 0.6, opacity: 0.95 });
    }
    [1.3, 2.6, 4.4].forEach((radius, i) => fx.dial(at, 0.16 + i * 0.03, i === 1 ? PALETTE.time : PALETTE.gold, radius, 0.9 + i * 0.35));
    fx.flash(at, 1.1, PALETTE.goldBright, 9, 0.55);
    const core = { x: at.x, y: 1, z: at.z };
    fx.particles.emit({ at: core, shape: 'shard', count: 34, color: PALETTE.goldBright, fade: PALETTE.gold, force: 1.5, size: [0.06, 0.15], grow: 0.3, life: [0.8, 1.6], speed: [2, 7], drag: 2.4, gravity: -1.6, swirl: 2.5 });
    fx.particles.emit({ at: core, shape: 'spark', count: 30, color: PALETTE.timeBright, fade: PALETTE.time, force: 1.6, size: [0.08, 0.15], life: [0.35, 0.8], speed: [5, 14], drag: 4, flat: 0.6 });
    fx.wave(at, 6, PALETTE.timeBright, PALETTE.gold, 0.8);
    fx.light(at, 2.2, PALETTE.gold, 10, 11, 0.9);
    fx.ripple(at, 0.8, 6, 0.02, 0.7);
  }
}
