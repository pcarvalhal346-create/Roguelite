import type Phaser from 'phaser';
import { ENEMIES } from '../data/enemies';
import { RELICS } from '../data/relics';
import { ACHIEVEMENTS } from '../data/meta';
import { Save } from '../core/save';
import { t } from '../core/i18n';
import { Button, icon, text } from '../ui/widgets';
import { Modal } from './Modal';

type Tab = 'bestiary' | 'relics' | 'achievements' | 'stats';

/** Bibliotecário: bestiário, relíquias vistas, feitos e registros. */
export class LibraryScene extends Modal {
  private content: Phaser.GameObjects.GameObject[] = [];
  private box = { x: 0, top: 0, w: 0 };

  constructor() {
    super('Library');
  }

  create(): void {
    this.content = [];
    const W = this.scale.width;
    const pw = Math.min(W - 40, 920);
    const { x, top } = this.frame(pw, 500, t('hub.library'));
    this.box = { x, top, w: pw };
    const tabs: Tab[] = ['bestiary', 'relics', 'achievements', 'stats'];
    tabs.forEach((tb, i) => new Button(this, x - 3 * 105 + i * 210, top + 70, t(`hub.${tb}`), () => this.show(tb), { w: 196, h: 36, font: 'ui_small' }));
    new Button(this, x, top + 466, t('common.close'), () => this.close(), { w: 200, h: 38, sound: 'ui_back' });
    this.show('bestiary');
  }

  private show(tab: Tab): void {
    for (const o of this.content) o.destroy();
    this.content = [];
    const meta = Save.meta;
    const { x, top, w } = this.box;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.content.push(o);
      return o;
    };
    if (tab === 'bestiary') {
      ENEMIES.forEach((e, i) => {
        const col = i % 5, row = Math.floor(i / 5);
        const cx = x - w / 2 + 90 + col * ((w - 120) / 5), cy = top + 170 + row * 140;
        const seen = meta.bestiary.includes(e.id);
        add(this.add.image(cx, cy, 'slot').setScale(1.6));
        const s = add(this.add.sprite(cx, cy - 4, e.sprite).setScale(e.id === 'brutamontes' ? 0.8 : 1.4));
        if (seen) s.play(`${e.sprite}:idle`);
        else s.setTint(0x000000).setAlpha(0.6);
        add(text(this, cx, cy + 50, seen ? t(`enemy.${e.id}`) : t('hub.unknown'), 'ui_small').setMaxWidth(150).setCenterAlign());
      });
    } else if (tab === 'relics') {
      RELICS.forEach((r, i) => {
        const col = i % 10, row = Math.floor(i / 10);
        const cx = x - w / 2 + 60 + col * ((w - 80) / 10), cy = top + 150 + row * 70;
        const seen = meta.relicsSeen.includes(r.id);
        add(this.add.image(cx, cy, 'slot'));
        const ic = add(icon(this, cx, cy, r.icon, 1));
        if (!seen) ic.setTint(0x000000).setAlpha(0.6);
        else {
          ic.setInteractive();
          ic.on('pointerup', () => this.detail(t(`relic.${r.id}.name`) + '\n' + t(`relic.${r.id}.desc`)));
        }
      });
      add(text(this, x, top + 320, `${meta.relicsSeen.length}/${RELICS.length}`, 'ui').setTint(0x9a8aa8));
    } else if (tab === 'achievements') {
      ACHIEVEMENTS.forEach((a, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const done = meta.achievements.includes(a);
        const cx = x - w / 2 + 60 + col * (w / 2), cy = top + 130 + row * 46;
        add(icon(this, cx, cy, done ? 'ic_skull' : 'ic_death', 0.8)).setAlpha(done ? 1 : 0.35);
        add(text(this, cx + 26, cy, t(`ach.${a}`), 'ui', 1, 0)).setTint(done ? 0xf0d890 : 0x6a6070);
      });
    } else {
      const rows: [string, string][] = [
        [t('hub.runs'), String(meta.runs)],
        [t('hub.wins'), String(meta.wins)],
        [t('results.kills'), String(meta.totalKills)],
        [t('results.time'), meta.bestTime ? `${Math.floor(meta.bestTime / 60)}:${String(Math.floor(meta.bestTime % 60)).padStart(2, '0')}` : '—'],
        [t('hub.ashes', { n: meta.ashes }), ''],
        [t('hub.penance', { n: meta.penanceUnlocked }), ''],
      ];
      rows.forEach(([k, v], i) => {
        add(text(this, x - 160, top + 140 + i * 36, k, 'ui', 1, 0).setTint(0xb8a898));
        add(text(this, x + 160, top + 140 + i * 36, v, 'ui', 1, 1));
      });
    }
  }

  private detail(s: string): void {
    const tx = this.content.find((o) => o.name === 'detail') as Phaser.GameObjects.BitmapText | undefined;
    if (tx) tx.setText(s);
    else this.content.push(text(this, this.box.x, this.box.top + 400, s, 'ui_small').setName('detail').setCenterAlign().setMaxWidth(this.box.w - 60));
  }
}
