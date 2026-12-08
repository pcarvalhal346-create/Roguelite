import { Events } from './events';
import { Platform } from './platform';
import { Run } from '../systems/run';

/**
 * Vibração ligada aos acontecimentos do jogo. Chamada no create() da GameScene,
 * depois de Events.clear(). Os toques diretos (botões, dash, badalada, ultimate)
 * ficam junto do código que os dispara.
 */
export function installHaptics(): void {
  Events.on('hitDealt', (p) => {
    if (p.crit) Platform.haptic('tick');
  });
  Events.on('enemyKilled', (p) => {
    if (p.boss) Platform.haptic('heavy');
    else if (p.elite) Platform.haptic('medium');
  });
  Events.on('levelUp', () => Platform.haptic('success'));
  Events.on('roomCleared', () => Platform.haptic('success'));
  Events.on('bossSpawned', () => Platform.haptic('heavy'));
  let phase = 1;
  Events.on('bossSpawned', () => (phase = 1));
  Events.on('bossHp', (p) => {
    if (p.phase !== phase) {
      phase = p.phase;
      Platform.haptic('warning');
    }
  });
  Events.on('bossDefeated', () => Platform.haptic('success'));
  Events.on('potion', () => Platform.haptic('light'));
  Events.on('playerHealed', (p) => {
    if (p.amount >= 5) Platform.haptic('tick');
  });
  Events.on('playerDamaged', (p) => {
    if (p.hp > 0 && p.hp <= Run.stats.maxHp * 0.25) Platform.haptic('warning');
  });
}
