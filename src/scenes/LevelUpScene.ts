import Phaser from 'phaser';
import { SKILLS, PASSIVES, EVOLUTIONS, skillDef, passiveDef } from '../data/skills';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Save } from '../core/save';
import { Events } from '../core/events';
import { t } from '../core/i18n';
import { Button, card, icon, text } from '../ui/widgets';
import { Modal } from './Modal';

interface Offer {
  kind: 'skill' | 'passive' | 'evo' | 'heal' | 'gold';
  id: string;
  level: number;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
}

/** Escolha de melhoria ao subir de nível (cartas com rerrolar e banir). */
export class LevelUpScene extends Modal {
  private cards: Phaser.GameObjects.GameObject[] = [];
  private banishMode = false;
  private reroll!: Button;
  private banish!: Button;
  private hint!: Phaser.GameObjects.BitmapText;

  constructor() {
    super('LevelUp');
  }

  create(): void {
    this.cards = [];
    this.banishMode = false;
    const { x, y } = this.frame(Math.min(this.scale.width - 40, 900), 470, t('levelup.title'));
    AudioBus.play('ui_open', { volume: 0.7 });
    this.hint = text(this, x, y + 168, '', 'ui_small').setTint(0xff9a7a);
    this.reroll = new Button(this, x - 120, y + 200, '', () => this.doReroll(), { w: 200, h: 40, icon: 'ps_sorte' });
    this.banish = new Button(this, x + 120, y + 200, '', () => this.toggleBanish(), { w: 200, h: 40, icon: 'ic_skull' });
    this.deal();
  }

  private refreshButtons(): void {
    const d = Run.data;
    this.reroll.setLabel(t('levelup.reroll', { n: d.rerolls })).setEnabled(d.rerolls > 0);
    this.banish.setLabel(t('levelup.banish', { n: d.banishes })).setEnabled(d.banishes > 0);
    this.hint.setText(this.banishMode ? t('levelup.banish_hint') : '');
  }

  private offers(): Offer[] {
    const d = Run.data;
    const rng = Run.rng;
    const pool: { o: Offer; w: number }[] = [];
    const banned = new Set(d.banished);
    for (const ev of EVOLUTIONS) {
      if (d.evolutions.includes(ev.id)) continue;
      if (Run.skill(ev.skill) >= 5 && Run.passive(ev.passive) > 0) pool.push({ o: { kind: 'evo', id: ev.id, level: 1, rarity: 'legendary' }, w: 100 });
    }
    for (const s of SKILLS) {
      if (banned.has(s.id)) continue;
      const lv = Run.skill(s.id);
      if (lv >= 5 || (lv === 0 && d.skills.length >= 6)) continue;
      pool.push({ o: { kind: 'skill', id: s.id, level: lv + 1, rarity: lv === 0 ? 'common' : lv + 1 >= 5 ? 'epic' : 'rare' }, w: lv ? 3 : 2 });
    }
    for (const p of PASSIVES) {
      if (banned.has(p.id)) continue;
      const lv = Run.passive(p.id);
      if (lv >= p.max || (lv === 0 && d.passives.length >= 6)) continue;
      pool.push({ o: { kind: 'passive', id: p.id, level: lv + 1, rarity: lv === 0 ? 'common' : 'rare' }, w: lv ? 2.2 : 1.6 });
    }
    const n = 3 + (Run.stats.luck >= 0.3 ? 1 : 0);
    const out: Offer[] = [];
    const evo = pool.find((p) => p.o.kind === 'evo');
    if (evo) {
      out.push(evo.o);
      pool.splice(pool.indexOf(evo), 1);
    }
    while (out.length < n && pool.length) {
      const pick = rng.weighted(pool, (p) => p.w);
      out.push(pick.o);
      pool.splice(pool.indexOf(pick), 1);
    }
    if (out.length === 0) {
      out.push({ kind: 'heal', id: 'heal', level: 0, rarity: 'common' }, { kind: 'gold', id: 'gold', level: 0, rarity: 'common' });
    }
    return out;
  }

  private deal(): void {
    for (const c of this.cards) c.destroy();
    this.cards = [];
    const list = this.offers();
    const W = this.scale.width, H = this.scale.height;
    const cw = Math.min(200, (Math.min(W - 80, 860) - (list.length - 1) * 14) / list.length);
    const ch = 290;
    const x0 = W / 2 - ((list.length - 1) * (cw + 14)) / 2;
    list.forEach((o, i) => {
      const x = x0 + i * (cw + 14), y = H / 2 - 10;
      const c = this.add.container(x, y + 30).setAlpha(0);
      const bg = card(this, 0, 0, cw, ch, o.rarity);
      const iconKey = o.kind === 'skill' ? skillDef(o.id).icon : o.kind === 'passive' ? passiveDef(o.id).icon : o.kind === 'evo' ? EVOLUTIONS.find((e) => e.id === o.id)!.icon : o.kind === 'heal' ? 'ic_heal' : 'ic_gold';
      const slot = this.add.image(0, -ch / 2 + 58, 'slot').setScale(1.4);
      const ic = icon(this, 0, -ch / 2 + 58, iconKey, 1.5);
      const name = o.kind === 'heal' ? t('levelup.heal') : o.kind === 'gold' ? t('levelup.gold') : t(`${o.kind === 'evo' ? 'evo' : o.kind}.${o.id}.name`);
      const title = text(this, 0, -ch / 2 + 116, name, 'goth').setMaxWidth(cw - 16).setCenterAlign();
      const lvl = o.kind === 'evo' ? t('levelup.evolution') : o.kind === 'heal' || o.kind === 'gold' ? '' : o.level === 1 ? t('levelup.new') : t('common.level', { n: o.level });
      const lv = text(this, 0, -ch / 2 + 146, lvl, 'ui_small').setTint(o.kind === 'evo' ? 0xffd040 : o.level === 1 ? 0x7aff8a : 0xc48bff);
      const descKey = o.kind === 'evo' ? `evo.${o.id}.desc` : o.kind === 'skill' ? `skill.${o.id}.desc` : o.kind === 'passive' ? `passive.${o.id}.desc` : '';
      const desc = this.add.bitmapText(0, -ch / 2 + 168, 'ui_small', descKey ? t(descKey) : '', 12).setOrigin(0.5, 0).setMaxWidth(cw - 22).setCenterAlign().setTint(0xd8ccb8);
      const rar = text(this, 0, ch / 2 - 18, t(`rarity.${o.rarity}`), 'ui_small').setTint(0x9a8aa8);
      c.add([bg, slot, ic, title, lv, desc, rar]);
      bg.setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => c.setScale(1.04));
      bg.on('pointerout', () => c.setScale(1));
      bg.on('pointerup', () => this.choose(o));
      this.tweens.add({ targets: c, y, alpha: 1, duration: 220, delay: i * 70, ease: 'Back.easeOut' });
      this.time.delayedCall(i * 70, () => AudioBus.play('ui_card', { volume: 0.5 }));
      this.cards.push(c);
    });
    this.refreshButtons();
  }

  private doReroll(): void {
    if (Run.data.rerolls <= 0) return;
    Run.data.rerolls--;
    this.banishMode = false;
    this.deal();
  }

  private toggleBanish(): void {
    if (Run.data.banishes <= 0) return;
    this.banishMode = !this.banishMode;
    this.refreshButtons();
  }

  private choose(o: Offer): void {
    const d = Run.data;
    if (this.banishMode && (o.kind === 'skill' || o.kind === 'passive')) {
      d.banished.push(o.id);
      d.banishes--;
      this.banishMode = false;
      AudioBus.play('ui_back');
      this.deal();
      return;
    }
    switch (o.kind) {
      case 'skill': {
        const s = d.skills.find((q) => q.id === o.id);
        if (s) s.level++;
        else d.skills.push({ id: o.id, level: 1 });
        break;
      }
      case 'passive': {
        const s = d.passives.find((q) => q.id === o.id);
        if (s) s.level++;
        else d.passives.push({ id: o.id, level: 1 });
        break;
      }
      case 'evo':
        d.evolutions.push(o.id);
        if (Save.unlockAchievement('evolution')) Events.emit('notice', { text: t('ach.evolution'), color: 0xffd040 });
        Events.emit('notice', { text: t('notice.evolution'), color: 0xffd040 });
        break;
      case 'heal':
        d.hp = Math.min(Run.stats.maxHp, d.hp + 30);
        break;
      case 'gold':
        d.gold += 50;
        break;
    }
    AudioBus.play(o.kind === 'evo' ? 'relic' : 'ui_confirm');
    Run.recalc();
    const g = this.gameScene;
    if (g) g.w.fx.play('fx_levelup', g.w.player.x, g.w.player.y - 30, { add: true, follow: g.w.player });
    this.close();
  }
}
