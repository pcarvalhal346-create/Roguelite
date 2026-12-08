import { META_UPGRADES, PENANCE } from '../data/meta';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { t } from '../core/i18n';
import { Button, Stepper, icon, text } from '../ui/widgets';
import { Modal } from './Modal';

/** Fundidora: melhorias permanentes com Cinzas e nível de Penitência. */
export class ForgeScene extends Modal {
  constructor() {
    super('Forge');
  }

  create(): void {
    this.children.removeAll(true);
    const W = this.scale.width;
    const pw = Math.min(W - 40, 900);
    const { x, top } = this.frame(pw, 500, t('hub.forge'));
    const meta = Save.meta;
    text(this, x, top + 58, t('hub.forge_desc'), 'ui_small').setTint(0xb8a8c8);
    icon(this, x + pw / 2 - 120, top + 26, 'ic_ash', 0.8);
    text(this, x + pw / 2 - 100, top + 26, String(meta.ashes), 'ui', 1, 0);
    const colW = (pw - 60) / 2;
    META_UPGRADES.forEach((u, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const cx = x - pw / 2 + 30 + col * colW, cy = top + 104 + row * 76;
      const lv = meta.upgrades[u.id] ?? 0;
      this.add.image(cx + 24, cy, 'slot').setScale(1.1);
      icon(this, cx + 24, cy, u.icon, 1.1);
      text(this, cx + 56, cy - 14, t(`meta.${u.id}`), 'ui', 1, 0).setTint(0xf0d890);
      text(this, cx + 56, cy + 8, t(`meta.${u.id}.desc`), 'ui_small', 1, 0).setTint(0xb8a898);
      text(this, cx + 56, cy + 26, `${lv}/${u.max}`, 'ui_small', 1, 0).setTint(0x9a8aa8);
      const maxed = lv >= u.max;
      const cost = maxed ? 0 : u.cost[lv];
      const b = new Button(this, cx + colW - 70, cy, maxed ? t('common.max') : String(cost), () => {
        if (meta.ashes < cost) {
          AudioBus.play('ui_error');
          this.cameras.main.shake(100, 0.004);
          return;
        }
        meta.ashes -= cost;
        meta.upgrades[u.id] = lv + 1;
        Save.saveMeta();
        AudioBus.play('relic');
        this.create();
      }, { w: 110, h: 36, icon: maxed ? undefined : 'ic_ash' });
      if (maxed) b.setEnabled(false);
    });
    if (meta.penanceUnlocked > 0) {
      new Stepper(this, x, top + 420, pw - 120, t('hub.penance', { n: '' }).replace(/[:\s]+$/, ''), () => `${meta.penance}${meta.penance ? ' — ' + t(`penance.${PENANCE[meta.penance].extra}`) : ''}`, (d) => {
        meta.penance = Math.max(0, Math.min(meta.penanceUnlocked, meta.penance + d));
        Save.saveMeta();
      });
    }
    new Button(this, x, top + 466, t('common.close'), () => this.close(), { w: 200, h: 38, sound: 'ui_back' });
  }
}
