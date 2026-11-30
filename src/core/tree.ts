import type { BookmarkNode, IndexedEntry } from './types';

/** Achata a árvore em uma lista ordenada (pré-ordem), anotando o caminho de cada nó. */
export function flattenTree(roots: readonly BookmarkNode[]): IndexedEntry[] {
  const out: IndexedEntry[] = [];
  const walk = (node: BookmarkNode, path: string[], pathIds: string[], index: number): void => {
    const isFolder = node.url === undefined;
    // O nó raiz invisível do navegador (id "0", sem pai) não é listado, só os seus filhos.
    const isVirtualRoot = node.parentId === undefined;
    if (!isVirtualRoot) {
      out.push({
        id: node.id,
        kind: isFolder ? 'folder' : 'bookmark',
        title: node.title,
        url: node.url,
        parentId: node.parentId,
        index: node.index ?? index,
        path,
        pathIds,
        childCount: node.children?.length ?? 0,
      });
    }
    if (!isFolder && node.children === undefined) return;
    const nextPath = isVirtualRoot ? path : [...path, node.title];
    const nextIds = isVirtualRoot ? pathIds : [...pathIds, node.id];
    node.children?.forEach((child, i) => {
      walk(child, nextPath, nextIds, i);
    });
  };
  roots.forEach((r, i) => {
    walk(r, [], [], i);
  });
  return out;
}

export function findNode(roots: readonly BookmarkNode[], id: string): BookmarkNode | undefined {
  const stack = [...roots];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === undefined) break;
    if (node.id === id) return node;
    if (node.children) stack.push(...node.children);
  }
  return undefined;
}

export interface TreeStats {
  readonly bookmarks: number;
  readonly folders: number;
}

export function stats(entries: readonly IndexedEntry[]): TreeStats {
  let bookmarks = 0;
  let folders = 0;
  for (const e of entries) {
    if (e.kind === 'bookmark') bookmarks++;
    else folders++;
  }
  return { bookmarks, folders };
}

/** "Barra de favoritos › MASTER › 03 - E-COMMERCE" */
export function formatPath(path: readonly string[], sep = ' › '): string {
  return path.map((p) => (p.trim().length > 0 ? p : '(sem nome)')).join(sep);
}
