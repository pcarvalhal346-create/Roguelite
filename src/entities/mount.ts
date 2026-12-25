/** Segundos a chamá-lo; quanto se anda entretanto; e quantas vezes mais depressa se vai em cima dele. */
export const CALL_TIME = 0.9;
export const CALL_PACE = 0.45;
export const RIDE_PACE = 1.95;
/** Um animal a galope não para nem arranca de repente. */
export const RIDE_WEIGHT = 0.4;

/** Porque é que agora não se pode montar. */
export type NoRide = 'fight' | 'roof';

/** Tock: um veado de relojoaria que espera sempre por perto. Serve para ir longe, não para lutar. */
export class Mount {
  /** Já lho deram? */
  known = false;
  /** Aqui há céu, e espaço para as hastes? */
  outdoors = true;
  riding = false;
  /** Há quanto tempo o chama. `null`: não está a chamar. */
  calling: number | null = null;

  /** De 0 a 1, quanto falta para estar em cima dele. */
  get ready(): number {
    return this.riding ? 1 : (this.calling ?? 0) / CALL_TIME;
  }

  /** Quanto a passada muda por causa dele. */
  get pace(): number {
    return this.riding ? RIDE_PACE : this.calling !== null ? CALL_PACE : 1;
  }

  /** Avança a chamada. Devolve `true` no instante em que monta. */
  call(dt: number): boolean {
    if (this.calling === null) return false;
    this.calling += dt;
    if (this.calling < CALL_TIME) return false;
    this.calling = null;
    this.riding = true;
    return true;
  }
}
