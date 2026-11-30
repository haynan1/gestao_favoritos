import { planNumbering } from '../core/numbering';
import type { BookmarkNode, NumberingOptions } from '../core/types';
import { applyRenames, type BookmarksApi } from './bookmarks';
import type { Settings, WatchedFolder } from './settings';

/** IDs das pastas ancestrais de `folderId` (incluindo ela mesma), da mais interna para a raiz. */
async function lineage(api: BookmarksApi, folderId: string): Promise<string[]> {
  const ids: string[] = [];
  let current: string | undefined = folderId;
  // Profundidade máxima defensiva: árvores reais não passam de algumas dezenas de níveis.
  for (let guard = 0; current !== undefined && guard < 64; guard++) {
    ids.push(current);
    const found: BookmarkNode[] = await api.get(current).catch(() => []);
    const node: BookmarkNode | undefined = found[0];
    current = node?.parentId;
  }
  return ids;
}

/** Decide se uma pasta deve ser mantida numerada, considerando pastas observadas recursivamente. */
export async function isWatched(
  api: BookmarksApi,
  folderId: string,
  watched: readonly WatchedFolder[],
): Promise<boolean> {
  if (watched.length === 0) return false;
  if (watched.some((w) => w.id === folderId)) return true;
  const recursive = watched.filter((w) => w.recursive).map((w) => w.id);
  if (recursive.length === 0) return false;
  const chain = await lineage(api, folderId);
  return chain.some((id) => recursive.includes(id));
}

export async function renumberFolder(api: BookmarksApi, folderId: string, opts: NumberingOptions): Promise<number> {
  const children = await api.getChildren(folderId);
  const changes = planNumbering(children, opts);
  if (changes.length === 0) return 0;
  const { applied } = await applyRenames(api, changes);
  return applied;
}

/**
 * Agrupa eventos em rajada (arrastar 10 favoritos gera 10 eventos) e renumera cada
 * pasta afetada uma única vez. Como `planNumbering` é idempotente, os `onChanged`
 * disparados pelas nossas próprias renomeações produzem um plano vazio e o ciclo para.
 */
export class AutoNumberer {
  readonly #pending = new Set<string>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #running: Promise<void> = Promise.resolve();

  constructor(
    private readonly api: BookmarksApi,
    private readonly getSettings: () => Promise<Settings>,
    private readonly delayMs = 350,
  ) {}

  touch(folderId: string | undefined): void {
    if (folderId === undefined) return;
    this.#pending.add(folderId);
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#running = this.#running.then(async () => {
        await this.flush();
      });
    }, this.delayMs);
  }

  /** Processa as pastas pendentes. Público para testes e para o fechamento do service worker. */
  async flush(): Promise<number> {
    const folders = [...this.#pending];
    this.#pending.clear();
    if (folders.length === 0) return 0;
    const settings = await this.getSettings();
    if (!settings.autoNumber.enabled || settings.autoNumber.folders.length === 0) return 0;
    let total = 0;
    for (const id of folders) {
      try {
        if (await isWatched(this.api, id, settings.autoNumber.folders)) {
          total += await renumberFolder(this.api, id, settings.numbering);
        }
      } catch {
        // Pasta apagada entre o evento e o processamento: nada a fazer.
      }
    }
    return total;
  }

  idle(): Promise<void> {
    return this.#running;
  }
}
