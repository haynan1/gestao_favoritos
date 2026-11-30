import type { BookmarkNode, RenameChange } from '../core/types';

/**
 * O subconjunto de `chrome.bookmarks` que usamos. Injetado em vez de acessado
 * globalmente para que a lógica de escrita (aplicar, desfazer, auto-numerar)
 * seja testada contra uma implementação em memória.
 */
export interface BookmarksApi {
  getTree(): Promise<BookmarkNode[]>;
  getChildren(id: string): Promise<BookmarkNode[]>;
  get(id: string): Promise<BookmarkNode[]>;
  update(id: string, changes: { title: string }): Promise<unknown>;
  remove(id: string): Promise<void>;
  create(details: { parentId: string; index: number; title: string; url?: string }): Promise<BookmarkNode>;
}

export const chromeBookmarks = (): BookmarksApi => ({
  getTree: () => chrome.bookmarks.getTree(),
  getChildren: (id) => chrome.bookmarks.getChildren(id),
  get: (id) => chrome.bookmarks.get(id),
  update: (id, changes) => chrome.bookmarks.update(id, changes),
  remove: (id) => chrome.bookmarks.remove(id),
  create: (details) => chrome.bookmarks.create(details),
});

/** Uma operação reversível. Guardada para o botão "Desfazer". */
export type Operation =
  | { readonly kind: 'rename'; readonly label: string; readonly changes: readonly RenameChange[] }
  | { readonly kind: 'remove'; readonly label: string; readonly removed: readonly RemovedBookmark[] };

export interface RemovedBookmark {
  readonly parentId: string;
  readonly index: number;
  readonly title: string;
  readonly url: string;
}

export interface ApplyResult {
  readonly applied: number;
  readonly failed: readonly { id: string; error: string }[];
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Aplica renomeações. Falhas individuais (nó apagado no meio do caminho, pasta raiz
 * protegida) não interrompem o lote — são reportadas e o resto segue.
 */
export async function applyRenames(api: BookmarksApi, changes: readonly RenameChange[]): Promise<ApplyResult> {
  const failed: { id: string; error: string }[] = [];
  let applied = 0;
  for (const c of changes) {
    try {
      await api.update(c.id, { title: c.after });
      applied++;
    } catch (e) {
      failed.push({ id: c.id, error: message(e) });
    }
  }
  return { applied, failed };
}

export async function removeBookmarks(api: BookmarksApi, ids: readonly string[]): Promise<RemovedBookmark[]> {
  // Captura todas as posições ANTES de remover: cada remoção desloca os índices dos irmãos,
  // e o desfazer precisa das posições originais.
  const targets: (RemovedBookmark & { id: string })[] = [];
  for (const id of ids) {
    const [node] = await api.get(id).catch(() => [] as BookmarkNode[]);
    if (!node || node.url === undefined || node.parentId === undefined) continue; // só favoritos, nunca pastas
    targets.push({ id, parentId: node.parentId, index: node.index ?? 0, title: node.title, url: node.url });
  }
  const removed: RemovedBookmark[] = [];
  for (const { id, ...rest } of targets) {
    await api.remove(id);
    removed.push(rest);
  }
  return removed;
}

/** Desfaz uma operação. Renomeações só são revertidas se o título ainda for o que deixamos. */
export async function undo(api: BookmarksApi, op: Operation): Promise<number> {
  if (op.kind === 'rename') {
    let restored = 0;
    for (const c of op.changes) {
      const [node] = await api.get(c.id).catch(() => [] as BookmarkNode[]);
      if (node?.title !== c.after) continue; // o usuário mexeu depois; não sobrescrever
      await api.update(c.id, { title: c.before });
      restored++;
    }
    return restored;
  }
  // Recria em ordem crescente de índice: cada um volta à posição original porque
  // os de índice menor (que vêm antes na pasta) já foram reinseridos.
  const ordered = [...op.removed].sort((a, b) => a.index - b.index);
  for (const r of ordered) await api.create({ parentId: r.parentId, index: r.index, title: r.title, url: r.url });
  return ordered.length;
}

/* ---------- Diário de desfazer (sessão do navegador: some ao fechar, nunca sincroniza) ---------- */

const UNDO_KEY = 'undo.last';

export async function rememberOperation(op: Operation): Promise<void> {
  await chrome.storage.session.set({ [UNDO_KEY]: op });
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Valida a forma antes de usar: o desfazer escreve nos favoritos, então nada entra sem checagem. */
export function parseOperation(raw: unknown): Operation | undefined {
  if (!isRec(raw) || !isStr(raw.label)) return undefined;
  if (raw.kind === 'rename' && Array.isArray(raw.changes)) {
    const changes = raw.changes.filter(
      (c): c is RenameChange => isRec(c) && isStr(c.id) && isStr(c.before) && isStr(c.after),
    );
    return { kind: 'rename', label: raw.label, changes };
  }
  if (raw.kind === 'remove' && Array.isArray(raw.removed)) {
    const removed = raw.removed.filter(
      (r): r is RemovedBookmark =>
        isRec(r) && isStr(r.parentId) && isStr(r.title) && isStr(r.url) && Number.isInteger(r.index),
    );
    return { kind: 'remove', label: raw.label, removed };
  }
  return undefined;
}

export async function lastOperation(): Promise<Operation | undefined> {
  const data = await chrome.storage.session.get(UNDO_KEY);
  return parseOperation(data[UNDO_KEY]);
}
