import { chapters, evenfall, oathOf } from '../../campaign/atlas.ts';
import { kept, standingOf } from '../../campaign/promises.ts';
import folk from '../../data/evenfall.json' with { type: 'json' };
import { build, built, canBuild, stageOf, STAGES, tierFor, TOTAL_STAGES, workCost, workOf } from '../../hero/works.ts';
import { chaptersDone, type Progress } from '../../progress.ts';
import { el } from '../dom.ts';
import { engrave, rosette, ticks } from '../engraving.ts';
import { ROMAN } from './art.ts';
import { costList, deed, type Desk, statLines, type Tab } from './shared.ts';

const PEOPLE = folk.residents;
/** As casas à volta da praça, vistas de cima, com a de Lucius e Maren a fechar a roda. */
const TURNS = [-30, 30, -66, 66, -102, 102, -138, 138];
const HOUSE = '<path d="M12 2.500 21.500 11v10.500h-19V11Z"/><path d="M9.500 21.500v-7h5v7" class="door"/>';
const BIRD = '<path d="M2 5 13 9 21 4 17 13 22 16 12 17 7 22 8 14Z"/>';

/** Evenfall: quem já voltou, o que falta reconstruir, e o que se prometeu a cada um. */
export class Town implements Tab {
  readonly root = el('section', 'atlas town');
  #who = '';
  #desk!: Desk;

  /** Abre já na casa de alguém. */
  choose(who: string): void {
    this.#who = who;
  }

  render(desk: Desk): void {
    this.#desk = desk;
    const home = PEOPLE.slice(0, chaptersDone(desk.progress.story));
    if (!home.some(({ model }) => model === this.#who)) this.#who = home[0]?.model ?? '';
    this.root.replaceChildren(this.#plan(home.length), ...(this.#who ? [this.#house(), this.#promises(desk.progress)] : [el('div', 'chapter-page', el('h3', '', 'Nobody’s home yet'), el('p', 'flavor', 'The square is empty. Bring them back.'))]));
  }

  #plan(back: number): HTMLElement {
    const { hero } = this.#desk;
    const face = engrave(
      '-100 -100 200 200', 'hours',
      `<circle r="98" fill="url(#enamel)" fill-opacity=".9"/><circle r="97" fill="none" stroke="url(#brass)" stroke-width="2.400"/><path d="${ticks(60, 91, 94.500, 5)}" class="fine"/>
      <path d="${rosette(34, 8, 16, 4)}" class="turned"/><circle r="38" class="fine"/><path d="M-9 -96V-38M9 -96V-38" class="fine"/>`,
    );
    const houses = PEOPLE.map(({ model, name, work }, i) => {
      const stage = stageOf(hero, model);
      const waits = i >= back;
      const button = el('button', `plot ${model === this.#who ? 'chosen' : ''} ${stage === STAGES ? 'whole' : ''}`.trim(), engrave('0 0 24 24', 'sign', HOUSE), el('span', 'pips', ...Array.from({ length: STAGES }, (_, n) => el('i', n < stage ? 'on' : ''))));
      button.type = 'button';
      button.dataset.key = `plot-${model}`;
      button.disabled = waits;
      button.setAttribute('aria-label', waits ? 'An empty lot' : `${name}, ${work.name}, ${stage} of ${STAGES}`);
      button.style.setProperty('--turn', `${TURNS[i]}deg`);
      if (!waits && standingOf(this.#desk.progress, model).stage === 'new') button.append(engrave('0 0 24 24', 'news', BIRD));
      button.addEventListener('click', () => {
        this.#who = model;
        this.#again();
      });
      return button;
    });
    return el('div', 'clock', face, ...houses, el('p', 'tally', el('b', '', `${built(hero)}`), el('small', '', `of ${TOTAL_STAGES} rebuilt`)));
  }

  #again(): void {
    const held = (document.activeElement as HTMLElement | null)?.dataset?.key;
    this.render(this.#desk);
    if (held) this.root.querySelector<HTMLElement>(`[data-key="${held}"]`)?.focus({ preventScroll: true });
  }

  /** A obra desta casa: o que já se fez, e o que pede o degrau seguinte. */
  #house(): HTMLElement {
    const { hero, progress, settled, refuse, works } = this.#desk;
    const { name, trade } = PEOPLE.find(({ model }) => model === this.#who)!;
    const work = workOf(this.#who)!;
    const stage = stageOf(hero, this.#who);
    const steps = work.stages.map((step, i) => el('li', i < stage ? 'done' : i === stage ? 'next' : '', el('b', '', step.name), ...(i < stage ? [el('p', '', `“${step.line}”`)] : [])));
    const gains = el('ul', 'lines', ...statLines(Object.fromEntries(Object.entries(work.mods).map(([stat, value]) => [stat, value * Math.max(1, stage)]))));
    const page = el('div', 'chapter-page', el('p', 'kind', `${name} · ${trade}`), el('h3', '', work.name), el('ol', 'steps', ...steps));
    if (stage >= STAGES) {
      page.append(el('p', 'why', 'Good as home.'), gains);
      return page;
    }
    const cost = workCost(this.#who, stage);
    const here = progress.place === evenfall.id;
    const able = canBuild(hero, this.#who);
    const why = !here ? 'You have to be in Evenfall for this.' : !able ? `Bring ${ROMAN[tierFor(this.#who, stage) - 1]}-grade materials.` : '';
    page.append(
      costList(hero, cost, tierFor(this.#who, stage)),
      el('div', 'deeds', deed(work.stages[stage]!.name, here && able && settled, () => {
        if (build(hero, this.#who)) works(this.#who);
      }, refuse, 'main')),
      ...(why ? [el('p', 'why', why)] : []), el('p', 'why', stage ? 'So far:' : 'It will give you:'), gains,
    );
    return page;
  }

  #promises(progress: Progress): HTMLElement {
    const { settled, travel, refuse } = this.#desk;
    const { episodes, heirloom } = oathOf(this.#who)!;
    const { stage, index, episode, place } = standingOf(progress, this.#who);
    const [done, all] = kept(progress, PEOPLE.map(({ model }) => model));
    const now: Node[] = [];
    if (stage === 'waiting') now.push(el('p', 'said', `Not ready to talk about it yet. Finish ${chapters[episode!.from]!.name}.`));
    if (stage === 'new') now.push(el('p', 'said', 'There’s something on their mind. Go hear them out.'));
    if (stage === 'road') now.push(deed('Set Out', settled, () => travel(place!, 0, []), refuse, 'main'), el('h3', '', place!.name), el('p', 'kind', episode!.name), el('p', 'said', place!.objective));
    if (stage === 'found') now.push(el('p', 'said', 'You found it. Take it to them.'));
    if (stage === 'over') now.push(el('h3', '', heirloom.name), el('p', 'flavor', heirloom.text), el('ul', 'lines', ...statLines(heirloom.mods)));
    const list = episodes.map(({ name }, i) => el('li', i < index ? 'done' : i === index && stage !== 'waiting' ? 'next' : '', el('b', '', i <= index && (i < index || stage !== 'waiting') ? name : '…')));
    return el('div', 'detail', el('p', 'kind', `Promises · ${done} of ${all} kept`), ...now, el('ol', 'steps', ...list));
  }
}
