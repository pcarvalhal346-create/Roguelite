/**
 * Memória do browser entre visitas. Dentro de um iframe só tocar em `localStorage` já pode
 * lançar um erro; nesse caso, o que se guarda vale só para esta visita.
 */
const PREFIX = 'lucius.';
const visit = new Map<string, string>();

export function recall<T>(key: string): T | null {
  try {
    return JSON.parse(visit.get(key) ?? localStorage.getItem(PREFIX + key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** O browser guarda mesmo, ou só até se fechar a página? */
export function keeps(): boolean {
  try {
    localStorage.setItem(`${PREFIX}prova`, '1');
    localStorage.removeItem(`${PREFIX}prova`);
    return true;
  } catch {
    return false;
  }
}

export function remember(key: string, value: unknown): void {
  const text = JSON.stringify(value);
  try {
    localStorage.setItem(PREFIX + key, text);
    visit.delete(key);
  } catch {
    visit.set(key, text);
  }
}
