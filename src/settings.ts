import { recall, remember } from './core/storage.ts';
import { type Difficulty, TRIALS } from './config/index.ts';
import { QUALITY_LEVELS, type QualityChoice } from './rendering/quality.ts';

export type Shake = 'full' | 'soft' | 'off';

export interface SettingsData {
  difficulty: Difficulty;
  sound: boolean;
  /** Volumes de 0 a `VOLUME_STEPS`. */
  music: number;
  effects: number;
  quality: QualityChoice;
  shake: Shake;
  damageNumbers: boolean;
}

export const VOLUME_STEPS = 10;
export const SHAKE_AMOUNT: Record<Shake, number> = { full: 1, soft: 0.4, off: 0 };

const DEFAULTS: SettingsData = { difficulty: 'steady', sound: true, music: 8, effects: 8, quality: 'auto', shake: 'full', damageNumbers: true };

const volume = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= VOLUME_STEPS;
const VALID: { [K in keyof SettingsData]: (value: unknown) => boolean } = {
  difficulty: (v) => typeof v === 'string' && Object.hasOwn(TRIALS, v),
  sound: (v) => typeof v === 'boolean',
  music: volume,
  effects: volume,
  quality: (v) => v === 'auto' || QUALITY_LEVELS.includes(v as never),
  shake: (v) => typeof v === 'string' && v in SHAKE_AMOUNT,
  damageNumbers: (v) => typeof v === 'boolean',
};

/** Escolhas do jogador. Quem depende delas ouve `onChange`, que também corre ao ligar. */
export class Settings {
  #data: SettingsData = { ...DEFAULTS };
  readonly #listeners: ((data: Readonly<SettingsData>) => void)[] = [];

  constructor(overrides: Partial<SettingsData> = {}) {
    this.#merge(recall<Partial<SettingsData>>('definicoes') ?? {});
    this.#merge(overrides);
  }

  get data(): Readonly<SettingsData> {
    return this.#data;
  }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    if (this.#data[key] === value) return;
    this.#data[key] = value;
    remember('definicoes', this.#data);
    for (const listener of this.#listeners) listener(this.#data);
  }

  onChange(listener: (data: Readonly<SettingsData>) => void): void {
    this.#listeners.push(listener);
    listener(this.#data);
  }

  /** O que está guardado pode ser de outra versão do jogo: só entra o que ainda faz sentido. */
  #merge(saved: Partial<SettingsData>): void {
    for (const key of Object.keys(DEFAULTS) as (keyof SettingsData)[]) {
      if (VALID[key](saved[key])) Object.assign(this.#data, { [key]: saved[key] });
    }
  }
}
