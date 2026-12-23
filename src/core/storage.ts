/**
 * Memória do browser entre visitas. Dentro de um iframe só tocar em `localStorage` já pode
 * lançar um erro; nesse caso, o que se guarda vale só para esta visita.
 */
const PREFIX = 'lucius.';

export function recall<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

export function remember(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Sem memória não há nada a fazer.
  }
}
