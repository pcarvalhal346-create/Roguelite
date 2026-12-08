export type Quality = 'low' | 'medium' | 'high';
export type Lang = 'pt-BR' | 'en';

export interface SettingsData {
  music: number;
  sfx: number;
  vibration: boolean;
  shake: number;
  lang: Lang;
  leftHanded: boolean;
  joystickFixed: boolean;
  buttonScale: number;
  buttonAlpha: number;
  sensitivity: number;
  quality: Quality;
  fps: 30 | 60;
  damageNumbers: boolean;
}

const KEY = 'ossuario.settings.v1';

const defaults = (): SettingsData => ({
  music: 0.6,
  sfx: 0.8,
  vibration: true,
  shake: 1,
  lang: navigator.language?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en',
  leftHanded: false,
  joystickFixed: false,
  buttonScale: 1,
  buttonAlpha: 0.85,
  sensitivity: 1,
  quality: 'medium',
  fps: 60,
  damageNumbers: true,
});

class SettingsStore {
  data: SettingsData = defaults();
  load(): void {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...defaults(), ...JSON.parse(raw) };
    } catch {
      this.data = defaults();
    }
  }
  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* armazenamento indisponível */
    }
  }
  /** Limites por qualidade gráfica. */
  get budget(): { lights: number; numbers: number; particles: number; shake: number } {
    switch (this.data.quality) {
      case 'low':
        return { lights: 10, numbers: 18, particles: 0.5, shake: 0.6 };
      case 'high':
        return { lights: 48, numbers: 50, particles: 1, shake: 1 };
      default:
        return { lights: 28, numbers: 36, particles: 0.8, shake: 1 };
    }
  }
}

export const Settings = new SettingsStore();
