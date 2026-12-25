import { FIRST, NAMED, SOURCES } from './world/harvest.ts';
import { calls, gathered, keep, listen, standingOf } from './campaign/promises.ts';
import { Sound } from './audio/sound.ts';
import { across, ALL_BIRDS, arrival, birdText, chapters, common, evenfall, handAt, linkOf, oathOf, type Place, placeOf, priorOf, regions, residents, story, twisted, unwritten } from './campaign/atlas.ts';
import { sign, type Stamp } from './campaign/calendar.ts';
import { asideOf, saidOf, TELLING, tellingRules } from './campaign/telling.ts';
import { calledBy, dyeOf, earned, type Honor } from './honors.ts';
import { type Closing, closeHour, dropHour, floorsOf, type Hour, hourRules, doorHour, hourZone, lentAt } from './campaign/hours.ts';
import { baseLucius, configFor, easier, type ErrandConfig, gameConfig, type Gate, type SkillId, TRIALS, trialAfter, type Whisper } from './config/index.ts';
import { Controls } from './controls/controls.ts';
import { FixedLoop } from './core/loop.ts';
import { add, angleOf, dot, fromAngle, normalize, scale, sub, vec, type Vec2 } from './core/math.ts';
import { better, equip, forfeit, type Hero, newHaul, outfitOf, plainlyBetter, pocket, scrap } from './hero/hero.ts';
import { crackChance } from './hero/items.ts';
import { Journey, type Spoils } from './hero/journey.ts';
import happenings from './data/happenings.json' with { type: 'json' };
import hourly from './data/hours.json' with { type: 'json' };
import view from './data/view.json' with { type: 'json' };
import type { EffectName } from './audio/mixer.ts';
import type { Enemy } from './entities/enemy.ts';
import type { PlayerIntent } from './entities/player.ts';
import { GameView } from './rendering/game-view.ts';
import { RehearsalView, type Showing } from './rendering/rehearsal-view.ts';
import { keeps } from './core/storage.ts';
import { bestTime, chaptersDone, complete, copyOfSaves, isOpen, isOver, keepMap, keptAt, loadAll, loadCopy, loadOther, newProgress, newTelling, nextPlace, noStats, type Progress, saveProgress, setBestTime, siteOf, spentHere, staysPut, sumStats, visitsTo } from './progress.ts';
import { Settings, type SettingsData, SHAKE_AMOUNT, VOLUME_STEPS } from './settings.ts';
import { ColdVoice } from './story/cold-voice.ts';
import { STORY } from './story/index.ts';
import { recounted, type Script, staged } from './story/script.ts';
import { type Note, pin, tally, trackOf, watchBoard } from './campaign/notes.ts';
import { noteLegend, writeMemoir } from './memoir.ts';
import { GIFTS } from './combat/gifts.ts';
import { conversation, type Direction } from './story/talk.ts';
import { raising, wholeAgain } from './story/works.ts';
import { buy, type Ware, waresOf } from './hero/stall.ts';
import { stageOf, STAGES, whole, workOf } from './hero/works.ts';
import { peopled, rebuilt } from './campaign/evenfall.ts';
import { nellIsHome } from './hero/guests.ts';
import { ask, hand } from './ui/files.ts';
import { Cinema } from './ui/cinema.ts';
import { el } from './ui/dom.ts';
import { materials } from './ui/engraving.ts';
import { Folio, type FolioPage } from './ui/folio/folio.ts';
import type { StallInfo } from './ui/folio/stall.ts';
import { Prompt } from './ui/prompt.ts';
import { Talk } from './ui/talk.ts';
import { Hud } from './ui/hud.ts';
import { lessonsEarned, recollect } from './hero/arts.ts';
import { handHint, type Lesson, rideHint, Screens, skillHint } from './ui/screens.ts';
import { TouchPad } from './ui/touch-pad.ts';
import { type Projector, WorldLabels } from './ui/world-labels.ts';
import { gateOf, insideOf } from './worldgen/passage.ts';
import { onwards } from './world/tasks.ts';
import { type Trail, World } from './world/world.ts';

type Mode = 'title' | 'story' | 'playing' | 'paused' | 'ended';

/** Tempo entre morrer e o ecrã aparecer: deixa ver o que aconteceu. */
const DEFEAT_DELAY = 1.1;
/** A que distância da saída param para falar, em metros. */
const ASIDE = 6.5;
const VICTORY_DELAY = 0.35;
/** Ao fim de quantas quedas seguidas no mesmo sítio se propõe uma dificuldade mais branda. */
const STUCK = 3;
/** Teclas do caderno. */
const FOLIO_KEYS: Record<string, FolioPage> = { KeyI: 'gear', KeyC: 'weave', KeyK: 'arts', KeyO: 'workshop', KeyN: 'atlas', KeyB: 'town', KeyJ: 'journal' };

/** Junta simulação, desenho, controlos e interface, e decide em que modo o jogo está. */
export class Game {
  world: World;
  readonly view: GameView;
  readonly #host: HTMLElement;
  readonly #controls: Controls;
  readonly #hud: Hud;
  readonly #labels: WorldLabels;
  readonly #talk: Talk;
  readonly #prompt: Prompt;
  readonly #pad: TouchPad;
  readonly #screens: Screens;
  readonly #folio = new Folio();
  /** A habilidade que se está a ver no caderno, e o palco dela, montado da primeira vez que faz falta. */
  #showing: Showing | null = null;
  #rehearsal: RehearsalView | null = null;
  #opened = false;
  readonly #cinema = new Cinema();
  readonly #settings: Settings;
  readonly #loop: FixedLoop;
  readonly #sound = new Sound();
  #mode: Mode = 'title';
  /** Paragem curta nos impactos fortes. */
  #freeze = 0;
  /** O último golpe de um combate vê-se devagar. */
  #slow = { left: 0, time: 1, pace: 1 };
  /** Quantos caíram desde que este combate começou. */
  #felled = 0;
  /** Uma cena à espera de que se veja o guardião cair. */
  #soon: { left: number; run: () => void } | null = null;
  #endDelay = 0;
  /** Quantas vezes seguidas ele caiu no mesmo sítio. */
  #stuck = { at: '', times: 0 };
  /** O que usou desde que entrou aqui, e a última lição que levou. */
  #used = { skill: false, rewind: false };
  #moral: Lesson | undefined;
  #resized = true;
  /** Cutscenes já vistas desde o título: repetir uma tentativa não repete a história. */
  readonly #told = new Set<string>();
  #afterStory: (skipped: boolean) => void = () => {};
  #progress: Progress = newProgress();
  /** O que este sítio larga a mais. */
  #spoils: Spoils = {};
  /** Subiu de nível há pouco: o aviso espera pelo fim da cena ou do combate. */
  #grown = 0;
  #older = 0;
  /** Um guardião ensinou-lhe qualquer coisa: diz-se um pouco depois de chegar ao sítio seguinte. */
  #lesson = false;
  #taughtIn = 0;
  /** Feitos acabados de fazer, à espera de sossego. */
  #honors: Honor[] = [];

  constructor(host: HTMLElement, overrides: Partial<SettingsData> = {}) {
    this.#host = host;
    this.#settings = new Settings(overrides);
    this.#screens = new Screens(this.#settings);
    this.world = this.#titleWorld();

    const canvas = el('canvas');
    host.append(canvas);
    this.view = new GameView(canvas, this.world);
    const projector: Projector = {
      worldToScreen: (pos, height) => this.view.camera.worldToScreen(pos, height),
      positionOf: (enemy) => this.view.positionOf(enemy),
    };
    this.#hud = new Hud(projector);
    this.#labels = new WorldLabels(projector);
    this.#pad = new TouchPad(projector);
    this.#talk = new Talk(projector);
    this.#prompt = new Prompt(projector);
    this.#prompt.onUse = () => this.#controls.open();
    this.#talk.onOpen = (page, who) => (page === 'stall' ? this.#homeStall() : this.#openFolio(page, who));
    this.#talk.errandOf = (who) => {
      const { stage, place } = standingOf(this.#progress, who);
      const label = { new: 'Hear Them Out', road: `Set Out: ${place?.name}`, found: 'Show What You Found', waiting: '', over: '' }[stage];
      if (label) return { label, calls: calls(this.#progress, who) };
      // Depois do fim, Tick quer ouvir tudo outra vez.
      const { hours, telling, told } = this.#progress;
      return who === 'tick' && isOver(this.#progress) && hours.told ? { label: TELLING.name, calls: telling + told === 0 } : null;
    };
    this.#talk.onErrand = (who) => this.#attend(who);
    this.#talk.isWhole = (who) => stageOf(this.#progress.hero, who) >= STAGES;
    host.append(materials(), this.#labels.root, this.#talk.root, this.#prompt.root, this.#hud.root, this.#pad.root, this.#hud.chart.sheet, this.#cinema.root, this.#screens.root, this.#folio.root);

    this.#controls = new Controls(canvas, this.#pad.root);
    this.#controls.onPause = () => {
      if (this.#mode === 'story') this.#endStory(true);
      else if (this.#folio.open) this.#closeFolio();
      else this.#screens.back() || this.#togglePause();
    };
    this.#hud.onSatchel = () => this.#openFolio();
    this.#hud.onWear = (item) => {
      if (this.#mode !== 'playing' || !equip(this.hero, item.id)) return false;
      this.#sound.menu('equip');
      this.#hud.fresh = false;
      this.#retune();
      this.#save();
      return true;
    };
    this.#hud.onSay = (who) => this.#sound.speak(who);
    this.#folio.onClose = () => this.#closeFolio();
    this.#folio.onPortrait = (at) => (this.view.camera.portrait = at);
    this.#folio.onRehearse = (show) => this.#rehearse(show);
    this.#labels.verdict = (item) => (scrap(this.hero, item) ? 'scrap' : better(this.hero, item) ? 'better' : 'worse');
    this.#folio.onSound = (name) => this.#sound.menu(name === 'denied' ? 'select' : name);
    this.#folio.onChange = () => {
      this.#retune();
      this.#save();
    };
    this.#folio.onWorks = (who) => this.#raise(who);
    this.#folio.onTravel = (place, floor, paradoxes) => {
      this.#folio.close();
      this.#goTo(place, floor, paradoxes);
    };
    this.#folio.onEnter = (hour) => {
      this.#folio.close();
      this.#enterHour(hour);
    };
    this.#folio.onPrize = () => {
      this.#folio.close();
      this.#award(null);
    };
    this.#folio.onTell = () => {
      this.#folio.close();
      this.#save();
      // Primeiro pede-se-lha; e só depois ele a começa.
      this.#converse('tick', TELLING.opening, { kind: 'ask' }, () => {
        this.#told.clear();
        this.play(newTelling(this.#sofar));
      });
    };
    this.#folio.onSwitch = () => {
      const other = loadOther(this.#progress);
      if (!other) return;
      this.#folio.close();
      this.#save();
      this.#told.clear();
      this.play(other);
    };
    this.#cinema.onSkip = () => this.#endStory(true);
    this.view.onSound = (name) => this.#sound.cue(name as EffectName);
    this.#cinema.onLine = (who) => this.#sound.speak(who);
    this.view.onHush = (on) => this.#sound.hush(on);
    this.view.onScore = (name) => this.#sound.score(name);
    this.#controls.onFocusLost = () => this.#mode === 'playing' && this.#pause();
    this.#controls.onDeviceChange = (touch) => host.classList.toggle('touch', touch);
    this.#controls.useTouch(matchMedia('(pointer: coarse)').matches);
    // Rodar o ecrã tira os dedos de cima dos botões, e nem sempre o sistema o diz.
    matchMedia('(orientation: portrait)').addEventListener('change', () => this.#controls.release());

    // Ao rodar um telemóvel a janela avisa antes de ter o tamanho novo; o elemento só avisa quando já o tem.
    const resized = () => (this.#resized = true);
    window.addEventListener('resize', resized);
    new ResizeObserver(resized).observe(host);

    this.#loop = new FixedLoop({
      update: (dt) => this.#update(dt),
      render: (alpha, dt) => this.#render(alpha, dt),
    });
    this.#screens.onSound = (name) => this.#sound.menu(name);
    this.#hud.chart.onAsk = () => this.#toggleMap();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && (this.#mode === 'playing' || this.#hud.chart.open)) {
        e.preventDefault();
        if (!e.repeat) this.#toggleMap();
        return;
      }
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyM') this.#toggleSound();
      if (e.code === 'KeyG' && this.#mode === 'playing') this.#hud.wear();
      const page = FOLIO_KEYS[e.code];
      if (!page) return;
      if (this.#hud.chart.open) this.#toggleMap();
      if (this.#folio.open && this.#folio.page === page) this.#closeFolio();
      else if (this.#folio.open || this.#mode === 'playing') this.#openFolio(page);
    });
    this.#settings.onChange(({ difficulty, sound, music, effects, quality, shake, damageNumbers }) => {
      this.#sound.configure(!sound, music / VOLUME_STEPS, effects / VOLUME_STEPS);
      this.view.qualityChoice = quality;
      this.view.camera.shakeScale = SHAKE_AMOUNT[shake];
      this.#labels.showDamage = damageNumbers;
      this.world.trial = trialAfter(difficulty, this.#fallsHere);
    });
    this.#enterTitle();
  }

  readonly #voice = new ColdVoice();
  /** Já se explicou como se dá a mão? */
  #taught = false;
  /** O veado já se apresentou nesta sessão, e Lucius já se lembrou de para quem o fez. */
  #presented = false;
  #recognized = false;
  /** Quantas ovelhas já chamou pelo nome. */
  #named = 0;
  #fedAt = 0;

  get mode(): Mode {
    return this.#mode;
  }

  get hero(): Hero {
    return this.#progress.hero;
  }

  get progress(): Progress {
    return this.#progress;
  }

  get #place(): Place {
    return placeOf(this.#progress.place)!;
  }

  /** Guarda o que se ganhou, e a última sala que ficou em paz. */
  #save(): void {
    this.#progress.trail = this.world.trail;
    // Os feitos contam com o que se gastou neste sítio, mas apontam-se no que fica.
    const now = this.#sofar;
    this.#honors.push(...earned(now));
    saveProgress(now);
  }

  #dress(): void {
    const dye = dyeOf(this.#progress);
    this.view.dress({ ...this.hero.worn, ...(dye ? { dye } : {}) });
  }

  /** Lucius mudou de nível, de equipamento ou de grelha a meio da partida. */
  #retune(): void {
    this.world.player.retune(outfitOf(this.hero, baseLucius));
    this.world.player.arm(this.hero.arts.slots);
    this.#dress();
    this.#hud.showHero(this.hero);
  }

  #openFolio(page?: FolioPage, who?: string, stall?: StallInfo): void {
    if (this.#mode !== 'playing' && !this.#folio.open) return;
    if (this.#mode === 'playing') this.#setMode('paused');
    this.#hud.fresh = false;
    this.#hud.withdraw();
    this.#folio.show({ progress: this.#progress, settled: !this.world.inCombat && this.#place.kind !== 'dungeon' && !this.#hour, calm: !this.world.inCombat, ...(stall ? { stall } : {}) }, page, null, who);
  }

  /** Mostra uma habilidade a ser usada, por uma janela no caderno. O jogo fica como estava. */
  #rehearse(show: Showing | null): void {
    if (!show && this.#rehearsal?.on) {
      this.#rehearsal.hide();
      this.view.wake();
    }
    this.#showing = show;
  }

  #drawRehearsal(show: Showing, frameDt: number): void {
    if (!this.#rehearsal) {
      // Primeiro aparece a página, e só depois se monta o palco.
      if (this.#showing === show && !this.#opened) {
        this.#opened = true;
        return;
      }
      this.#rehearsal = new RehearsalView(this.view, this.hero, show);
      this.#host.append(this.#rehearsal.root);
    }
    const { view, labels } = this.#rehearsal;
    labels.showDamage = this.#labels.showDamage;
    view.camera.shakeScale = this.view.camera.shakeScale;
    this.#rehearsal.show(this.hero, show);
    this.#rehearsal.render(frameDt);
  }

  #closeFolio(): void {
    this.#folio.close();
    this.#setMode('playing');
  }

  start(): void {
    this.#loop.start();
  }

  /** Entra na campanha onde `from` disser; sem nada, começa do princípio. */
  play(from: Partial<Progress> = {}, quietly = false, by: Gate | null = null): void {
    this.#progress = { ...newProgress(), ...from };
    saveProgress(this.#progress);
    const { floor, trail, above, cleared, birds, run, hero } = this.#progress;
    // Numa gruta não há memórias: as que se contam são as de cima.
    const recalled = above ? 0 : this.#progress.recalled;
    const place = this.#place;
    const hour = this.#hour;
    const { telling } = this.#progress;
    const { zone, legend } = hour ? { zone: hourZone(hour, floor), legend: undefined } : siteOf(this.#progress, place, above !== null);
    const trial = trialAfter(this.#settings.data.difficulty, this.#fallsHere);
    const again = tellingRules(place, telling);
    const { rules, luck } = hour ? hourRules(hour) : twisted(run?.paradoxes ?? []);
    this.#spoils = { luck: luck + trial.luck + again.luck, ...(legend ? { legend } : {}), ...(hour ? { deep: true, crack: crackChance(hour.depth) } : again.crack ? { deep: true, crack: again.crack } : {}) };
    const hand = handAt(this.#progress.story, telling);
    // O que se juntou num sítio leva-se para o seguinte; quem cai começa de mão vazia.
    const charge = this.world.phase === 'lost' ? 0 : this.world.player.cold.charge;
    const rode = this.world.player.mount.riding;
    this.world = new World({ ...configFor(peopled(rebuilt(zone, hero.works), hero), hero), rules: { ...again.rules, ...rules, gifts: (again.rules.gifts ?? 0) + (rules.gifts ?? 0) + trial.gifts }, found: birds, ...(hand ? { hand } : {}) }, recalled, trail);
    this.world.trial = trial;
    // A primeira vez já vem cheia: acabou de a aceitar.
    const fresh = hand === 'cold' && handAt(this.#progress.story - 1, telling) !== 'cold';
    if (hand) this.world.player.cold.charge = fresh ? 1 : charge;
    // Para trás e para os lados vai-se a qualquer sítio onde a história já tenha chegado.
    const prior = priorOf(place);
    this.world.open = !above && prior !== null && isOpen(prior, this.#progress);
    this.world.roads = new Set(above ? [] : (zone.sides ?? []).map(({ place: to }) => to).filter((to) => isOpen(placeOf(to)!, this.#progress)));
    this.world.bound = regions.find(({ chapter }) => chapter === nextPlace(this.#progress).chapter)?.id ?? null;
    this.world.roam = !above && linkOf(place) !== null && (cleared[place.id] ?? 0) > 0;
    if (by) this.world.enter(by);
    const { mount } = this.world.player;
    mount.known = !hour && isOpen(evenfall, this.#progress);
    // Quem passa de um mapa para o outro montado, montado chega.
    mount.riding = by !== null && rode && mount.known && mount.outdoors;
    // No fundo de uma masmorra não se procura a saída: pede-se.
    this.world.leavable = zone.hollow || (hour ? zone.below === true && floor + 1 >= floorsOf(hour) : place.kind === 'dungeon' && floor + 1 >= place.floors);
    this.view.warm = hand === 'warm';
    this.view.attach(this.world);
    this.#attach();
    this.#freeze = this.#felled = this.#slow.left = 0;
    this.#soon = null;
    if (by) this.#haze(false);
    else this.#veil();
    this.#screens.close();
    // No primeiro sítio de cada capítulo, Tick diz o que muda desta vez.
    const reached = this.#progress.story;
    const aside = again.luck && !trail && !above && story[reached] === place && story[reached - 1]?.chapter !== place.chapter ? asideOf(telling, place.chapter) : null;
    const { story: scenes, name, objective, chapter } = this.world.zone;
    // Quem recomeça a meio já viu a chegada.
    this.#tell(recalled || trail || cleared[place.id] ? undefined : scenes.start, () => {
      if (place === evenfall && isOver(this.#progress) && !this.#progress.hours.told) return this.#wake();
      if (place === evenfall && isOver(this.#progress) && telling > this.#progress.told) return this.#retell();
      if (!quietly) this.#hud.announce(name, trail?.passed ? 'Nothing’s changed here.' : objective, chapter);
      if (aside) this.#hud.whisper({ text: `Tick: ${saidOf(aside)}` });
      this.#introduce();
    });
  }

  /** Tock apresenta-se no primeiro sítio aberto por onde Lucius passa, e nunca mais depois de ele o montar. */
  #introduce(): void {
    const { mount } = this.world.player;
    if (this.#progress.rides || this.#presented || !mount.known || !mount.outdoors || this.world.peaceful) return;
    this.#presented = true;
    this.#hud.announce('Tock', rideHint(this.#host.classList.contains('touch')), 'Something is waiting for you out there');
  }

  get #spot(): string {
    const { floor, trail } = this.#progress;
    return `${this.#place.id} ${floor} ${trail?.passed ?? false}`;
  }

  /** Quantas vezes seguidas já caiu onde está. */
  get #fallsHere(): number {
    return this.#stuck.at === this.#spot ? this.#stuck.times : 0;
  }

  /** À terceira vez seguida no mesmo sítio, propõe a dificuldade abaixo: uma dica no meio das outras ninguém a apanhava. */
  #mercy(): { ease?: { name: string; pick(): void }; lesson?: Lesson } {
    this.#stuck = { at: this.#spot, times: this.#fallsHere + 1 };
    const lesson = this.#teach();
    const softer = easier(this.#settings.data.difficulty);
    if (this.#stuck.times < STUCK || !softer) return lesson ? { lesson } : {};
    const pick = () => {
      this.#settings.set('difficulty', softer);
      this.restart();
    };
    return { ease: { name: TRIALS[softer].name, pick }, lesson: 'softer' };
  }

  /** O que lhe faltou nesta tentativa. A mesma lição nunca vem duas vezes seguidas: entre elas, uma dica das outras. */
  #teach(): Lesson | undefined {
    const wanted: Lesson[] = [
      ...(this.world.player.skills.size > 0 && !this.#used.skill ? ['skills' as const] : []),
      ...(easier(this.#settings.data.difficulty) ? [] : ['softened' as const]),
      ...(this.#used.rewind ? [] : ['rewind' as const]),
    ];
    this.#moral = wanted.find((lesson) => lesson !== this.#moral);
    return this.#moral;
  }

  /** Volta à última sala que ficou em paz. O tempo perdido também conta. */
  restart(): void {
    this.play({ ...this.#sofar, trail: this.world.trail });
  }

  /** Segue para outro sítio do mapa. */
  #goTo(place: Place, floor = 0, paradoxes: string[] = [], haul = newHaul()): void {
    // Quem parte pelo próprio pé leva o que tinha à volta.
    if (this.world.player.alive) this.world.collect();
    if (this.world.phase !== 'won') this.#keep(this.world.trail?.passed ?? false);
    // Um mapa que ficou a meio espera por ele; um que já se atravessou é outro da próxima vez.
    const kept = this.#kept(place);
    this.play({ ...this.#sofar, place: place.id, floor, recalled: 0, trail: kept?.passed ? null : kept, above: null, run: place.kind === 'dungeon' ? { paradoxes, haul } : null });
  }

  #kept(place: Place | null): Trail | null {
    if (!place || !staysPut(place)) return null;
    const kept = keptAt(this.#progress, place);
    // O campo à volta da cidade torna a crescer.
    return place === common && kept?.times !== visitsTo(place, this.#progress.cleared) ? null : kept;
  }

  /** Guarda o mapa onde está, tal como fica: quem lá voltar encontra tudo na mesma. */
  #keep(passed: boolean): void {
    const place = this.#place;
    const { above, trail, cleared } = this.#progress;
    const now = above ? { ...above, below: this.world.trail! } : this.world.trail;
    // O bosque do princípio tem memórias pelo caminho, e não se volta a atravessar.
    if (!staysPut(place) || !now?.chart || story[1] === place || place === story[0]) return;
    keepMap(this.#progress, place, { ...now, times: (above ?? trail)?.times ?? visitsTo(place, cleared), ...(passed ? { passed } : {}) });
  }

  /** Vai a pé para o mapa ao lado. `by`: por que portão saiu deste. */
  #goOn(next: Place, by: Gate, kept = this.#kept(next)): void {
    const stairs = next.kind === 'dungeon';
    this.play(
      { ...this.#sofar, place: next.id, floor: 0, recalled: 0, trail: kept, above: null, run: stairs ? { paradoxes: [], haul: newHaul() } : null }, false, stairs || !gateOf(this.world.zone, by)?.reach ? null : arrival(this.#place, next, by),
    );
  }

  /** Atravessa um mapa que já tinha acabado, ou volta atrás. */
  #cross(by: Gate): void {
    const gate = gateOf(this.world.zone, by);
    const next = across(this.#place, by);
    this.world.collect();
    this.world.mark(gate ? insideOf(gate) : undefined);
    this.#keep(this.world.trail?.passed ?? false);
    if (next) this.#goOn(next, by);
    else this.#goHome();
  }

  /** Desce à gruta deste mapa. O que ficou lá em cima espera por ele. */
  #descend(at: Vec2): void {
    this.world.mark(at);
    const above = this.world.trail!;
    this.play({ ...this.#sofar, above, trail: above.below ?? null });
  }

  /** Volta à luz: a meio, para tornar a descer depois, ou com a gruta vencida. */
  #climb(done: boolean): void {
    const { above, ...rest } = this.#sofar;
    const { below: _, ...trail } = above!;
    if (done) trail.chart!.hollow = true;
    this.world.mark(this.world.zone.playerStart);
    this.play({ ...rest, above: null, trail: done ? trail : { ...trail, below: this.world.trail! } }, true);
  }

  /** Para onde se vai quando não há mais nada a fazer aqui: casa, se já houver uma. */
  #goHome(): void {
    this.#goTo(isOpen(evenfall, this.#progress) ? evenfall : nextPlace(this.#progress));
  }

  /** Volta ao título. O que se gastou nesta tentativa conta na mesma. */
  #leave(): void {
    this.#save();
    this.#enterTitle();
  }

  /** A história acabou: fica já guardada em casa, que é no ecrã do fim que mais se fecha um jogo. */
  #settle(): void {
    this.#honors.push(...earned(this.#progress));
    saveProgress({ ...this.#progress, place: evenfall.id, floor: 0, recalled: 0, trail: null, above: null, run: null });
  }

  /** O que se guarda neste instante: o que já estava, mais o que se gastou neste sítio. */
  get #sofar(): Progress {
    const { hours, stats } = this.#progress;
    const { time, rewinds } = this.world.stats;
    // Quem está a entrar numa ainda não gastou lá nada.
    const now = this.#hour ? { ...this.#hour, time: this.#hour.time + time, rewinds: this.#hour.rewinds + rewinds } : hours.now;
    return { ...this.#progress, stats: sumStats(stats, this.world.stats), hours: { ...hours, now } };
  }

  /** A noite por acabar em que está, se estiver numa. */
  get #hour(): Hour | null {
    return this.#place === unwritten ? this.#progress.hours.now : null;
  }

  #enterHour(hour: Hour): void {
    this.#progress.hours.now = hour;
    this.hero.borrowed = [];
    this.#goTo(unwritten);
  }

  /** Um andar feito: leva-se uma coisa emprestada e desce-se. No último, a noite acaba. */
  #dawn(hour: Hour): void {
    const { floor, hours } = this.#progress;
    if (floor + 1 < floorsOf(hour)) {
      this.#setMode('paused');
      return this.#screens.lent(lentAt(hour, floor, this.hero.borrowed), hour, floor, ({ id }) => {
        this.hero.borrowed.push(id);
        this.#goTo(unwritten, floor + 1);
      });
    }
    const { calendar } = this.#progress;
    const signed = hour.page !== undefined && calendar.pages[hour.page] !== undefined;
    const closing = closeHour(hours, this.hero, signed);
    const stamps = hour.page ? sign(calendar, closing.hour) : null;
    this.#grown += closing.levels;
    this.#older += closing.years;
    const noted = signed ? [] : tally(this.#progress.board, 'nights');
    this.#goTo(evenfall);
    this.#award(closing, () => noted.forEach((note) => this.#noted(note)), stamps);
  }

  /** O que ficou de uma noite: escolhe-se uma coisa só. Quem fechar o jogo a meio encontra tudo na mesma. */
  #award(closing: Closing | null, then: () => void = () => {}, stamps: readonly Stamp[] | null = null): void {
    const { hours, stats } = this.#progress;
    this.#setMode('paused');
    this.#screens.award(hours.prize, closing, { hours, rewinds: stats.rewinds, worn: this.hero.worn, page: closing?.hour.page ? this.#progress.calendar.pages[closing.hour.page]! : null, stamps }, (item) => {
      hours.prize = [];
      if (!item) {
        this.#save();
        this.#resume();
        return then();
      }
      noteLegend(this.#progress.memoir, item);
      // Com a mala cheia fica lá na mesma: isto não se desfaz em pó.
      this.hero.bag.push(item);
      this.#save();
      this.#resume();
      this.#hud.fresh = true;
      this.#hud.found({ at: this.world.player.pos, tier: item.tier, items: [item], gain: {} });
      this.#sound.cue('relic');
      this.view.gain(this.world.player.pos, item.rarity);
      then();
    });
  }

  /** Está feito o que um papel do quadro pedia. */
  #noted(note: Note): void {
    this.#save();
    this.#sound.cue('page');
    this.#hud.announce('That’s One Off the Board', `${trackOf(note)}.`, 'The tenth hour of the Atlas');
  }

  /** Uma porta que alguém deixou aberta num mapa: dá para uma noite que não se escolhe. */
  #stepIn(place: string): void {
    const { hours } = this.#progress;
    const enter = () => this.#enterHour(doorHour(hours, place));
    // Primeiro leva-se o que ficou da última.
    if (hours.prize.length > 0) this.#award(null, enter);
    else enter();
  }

  /** Caiu numa noite por acabar: do que ele tinha para trazer, perde-se uma parte. */
  #stumble(): void {
    if (!this.#hour) return;
    this.#hour.falls++;
    this.#save();
  }

  /** Larga a noite a meio. Essa já não volta. */
  #abandon(): void {
    dropHour(this.#progress.hours, this.hero);
    this.#goTo(evenfall);
  }

  /** Depois do fim, Maren diz-lhe o que ficou por fazer. Só acontece uma vez, a quem chega a casa. */
  #wake(): void {
    const { hours } = this.#progress;
    this.#converse('maren', hourly.waking, { kind: 'kept', theme: true }, () => {
      hours.told = true;
      pin(this.#progress.board);
      this.#save();
      this.#hud.announce(hourly.name, 'Open the Atlas. They’re at the ninth hour.', 'After the end');
      this.#sound.cue('littleBell');
    });
  }

  /** Contou-a até ao fim. Tick tem reparos a fazer. */
  #retell(): void {
    this.#converse('tick', TELLING.closing, { kind: 'kept', theme: true }, () => {
      this.#progress.told = this.#progress.telling;
      this.#save();
      this.#hud.announce('The End, Again', 'The nights and the board are right where you left them.', TELLING.name);
      this.#sound.cue('littleBell');
    });
  }

  /** Um sítio acabou: a história anda, a descida continua, ou volta-se a casa. */
  #advance(): void {
    if (this.world.zone.hollow) return this.#climb(true);
    const place = this.#place;
    const link = linkOf(place);
    if (link) {
      this.world.collect();
      this.world.mark(insideOf(this.world.zone.way!));
      this.#keep(true);
    }
    this.#progress = this.#sofar;
    Object.assign(this.world.stats, noStats());
    if (this.#hour) return this.#dawn(this.#hour);
    // Há um sítio com um segundo andar que não é uma descida.
    if (place.kind === 'story' && this.#progress.floor + 1 < place.floors) return this.#goTo(place, this.#progress.floor + 1);
    const { advanced, chapter, first } = complete(this.#progress, place);
    if (first && place.boss) [this.#lesson, this.#taughtIn] = [true, 6];
    // Um capítulo novo é outra estrada.
    if (chapter) this.#progress.road = {};
    // Dentro de um capítulo segue-se a pé. O que já se tinha atravessado antes volta a encher-se de gente.
    if (link) {
      const kept = this.#kept(link.next);
      return this.#goOn(link.next, 'way', kept?.passed ? null : kept);
    }
    if (place.whose) return this.#bringBack(place, place.whose);
    if (place.kind === 'dungeon') return this.#landing(place, advanced);
    if (advanced && this.#progress.story === story.length) {
      this.#settle();
      this.#veil();
      this.#end(VICTORY_DELAY);
    } else if (advanced && !chapter) this.#goTo(nextPlace(this.#progress));
    else {
      this.#goHome();
      const back = chapter ? residents[chaptersDone(this.#progress.story)] : null;
      const resident = this.world.zone.haven?.residents.find(({ model }) => model === back);
      if (resident) this.#hud.announce('Evenfall', `${resident.name} has come home.`, chapters[place.chapter]!.title);
    }
  }

  /** Encontrou tudo o que lhe pediram: volta a casa, e quem pediu está à porta. */
  #bringBack(place: Place, who: string): void {
    const fresh = gathered(this.#progress, place);
    // Quem veio com ele ouve-o já ali.
    if (fresh && this.world.zone.company) return this.#thank(who, () => this.#goHome());
    this.#goHome();
    if (fresh) this.#thank(who);
  }

  /** O fundo de um andar: descer mais, com o que se traz em risco, ou subir com tudo. */
  #landing(place: Place, advanced: boolean): void {
    const { floor, run } = this.#progress;
    const { paradoxes, haul } = run!;
    this.#setMode('paused');
    this.#screens.landing(
      { place: place.name, floor: floor + 1, needed: advanced ? 0 : Math.max(0, place.floors - (this.#progress.cleared[place.id] ?? 0)), advanced, items: this.hero.bag.filter(({ id }) => haul.items.includes(id)), dust: haul.dust },
      {
        deeper: () => this.#goTo(place, floor + 1, paradoxes, haul),
        leave: () => (advanced ? this.#goTo(nextPlace(this.#progress)) : this.#goHome()),
      },
    );
  }

  /** Caiu, ou desistiu, dentro de uma masmorra: metade do que trazia fica lá em baixo. */
  #drop(): number {
    const { run } = this.#progress;
    if (!run) return 0;
    const lost = forfeit(this.hero, run.haul, Math.random);
    this.world.trail = null;
    this.#save();
    return lost;
  }

  /** O fim de um combate: com vários, o último cai devagar; um guardião, mais ainda. */
  #linger({ config, group }: Enemy): void {
    const { slowMotion } = view;
    this.#felled++;
    if (config.boss) this.#slowDown(slowMotion.boss);
    if (this.world.inCombat || this.world.waiting.some((spawn) => spawn.group === group)) return;
    if (!config.boss && this.#felled >= slowMotion.group.kills) {
      this.#slowDown(slowMotion.group);
      this.view.camera.lean(0.06, 0.9);
    }
    this.#felled = 0;
  }

  #slowDown({ pace, time }: { pace: number; time: number }): void {
    this.#slow = { left: time, time, pace };
  }

  /** Mostra uma cutscene, se houver e ainda não se viu, e só depois segue o jogo. */
  #tell(name: string | undefined, then: () => void): void {
    this.#soon = null;
    this.#afterStory = then;
    if (!name || this.#told.has(name)) {
      this.#setMode('playing');
      then();
      return;
    }
    this.#told.add(name);
    this.#show(recounted(STORY[name]!, this.#sofar.stats.rewinds), then);
  }

  #show(script: Script, then: () => void): void {
    this.#afterStory = then;
    this.view.whole = ALL_BIRDS.every((id) => this.#progress.birds.includes(id));
    this.view.play(script);
    // Uma cena que continua noutra; quem salta a primeira salta tudo.
    if (script.next) this.#afterStory = (skipped) => (skipped ? then() : this.#tell(script.next, then));
    this.#setMode('story');
    this.#cinema.open(this.view.cutscene!);
  }

  /** Fala com alguém de Evenfall. O que se diz e onde se vai depois está em `promises.json`. */
  #attend(who: string): void {
    const { stage, episode, place } = standingOf(this.#progress, who);
    if (stage === 'found') this.#thank(who);
    if (stage === 'road') this.#goTo(place!);
    if ((stage === 'over' || stage === 'waiting') && who === 'tick') this.#openFolio('atlas', who);
    if (stage !== 'new') return;
    this.#converse(who, episode!.ask, { kind: 'ask' }, () => {
      listen(this.#progress, who);
      this.#save();
      this.#talk.refresh();
      this.#hud.announce(place!.name, place!.objective, episode!.name);
    });
  }

  /** Entrega o que encontrou, ouve o que faltava ouvir, e fica com o que lhe dão. */
  #thank(who: string, then: () => void = () => {}): void {
    const { episode, index } = standingOf(this.#progress, who);
    const { kept: said, echo, flock } = episode!;
    this.#converse(who, said, { kind: 'kept', theme: index > 1, echo, flock }, () => {
      const thanks = keep(this.#progress, who, Math.random)!;
      then();
      const { items, gain, tier, levels, heirloom } = thanks;
      this.#grown += levels;
      this.#hud.found({ at: this.world.player.pos, tier, items, gain });
      if (items.length) this.#hud.fresh = true;
      this.#retune();
      this.#save();
      this.#talk.refresh();
      this.#sound.cue(heirloom ? 'relic' : 'loot');
      const { name, text } = oathOf(who)!.heirloom;
      if (heirloom) this.#hud.announce(name, text, 'Yours now, for good');
      else this.#hud.announce(episode!.name, 'Promise kept.', '');
    });
  }

  /** A cidade ganha mais um pedaço, e quem lá mora diz o que tem a dizer. */
  #raise(who: string): void {
    const { hero } = this.#progress;
    const { homes, residents } = this.world.zone.haven!;
    const home = homes.find((one) => one.who === who)!;
    const { name, at } = residents.find(({ model }) => model === who)!;
    const heading = (home.facing * Math.PI) / 180;
    const step = workOf(who)!.stages[stageOf(hero, who) - 1]!;
    this.#retune();
    this.#save();
    this.#closeFolio();
    const x = dot(sub(at, home.at), fromAngle(heading + Math.PI / 2));
    this.#show(staged(raising({ who, name, eyes: this.view.eyesOf(who), x }, step.line), home.at, heading), () => {
      this.view.settleWorks(hero.works);
      this.#talk.refresh();
      this.#hud.announce(workOf(who)!.name, step.name, 'Evenfall');
      if (whole(hero)) this.#show(wholeAgain, () => this.#hud.announce('Evenfall', 'Every light is on.', 'Home'));
    });
  }

  /** Uma conversa filmada: à porta de casa de quem fala, ou no fim do passeio com quem veio com ele. */
  #converse(who: string, said: readonly string[], direction: Direction, then: () => void): void {
    const { zone } = this.world;
    const resident = zone.haven?.residents.find(({ model }) => model === who);
    // Sem casa, param a meio do adro, de lado para a fenda, com o céu por trás.
    const back = normalize(sub(zone.road.at(-2)!, zone.exit));
    let at: Vec2 = add(zone.exit, scale(back, ASIDE));
    let heading = angleOf(vec(-back.z, back.x));
    if (resident) [at, heading] = [resident.at, (resident.facing * Math.PI) / 180];
    else this.view.seat(at, heading);
    this.#show(staged(conversation(said, { name: who, eyes: this.view.eyesOf(who) }, direction), at, heading), then);
  }

  #endStory(skipped = false): void {
    if (this.#mode !== 'story') return;
    if (skipped) {
      this.#sound.silence();
      this.#veil();
    }
    // A música de uma cena acaba com ela. A da última fica.
    if (skipped || !this.view.cutscene?.script.lingers) this.#sound.score(null);
    this.view.cut();
    this.#cinema.close();
    this.#setMode('playing');
    this.#afterStory(skipped);
  }

  /** A imagem do título é a própria zona: Lucius à espera diante do relógio partido. */
  #titleWorld(): World {
    const { x, z, facing } = view.title.player;
    const world = new World({ ...gameConfig, zone: { ...gameConfig.zone, playerStart: { x, z }, enemies: [] } });
    world.player.facing = facing;
    return world;
  }

  #enterTitle(): void {
    this.world = this.#titleWorld();
    this.view.attach(this.world);
    this.view.camera.pose();
    this.#attach();
    this.#veil();
    this.#told.clear();
    this.#setMode('title');
    const saves = loadAll();
    this.#screens.title({
      start: () => {
        this.#told.clear();
        this.play();
      },
      saves: saves.map((saved) => ({ place: placeOf(saved.place)!.name, chapter: chapters[(story[saved.story] ?? story.at(-1)!).chapter]!.name, called: calledBy(saved), telling: saved.telling, resume: () => {
        this.#told.clear();
        this.play(saved);
      } })),
      record: bestTime(),
      copies: {
        kept: keeps(),
        make: saves.length ? async () => {
          const copy = copyOfSaves();
          return copy !== null && hand(copy.name, copy.text);
        } : undefined,
        load: async () => {
          const loaded = loadCopy(await ask('.json,application/json'));
          if (loaded) this.#enterTitle();
          return loaded;
        },
      },
    });
  }

  /** De um mapa para o outro passa-se por dentro da névoa: fecha-se à saída, e abre-se já do outro lado. */
  #haze(closing: boolean): void {
    for (const old of this.#host.querySelectorAll('.haze')) old.remove();
    const haze = el('div', `haze ${closing ? 'closing' : 'opening'}`);
    haze.style.setProperty('--haze', this.view.haze);
    if (!closing) haze.addEventListener('animationend', () => haze.remove());
    this.#host.append(haze);
  }

  /** O corte entre cenas passa por um instante de tinta. */
  #veil(): void {
    const veil = el('div', 'veil');
    veil.addEventListener('animationend', () => veil.remove());
    this.#host.append(veil);
  }

  #toggleSound(): void {
    this.#settings.set('sound', !this.#settings.data.sound);
    if (this.#settings.data.sound) this.#sound.menu('click');
  }

  #attach(): void {
    const { events } = this.world;
    this.#hud.attach(this.world);
    this.#host.classList.toggle('peaceful', this.world.peaceful);
    this.#host.classList.toggle('last', this.world.last !== null);
    this.#labels.attach(this.world);
    this.#sound.attach(this.world);
    this.#screens.hero = this.world.player;
    this.#used = { skill: false, rewind: false };
    events.on('skillUsed', () => (this.#used.skill = true));
    events.on('rewindStarted', () => (this.#used.rewind = true));
    for (const id of this.world.player.recalled) recollect(this.hero, id);
    this.#screens.handed = this.world.player.cold.known;
    this.#fedAt = 0;
    this.#hud.showHero(this.hero);
    this.#dress();
    this.#hud.fresh = false;
    // Sai-se a pé de qualquer sítio, também da cidade.
    this.world.events.on('leaving', () => this.#haze(true));
    this.world.events.on('crossed', ({ by }) => this.#cross(by));
    if (!this.world.peaceful) this.#travel();
    this.#talk.attach(this.world);
    const { story, memories, turn } = this.world.zone;
    const recalled = (id: SkillId) => {
      recollect(this.hero, id);
      return () => this.#hud.announce(this.world.player.abilities[id].name, skillHint(id, this.world.player.slots.indexOf(id), this.#host.classList.contains('touch')), 'You remember');
    };
    const freeze = (seconds: number) => () => (this.#freeze = Math.max(this.#freeze, seconds));
    events.on('enemyDied', ({ enemy }) => {
      freeze(view.hitStop.kill)();
      this.#linger(enemy);
    });
    events.on('playerHurt', freeze(view.hitStop.hurt));
    events.on('enemyStunned', freeze(view.hitStop.stun));
    events.on('collapseBurst', freeze(view.hitStop.collapse));
    events.on('debtDue', ({ hits, taken }) => (taken || hits > 3) && freeze(view.hitStop.collapse)());
    events.on('playerRewound', ({ struck }) => struck && freeze(view.hitStop.stun)());
    events.on('playerDied', () => {
      this.#stumble();
      this.#end(DEFEAT_DELAY);
    });
    events.on('parMissed', () => {
      this.#sound.cue('tock');
      this.#hud.whisper({ text: 'There goes the bell. Still worth finishing.' });
    });
    events.on('followed', () => {
      this.#sound.cue('tear');
      this.#hud.whisper({ text: 'Footsteps. Behind me.' });
    });
    events.on('memoryFound', ({ memory }) => {
      this.#progress = { ...this.#progress, recalled: memories.indexOf(memory) + 1 };
      this.#save();
      this.#tell(memory.story, recalled(memory.skill));
    });
    events.on('bossTurned', () => (turn || !this.#progress.cleared[this.#place.id]) && this.#tell(story.turn, turn ? recalled(turn.skill) : () => {}));
    events.on('bossMet', ({ enemy }) => !enemy.optional && !this.#progress.cleared[this.#place.id] && this.#tell(story.meet, () => {}));
    events.on('keepsakeFound', ({ keepsake: { name, text }, left }) => {
      const total = this.world.zone.keepsakes!.length;
      this.#save();
      this.#sound.cue('gather');
      this.#hud.paper(text, total - left, total, name);
    });
    events.on('timeRanOut', () => this.#end(DEFEAT_DELAY));
    events.on('zoneCleared', () => {
      if (this.world.zone.hollow) return this.#hud.announce('Quiet Down Here', this.world.chests.length ? 'Open every chest, and you can go.' : 'You can go whenever you’re ready.');
      const run = () => this.#hour ? this.#hud.announce(this.#progress.floor + 1 < floorsOf(this.#hour) ? 'Quiet Again' : 'Eight O’Clock', this.#progress.floor + 1 < floorsOf(this.#hour) ? 'The stairs are open.' : 'It finally rang. Go home.') : this.#place.whose ? this.#hud.announce(...onwards(this.world.zone).opened) : this.#tell(this.#progress.cleared[this.#place.id] ? undefined : story.open, () => this.#hud.announce(...onwards(this.world.zone).opened));
      // Primeiro vê-se o guardião cair.
      if (this.world.boss && !this.world.boss.alive) this.#soon = { left: view.slowMotion.scene, run };
      else run();
    });
    events.on('birdFound', ({ bird }) => {
      this.#progress.birds = ALL_BIRDS.filter((id) => id === bird.id || this.#progress.birds.includes(id));
      this.#save();
      this.#sound.cue('gather');
      this.#hud.paper(birdText(bird.id, chaptersDone(this.#progress.story)), this.#progress.birds.length, ALL_BIRDS.length);
    });
    events.on('whispered', (thought) => this.#hud.whisper(thought));
    const tell = (said: Whisper | null) => said && this.#hud.whisper(said);
    const { player } = this.world;
    const done = chaptersDone(this.#progress.story);
    const teach = () => {
      if (this.#taught || player.cold.charge < 1) return;
      this.#taught = true;
      this.#hud.announce('Take My Hand', handHint(this.#host.classList.contains('touch')), 'It’s ready');
    };
    events.on('mounted', () => {
      const rides = ++this.#progress.rides;
      // Primeiro só estranha. Depois de se lembrar dela, já sabe para quem o fez.
      if (rides === 1) this.#hud.whisper({ text: 'He kneels before I ask. He knows me. I don’t know why.' });
      else if (done >= 5 && !this.#recognized) this.#hud.whisper({ text: 'She wanted a deer that wouldn’t run away from her. So I built one.' });
      if (done >= 5) this.#recognized = true;
    });
    events.on('mountDenied', ({ why }) => why === 'roof' && this.#hud.whisper({ text: 'No sky in here. He’ll wait outside.' }));
    events.on('handReady', teach);
    // Da primeira vez já vem cheia: explica-se quando aparecer alguém para combater.
    events.on('enemyAlerted', teach);
    events.on('handTaken', () => {
      this.#taught = true;
      freeze(view.hitStop.collapse)();
      tell(this.#voice.taken(done));
    });
    events.on('handLet', ({ chosen }) => player.alive && tell(this.#voice.let(done, chosen)));
    events.on('neverBack', () => tell(this.#voice.back()));
    events.on('handFed', () => {
      if (this.world.stats.time < this.#fedAt) return;
      this.#fedAt = this.world.stats.time + 6;
      tell(this.#voice.fed());
    });
    events.on('gateReached', () => this.#mode === 'playing' && this.#openFolio('atlas'));
    events.on('zoneCompleted', () => this.#tell(this.#progress.cleared[this.#place.id] ? undefined : story.end, () => this.#advance()));
  }

  /** A partida conta para Lucius: experiência, saque e recolha. */
  #travel(): void {
    const journey = new Journey(this.hero, Math.random, this.#spoils);
    journey.onFind = (find) => {
      const { run } = this.#progress;
      if (run) pocket(run.haul, find.items, find.gain, find.tier);
      this.#hud.found(find, find.items.filter((item) => plainlyBetter(this.hero, item)));
      const best = Math.max(-1, ...find.items.map(({ rarity }) => rarity));
      if (best >= 0) this.#hud.fresh = true;
      this.#sound.cue('loot');
      this.view.gain(find.at, best);
      this.#save();
    };
    journey.onTrade = (trade, level) => this.#hud.learnt(trade, level);
    this.#hud.work.practice = (trade) => this.hero.trades[trade] ?? 0;
    journey.onLevel = (levels) => {
      this.#grown += levels;
      this.#retune();
      // Subir de nível cura: é um bom momento, e sente-se logo.
      this.world.player.heal(Infinity);
    };
    journey.onYear = (years) => {
      this.#older += years;
      this.world.player.heal(Infinity);
    };
    journey.attach(this.world);
    // Da primeira vez que alguém mostra o que sabe fazer, Lucius repara.
    if (this.#progress.hours.told) watchBoard(this.#progress.board, this.world, (note) => this.#noted(note));
    writeMemoir(this.#progress.memoir, this.world, (gift) => this.#hud.whisper({ text: `${GIFTS[gift].name}. ${GIFTS[gift].text}` }), ({ text }) => {
      this.#sound.cue('page');
      this.#hud.whisper({ text });
      this.#save();
    });
    const { events } = this.world;
    events.on('enemyDied', () => this.#hud.showHero(this.hero));
    events.on('gathered', ({ node: { source } }) => {
      this.#sound.cue('gatherNode');
      const { trade } = SOURCES[source];
      if ((this.hero.trades[trade] ?? 0) <= 1) this.#hud.whisper({ text: FIRST[trade] });
      else if (source === 'woolback' && chaptersDone(this.#progress.story) >= 5 && this.#named < NAMED.length) this.#hud.whisper({ text: NAMED[this.#named++]! });
    });
    events.on('chestOpened', () => this.#sound.cue('chest'));
    events.on('dropFell', ({ drop: { item } }) => item.rarity >= 2 && this.#sound.cue('relic'));
    this.#wander();
    this.#happen();
  }

  /** O que se encontra num mapa aberto: grutas, relógios de sol, ampulhetas e quem precisa de alguma coisa. */
  #wander(): void {
    const { events, zone } = this.world;
    events.on('caveEntered', ({ cave }) => this.#descend(cave.at));
    events.on('climbedOut', () => this.#climb(false));
    events.on('exitFound', ({ dial }) => {
      if (zone.hollow || this.world.cleared || !zone.wide) return;
      this.#sound.cue('littleBell');
      this.#hud.announce(onwards(zone).found, dial ? 'The shadow points the way.' : 'There it is.', dial ? 'The sundial still remembers' : '');
    });
    events.on('boonTaken', () => this.#sound.cue('perfect'));
    events.on('boonEnded', () => this.#sound.cue('tock'));
    events.on('errandAsked', ({ errand: { who, ask } }) => this.#hud.talk(who, ask));
    events.on('errandDone', ({ errand: { kind, who, track } }) => {
      this.#sound.cue(kind === 'wind' ? 'chimeCall' : 'littleBell');
      if (kind === 'wind') this.#hud.announce('All at Once', `Go back to ${who.replace(/^(The|An?) /, (article) => article.toLowerCase())}.`, track);
    });
    events.on('folded', ({ to }) => this.#hud.whisper({ text: to === 'exit' ? 'Time folded. The way out is one step from here.' : 'Time folded. There’s a short way back.' }));
    events.on('shortcutTaken', () => this.#sound.cue('dodge'));
    events.on('clueRead', ({ clue: [name, text], index }) => {
      this.#sound.cue('page');
      this.#hud.paper(text, index + 1, zone.errand!.stops!.length, name);
      this.#save();
    });
    events.on('springWound', ({ spring: { secret } }) => {
      this.#sound.cue(secret ? 'relic' : 'gatherNode');
      if (secret) this.#hud.whisper({ text: 'A fourth one. Nobody said anything about a fourth.' });
    });
    events.on('springStopped', () => {
      this.#sound.cue('tock');
      this.#hud.whisper({ text: 'One of them ran down. All three, before the first one stops.' });
    });
    events.on('partingReached', ({ errand }) => this.#part(errand));
    events.on('errandKept', ({ errand: { who, thanks, fourth, parting, model }, parting: chosen, extra }) => {
      this.#hud.talk(who, [...(parting ? [] : thanks), ...(extra && !parting ? fourth! : []), ...(parting ? [chosen === 'home' ? parting.home : parting.gone] : [])]);
      if (chosen === 'home' && parting) this.#hud.announce('Evenfall', `${parting.name} is on the way home.`, parting.trade);
      if (chosen === 'home' && !parting && model === 'quarter') this.#hud.announce('Evenfall', 'Somebody’s fifteen minutes late for supper.', 'Nell Quarter is home');
      this.#retune();
    });
  }

  /** Alguém já tem o que pedia. Ouve-se o que tem a dizer, e decide-se com calma. */
  #part({ who, thanks, fourth, parting }: ErrandConfig): void {
    const { errands, chart: { state } } = this.world;
    this.#setMode('paused');
    const decide = (then: () => void) => () => {
      this.#screens.close();
      this.#setMode('playing');
      then();
    };
    this.#screens.parting({ who, said: [...thanks, ...(state.fourth ? fourth! : [])], trade: parting!.trade, mods: parting!.mods }, { home: decide(() => errands.settle('home')), gone: decide(() => errands.settle('gone')), later: decide(() => {}) });
  }

  /** Nell em casa vende o mesmo que na estrada, e muda o que tem de cada vez que Lucius acaba alguma coisa. */
  #homeStall(): void {
    const { hero, cleared } = this.#progress;
    const seed = 1 + Object.values(cleared).reduce((sum, n) => sum + n, 0);
    if (hero.stall.seed !== seed) hero.stall = { seed, sold: [] };
    const { name, homecoming } = happenings.caravan;
    this.#sell(name, homecoming.lines.at(-1)!, waresOf({ seed: seed * 7919, level: hero.level }), hero.stall.sold);
  }

  #sell(who: string, line: string, wares: Ware[], sold: number[]): void {
    this.#openFolio('stall', undefined, {
      who, line, wares, sold,
      buy: (index) => {
        const item = buy(this.hero, wares[index]!);
        if (!item) return;
        sold.push(index);
        this.world.mark();
      },
    });
  }

  /** O que está a acontecer no mapa: anuncia-se quando começa, e diz-se como acabou. */
  #happen(): void {
    const { events } = this.world;
    const { thief, caravan } = happenings;
    events.on('taleBegun', ({ tale: { kind, curse } }) => {
      if (kind === 'altar') this.#hud.whisper({ text: `The clock runs backward. ${GIFTS[curse!].name}: ${GIFTS[curse!].text}` });
      if (kind === 'thief') {
        this.#hud.announce(thief.name, this.world.player.skills.has('stasis') ? 'Stop it before it’s gone. Stasis holds anything.' : 'Stop it before it’s gone.', 'It has your minutes');
        this.#sound.cue('littleBell');
      }
      if (kind === 'leak') this.#hud.whisper({ text: 'It’s open. Stay inside the ring, and don’t let up.' });
      this.#sound.cue(kind === 'altar' ? 'chimeCall' : kind === 'leak' ? 'tear' : 'tock');
    });
    events.on('taleEnded', ({ tale: { kind, at }, worth }) => {
      if (kind === 'caravan') return this.#hud.talk(caravan.name, this.#nell());
      if (kind === 'door') return this.#stepIn(this.#place.id);
      if (kind === 'leak') {
        this.view.gain(at, worth);
        this.#sound.cue(worth < 0 ? 'fizzle' : 'chest');
        return this.#hud.whisper({ text: worth < 0 ? 'It closed on nothing. You have to hold it longer.' : ['It closed. Something stayed on this side.', 'It closed hard. It left a good deal behind.', 'It closed on empty hands. You took everything it had.'][worth]! });
      }
      if (worth < 0) this.#hud.whisper({ text: 'Gone, and the minutes with it.' });
    });
    events.on('traded', () => this.#sell(caravan.name, this.#nell().at(-1)!, waresOf(this.world.zone), this.world.chart.state.sold));
  }

  /** De cada vez que se encontram, Nell lembra-se de mais um bocado. */
  #nell(): readonly string[] {
    const { meetings, after, homebound } = happenings.caravan;
    return nellIsHome(this.hero) ? homebound : meetings[(this.#progress.memoir.tales.caravan ?? 1) - 1] ?? after;
  }

  /** O aviso de nível novo só aparece com calma. */
  #celebrate(dt: number): void {
    if (this.#mode !== 'playing' || this.world.inCombat) return;
    if (this.#honors.length > 0) {
      const [honor, ...others] = this.#honors;
      this.#honors = [];
      const { name, text, title, dye } = honor!;
      this.#hud.announce(others.length ? `${others.length + 1} Things Done` : name, others.length ? 'They’re all in your journal.' : title ? `${text} They can call you ${title}, if you want.` : dye ? `${text} There’s a new color for your cape.` : text, 'For the journal');
      this.#sound.cue('page');
      return;
    }
    if (this.#grown === 0 && this.#older > 0) {
      const { lived } = this.hero.years;
      const first = lived === this.#older;
      this.#hud.announce(lived === 1 ? 'One Year On' : `${lived} Years On`, first ? 'You won’t get much stronger. You can still get wiser. Open the Weave.' : this.#older === 1 ? 'One more year to spend.' : `${this.#older} more years to spend.`, 'Time moves forward');
      this.#sound.cue('levelUp');
      this.view.grow();
      this.#older = 0;
      return;
    }
    if (this.#grown === 0) {
      if (this.#taughtIn > 0) this.#taughtIn -= dt;
      if (!this.#lesson || this.#taughtIn > 0) return;
      this.#lesson = false;
      this.#hud.announce('One More Lesson', 'Open Skills in your folio.', 'Every guardian teaches you something');
      this.#sound.cue('page');
      return;
    }
    const { level } = this.hero;
    const lessons = lessonsEarned(this.hero) - lessonsEarned({ ...this.hero, level: level - this.#grown });
    const points = this.#grown === 1 ? 'One more point for the Weave' : `${this.#grown} more points for the Weave`;
    this.#hud.announce(`Level ${level}`, `${points}${lessons === 0 ? '.' : lessons === 1 ? ', and one more lesson.' : `, and ${lessons} more lessons.`}`, 'Time moves forward');
    this.#sound.cue('levelUp');
    this.view.grow();
    this.#grown = 0;
  }

  #update(dt: number): void {
    if (this.#mode === 'title' || this.#mode === 'paused') return;
    if (this.#freeze > 0) {
      this.#freeze -= dt;
      return;
    }
    if (this.#mode === 'playing') {
      if (this.#soon && (this.#soon.left -= dt) <= 0) {
        const { run } = this.#soon;
        // Só uma vez: o que ficasse aqui repetia-se a cada passo, e o jogo não voltava a andar.
        this.#soon = null;
        run();
        return;
      }
      const destination = this.#controls.clickedGround(this.view.camera);
      if (destination) this.view.markDestination(destination);
      this.world.step(dt, this.#controls.read(this.view.camera, this.world, dt));
      this.#celebrate(dt);
      return;
    }
    if (this.#mode === 'story') {
      if (!this.view.cutscene?.script.live) return;
      // O tempo de ver a cena não conta para o recorde.
      const { time } = this.world.stats;
      this.world.step(dt, this.#noIntent());
      this.world.stats.time = time;
      return;
    }
    this.world.step(dt, this.#noIntent());
    if (this.#screens.open) return;
    this.#endDelay -= dt;
    if (this.#endDelay > 0) return;
    if (this.world.phase === 'lost') {
      const lost = this.#progress.run && this.#drop();
      // Quem perde pode ir a casa forjar e pensar, sem passar pelo título.
      if (this.#hour) return this.#screens.fell(this.#hour, { restart: () => this.restart(), leave: () => this.#abandon() });
      const home = !this.#progress.run && isOpen(evenfall, this.#progress) ? { home: () => this.#goHome() } : {};
      this.#screens.defeat({ restart: () => this.restart(), ...this.#mercy(), ...home, leave: () => (this.#progress.run ? this.#goHome() : this.#leave()) }, lost, this.world.rushLeft === 0);
      return;
    }
    const { birds, telling } = this.#progress;
    const stats = spentHere(this.#progress);
    // Com tudo o que ele já sabe, contá-la depressa não é recorde.
    this.#screens.victory(stats, !telling && setBestTime(stats.time), [birds.length, ALL_BIRDS.length], { home: () => this.#goHome(), leave: () => this.#enterTitle() });
  }

  #render(alpha: number, frameDt: number): void {
    if (this.view.quality.measure(frameDt)) this.#resized = true;
    if (this.#resized) {
      this.view.resize(this.#host.clientWidth, this.#host.clientHeight, window.devicePixelRatio);
      this.#rehearsal?.view.resize(this.#host.clientWidth, this.#host.clientHeight, window.devicePixelRatio);
      this.#resized = false;
    }
    const playing = this.#mode === 'playing';
    const slow = this.#slow;
    slow.left = Math.max(0, slow.left - frameDt);
    // Volta ao passo normal aos poucos.
    this.#loop.pace = playing ? 1 - (1 - slow.pace) * Math.min(1, (slow.left / slow.time) * 2) : 1;
    const dt = this.#mode === 'paused' ? 0 : frameDt * this.#loop.pace;
    if (this.#showing) this.#drawRehearsal(this.#showing, frameDt);
    else this.view.render(alpha, dt, frameDt, playing ? this.#controls.aim(this.view.camera, this.world) : null, this.#mode === 'paused');
    if (this.#mode === 'story') {
      this.#cinema.update();
      if (this.view.cutscene?.finished) this.#endStory();
    }
    this.#hud.update(this.world, this.#mode === 'paused' ? 0 : frameDt);
    if (this.#hud.chart.open) this.#hud.chart.update(frameDt);
    if (playing) this.#pad.update(this.world, this.#controls.touch);
    this.#labels.update(this.world, dt);
    this.#talk.update();
    this.#prompt.update(this.world, this.#host.classList.contains('touch'));
    this.#sound.update();
  }

  #noIntent(): PlayerIntent {
    return { moveTo: null, steering: false, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, skill: null, aim: this.world.player.pos };
  }

  #setMode(mode: Mode): void {
    this.#mode = mode;
    this.#controls.enabled = mode === 'playing';
    this.#controls.release();
    this.#sound.paused = mode === 'paused';
    this.#host.classList.toggle('playing', mode === 'playing');
  }

  /** A zona inteira numa folha. O jogo espera: ninguém é atacado a ler um mapa. */
  #toggleMap(): void {
    const { chart } = this.#hud;
    const open = !chart.open && this.#mode === 'playing' && chart.show(true);
    if (!open && !chart.open) return;
    if (!open) chart.show(false);
    this.#sound.menu(open ? 'page' : 'click');
    this.#setMode(open ? 'paused' : 'playing');
  }

  #togglePause(): void {
    if (this.#hud.chart.open) return this.#toggleMap();
    if (this.#mode === 'playing') this.#pause();
    else if (this.#mode === 'paused' && !this.#screens.firm) this.#resume();
  }

  #pause(): void {
    this.#setMode('paused');
    const { zone, enemyTotal: total, enemiesLeft, stats, trail } = this.world;
    const { recalled, run } = this.#progress;
    this.#screens.pause(
      { zone: zone.name, chapter: zone.chapter, fallen: total - enemiesLeft, total, time: this.#progress.stats.time + stats.time, remembered: recalled > 0 || trail !== null, dive: run !== null, night: this.#hour !== null, haven: zone.haven !== undefined },
      {
        resume: () => this.#resume(),
        restart: () => {
          if (this.#hour) return this.#abandon();
          if (!run) return this.restart();
          this.#drop();
          this.#goHome();
        },
        leave: () => this.#leave(),
      },
    );
  }

  #resume(): void {
    this.#screens.close();
    this.#setMode('playing');
  }

  #end(delay: number): void {
    this.#endDelay = delay;
    this.#setMode('ended');
  }
}
