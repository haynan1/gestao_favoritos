import type { IndexedEntry } from './types';

/**
 * Normaliza preservando o comprimento: cada caractere de origem vira exatamente
 * um caractere normalizado. Assim os intervalos encontrados no texto normalizado
 * servem para destacar o texto original sem nenhum mapeamento extra.
 */
export function normalize(text: string): string {
  let out = '';
  for (const ch of text) {
    const base = ch
      .normalize('NFD')
      .replace(/\p{M}+/gu, '')
      .toLowerCase();
    // Caracteres que se expandem (ex.: "ß" → "ss") ficam como estão para manter o alinhamento.
    out += base.length === ch.length ? base : ch.toLowerCase().length === ch.length ? ch.toLowerCase() : ch;
  }
  return out;
}

export function tokenize(query: string): string[] {
  return normalize(query)
    .split(/\s+/u)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

export type Range = readonly [start: number, end: number];

export interface SearchHit {
  readonly entry: IndexedEntry;
  readonly score: number;
  /** Intervalos (em unidades UTF-16 do título original) a destacar. */
  readonly titleRanges: readonly Range[];
}

interface Prepared {
  readonly entry: IndexedEntry;
  readonly title: string;
  readonly host: string;
  readonly url: string;
  readonly path: string;
}

export interface SearchIndex {
  readonly items: readonly Prepared[];
}

function hostOf(url: string | undefined): string {
  if (url === undefined) return '';
  try {
    return new URL(url).hostname.replace(/^www\./u, '');
  } catch {
    return '';
  }
}

export function buildIndex(entries: readonly IndexedEntry[]): SearchIndex {
  return {
    items: entries.map((entry) => ({
      entry,
      title: normalize(entry.title),
      host: normalize(hostOf(entry.url)),
      url: normalize(entry.url ?? ''),
      path: normalize(entry.path.join(' / ')),
    })),
  };
}

const isBoundary = (s: string, i: number): boolean => i === 0 || /[\s\-–—_./|›:()[\]]/u.test(s.charAt(i - 1));

function scoreToken(p: Prepared, token: string): { score: number; range?: Range } | undefined {
  const t = p.title.indexOf(token);
  if (t !== -1) {
    let score = 40;
    if (t === 0) score = 100;
    else if (isBoundary(p.title, t)) score = 70;
    // Correspondência exata do título inteiro (ignorando a numeração) vale mais.
    if (p.title.length - t === token.length && isBoundary(p.title, t)) score += 15;
    return { score, range: [t, t + token.length] };
  }
  const h = p.host.indexOf(token);
  if (h !== -1) return { score: h === 0 ? 45 : 30 };
  if (p.url.includes(token)) return { score: 18 };
  if (p.path.includes(token)) return { score: 12 };
  return undefined;
}

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [s, e] of sorted) {
    const last = out.at(-1);
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

export interface SearchOptions {
  readonly limit?: number;
  readonly kinds?: ReadonlySet<IndexedEntry['kind']>;
}

/**
 * Busca com E lógico entre os termos: todos precisam aparecer em algum lugar
 * (título, domínio, URL ou caminho). Pontua título > domínio > URL > caminho,
 * favorece início de palavra e desempata pelo título mais curto.
 */
export function search(index: SearchIndex, query: string, opts: SearchOptions = {}): SearchHit[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const limit = opts.limit ?? 100;
  const hits: SearchHit[] = [];
  for (const p of index.items) {
    if (opts.kinds && !opts.kinds.has(p.entry.kind)) continue;
    let total = 0;
    const ranges: Range[] = [];
    let ok = true;
    for (const token of tokens) {
      const r = scoreToken(p, token);
      if (!r) {
        ok = false;
        break;
      }
      total += r.score;
      if (r.range) ranges.push(r.range);
    }
    if (!ok) continue;
    if (p.entry.kind === 'folder') total -= 5;
    hits.push({ entry: p.entry, score: total, titleRanges: mergeRanges(ranges) });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.title.length - b.entry.title.length);
  return hits.slice(0, limit);
}
