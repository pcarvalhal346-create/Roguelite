import { Color, type DirectionalLight, type HemisphereLight, type Scene } from 'three';
import { capturePose } from '../assets/character-model.ts';
import { PALETTE } from '../assets/palette.ts';
import type { CharacterPose } from '../assets/rig.ts';
import { angleOf, copy, fromAngle, scale, vec } from '../core/math.ts';
import { type Act, type ActorState, actorAt, cameraAt, type CameraView, type Cue, type Line, lineAt, type Script, type TrackName, trackAt } from '../story/script.ts';
import type { World } from '../world/world.ts';
import type { CameraRig } from './camera-rig.ts';
import type { CharacterView } from './character-view.ts';
import { City } from './city.ts';
import type { Effects } from './effects.ts';
import type { PostProcess } from './post.ts';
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
  onSound(name: string): void;
  onHush(on: boolean): void;
}

/** Na cidade de antes era noite, e a luz vinha das janelas. */
const NIGHT = { sun: new Color(0x8c9cff), sunStrength: 1.15, sky: 1.05 };
/** Passo com que as pernas de Lucius acompanham o caminho. */
const WALK = 0.55;

/** Põe um guião em cena. Não decide nada: em cada instante, aplica o que o guião diz. */
export class Cutscene {
  time = 0;
  readonly script: Script;
  readonly #crew: Crew;
  readonly #cues: Cue[];
  readonly #daylight: { sun: Color; sunStrength: number; sky: number };
  #city: City | null = null;
  #act: Act = 'stand';
  #shot: CameraView;

  constructor(script: Script, crew: Crew) {
    this.script = script;
    this.#crew = crew;
    this.#cues = [...(script.cues ?? [])].sort((a, b) => a.at - b.at);
    this.#daylight = { sun: crew.sun.color.clone(), sunStrength: crew.sun.intensity, sky: crew.sky.intensity };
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
    const { camera, effects, sun, sky, zone, post, lucius, onHush } = this.#crew;
    this.time = this.script.length;
    this.#stage(0);
    this.#city?.dispose();
    this.#city = null;
    zone.present.visible = true;
    sun.color.copy(this.#daylight.sun);
    sun.intensity = this.#daylight.sunStrength;
    sky.intensity = this.#daylight.sky;
    post.dark = post.white = 0;
    camera.shoot(null);
    lucius.visible = this.#act !== 'hidden';
    if (this.script.lucius) effects.clear();
    onHush(false);
  }

  pose(pose: CharacterPose): CharacterPose {
    const mood = this.#track('mood');
    return this.#act !== 'stand' && this.#act !== 'hidden' ? { ...pose, mood, action: this.#act, progress: 1, speed: 0 } : { ...pose, mood };
  }

  #track(name: TrackName, otherwise = 0): number {
    return trackAt(this.script.tracks?.[name], this.time, otherwise);
  }

  #frame(): CameraView {
    const { camera } = this.#crew;
    return cameraAt(this.script.camera, this.time, camera.gameView, camera.filmSpread);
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
    if (this.script.lucius) this.#direct(actorAt(this.script.lucius, this.time));
  }

  #direct({ x, z, facing, vx, vz, act }: ActorState): void {
    const { player } = this.#crew.world;
    copy(player.prevPos, copy(player.pos, vec(x, z)));
    const walking = Math.hypot(vx, vz) > 0.05;
    copy(player.velocity, walking ? scale(fromAngle(angleOf(vec(vx, vz))), player.config.moveSpeed * WALK) : vec());
    if (facing !== null) player.facing = facing;
    else if (walking) player.facing = angleOf(vec(vx, vz));
    this.#act = act;
    this.#crew.lucius.visible = act !== 'hidden';
  }

  #perform({ do: action, name = '', amount = 1 }: Cue): void {
    const { camera, effects: fx, world, onSound, onHush } = this.#crew;
    const at = world.player.pos;
    if (action === 'sound') onSound(name);
    if (action === 'hush') onHush(amount > 0);
    if (action === 'shake') camera.shake(amount);
    if (action === 'flash') fx.flash(at, 1.2, PALETTE.timeBright, 7 * amount, 0.5);
    if (action === 'shield') {
      [1.5, 2.3].forEach((radius, i) => fx.dial(at, 0.2 + i * 0.05, i ? PALETTE.gold : PALETTE.time, radius * amount, 1.7));
      fx.wave(at, 3.2 * amount, PALETTE.goldBright, PALETTE.gold, 0.8, { force: 0.7 });
      fx.particles.emit({ at: { x: at.x, y: 0.2, z: at.z }, shape: 'glow', count: 14, color: PALETTE.gold, fade: PALETTE.time, force: 1.3, size: [0.05, 0.13], grow: 0.3, life: [0.9, 1.6], radius: 1.4, speed: [0.2, 0.8], gravity: -1.6, swirl: 2 });
    }
    if (action === 'depart') this.#scatter(1);
    if (action === 'arrive') this.#scatter(-1);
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
