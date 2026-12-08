import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';
import { ScreenOrientation as CapOrientation } from '@capacitor/screen-orientation';
import { Settings } from './settings';

export type HapticKind = 'tick' | 'light' | 'medium' | 'heavy' | 'success' | 'warning';

/** Intervalo mínimo entre vibrações do mesmo tipo (ms): hordas não viram um zumbido contínuo. */
const HAPTIC_GAP: Record<HapticKind, number> = { tick: 60, light: 90, medium: 140, heavy: 250, success: 400, warning: 300 };
const HAPTIC_PATTERN: Record<HapticKind, number | number[]> = {
  tick: 6, light: 12, medium: 28, heavy: 60, success: [18, 60, 30], warning: [40, 50, 40],
};
const lastHaptic: Record<HapticKind, number> = { tick: 0, light: 0, medium: 0, heavy: 0, success: 0, warning: 0 };
let lastAny = 0;

/**
 * Safari no iPhone não tem navigator.vibrate. A partir do iOS 18, alternar um
 * <input type="checkbox" switch> através do seu <label> dá um toque do Taptic Engine.
 * Não há intensidade: os tipos fortes repetem o toque.
 */
let iosLabel: HTMLLabelElement | null = null;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function iosTap(kind: HapticKind): void {
  if (!isIOS) return;
  if (!iosLabel) {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.id = 'haptic-switch';
    input.style.display = 'none';
    iosLabel = document.createElement('label');
    iosLabel.htmlFor = input.id;
    iosLabel.style.display = 'none';
    document.body.append(input, iosLabel);
  }
  const taps = kind === 'heavy' || kind === 'success' || kind === 'warning' ? 2 : 1;
  for (let i = 0; i < taps; i++) setTimeout(() => iosLabel?.click(), i * 70);
}

/** Integração com o celular: vibração, área segura, pausa ao minimizar, orientação. */
export const Platform = {
  native: Capacitor.isNativePlatform(),

  async init(onPause: () => void): Promise<void> {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onPause();
    });
    window.addEventListener('blur', onPause);
    if (this.native) {
      App.addListener('pause', onPause).catch(() => undefined);
      StatusBar.hide().catch(() => undefined);
      CapOrientation.lock({ orientation: 'landscape' }).catch(() => undefined);
    }
  },

  haptic(kind: HapticKind = 'light'): void {
    if (!Settings.data.vibration) return;
    const now = performance.now();
    const gap = HAPTIC_GAP[kind];
    if (now - lastHaptic[kind] < gap || now - lastAny < 35) return;
    lastHaptic[kind] = now;
    lastAny = now;
    if (this.native) {
      if (kind === 'success') Haptics.notification({ type: NotificationType.Success }).catch(() => undefined);
      else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined);
      else if (kind === 'tick') Haptics.selectionChanged().catch(() => undefined);
      else {
        const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
        Haptics.impact({ style }).catch(() => undefined);
      }
    } else if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERN[kind]);
    } else {
      iosTap(kind);
    }
  },

  /** Margens seguras (notch etc.) em pixels de tela CSS. */
  safeArea(): { top: number; right: number; bottom: number; left: number } {
    const el = document.getElementById('safe-probe');
    if (!el) return { top: 0, right: 0, bottom: 0, left: 0 };
    const r = el.getBoundingClientRect();
    return {
      top: r.top,
      left: r.left,
      right: window.innerWidth - r.right,
      bottom: window.innerHeight - r.bottom,
    };
  },

  async requestFullscreen(): Promise<void> {
    if (this.native) return;
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen();
      const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await so.lock?.('landscape').catch(() => undefined);
    } catch {
      /* navegadores sem suporte */
    }
  },
};
