import Phaser from 'phaser';
import { skillDef } from '../data/skills';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { Events } from '../core/events';
import { t } from '../core/i18n';
import { Button, dim, icon, panel, text } from '../ui/widgets';

/** Tela de fim de run: estatísticas, dano por habilidade, Cinzas e desbloqueios. */
export class ResultsScene extends Phaser.Scene {
  constructor() {
    super('Results');
  }

  create(data: { victory: boolean }): void {
    Events.clear();
    AudioBus.attach(this);
    const victory = !!data.victory;
    const d = Run.data;
    const meta = Save.meta;
    const ashes = Run.ashesEarned(victory);
    const unlocked: string[] = [];
    meta.ashes += ashes;
    meta.totalKills += d.kills;
    if (victory) {
      meta.wins++;
      if (!meta.bestTime || d.time < meta.bestTime) meta.bestTime = d.time;
      if (meta.penanceUnlocked < 10 && d.penance >= meta.penanceUnlocked) {
        meta.penanceUnlocked = Math.min(10, d.penance + 1);
        unlocked.push(t('hub.penance', { n: meta.penanceUnlocked }));
      }
      Save.unlockAchievement(`win_${d.classId}`);
      if (!d.usedPotion) Save.unlockAchievement('no_potion');
      if (d.penance >= 5) Save.unlockAchievement('penance_5');
    }
    if (meta.totalKills >= 1000) Save.unlockAchievement('kills_1000');
    if (d.bosses.includes('abadessa')) unlocked.push(t('class.coveiro.name'));
    if (d.bosses.includes('campanario')) unlocked.push(t('class.penitente.name'));
    Save.saveMeta();
    Save.clearRun();

    const W = this.scale.width, H = this.scale.height;
    this.add.image(W / 2, H / 2, victory ? 'vignette' : 'vignette_red').setDisplaySize(W, H);
    dim(this, 0.55);
    const pw = Math.min(W - 40, 880);
    panel(this, W / 2, H / 2, pw, 500);
    const top = H / 2 - 250;
    const title = text(this, W / 2, top + 40, t(victory ? 'results.victory' : 'results.defeat'), 'goth', 2).setTint(victory ? 0xf0d890 : 0xff7a5a).setAlpha(0);
    this.tweens.add({ targets: title, alpha: 1, y: top + 34, duration: 900 });
    this.add.image(W / 2 - pw / 2 + 70, top + 40, 'bell_logo').setScale(0.6).setAlpha(victory ? 1 : 0.5);

    const mm = Math.floor(d.time / 60), ss = String(Math.floor(d.time % 60)).padStart(2, '0');
    const rows: [string, string][] = [
      ['results.time', `${mm}:${ss}`],
      ['results.kills', String(d.kills)],
      ['results.level', String(d.level)],
      ['results.gold', String(d.gold)],
      ['results.floor', `${d.floor} — ${t(`floor.${d.floor}`)}`],
      ['results.ashes', `+${ashes}`],
    ];
    const lx = W / 2 - pw / 2 + 50;
    rows.forEach(([k, v], i) => {
      const y = top + 110 + i * 34;
      const a = text(this, lx, y, t(k), 'ui', 1, 0).setTint(0xb8a898).setAlpha(0);
      const b = text(this, lx + 330, y, v, 'ui', 1, 1).setAlpha(0);
      this.tweens.add({ targets: [a, b], alpha: 1, delay: 400 + i * 160, duration: 250, onStart: () => AudioBus.play('ui_card', { volume: 0.4 }) });
    });

    // dano por habilidade
    const rx = W / 2 + 40;
    text(this, rx, top + 100, t('results.damage'), 'goth', 1, 0).setTint(0xd8c8a8);
    const entries = Object.entries(d.damage).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = entries[0]?.[1] ?? 1;
    entries.forEach(([k, v], i) => {
      const y = top + 140 + i * 40;
      const known = d.skills.some((s) => s.id === k);
      icon(this, rx + 14, y, known ? skillDef(k).icon : k === 'badalada' ? 'ps_badalo' : k === 'ult' ? `ult_${d.classId}` : 'ic_skull', 0.8);
      const bar = this.add.image(rx + 36, y, 'fill_gold').setOrigin(0, 0.5).setDisplaySize(1, 10);
      this.tweens.add({ targets: bar, displayWidth: Math.max(2, (v / max) * 220), duration: 700, delay: 600 + i * 100 });
      text(this, rx + 270, y, String(Math.round(v)), 'ui_small', 1, 0);
    });

    unlocked.forEach((u, i) => {
      const n = text(this, W / 2, top + 370 + i * 24, t('results.unlocked', { name: u }), 'ui').setTint(0x7aff8a).setAlpha(0);
      this.tweens.add({ targets: n, alpha: 1, delay: 1600 + i * 300, duration: 400, onStart: () => AudioBus.play('relic') });
    });

    new Button(this, W / 2, top + 458, t('results.continue'), () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Game', { mode: 'hub' }));
    }, { w: 280 });
  }
}
