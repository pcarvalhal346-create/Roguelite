import Phaser from 'phaser';

/** Barramento global de eventos (tipado por nome). */
export type GameEvents = {
  badalada: { x: number; y: number; radius: number; power: number };
  enemyKilled: { x: number; y: number; elite: boolean; kind: string; boss: boolean };
  playerDamaged: { amount: number; hp: number };
  playerHealed: { amount: number };
  levelUp: { level: number };
  roomCleared: { index: number };
  roomEntered: { index: number };
  objective: { text: string; progress: number; goal: number };
  notice: { text: string; color?: number };
  goldChanged: { gold: number };
  bossSpawned: { name: string; maxHp: number };
  bossHp: { hp: number; maxHp: number; phase: number };
  bossDefeated: { name: string };
  dash: { x: number; y: number };
  potion: { charges: number };
  hitDealt: { x: number; y: number; amount: number; crit: boolean };
  pauseRequest: Record<string, never>;
};

class TypedBus {
  private em = new Phaser.Events.EventEmitter();
  on<K extends keyof GameEvents>(k: K, fn: (p: GameEvents[K]) => void, ctx?: unknown): void {
    this.em.on(k, fn, ctx);
  }
  off<K extends keyof GameEvents>(k: K, fn: (p: GameEvents[K]) => void, ctx?: unknown): void {
    this.em.off(k, fn, ctx);
  }
  emit<K extends keyof GameEvents>(k: K, p: GameEvents[K]): void {
    this.em.emit(k, p);
  }
  clear(): void {
    this.em.removeAllListeners();
  }
}

export const Events = new TypedBus();
