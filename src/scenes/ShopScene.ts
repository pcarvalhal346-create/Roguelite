import type Phaser from 'phaser';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Events } from '../core/events';
import { t } from '../core/i18n';
import { Button, card, icon, text } from '../ui/widgets';
import { Modal } from './Modal';

interface Item {
  id: 'potion' | 'heal' | 'reroll' | 'relic' | 'upgrade';
  icon: string;
  price: number;
}

/** Loja do Mercador Sem Rosto. Cada item pode ser comprado uma vez por visita. */
export class ShopScene extends Modal {
  private goldText!: Phaser.GameObjects.BitmapText;
  private static bought = new Map<string, Set<string>>();

  constructor() {
    super('Shop');
  }

  create(): void {
    const W = this.scale.width;
    const pw = Math.min(W - 40, 900);
    const { x, top } = this.frame(pw, 470, t('shop.title'));
    AudioBus.play('ui_open');
    text(this, x, top + 62, t('shop.greet'), 'ui_small').setTint(0xb8a8c8);
    icon(this, x + pw / 2 - 110, top + 26, 'ic_gold', 0.8);
    this.goldText = text(this, x + pw / 2 - 90, top + 26, String(Run.data.gold), 'ui', 1, 0);

    const f = Run.data.floor;
    const items: Item[] = [
      { id: 'potion', icon: 'act_potion', price: 30 + f * 10 },
      { id: 'heal', icon: 'ic_heal', price: 40 + f * 15 },
      { id: 'reroll', icon: 'ps_sorte', price: 25 + f * 10 },
      { id: 'upgrade', icon: 'ic_book', price: 70 + f * 25 },
      { id: 'relic', icon: 'rl_13', price: 110 + f * 40 },
    ];
    const key = `${Run.data.seed}:${Run.data.floor}:${Run.data.roomIndex}`;
    if (!ShopScene.bought.has(key)) ShopScene.bought.set(key, new Set());
    const bought = ShopScene.bought.get(key)!;
    const cw = Math.min(160, (pw - 60) / items.length - 10);
    const x0 = x - ((items.length - 1) * (cw + 10)) / 2;
    items.forEach((it, i) => {
      const cx = x0 + i * (cw + 10), cy = top + 220;
      card(this, cx, cy, cw, 220, it.id === 'relic' ? 'epic' : it.id === 'upgrade' ? 'rare' : 'common');
      this.add.image(cx, cy - 62, 'slot').setScale(1.3);
      icon(this, cx, cy - 62, it.icon, 1.4);
      text(this, cx, cy, t(`shop.${it.id}`), 'ui_small').setMaxWidth(cw - 14).setCenterAlign();
      const b = new Button(this, cx, cy + 70, String(it.price), () => this.buy(it, b, bought), { w: cw - 20, h: 38, icon: 'ic_gold' });
      if (bought.has(it.id)) b.setEnabled(false).setLabel('—');
    });
    new Button(this, x, top + 420, t('shop.leave'), () => this.close(), { w: 220, sound: 'ui_back' });
  }

  private buy(it: Item, b: Button, bought: Set<string>): void {
    const d = Run.data;
    if (bought.has(it.id)) return;
    if (d.gold < it.price) {
      AudioBus.play('ui_error');
      Events.emit('notice', { text: t('shop.poor'), color: 0xff7a5a });
      this.cameras.main.shake(120, 0.004);
      return;
    }
    const g = this.gameScene;
    switch (it.id) {
      case 'potion':
        d.potion = Run.stats.potionMax;
        break;
      case 'heal':
        d.hp = Math.min(Run.stats.maxHp, d.hp + Run.stats.maxHp * 0.5);
        break;
      case 'reroll':
        d.rerolls++;
        break;
      case 'upgrade': {
        const up = d.skills.filter((s) => s.level < 5);
        if (!up.length) {
          AudioBus.play('ui_error');
          return;
        }
        const s = Run.rng.pick(up);
        s.level++;
        Events.emit('notice', { text: `${t(`skill.${s.id}.name`)} → ${t('common.level', { n: s.level })}`, color: 0xc48bff });
        break;
      }
      case 'relic':
        if (!g || !g.w.room.giveRelic()) {
          AudioBus.play('ui_error');
          return;
        }
        break;
    }
    d.gold -= it.price;
    bought.add(it.id);
    b.setEnabled(false).setLabel('—');
    this.goldText.setText(String(d.gold));
    AudioBus.play('coin');
    AudioBus.play('ui_confirm', { volume: 0.6 });
    Events.emit('goldChanged', { gold: d.gold });
    Run.recalc();
  }
}
