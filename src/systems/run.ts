import type { ClassId } from '../data/types';
import { classDef } from '../data/classes';
import { combatRooms } from '../data/rooms';
import { PENANCE } from '../data/meta';
import { Rng } from '../core/rng';
import { Save, SCHEMA, type RunData, type RewardKind } from '../core/save';

export interface Stats {
  maxHp: number;
  dmg: number;
  cd: number;
  area: number;
  amount: number;
  duration: number;
  speed: number;
  armor: number;
  magnet: number;
  luck: number;
  crit: number;
  critMul: number;
  bellPeriod: number;
  bellDamage: number;
  bellRadius: number;
  echo: number;
  dashCharges: number;
  potionMax: number;
  goldMul: number;
  allyMul: number;
  healMul: number;
}

/** Estado da run atual (salvo a cada sala) + atributos derivados. */
class RunStore {
  data!: RunData;
  rng = new Rng(1);
  stats!: Stats;
  /** Bônus temporários (Anel Rubro etc.) */
  tempDmg = 0;

  start(classId: ClassId, penance: number): void {
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
    const c = classDef(classId);
    this.rng = new Rng(seed);
    this.data = {
      v: SCHEMA, seed, rng: seed, classId, penance, floor: 1, roomIndex: 0, plan: [], hp: c.hp, bonusMaxHp: 0, level: 1, xp: 0,
      gold: Save.upgrade('ouro') * 40, kills: 0, time: 0, skills: [{ id: c.startSkill, level: 1 }], passives: [], evolutions: [],
      relics: [], potion: 2 + Save.upgrade('pocao'), rerolls: 1 + Save.upgrade('rerolagem'), banishes: 1, banished: [], ult: 0,
      damage: {}, reward: null, usedPotion: false, bosses: [], roomsCleared: 0, ashes: 0,
    };
    this.planFloor();
    this.recalc();
    this.data.hp = this.stats.maxHp;
  }

  resume(d: RunData): void {
    this.data = d;
    this.rng = new Rng(d.seed);
    this.rng.state = d.rng;
    this.recalc();
  }

  save(): void {
    this.data.rng = this.rng.state;
    Save.saveRun(this.data);
  }

  /** 5 salas de combate sorteadas entre 6 + loja/evento no meio + chefe. */
  planFloor(): void {
    const f = this.data.floor;
    const ids = this.rng.shuffle(combatRooms(f).map((r) => r.id)).slice(0, 5);
    const special = this.rng.chance(0.5) ? 'loja' : 'evento';
    const other = special === 'loja' ? 'evento' : 'loja';
    this.data.plan = [ids[0], ids[1], special, ids[2], ids[3], other, ids[4], `f${f}_chefe`];
    this.data.roomIndex = 0;
    this.data.rerolls = Math.max(this.data.rerolls, 1 + Save.upgrade('rerolagem'));
  }

  get roomId(): string {
    return this.data.plan[this.data.roomIndex];
  }

  get pen() {
    return PENANCE[Math.max(0, Math.min(10, this.data.penance))];
  }

  hasRelic(id: string): boolean {
    return this.data.relics.includes(id);
  }
  passive(id: string): number {
    return this.data.passives.find((p) => p.id === id)?.level ?? 0;
  }
  skill(id: string): number {
    return this.data.skills.find((p) => p.id === id)?.level ?? 0;
  }
  evolved(skill: string): boolean {
    const map: Record<string, string> = { lance: 'chuva', legion: 'exercito', scythe: 'ceifa', note: 'coral', spikes: 'jardim', lightning: 'ira' };
    return this.data.evolutions.includes(map[skill] ?? '');
  }

  recalc(): void {
    const d = this.data;
    const c = classDef(d.classId);
    const r = (id: string) => (this.hasRelic(id) ? 1 : 0);
    const luck = this.passive('sorte') * 0.1;
    let maxHp = c.hp + Save.upgrade('vida') * 10 + this.passive('vida') * 20 + d.bonusMaxHp + r('osso_votivo') * 25;
    if (r('face_partida')) maxHp = Math.round(maxHp * 0.85);
    const dmg = 1 + this.passive('forca') * 0.1 + Save.upgrade('dano') * 0.05 + r('face_partida') * 0.3;
    const area = 1 + this.passive('alcance') * 0.15;
    const sineira = d.classId === 'sineira';
    this.stats = {
      maxHp: Math.max(20, maxHp),
      dmg,
      cd: Math.max(0.45, 1 - this.passive('pressa') * 0.08),
      area,
      amount: this.passive('quantidade'),
      duration: 1 + this.passive('duracao') * 0.12,
      speed: c.speed * (1 + this.passive('velocidade') * 0.08 + Save.upgrade('velocidade') * 0.03),
      armor: this.passive('armadura') + r('cilindro') * 2,
      magnet: 52 * (1 + this.passive('ima') * 0.3 + r('olho_verde') * 0.5),
      luck,
      crit: 0.05 + luck * 0.3 + r('cristal_rubro') * 0.08,
      critMul: 1.5 + r('cristal_rubro') * 0.25,
      bellPeriod: Math.max(3, 6 - this.passive('badalo') * 0.5 - Save.upgrade('badalada') * 0.25),
      bellDamage: 16 * (sineira ? 2 : 1),
      bellRadius: 104 * (sineira ? 1.3 : 1) * area,
      echo: this.passive('eco') * 0.5,
      dashCharges: 2 + Save.upgrade('dash') + r('cristal_branco'),
      potionMax: 2 + Save.upgrade('pocao'),
      goldMul: (1 + r('cruz_dourada') * 0.25) * (d.penance >= 9 ? 0.75 : 1),
      allyMul: 1 + r('olho_ciano') * 0.4,
      healMul: d.penance >= 6 ? 0.7 : 1,
    };
    d.hp = Math.min(d.hp, this.stats.maxHp);
  }

  xpToNext(): number {
    const n = this.data.level;
    return Math.round(5 + n * 4 + Math.pow(n, 1.6));
  }

  rollReward(): RewardKind {
    return this.rng.weighted<RewardKind>(['gold', 'relic', 'heal', 'upgrade', 'ashes'], (k) =>
      k === 'gold' ? 4 : k === 'relic' ? 2.2 : k === 'heal' ? (this.data.hp < this.stats.maxHp * 0.6 ? 3.5 : 1.2) : k === 'upgrade' ? 2.5 : 1.5,
    );
  }

  /** Cinzas ganhas ao fim (progresso + abates). */
  ashesEarned(victory: boolean): number {
    const d = this.data;
    const base = d.roomsCleared * 6 + Math.floor(d.kills / 25) + d.bosses.length * 40 + d.ashes + (victory ? 80 : 0);
    return Math.round(base * (1 + d.penance * 0.1));
  }
}

export const Run = new RunStore();
