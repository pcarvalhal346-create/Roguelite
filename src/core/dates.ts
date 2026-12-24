/** Os dias, tal como estão no relógio de quem joga. Um dia escreve-se `2026-12-24`; uma semana, `W-` e a segunda-feira dela. */
const two = (n: number): string => String(n).padStart(2, '0');
export const dayId = (date: Date): string => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

const WEEK = 'W-';
export function weekId(date: Date): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  return WEEK + dayId(monday);
}
export const isWeek = (id: string): boolean => id.startsWith(WEEK);

/** O dia que este nome diz, ou `null` se não disser nenhum. */
export function dateOf(id: unknown): Date | null {
  const [, year, month, day] = /^(?:W-)?(\d{4})-(\d\d)-(\d\d)$/.exec(String(id)) ?? [];
  if (!year) return null;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  const again = isWeek(String(id)) ? weekId(date) : dayId(date);
  return again === id ? date : null;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** `Thursday, December 24`, ou `The Week of December 21`. */
export function pageName(id: string): string {
  const date = dateOf(id)!;
  const day = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
  return isWeek(id) ? `The Week of ${day}` : `${DAYS[date.getDay()]}, ${day}`;
}
