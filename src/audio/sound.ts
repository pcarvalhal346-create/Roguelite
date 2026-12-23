import type { AttackConfig } from '../config/index.ts';
import { clamp, distance, dot, sub, type Vec2, vec } from '../core/math.ts';
import data from '../data/audio.json' with { type: 'json' };
import view from '../data/view.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';
import { type EffectName, Mixer, type PlayOptions } from './mixer.ts';
import { Music } from './music.ts';
import type { Voice } from './voice.ts';

/** Em pausa, espera que o último clique acabe antes de adormecer o áudio. */
const SLEEP = 400;
/** Gestos que destrancam o áudio. No iPhone, só o levantar do dedo conta. */
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

const yaw = (view.camera.yaw * Math.PI) / 180;
/** Direita do ecrã no plano do chão, com a câmara rodada `yaw`. */
const SCREEN_RIGHT = vec(Math.cos(yaw), -Math.sin(yaw));

const WINDUPS: Record<AttackConfig['kind'], EffectName> = { cone: 'slashWindup', charge: 'lungeWindup', shot: 'bowDraw', blink: 'blinkOut', chimes: 'chimeCall' };
/** Os que põem círculos no chão só soam quando o círculo rebenta. */
const STRIKES: Partial<Record<AttackConfig['kind'], EffectName>> = { cone: 'slash', charge: 'lunge', shot: 'shot' };

/**
 * Liga os eventos do jogo aos sons e trata do que os browsers exigem ao áudio.
 * Se alguma coisa falhar, cala-se de vez: o jogo nunca para por causa do som.
 */
export class Sound {
  #ctx: AudioContext | null = null;
  #mixer: Mixer | null = null;
  #music: Music | null = null;
  #world: World | null = null;
  #broken = false;
  #paused = false;
  #muted = false;
  #volumes = { music: 1, effects: 1 };
  #hushed = false;
  #sleep: ReturnType<typeof setTimeout> | undefined;
  #unsubscribe: (() => void)[] = [];
  /** O que cada inimigo está a fazer: se for interrompido, o som para com ele. */
  readonly #gestures = new Map<Enemy, Voice | null>();

  constructor() {
    for (const gesture of GESTURES) window.addEventListener(gesture, () => this.unlock(), true);
    document.addEventListener('visibilitychange', () => this.#settle());
  }

  /** Volumes de 0 a 1. */
  configure(muted: boolean, music: number, effects: number): void {
    const opened = this.#muted && !muted;
    this.#muted = muted;
    this.#volumes = { music, effects };
    this.#safely(() => this.#mixer?.setVolumes(this.#hushed ? 0 : music, effects));
    this.#settle();
    if (opened) this.unlock();
  }

  /** Em pausa só se ouvem os menus. */
  set paused(paused: boolean) {
    this.#paused = paused;
    this.#settle();
  }

  /** Cria ou acorda o áudio. Tem de correr dentro de um gesto do jogador. */
  unlock(): void {
    if (this.#muted || navigator.userActivation?.isActive === false) return;
    this.#safely(() => {
      if (!this.#ctx) {
        this.#ctx = new AudioContext();
        this.#mixer = new Mixer(this.#ctx);
        this.#mixer.setVolumes(this.#hushed ? 0 : this.#volumes.music, this.#volumes.effects);
        this.#music = new Music(this.#mixer);
      }
      if (this.#ctx.state !== 'running') this.#settle();
    });
  }

  attach(world: World): void {
    for (const off of this.#unsubscribe) off();
    this.#gestures.clear();
    this.#world = world;
    this.#safely(() => this.#mixer?.reset());

    const { events } = world;
    const { perfect } = world.player.config.dodge;
    this.#unsubscribe = [
      events.on('playerCast', () => this.#play('bolt')),
      events.on('playerDodged', () => this.#play('dodge')),
      events.on('perfectDodge', () => {
        this.#safely(() => this.#mixer?.sink(perfect.slowDuration));
        this.#play('perfect', { duration: perfect.slowDuration });
      }),
      events.on('rewindStarted', () => this.#play('rewind', { duration: world.player.config.rewind.travel })),
      events.on('playerRewound', () => this.#play('rewindBurst')),
      events.on('skillUsed', ({ id }) => {
        const { stasis, collapse } = world.player.abilities;
        this.#play(id, id === 'shift' ? undefined : { duration: id === 'stasis' ? stasis.duration : collapse.windup });
      }),
      events.on('collapseBurst', ({ at }) => this.#play('collapseBurst', { ...this.#at(at), volume: 1 })),
      events.on('hazardStruck', ({ hazard }) => this.#play(hazard.leap ? 'blinkIn' : 'chime', this.#at(hazard.at))),
      events.on('memoryFound', () => this.#play('memory')),
      events.on('bossTurned', () => this.#play('turnBack')),
      events.on('manaDenied', () => this.#play('denied')),
      events.on('playerHurt', ({ amount }) => this.#play('hurt', { volume: clamp(0.75 + amount / 80, 0.75, 1.1) })),
      events.on('playerDied', () => this.#play('fallen')),
      events.on('projectileEnded', ({ pos, reason, hostile }) => {
        if (reason === 'obstacle') this.#play('stone', this.#at(pos));
        if (reason === 'range' && !hostile) this.#play('fizzle', this.#at(pos));
      }),
      events.on('enemyAlerted', ({ enemy }) => this.#play('alert', this.#at(enemy.pos))),
      events.on('enemyWindup', ({ enemy, attack }) => {
        const { windup: duration, trackFraction } = attack;
        this.#gesture(enemy, WINDUPS[attack.kind], { duration, lock: duration * trackFraction });
      }),
      events.on('enemyStrike', ({ enemy, attack }) => {
        const duration = attack.kind === 'charge' ? attack.reach / attack.speed : undefined;
        const strike = enemy.config.boss && attack.kind === 'cone' ? 'hammer' : STRIKES[attack.kind];
        if (strike) this.#gesture(enemy, strike, { duration });
      }),
      events.on('enemyStunned', ({ enemy }) => this.#gesture(enemy, 'crash')),
      events.on('enemyHurt', ({ enemy }) => this.#play('hit', this.#at(enemy.pos))),
      events.on('enemyDied', ({ enemy }) => this.#gesture(enemy, 'death')),
      events.on('zoneCleared', () => this.#play('fracture')),
      events.on('zoneCompleted', () => this.#play('crossed')),
    ];
  }

  /** Uma vez por fotograma: marca a música que aí vem e solta o que já acabou de tocar. */
  update(): void {
    if (this.#ctx?.state !== 'running') return;
    this.#safely(() => {
      this.#mixer!.sweep();
      this.#music!.update(this.#world?.inCombat ?? false);
    });
  }

  #play(name: EffectName, options?: PlayOptions): Voice | null {
    // Com o áudio parado o relógio dele não anda: os sons ficavam em fila e saíam todos juntos.
    if (this.#ctx?.state !== 'running') return null;
    return this.#safely(() => this.#mixer!.play(name, options)) ?? null;
  }

  /** Um inimigo faz uma coisa de cada vez: a nova cala a anterior. */
  #gesture(enemy: Enemy, name: EffectName, options?: PlayOptions): void {
    this.#safely(() => this.#gestures.get(enemy)?.stop(this.#ctx!.currentTime));
    this.#gestures.set(enemy, this.#play(name, { ...options, ...this.#at(enemy.pos) }));
  }

  /** De que lado do ecrã vem, e a que distância. */
  #at(pos: Vec2): PlayOptions {
    const { width, reach, far } = data.stereo;
    const listener = this.#world!.player.pos;
    return {
      pan: clamp(dot(sub(pos, listener), SCREEN_RIGHT) / reach, -1, 1) * width,
      volume: 1 / (1 + (distance(pos, listener) / far) ** 2),
    };
  }

  /** Corta o que ainda está a soar, menos a música. */
  silence(): void {
    this.#safely(() => this.#mixer?.reset());
  }

  /** Som de uma cutscene, sem lugar no mundo. */
  cue(name: EffectName): void {
    this.#play(name);
  }

  /** Cala a música, para o silêncio também contar. */
  hush(on: boolean): void {
    this.#hushed = on;
    this.#safely(() => this.#mixer?.setVolumes(on ? 0 : this.#volumes.music, this.#volumes.effects));
  }

  /** Sons dos menus. Ouvem-se também em pausa, com o resto calado. */
  menu(name: 'click' | 'select'): void {
    this.#safely(() => {
      if (this.#muted || !this.#ctx) return;
      this.#wake();
      this.#mixer!.play(name);
      this.#settle();
    });
  }

  /** Põe o áudio de acordo com o estado do jogo. Parado de vez, não gasta bateria. */
  #settle(): void {
    this.#safely(() => {
      if (!this.#ctx) return;
      clearTimeout(this.#sleep);
      const audible = !this.#muted && !document.hidden;
      this.#mixer!.open(!this.#paused, audible);
      if (audible && !this.#paused) this.#wake();
      else this.#sleep = setTimeout(() => void this.#ctx?.suspend().catch(() => {}), SLEEP);
    });
  }

  #wake(): void {
    // Recusado fora de um gesto: o próximo toque volta a tentar.
    void this.#ctx?.resume().catch(() => {});
  }

  #safely<T>(action: () => T): T | undefined {
    if (this.#broken) return undefined;
    try {
      return action();
    } catch {
      this.#broken = true;
      clearTimeout(this.#sleep);
      void this.#ctx?.close().catch(() => {});
      this.#ctx = null;
      return undefined;
    }
  }
}
