import { type Difficulty, TRIALS } from '../config/index.ts';
import type { QualityChoice } from '../rendering/quality.ts';
import { type Settings, type SettingsData, type Shake, VOLUME_STEPS } from '../settings.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';
import type { Stop } from './wheel.ts';

export interface SettingRow extends Stop {
  focus: HTMLElement;
  /** O que a opção faz, para mostrar ao fundo do ecrã. */
  help: string;
  /** Seta para o lado, de -1 a 1. */
  step(direction: number): void;
}

const DIFFICULTY = (Object.keys(TRIALS) as Difficulty[]).map((id): [Difficulty, string] => [id, TRIALS[id].name]);
const ON_OFF: [boolean, string][] = [[true, 'On'], [false, 'Off']];
const QUALITY: [QualityChoice, string][] = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
const SHAKE: [Shake, string][] = [['full', 'Normal'], ['soft', 'Reduced'], ['off', 'Off']];

let nextId = 0;

/** Opção com valores à escolha, percorridos com as setas de cada lado. */
function choice<T>(label: string, help: string, options: [T, string][], read: () => T, write: (value: T) => void): SettingRow {
  const value = el('span', 'value');
  value.setAttribute('role', 'spinbutton');
  value.tabIndex = 0;
  value.setAttribute('aria-label', label);
  const show = () => {
    const text = options.find(([v]) => v === read())![1];
    value.textContent = text;
    value.setAttribute('aria-valuetext', text);
  };
  const step = (direction: number) => {
    const at = options.findIndex(([v]) => v === read());
    write(options[(at + direction + options.length) % options.length]![0]);
    show();
  };
  value.addEventListener('click', () => step(1));
  show();
  const node = el('div', 'setting', el('span', 'name', label), el('div', 'choice', arrow('previous', `${label}: previous`, () => step(-1)), value, arrow('next', `${label}: next`, () => step(1))));
  return { node, focus: value, help, step };
}

function arrow(name: 'previous' | 'next', label: string, run: () => void): HTMLElement {
  const button = el('button', 'arrow', icon(name));
  button.type = 'button';
  button.tabIndex = -1;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', run);
  return button;
}

/** Volume numa régua graduada, que se arrasta ou se move com as setas. */
function gradation(label: string, help: string, read: () => number, write: (value: number) => void): SettingRow {
  const input = el('input', 'range');
  Object.assign(input, { type: 'range', min: '0', max: String(VOLUME_STEPS), step: '1', id: `regua-${nextId++}` });
  input.setAttribute('aria-label', label);
  const number = el('span', 'number');
  const show = () => {
    input.value = String(read());
    input.style.setProperty('--share', String(read() / VOLUME_STEPS));
    number.textContent = String(read());
  };
  const put = (value: number) => {
    write(Math.min(VOLUME_STEPS, Math.max(0, value)));
    show();
  };
  input.addEventListener('input', () => put(Number(input.value)));
  show();
  const marks = el('div', 'marks', ...Array.from({ length: VOLUME_STEPS + 1 }, () => el('i')));
  const node = el('div', 'setting', el('span', 'name', label), el('div', 'gradation', marks, input, number));
  return { node, focus: input, help, step: (direction) => put(read() + direction) };
}

export function settingRows(settings: Settings, touch: boolean): SettingRow[] {
  const field = <K extends keyof SettingsData>(key: K) =>
    [() => settings.data[key], (value: SettingsData[K]) => settings.set(key, value)] as const;
  const rows = [
    choice('Difficulty', 'How hard enemies hit, and how often. On Gentle, every fall makes the next try easier. The story and its ending stay the same.', DIFFICULTY, ...field('difficulty')),
    choice('Sound', 'Turns all sound on or off.', ON_OFF, ...field('sound')),
    gradation('Music', 'Volume of the music and the wind.', ...field('music')),
    gradation('Effects', 'Volume of hits, warnings, and menus.', ...field('effects')),
    choice('Graphics Quality', 'Auto starts high and only steps down if your device can’t keep up.', QUALITY, ...field('quality')),
    choice('Camera Shake', 'Reduces or removes the jolt of impacts.', SHAKE, ...field('shake')),
    choice('Damage Numbers', 'Shows how much each hit deals.', ON_OFF, ...field('damageNumbers')),
  ];
  // Num telemóvel o ecrã inteiro é com o sistema, e no iPhone nem existe.
  if (document.fullscreenEnabled && !touch) {
    const read = () => document.fullscreenElement !== null;
    const write = (on: boolean) => void (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()).catch(() => {});
    let wanted = read();
    rows.push(choice('Full Screen', 'You can also press F11.', ON_OFF, () => wanted, (on) => write((wanted = on))));
  }
  return rows;
}
