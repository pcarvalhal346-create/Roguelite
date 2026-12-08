import type Phaser from 'phaser';
import { RUN_EVENTS, type RunEventId } from '../data/meta';
import { Run } from '../systems/run';
import { AudioBus } from '../core/audio';
import { Events } from '../core/events';
import { fxRng } from '../core/rng';
import { t } from '../core/i18n';
import { Button, text } from '../ui/widgets';
import { Modal } from './Modal';

/** Evento narrativo com duas escolhas (sala de evento). */
export class EventScene extends Modal {
  constructor() {
    super('Event');
  }

  create(): void {
    const W = this.scale.width;
    const pw = Math.min(W - 40, 760);
    const idx = (Run.data.seed + Run.data.floor * 7) % RUN_EVENTS.length;
    const ev: RunEventId = RUN_EVENTS[idx];
    const { x, top } = this.frame(pw, 400, t(`event.${ev}.title`));
    AudioBus.play('ui_open');
    const body = text(this, x, top + 120, t(`event.${ev}.text`), 'ui').setMaxWidth(pw - 80).setCenterAlign().setTint(0xd8ccb8);
    const a = new Button(this, x, top + 230, t(`event.${ev}.a`), () => this.pick(ev, 'a', body, [a, b]), { w: pw - 100, h: 48 });
    const b = new Button(this, x, top + 292, t(`event.${ev}.b`), () => this.pick(ev, 'b', body, [a, b]), { w: pw - 100, h: 48 });
  }

  private pick(ev: RunEventId, choice: 'a' | 'b', body: Phaser.GameObjects.BitmapText, buttons: Button[]): void {
    const g = this.gameScene;
    const d = Run.data;
    const st = Run.stats;
    let result = '';
    if (ev === 'altar') {
      if (choice === 'a') {
        d.hp = Math.max(1, d.hp - st.maxHp * 0.25);
        g?.w.room.giveRelic();
        AudioBus.play('player_hurt');
        result = t('event.result.bless');
      }
    } else if (ev === 'sino_rachado') {
      if (choice === 'a') {
        AudioBus.play('bell_ring');
        if (fxRng.chance(0.5)) {
          for (const s of d.skills) s.level = Math.min(5, s.level + 1);
          result = t('event.result.bless');
        } else {
          d.bonusMaxHp -= 20;
          result = t('event.result.curse');
        }
      } else {
        d.gold += 60;
        AudioBus.play('coin');
      }
    } else if (ev === 'tumulo_selado') {
      if (choice === 'a' && g) {
        const r = g.w.room;
        const e = g.w.enemies.spawn(d.floor >= 2 ? 'flagelante' : 'fiel', r.start.x, r.start.y - 120, { elite: true, affixes: ['blindado'] });
        e.onHit = () => {
          if (e.hp <= 0) {
            r.giveRelic();
            g.w.pickups.gold(e.x, e.y, 30);
          }
        };
        AudioBus.play('sarc');
      } else {
        g?.w.player.heal(st.maxHp * 0.3);
      }
    }
    const it = g?.w.room.interactables.find((q) => q.kind === 'event');
    if (it) it.enabled = false;
    Run.recalc();
    for (const b of buttons) b.destroy();
    if (result) {
      body.setText(result);
      Events.emit('notice', { text: result });
    }
    new Button(this, this.scale.width / 2, this.scale.height / 2 + 120, t('common.close'), () => this.close(), { w: 200, sound: 'ui_back' });
  }
}
