import type Phaser from 'phaser';
import type { Grid } from './grid';
import type { FxPool, DamageNumbers, LightMap, Juice } from './fx';
import type { Player } from '../entities/player';
import type { EnemyManager } from './enemies';
import type { Bullets } from './bullets';
import type { Pickups } from './pickups';
import type { Skills } from './skills';
import type { Allies } from './allies';
import type { Zones } from './zones';
import type { Boss } from './boss';
import type { RoomRuntime } from './room';

/** Contexto compartilhado entre os sistemas da cena de jogo. */
export interface World {
  scene: Phaser.Scene;
  grid: Grid;
  fx: FxPool;
  nums: DamageNumbers;
  lights: LightMap;
  juice: Juice;
  player: Player;
  enemies: EnemyManager;
  bullets: Bullets;
  pickups: Pickups;
  skills: Skills;
  allies: Allies;
  zones: Zones;
  boss: Boss | null;
  room: RoomRuntime;
  /** tempo de simulação da sala */
  time: number;
  /** true quando a sala é o hub (sem combate) */
  peaceful: boolean;
}

export const dist2 = (ax: number, ay: number, bx: number, by: number): number => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
