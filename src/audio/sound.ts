import type { AttackConfig } from '../config/index.ts';
import { clamp, distance, dot, sub, type Vec2, vec } from '../core/math.ts';
import data from '../data/audio.json' with { type: 'json' };
import view from '../data/view.json' with { type: 'json' };
import type { Enemy } from '../entities/enemy.ts';
import { closestOnSegment } from '../world/collision.ts';
import type { World } from '../world/world.ts';
import { type EffectName, Mixer, type PlayOptions } from './mixer.ts';
import { Bank } from './bank.ts';
import { type Mood, Music, soundOf, TRACKS } from './music.ts';
import type { Voice } from './voice.ts';

/** Em pausa, espera que o último clique acabe antes de adormecer o áudio. */
const SLEEP = 400;
/** Gestos que destrancam o áudio. No iPhone, só o levantar do dedo conta. */
const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];

const yaw = (view.camera.yaw * Math.PI) / 180;
/** Direita do ecrã no plano do chão, com a câmara rodada `yaw`. */
const SCREEN_RIGHT = vec(Math.cos(yaw), -Math.sin(yaw));

const WINDUPS: Record<AttackConfig['kind'], EffectName> = { cone: 'slashWindup', charge: 'lungeWindup', shot: 'bowDraw', blink: 'blinkOut', chimes: 'chimeCall' };
/** A voz de cada inimigo: `cast` em audio.json. */
const CAST = data.cast as Record<string, Partial<Record<'hit' | 'alert' | 'windup' | 'rush' | 'death' | 'step', string>>>;
/** Uma gravação, e quantos meios-tons acima ou abaixo dela fala esta pessoa. */
const SPEAKERS = data.speakers as unknown as Record<string, string | [clip: string, tone: number]>;
/** Cada golpe de cada arma tem o seu som. */
const BLOWS = data.blows as Record<string, string[]>;
/** Com o Quicken, a mesma lâmina passa mais depressa. */
const QUICK = 1.08;
/** A conta do Borrowed Time ouve-se subir: em ré menor, uma nota por golpe, até à oitava. */
const LADDER = [0, 3, 5, 7, 10, 12];
/** Um Collapse sem espera é só o rebentamento; um demorado precisa de mais fôlego. */
const [AT_ONCE, DRAWN_OUT] = [0.2, 1.5];
/** Os que põem círculos no chão só soam quando o círculo rebenta. */
const STRIKES: Partial<Record<AttackConfig['kind'], EffectName>> = { cone: 'slash', charge: 'lunge', shot: 'shot' };

/** Metade da largura da calçada. */
const PAVING = 2.2;

function onPaving({ road, scenery: { dial } }: World['zone'], pos: Vec2): boolean {
  if (distance(pos, dial) < dial.radius) return true;
  return road.some((a, i) => i > 0 && distance(pos, closestOnSegment(pos, road[i - 1]!, a)) < PAVING);
}

/** Os quatro segundos: cada um é mais uma nota do tema dela. O primeiro da lista é perdê-los. */
const COUNT = ['segundos-perdidos', 'segundo-um', 'segundo-dois', 'segundo-tres', 'segundo-quatro'];

/**
 * Liga os eventos do jogo aos sons e trata do que os browsers exigem ao áudio.
 * Se alguma coisa falhar, cala-se de vez: o jogo nunca para por causa do som.
 */
export class Sound {
  readonly #bank = new Bank(TRACKS);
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

  #beat = 0;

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
        this.#mixer = new Mixer(this.#ctx, this.#bank);
        this.#mixer.setVolumes(this.#hushed ? 0 : this.#volumes.music, this.#volumes.effects);
        this.#music = new Music(this.#mixer, this.#bank);
        if (this.#world) {
          this.#mixer.below = this.#world.zone.below ?? false;
          this.#music.enter(soundOf(this.#world.zone));
        }
        void this.#bank.load(this.#ctx);
      }
      if (this.#ctx.state !== 'running') this.#settle();
    });
  }

  attach(world: World): void {
    for (const off of this.#unsubscribe) off();
    this.#gestures.clear();
    this.#world = world;
    this.#safely(() => {
      this.#mixer?.reset();
      if (this.#mixer) this.#mixer.below = world.zone.below ?? false;
      this.#music?.enter(soundOf(world.zone));
    });

    const { events } = world;
    const { perfect } = world.player.config.dodge;
    this.#unsubscribe = [
      events.on('playerCast', ({ step, finisher }) => {
        const { arm } = world.player.bolt;
        this.#play(finisher ? 'finisher' : 'bolt', { clip: BLOWS[arm]?.[step], pitch: world.player.quickLeft > 0 ? QUICK : 1 });
      }),
      events.on('counted', ({ seconds }) => this.#play('counted', { clip: COUNT[seconds] ?? COUNT[0] })),
      events.on('looped', ({ turns }) => turns > 0 && this.#play('counted', { clip: COUNT[0] })),
      events.on('playerDodged', () => this.#play('dodge')),
      events.on('perfectDodge', () => {
        this.#safely(() => this.#mixer?.sink(perfect.slowDuration));
        this.#play('perfect', { duration: perfect.slowDuration });
      }),
      events.on('rewindStarted', () => this.#play('rewind', { duration: world.player.config.rewind.travel })),
      events.on('playerRewound', () => this.#play('rewindBurst')),
      events.on('skillUsed', ({ id }) => {
        const { stasis, collapse, hands } = world.player.abilities;
        if (id === 'stasis') this.#play(id, { duration: stasis.duration });
        else if (id === 'collapse') this.#collapse(collapse.windup);
        else this.#play(id, id === 'hands' && hands.orbit ? { clip: 'doze-a-roda' } : {});
      }),
      events.on('collapseAgain', ({ windup }) => this.#collapse(windup)),
      events.on('stasisEnded', ({ at }) => this.#play('stasisEnded', { ...this.#at(at), volume: 1 })),
      // A segunda linha é o eco da primeira.
      events.on('lanceFired', ({ again }) => this.#play('lanceFired', again ? { pitch: 1.12, volume: 0.75 } : {})),
      events.on('parried', () => this.#play('parried')),
      events.on('autumnTick', ({ at }) => this.#play('autumnTick', this.#at(at))),
      events.on('arrowTurned', ({ at }) => this.#play('arrowTurned', this.#at(at))),
      events.on('doubleBurst', ({ at }) => this.#play('doubleBurst', { ...this.#at(at), volume: 1 })),
      events.on('skillUsed', () => this.#play('effort')),
      events.on('debtGrew', ({ enemy }) => {
        const rung = LADDER[Math.min(enemy.debt?.hits ?? 1, LADDER.length) - 1]!;
        this.#play('owed', { ...this.#at(enemy.pos), pitch: 2 ** (rung / 12) });
      }),
      events.on('debtDue', ({ enemy, taken }) => {
        this.#play('due', { ...this.#at(enemy.pos), volume: 1 });
        if (taken) this.#play('taken', { ...this.#at(enemy.pos), volume: 1 });
      }),
      events.on('collapseBurst', ({ at }) => this.#play('collapseBurst', { ...this.#at(at), volume: 1 })),
      events.on('hazardStruck', ({ hazard }) => this.#play(hazard.leap ? 'blinkIn' : 'chime', this.#at(hazard.at))),
      events.on('trapSprung', ({ trap }) => this.#play('tock', { ...this.#at(trap.at), pitch: 1.6, volume: 1 })),
      events.on('handReady', () => this.#play('handReady')),
      events.on('handTaken', () => this.#play('handTaken')),
      events.on('handLet', () => this.#play('handLet')),
      events.on('handStruck', ({ at, struck, finisher }) => struck > 0 && this.#play('handStruck', { ...this.#at(at), ...(finisher ? { clip: 'mao-golpe-fecha' } : {}) })),
      events.on('handDenied', () => this.#play('denied')),
      events.on('neverBack', () => this.#play('denied')),
      events.on('stasisBroke', ({ at }) => this.#play('stasisBroke', { ...this.#at(at), volume: 1 })),
      events.on('memoryFound', () => this.#play('memory')),
      events.on('bossTurned', () => this.#play('turnBack')),
      events.on('manaDenied', () => this.#play('denied')),
      events.on('playerHurt', ({ amount }) => this.#play('hurt', { volume: clamp(0.75 + amount / 80, 0.75, 1.1) })),
      events.on('playerDied', () => {
        this.#play('fallen');
        this.#play('defeat');
      }),
      events.on('projectileEnded', ({ pos, reason, hostile }) => {
        if (reason === 'obstacle') this.#play('stone', this.#at(pos));
        if (reason === 'range' && !hostile) this.#play('fizzle', this.#at(pos));
      }),
      events.on('enemyAlerted', ({ enemy }) => this.#play('alert', { ...this.#at(enemy.pos), clip: CAST[enemy.config.model]?.alert })),
      events.on('enemyWindup', ({ enemy, attack }) => {
        const { windup: duration, trackFraction } = attack;
        const { windup: heave, rush } = CAST[enemy.config.model] ?? {};
        const clip = attack.kind === 'cone' ? heave : attack.kind === 'charge' ? (rush ?? heave) : undefined;
        this.#gesture(enemy, WINDUPS[attack.kind], { duration, lock: duration * trackFraction, clip });
      }),
      events.on('enemyStrike', ({ enemy, attack }) => {
        const duration = attack.kind === 'charge' ? attack.reach / attack.speed : undefined;
        const strike = enemy.config.boss && attack.kind === 'cone' ? 'hammer' : STRIKES[attack.kind];
        if (strike) this.#gesture(enemy, strike, { duration });
      }),
      events.on('enemyStunned', ({ enemy }) => this.#gesture(enemy, 'crash')),
      events.on('enemyHurt', ({ enemy, critical }) => {
        this.#play('hit', { ...this.#at(enemy.pos), ...(critical ? { clip: 'critico' } : {}) });
        this.#play('impact', { ...this.#at(enemy.pos), clip: CAST[enemy.config.model]?.hit });
      }),
      events.on('wardStruck', ({ enemy: { pos }, broke }) => {
        this.#play('stone', { ...this.#at(pos), pitch: 1.5 });
        if (broke) this.#play('stasisBroke', { ...this.#at(pos), clip: 'vidro-parte' });
      }),
      events.on('blowStopped', () => this.#play('stone', { pitch: 1.7 })),
      events.on('tolled', ({ at }) => this.#play('impact', { ...this.#at(at), pitch: 0.6 })),
      events.on('answered', ({ at }) => this.#play('impact', { ...this.#at(at), pitch: 1.3 })),
      events.on('enemySkipped', ({ to }) => this.#play('blinkIn', { ...this.#at(to), pitch: 1.35 })),
      events.on('enemyDied', ({ enemy }) => this.#gesture(enemy, 'death', { clip: CAST[enemy.config.model]?.death })),
      // Uma Fratura rasga-se; um portão destranca-se.
      events.on('zoneCleared', () => (world.zone.way ? (this.#play('chest', this.#at(world.zone.way.at)), this.#play('littleBell')) : this.#play('fracture'))),
      events.on('zoneCompleted', () => world.zone.way?.kind !== 'road' && this.#play('crossed')),
    ];
  }

  /** Uma vez por fotograma: marca a música que aí vem e solta o que já acabou de tocar. */
  update(): void {
    if (this.#ctx?.state !== 'running') return;
    // De mão dada ouve-se o relógio dele, e no fim corre.
    const left = this.#world?.player.cold.left ?? 0;
    const beat = Math.ceil(left < 3 ? left * 2 : left);
    if (beat !== this.#beat && beat > 0) this.#play('tock', { volume: 0.7 });
    this.#beat = beat;
    this.#safely(() => {
      this.#mixer!.sweep();
      this.#music!.update(this.#mood);
    });
  }

  get #mood(): Mood {
    const world = this.#world;
    if (!world) return 'calm';
    const { boss, phase } = world;
    if (phase === 'lost' || boss?.state === 'turning') return 'hush';
    if (boss && !boss.alive) return 'after';
    if (!world.inCombat) return 'calm';
    return boss && boss.phase > 1 ? 'second' : 'fight';
  }

  #collapse(windup: number): void {
    if (windup > AT_ONCE) this.#play('collapse', { duration: windup, ...(windup > DRAWN_OUT ? { clip: 'colapso-longo' } : {}) });
  }

  /** Um pé no chão. Quem não é Lucius só se ouve de perto. */
  step(model: string, pos: Vec2, effort: number): void {
    if (model === 'lucius') {
      const clip = this.#world && onPaving(this.#world.zone, pos) ? 'passo-pedra' : 'passo-erva';
      this.#play('step', { clip, volume: 0.45 + 0.55 * effort });
    } else this.#play('tread', { ...this.#at(pos), clip: CAST[model]?.step });
  }

  /** Quem fala numa cena tem uma voz, mesmo sem palavras. */
  speak(who: string | undefined): void {
    const voice = who && SPEAKERS[who];
    if (!voice) return;
    const [clip, tone] = typeof voice === 'string' ? [voice, 0] : voice;
    this.#play('speak', { clip, pitch: 2 ** (tone / 12) });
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
    this.#safely(() => this.#mixer?.setVolumes(on ? 0 : this.#volumes.music, this.#volumes.effects, 0.35));
  }

  /** A peça que uma cena pede. Sem nome, volta a música do lugar. */
  score(name: string | null): void {
    if (name) this.hush(false);
    this.#safely(() => this.#music?.lead(name));
  }

  /** Sons dos menus. Ouvem-se também em pausa, com o resto calado. */
  menu(name: 'click' | 'select' | 'page' | 'node' | 'equip' | 'craft'): void {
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
