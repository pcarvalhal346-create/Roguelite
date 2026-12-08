import type { ClassId } from '../data/types';

export type RewardKind = 'gold' | 'relic' | 'heal' | 'upgrade' | 'ashes';

export interface RunData {
  v: number;
  seed: number;
  rng: number;
  classId: ClassId;
  penance: number;
  floor: number;
  roomIndex: number;
  plan: string[];
  hp: number;
  bonusMaxHp: number;
  level: number;
  xp: number;
  gold: number;
  kills: number;
  time: number;
  skills: { id: string; level: number }[];
  passives: { id: string; level: number }[];
  evolutions: string[];
  relics: string[];
  potion: number;
  rerolls: number;
  banishes: number;
  banished: string[];
  ult: number;
  damage: Record<string, number>;
  reward: RewardKind | null;
  usedPotion: boolean;
  bosses: string[];
  roomsCleared: number;
  ashes: number;
}

export interface MetaData {
  v: number;
  ashes: number;
  upgrades: Record<string, number>;
  unlocked: ClassId[];
  penanceUnlocked: number;
  penance: number;
  bestiary: string[];
  relicsSeen: string[];
  achievements: string[];
  runs: number;
  wins: number;
  totalKills: number;
  bestTime: number;
  lastClass: ClassId;
  /** Passos do tutorial concluídos e dicas já mostradas. */
  tutorial: number;
  tips: string[];
}

const META_KEY = 'ossuario.meta.v1';
const RUN_KEY = 'ossuario.run.v1';
export const SCHEMA = 1;

function read<T>(key: string): T | null {
  for (const k of [key, key + '.bak']) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as T & { v?: number };
      if (parsed && parsed.v === SCHEMA) return parsed;
    } catch {
      /* arquivo corrompido: tenta o backup */
    }
  }
  return null;
}

function write(key: string, value: unknown): void {
  try {
    const prev = localStorage.getItem(key);
    if (prev) localStorage.setItem(key + '.bak', prev);
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem espaço / modo privado */
  }
}

export const freshMeta = (): MetaData => ({
  v: SCHEMA, ashes: 0, upgrades: {}, unlocked: ['sineira'], penanceUnlocked: 0, penance: 0, bestiary: [], relicsSeen: [],
  achievements: [], runs: 0, wins: 0, totalKills: 0, bestTime: 0, lastClass: 'sineira', tutorial: 0, tips: [],
});

export const Save = {
  meta: freshMeta(),
  loadMeta(): MetaData {
    this.meta = { ...freshMeta(), ...(read<MetaData>(META_KEY) ?? {}) };
    return this.meta;
  },
  saveMeta(): void {
    write(META_KEY, this.meta);
  },
  loadRun(): RunData | null {
    return read<RunData>(RUN_KEY);
  },
  saveRun(run: RunData): void {
    write(RUN_KEY, run);
  },
  clearRun(): void {
    try {
      localStorage.removeItem(RUN_KEY);
      localStorage.removeItem(RUN_KEY + '.bak');
    } catch {
      /* ignore */
    }
  },
  hasRun(): boolean {
    return this.loadRun() !== null;
  },
  upgrade(id: string): number {
    return this.meta.upgrades[id] ?? 0;
  },
  unlockAchievement(id: string): boolean {
    if (this.meta.achievements.includes(id)) return false;
    this.meta.achievements.push(id);
    this.saveMeta();
    return true;
  },
  seeEnemy(id: string): void {
    if (!this.meta.bestiary.includes(id)) this.meta.bestiary.push(id);
  },
  seeRelic(id: string): void {
    if (!this.meta.relicsSeen.includes(id)) this.meta.relicsSeen.push(id);
  },
};
