import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';
import { ScreenOrientation as CapOrientation } from '@capacitor/screen-orientation';
import { Settings } from './settings';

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

  haptic(kind: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (!Settings.data.vibration) return;
    if (this.native) {
      const style = kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
      Haptics.impact({ style }).catch(() => undefined);
    } else if ('vibrate' in navigator) {
      navigator.vibrate(kind === 'heavy' ? 60 : kind === 'medium' ? 30 : 12);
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
