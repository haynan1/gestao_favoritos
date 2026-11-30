import type { IndexedEntry } from './types';

/**
 * Chave de comparação de URLs: ignora âncora (#), barra final, "www." e caixa do host.
 * Parâmetros de query são mantidos — "?id=1" e "?id=2" são páginas diferentes.
 */
export function urlKey(url: string): string {
  try {
    const u = new URL(url);
    u.hash = '';
    const host = u.hostname.toLowerCase().replace(/^www\./u, '');
    const path = u.pathname.replace(/\/+$/u, '');
    return `${u.protocol}//${host}${u.port ? `:${u.port}` : ''}${path}${u.search}`;
  } catch {
    return url.trim();
  }
}

export interface DuplicateGroup {
  readonly key: string;
  readonly entries: readonly IndexedEntry[];
}

export function findDuplicates(entries: readonly IndexedEntry[]): DuplicateGroup[] {
  const groups = new Map<string, IndexedEntry[]>();
  for (const e of entries) {
    if (e.kind !== 'bookmark' || e.url === undefined) continue;
    const key = urlKey(e.url);
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  return [...groups.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => ({ key, entries: list }))
    .sort((a, b) => b.entries.length - a.entries.length || a.key.localeCompare(b.key));
}
