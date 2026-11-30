import type { BookmarkNode } from '../src/core/types';
import type { BookmarksApi } from '../src/platform/bookmarks';

interface MutableNode {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  children?: MutableNode[];
}

export interface Spec {
  title: string;
  url?: string;
  children?: Spec[];
}

/** Implementação em memória de `chrome.bookmarks` com a mesma semântica de índices. */
export class FakeBookmarks implements BookmarksApi {
  readonly root: MutableNode = { id: '0', title: '', children: [] };
  readonly #byId = new Map<string, MutableNode>([['0', this.root]]);
  #seq = 1;
  readonly updates: string[] = [];

  constructor(top: Spec[]) {
    for (const spec of top) this.#add(this.root, spec);
  }

  #add(parent: MutableNode, spec: Spec, index?: number): MutableNode {
    const node: MutableNode = { id: String(this.#seq++), parentId: parent.id, title: spec.title };
    if (spec.url !== undefined) node.url = spec.url;
    else node.children = [];
    parent.children ??= [];
    parent.children.splice(index ?? parent.children.length, 0, node);
    this.#byId.set(node.id, node);
    for (const c of spec.children ?? []) this.#add(node, c);
    return node;
  }

  #snap(n: MutableNode, deep: boolean): BookmarkNode {
    const parent = n.parentId === undefined ? undefined : this.#byId.get(n.parentId);
    const index = parent?.children?.indexOf(n);
    return {
      id: n.id,
      parentId: n.parentId,
      index,
      title: n.title,
      url: n.url,
      children: n.children && deep ? n.children.map((c) => this.#snap(c, true)) : undefined,
    };
  }

  #must(id: string): MutableNode {
    const n = this.#byId.get(id);
    if (!n) throw new Error(`Can't find bookmark for id ${id}.`);
    return n;
  }

  byTitle(title: string): MutableNode {
    for (const n of this.#byId.values()) if (n.title === title) return n;
    throw new Error(`sem nó "${title}"`);
  }

  titles(id: string): string[] {
    return (this.#must(id).children ?? []).map((c) => c.title);
  }

  async getTree() {
    return [this.#snap(this.root, true)];
  }
  async getChildren(id: string) {
    return (this.#must(id).children ?? []).map((c) => this.#snap(c, false));
  }
  async get(id: string) {
    return [this.#snap(this.#must(id), false)];
  }
  async update(id: string, changes: { title: string }) {
    const n = this.#must(id);
    if (n.parentId === '0') throw new Error("Can't modify the root bookmark folders.");
    n.title = changes.title;
    this.updates.push(id);
    return this.#snap(n, false);
  }
  async remove(id: string) {
    const n = this.#must(id);
    const parent = this.#must(n.parentId ?? '0');
    parent.children = (parent.children ?? []).filter((c) => c !== n);
    this.#byId.delete(id);
  }
  async create(details: { parentId: string; index: number; title: string; url?: string }) {
    const spec: Spec =
      details.url === undefined ? { title: details.title } : { title: details.title, url: details.url };
    return this.#snap(this.#add(this.#must(details.parentId), spec, details.index), false);
  }
}

export const bm = (title: string, url = `https://${title.toLowerCase().replace(/\W+/gu, '')}.example/`): Spec => ({
  title,
  url,
});
export const folder = (title: string, ...children: Spec[]): Spec => ({ title, children });
