import { findNode } from '../../core/tree';
import type { IndexedEntry } from '../../core/types';
import { copyPath, openUrl, revealInManager } from '../actions';
import { BOOKMARK_BAR_ID, type Ctx } from '../context';
import { h } from '../dom';
import { icon } from '../icons';
import { emptyState, entryRow } from '../row';
import { bookmarkActions } from './search';

function crumbbar(ctx: Ctx, folder: IndexedEntry | undefined): HTMLElement {
  const nav = h('nav', { class: 'crumbs-nav', 'aria-label': 'Caminho da pasta' });
  const trail = folder ? [...folder.pathIds.map((id) => ctx.store.snapshot.byId.get(id)), folder] : [];
  trail.forEach((node, i) => {
    if (!node) return;
    if (i > 0) nav.append(h('span', { class: 'crumb-sep', 'aria-hidden': 'true' }, icon('chevronRight', 12)));
    const isLast = i === trail.length - 1;
    nav.append(
      h(
        'button',
        {
          class: 'crumb',
          type: 'button',
          title: node.title,
          'aria-current': isLast ? 'page' : undefined,
          onclick: isLast ? undefined : () => ctx.go('browse', { folderId: node.id }),
        },
        node.title.trim() || '(sem nome)',
      ),
    );
  });

  const parentId = folder?.parentId;
  const canGoUp = parentId !== undefined && parentId !== '0';
  return h(
    'div',
    { class: 'crumbbar' },
    h(
      'button',
      {
        class: 'icon-btn',
        type: 'button',
        'aria-label': 'Pasta acima',
        title: 'Pasta acima',
        disabled: !canGoUp,
        onclick: () => canGoUp && ctx.go('browse', { folderId: parentId }),
      },
      icon('arrowLeft', 16),
    ),
    nav,
    folder
      ? h(
          'button',
          {
            class: 'icon-btn',
            type: 'button',
            'aria-label': 'Numerar esta pasta',
            title: 'Numerar esta pasta',
            onclick: () => ctx.go('number', { folderId: folder.id }),
          },
          icon('hash', 16),
        )
      : null,
  );
}

/** Nível superior: as pastas-raiz do navegador (Barra de favoritos, Outros favoritos, Celular). */
function rootsList(ctx: Ctx): HTMLElement {
  const roots = ctx.store.snapshot.entries.filter((e) => e.path.length === 0 && e.id !== BOOKMARK_BAR_ID);
  return h(
    'ul',
    { class: 'list', role: 'listbox', 'aria-label': 'Pastas principais' },
    ...roots.map((e) =>
      entryRow(e, { meta: String(e.childCount), activate: () => ctx.go('browse', { folderId: e.id }) }),
    ),
  );
}

export function renderBrowse(ctx: Ctx, root: HTMLElement): void {
  const { snapshot, settings } = ctx.store;
  let folderId = ctx.nav.browseId;
  let folder = snapshot.byId.get(folderId);
  if (folder?.kind !== 'folder') {
    folderId = BOOKMARK_BAR_ID;
    folder = snapshot.byId.get(folderId);
  }
  const node = findNode(snapshot.roots, folderId);
  const watched = new Set(settings.autoNumber.folders.map((f) => f.id));

  const children = (node?.children ?? [])
    .map((c) => snapshot.byId.get(c.id))
    .filter((e): e is IndexedEntry => e !== undefined);

  const list = h('ul', { class: 'list', role: 'listbox', 'aria-label': `Conteúdo de ${folder?.title ?? 'pasta'}` });
  for (const entry of children) {
    if (entry.kind === 'folder') {
      list.append(
        entryRow(entry, {
          meta: watched.has(entry.id)
            ? h('span', { class: 'badge', title: 'Numeração automática ativa' }, '#', String(entry.childCount))
            : String(entry.childCount),
          activate: () => ctx.go('browse', { folderId: entry.id }),
          actions: [
            { icon: 'hash', label: 'Numerar esta pasta', run: () => ctx.go('number', { folderId: entry.id }) },
            { icon: 'copy', label: 'Copiar caminho', run: () => void copyPath(entry) },
            { icon: 'external', label: 'Abrir no gerenciador de favoritos', run: () => void revealInManager(entry) },
          ],
        }),
      );
    } else {
      const url = entry.url ?? '';
      list.append(
        entryRow(entry, {
          activate: () => void openUrl(url, settings.openIn),
          activateAlt: () => void openUrl(url, settings.openIn === 'new' ? 'current' : 'new'),
          actions: bookmarkActions(ctx, entry).filter((a) => a.icon !== 'locate'),
        }),
      );
    }
  }

  root.replaceChildren(
    crumbbar(ctx, folder),
    children.length > 0 ? list : emptyState('folderOpen', 'Pasta vazia', 'Nada guardado aqui ainda.'),
  );
  if (folder?.id === BOOKMARK_BAR_ID) {
    root.append(h('div', { class: 'section-label' }, 'Outras raízes'), rootsList(ctx));
  }

  // "Localizar": rola até o item e o destaca brevemente.
  const focusId = ctx.nav.focusId;
  if (focusId) {
    const target = root.querySelector<HTMLElement>(`[data-id="${CSS.escape(focusId)}"]`);
    if (target) {
      target.classList.add('flash');
      target.setAttribute('aria-selected', 'true');
      target.scrollIntoView({ block: 'center' });
    }
  }
}
