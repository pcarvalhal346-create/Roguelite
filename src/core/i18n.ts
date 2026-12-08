import { ptBR } from '../i18n/pt-BR';
import { en } from '../i18n/en';
import { Settings } from './settings';

const DICTS: Record<string, Record<string, string>> = { 'pt-BR': ptBR, en };

/** Tradução por chave com parâmetros {nome}. */
export function t(key: string, params?: Record<string, string | number>): string {
  const dict = DICTS[Settings.data.lang] ?? ptBR;
  let s = dict[key] ?? ptBR[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Verificação usada no teste: as duas línguas têm as mesmas chaves. */
export function missingKeys(): string[] {
  const a = Object.keys(ptBR);
  const b = new Set(Object.keys(en));
  return a.filter((k) => !b.has(k));
}
