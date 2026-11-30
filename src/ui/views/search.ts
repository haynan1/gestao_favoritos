import { search } from '../../core/search';
import type { IndexedEntry } from '../../core/types';
import { copyPath, openUrl, revealInManager } from '../actions';
import type { Ctx } from '../context';
import { h } from '../dom';
import { emptyState, entryRow, type RowAction } from '../row';

const RESULT_LIMIT = 80;

export function bookmarkActions(ctx: Ctx, entry: IndexedEntry): RowAction[] {
  const list: RowAction[] = [
    {
      icon: 'locate',
      label: 'Localizar na pasta',
      run: () => ctx.go('browse', { folderId: entry.parentId ?? entry.id, focusId: entry.id }),
    },
    { icon: 'copy', label: 'Copiar caminho', run: () => void copyPath(entry) },
    { icon: 'external', label: 'Abrir no gerenciador de favoritos', run: () => void revealInManager(entry) },
  ];
  return list;
}

function rowFor(ctx: Ctx, entry: IndexedEntry, ranges: readonly (readonly [number, number])[] = []): HTMLLIElement {
  const openIn = ctx.store.settings.openIn;
  if (entry.kind === 'folder') {
    return entryRow(entry, {
      ranges,
      showPath: true,
      meta: String(entry.childCount),
      activate: () => ctx.go('browse', { folderId: entry.id }),
      actions: [
        { icon: 'hash', label: 'Numerar esta pasta', run: () => ctx.go('number', { folderId: entry.id }) },
        { icon: 'copy', label: 'Copiar caminho', run: () => void copyPath(entry) },
      ],
    });
  }
  const url = entry.url ?? '';
  return entryRow(entry, {
    ranges,
    showPath: true,
    activate: () => void openUrl(url, openIn),
    activateAlt: () => void openUrl(url, openIn === 'new' ? 'current' : 'new'),
    actions: bookmarkActions(ctx, entry),
  });
}

export async function renderSearch(ctx: Ctx, root: HTMLElement): Promise<void> {
  const { snapshot } = ctx.store;
  const query = ctx.nav.query.trim();

  if (query.length === 0) {
    const recent = await chrome.bookmarks.getRecent(12);
    const entries = recent.map((r) => snapshot.byId.get(r.id)).filter((e): e is IndexedEntry => e !== undefined);
    if (entries.length === 0) {
      root.replaceChildren(
        emptyState('search', 'Comece a digitar', 'Busque por nome, site ou pasta. Vários termos refinam o resultado.'),
      );
      return;
    }
    root.replaceChildren(
      h('div', { class: 'section-label' }, 'Adicionados recentemente'),
      h(
        'ul',
        { class: 'list', role: 'listbox', 'aria-label': 'Favoritos recentes' },
        ...entries.map((e) => rowFor(ctx, e)),
      ),
    );
    return;
  }

  const hits = search(snapshot.index, query, { limit: RESULT_LIMIT });
  if (hits.length === 0) {
    root.replaceChildren(
      emptyState(
        'search',
        'Nada encontrado',
        `Nenhum favorito ou pasta corresponde a "${query}". Tente um termo mais curto.`,
      ),
    );
    return;
  }
  root.replaceChildren(
    h(
      'div',
      { class: 'section-label' },
      h(
        'span',
        null,
        hits.length >= RESULT_LIMIT
          ? `${RESULT_LIMIT}+ resultados`
          : `${hits.length} resultado${hits.length === 1 ? '' : 's'}`,
      ),
      h('span', null, 'Ctrl + Enter abre em nova aba'),
    ),
    h(
      'ul',
      { class: 'list', role: 'listbox', 'aria-label': 'Resultados da busca' },
      ...hits.map((hit) => rowFor(ctx, hit.entry, hit.titleRanges)),
    ),
  );
}
