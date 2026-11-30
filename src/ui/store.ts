import { buildIndex, type SearchIndex } from '../core/search';
import { flattenTree } from '../core/tree';
import type { BookmarkNode, IndexedEntry } from '../core/types';
import { chromeBookmarks } from '../platform/bookmarks';
import { loadSettings, onSettingsChanged, type Settings, saveSettings } from '../platform/settings';

export interface Snapshot {
  readonly roots: readonly BookmarkNode[];
  readonly entries: readonly IndexedEntry[];
  readonly byId: ReadonlyMap<string, IndexedEntry>;
  readonly folders: readonly IndexedEntry[];
  readonly index: SearchIndex;
}

type Listener = () => void;

/**
 * Fonte única de verdade da interface. Recarrega a árvore quando qualquer
 * favorito muda (inclusive em outra janela ou pelo service worker), então a
 * tela nunca mostra um estado velho.
 */
export class Store {
  readonly api = chromeBookmarks();
  #snapshot: Snapshot | undefined;
  #settings: Settings | undefined;
  readonly #listeners = new Set<Listener>();
  #reloadTimer: ReturnType<typeof setTimeout> | undefined;

  get snapshot(): Snapshot {
    if (!this.#snapshot) throw new Error('Store não inicializada');
    return this.#snapshot;
  }

  get settings(): Settings {
    if (!this.#settings) throw new Error('Store não inicializada');
    return this.#settings;
  }

  async init(): Promise<void> {
    const [settings] = await Promise.all([loadSettings(), this.reload(false)]);
    this.#settings = settings;
    onSettingsChanged((s) => {
      this.#settings = s;
      this.#emit();
    });
    const schedule = (): void => {
      if (this.#reloadTimer !== undefined) clearTimeout(this.#reloadTimer);
      this.#reloadTimer = setTimeout(() => void this.reload(), 120);
    };
    chrome.bookmarks.onCreated.addListener(schedule);
    chrome.bookmarks.onRemoved.addListener(schedule);
    chrome.bookmarks.onChanged.addListener(schedule);
    chrome.bookmarks.onMoved.addListener(schedule);
    chrome.bookmarks.onChildrenReordered.addListener(schedule);
  }

  async reload(notify = true): Promise<void> {
    const roots = await this.api.getTree();
    const entries = flattenTree(roots);
    this.#snapshot = {
      roots,
      entries,
      byId: new Map(entries.map((e) => [e.id, e])),
      folders: entries.filter((e) => e.kind === 'folder'),
      index: buildIndex(entries),
    };
    if (notify) this.#emit();
  }

  async updateSettings(fn: (s: Settings) => Settings): Promise<void> {
    this.#settings = await saveSettings(fn(this.settings));
    this.#emit();
  }

  subscribe(fn: Listener): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  #emit(): void {
    for (const fn of this.#listeners) fn();
  }
}
