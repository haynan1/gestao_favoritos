import type { BookmarkNode, NumberingOptions, RenameChange } from './types';

export const DEFAULT_NUMBERING: NumberingOptions = Object.freeze({
  start: 0,
  pad: 'auto',
  separator: ' - ',
  uppercase: false,
  includeFolders: true,
  skipUntitled: true,
});

/**
 * Prefixo numérico já existente: "01 - ", "1-", "003. ", "12) ", "07 — ".
 * Exige um separador depois dos dígitos para não mutilar nomes como
 * "3 Cliques", "21st.dev" ou "4 A.M Coding".
 */
const PREFIX_RE = /^\s*\d{1,4}\s*[-–—.)_:|]\s*/u;

export function stripNumber(title: string): string {
  const stripped = title.replace(PREFIX_RE, '');
  // Se o título era apenas o número ("01 - "), mantemos o original em vez de deixar vazio.
  return stripped.trim().length > 0 ? stripped.trimEnd() : title.trim();
}

export function hasNumber(title: string): boolean {
  return PREFIX_RE.test(title);
}

export function padWidth(opts: Pick<NumberingOptions, 'pad' | 'start'>, count: number): number {
  if (opts.pad !== 'auto') return opts.pad;
  const last = opts.start + Math.max(count, 1) - 1;
  return Math.max(2, String(last).length);
}

export function formatTitle(n: number, name: string, width: number, opts: NumberingOptions): string {
  const base = opts.uppercase ? name.toLocaleUpperCase('pt-BR') : name;
  return `${String(n).padStart(width, '0')}${opts.separator}${base}`;
}

function isNumberable(node: BookmarkNode, opts: NumberingOptions): boolean {
  const isFolder = node.url === undefined;
  if (isFolder && !opts.includeFolders) return false;
  if (opts.skipUntitled && node.title.trim().length === 0) return false;
  return true;
}

/**
 * Calcula a renumeração dos filhos diretos de uma pasta.
 * Retorna somente o que muda — aplicar o plano duas vezes é um no-op (idempotente),
 * propriedade da qual a numeração automática depende para não entrar em loop.
 */
export function planNumbering(children: readonly BookmarkNode[], opts: NumberingOptions): RenameChange[] {
  const targets = children.filter((c) => isNumberable(c, opts));
  const width = padWidth(opts, targets.length);
  const changes: RenameChange[] = [];
  targets.forEach((node, i) => {
    const after = formatTitle(opts.start + i, stripNumber(node.title), width, opts);
    if (after !== node.title) changes.push({ id: node.id, before: node.title, after });
  });
  return changes;
}

/** Remove a numeração dos filhos diretos (o inverso de `planNumbering`). */
export function planStrip(
  children: readonly BookmarkNode[],
  opts: Pick<NumberingOptions, 'uppercase'>,
): RenameChange[] {
  const changes: RenameChange[] = [];
  for (const node of children) {
    if (!hasNumber(node.title)) continue;
    const name = stripNumber(node.title);
    const after = opts.uppercase ? name.toLocaleUpperCase('pt-BR') : name;
    if (after !== node.title) changes.push({ id: node.id, before: node.title, after });
  }
  return changes;
}

/** Aplica um plano em profundidade: a pasta e todas as subpastas. */
export function planNumberingDeep(
  folder: BookmarkNode,
  opts: NumberingOptions,
  mode: 'number' | 'strip' = 'number',
): RenameChange[] {
  const out: RenameChange[] = [];
  const walk = (node: BookmarkNode): void => {
    const kids = node.children ?? [];
    out.push(...(mode === 'number' ? planNumbering(kids, opts) : planStrip(kids, opts)));
    for (const kid of kids) if (kid.url === undefined) walk(kid);
  };
  walk(folder);
  return out;
}
