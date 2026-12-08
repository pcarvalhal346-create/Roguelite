import { skillDef, passiveDef } from '../data/skills';
import { relicDef } from '../data/relics';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { t } from '../core/i18n';
import { Button, icon, text } from '../ui/widgets';
import { Modal } from './Modal';

/** Pausa: continuar, opções, abandonar; mostra habilidades, relíquias e atributos. */
export class PauseScene extends Modal {
  constructor() {
    super('Pause');
  }

  create(): void {
    const W = this.scale.width;
    const pw = Math.min(W - 40, 880);
    const { x, top } = this.frame(pw, 480, t('pause.title'));
    const hub = this.gameScene?.mode === 'hub';
    const left = x - pw / 2 + 30;

    if (!hub) {
      const d = Run.data;
      const st = Run.stats;
      text(this, left, top + 70, t('pause.skills'), 'goth', 1, 0).setTint(0xd8c8a8);
      d.skills.forEach((s, i) => {
        const ix = left + 20 + i * 44;
        this.add.image(ix, top + 108, 'slot').setScale(0.9);
        icon(this, ix, top + 108, skillDef(s.id).icon, 0.9);
        text(this, ix + 12, top + 124, String(s.level), 'ui_small');
      });
      d.passives.forEach((s, i) => {
        const ix = left + 20 + i * 44;
        this.add.image(ix, top + 156, 'slot').setScale(0.9);
        icon(this, ix, top + 156, passiveDef(s.id).icon, 0.9);
        text(this, ix + 12, top + 172, String(s.level), 'ui_small');
      });
      text(this, left, top + 204, t('pause.relics'), 'goth', 1, 0).setTint(0xd8c8a8);
      d.relics.forEach((r, i) => {
        const ix = left + 18 + (i % 10) * 36, iy = top + 238 + Math.floor(i / 10) * 36;
        icon(this, ix, iy, relicDef(r).icon, 0.9);
      });
      const sx = x + 120;
      text(this, sx, top + 70, t('pause.stats'), 'goth', 1, 0).setTint(0xd8c8a8);
      const rows: [string, string][] = [
        ['stat.hp', `${Math.ceil(d.hp)}/${st.maxHp}`],
        ['stat.damage', `${Math.round(st.dmg * 100)}%`],
        ['stat.cooldown', `${Math.round(st.cd * 100)}%`],
        ['stat.area', `${Math.round(st.area * 100)}%`],
        ['stat.speed', `${Math.round(st.speed)}`],
        ['stat.armor', `${st.armor}`],
        ['stat.crit', `${Math.round(st.crit * 100)}%`],
        ['stat.luck', `${Math.round(st.luck * 100)}%`],
        ['stat.magnet', `${Math.round(st.magnet)}`],
        ['stat.badalada', `${st.bellPeriod.toFixed(1)}s`],
      ];
      rows.forEach(([k, v], i) => {
        text(this, sx, top + 102 + i * 22, t(k), 'ui_small', 1, 0).setTint(0xb8a898);
        text(this, sx + 220, top + 102 + i * 22, v, 'ui_small', 1, 1);
      });
    }

    const by = top + 420;
    new Button(this, x - 230, by, t('pause.resume'), () => this.close(), { w: 200, sound: 'ui_back' });
    new Button(this, x, by, t('pause.options'), () => {
      this.scene.launch('Options', { from: 'Pause' });
      this.scene.sleep();
    }, { w: 200 });
    const ab = new Button(this, x + 230, by, hub ? t('common.back') : t('pause.abandon'), () => {
      if (hub) {
        this.scene.stop();
        this.scene.stop('Hud');
        this.scene.stop('Game');
        this.scene.start('Menu');
        return;
      }
      this.confirm();
    }, { w: 200 });
    ab.label.setTint(hub ? 0xf0e6d0 : 0xff9a7a);
  }

  private confirm(): void {
    const { x, y } = { x: this.scale.width / 2, y: this.scale.height / 2 };
    const box = this.add.nineslice(x, y, 'panel_dark', undefined, 460, 170, 10, 10, 10, 10).setInteractive();
    const q = text(this, x, y - 36, t('pause.abandon_confirm'), 'ui').setMaxWidth(420).setCenterAlign();
    const yes = new Button(this, x - 100, y + 40, t('common.yes'), () => {
      AudioBus.play('ui_back');
      Save.clearRun();
      this.scene.stop();
      this.gameScene?.abandon();
    }, { w: 150 });
    const no = new Button(this, x + 100, y + 40, t('common.no'), () => [box, q, yes, no].forEach((o) => o.destroy()), { w: 150, sound: 'ui_back' });
  }
}
