/** Minutos e segundos, como se leem num relógio de bolso; e as horas, quando as há. */
export function clock(time: number): string {
  const seconds = Math.floor(time);
  const pair = (n: number) => String(n).padStart(2, '0');
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  return hours ? `${hours}:${pair(minutes)}:${pair(seconds % 60)}` : `${minutes}:${pair(seconds % 60)}`;
}
