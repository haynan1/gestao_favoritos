import { type DuplicateGroup, findDuplicates } from '../../core/duplicates';
import { formatPath } from '../../core/tree';
import type { IndexedEntry } from '../../core/types';
import { type Operation, rememberOperation, removeBookmarks, undo } from '../../platform/bookmarks';
import { faviconUrl, openUrl } from '../actions';
import type { Ctx } from '../context';
import { h } from '../dom';
import { confirmDialog, toast } from '../feedback';
import { icon } from '../icons';
import { emptyState, entryRow } from '../row';

async function remove(ctx: Ctx, entries: readonly IndexedEntry[], label: string): Promise<void> {
  const removed = await removeBookmarks(
    ctx.store.api,
    entries.map((e) => e.id),
  );
  const op: Operation = { kind: 'remove', label, removed };
  await rememberOperation(op);
  toast(`${removed.length} ${removed.length === 1 ? 'favorito removido' : 'favoritos removidos'}`, {
    kind: 'ok',
    action: {
      label: 'Desfazer',
      run: async () => {
        const n = await undo(ctx.store.api, op);
        toast(`${n} ${n === 1 ? 'favorito restaurado' : 'favoritos restaurados'}`, { kind: 'ok' });
      },
    },
  });
}

function where(entries: readonly IndexedEntry[]): HTMLElement {
  return h(
    'ul',
    { class: 'watched' },
    ...entries.map((e) =>
      h('li', null, h('span', { class: 'name' }, formatPath([...e.path, e.title || '(sem nome)']))),
    ),
  );
}

function groupCard(ctx: Ctx, group: DuplicateGroup): HTMLElement {
  const [first, ...rest] = group.entries;
  const url = first?.url ?? group.key;
  const head = h(
    'div',
    { class: 'group-head' },
    h('img', { src: faviconUrl(url), alt: '', width: 16, height: 16 }),
    h('span', { class: 'url', title: url }, url),
    h('span', { class: 'badge' }, `${group.entries.length}×`),
    h(
      'button',
      {
        class: 'btn btn-ghost',
        type: 'button',
        title: 'Mantém o primeiro e remove as outras cópias',
        onclick: async () => {
          const ok = await confirmDialog({
            title: `Remover ${rest.length} ${rest.length === 1 ? 'cópia' : 'cópias'}?`,
            body: h(
              'div',
              null,
              h('p', null, 'Fica apenas o primeiro. Serão removidos:'),
              where(rest),
              h('p', null, 'Você pode desfazer logo em seguida.'),
            ),
            confirmLabel: 'Remover cópias',
            danger: true,
          });
          if (ok) await remove(ctx, rest, `Remover duplicados de ${url}`);
        },
      },
      'Manter 1',
    ),
  );

  const list = h('ul', { class: 'list', role: 'listbox', 'aria-label': `Cópias de ${url}` });
  for (const e of group.entries) {
    list.append(
      entryRow(e, {
        showPath: true,
        activate: () => ctx.go('browse', { folderId: e.parentId ?? e.id, focusId: e.id }),
        activateAlt: () => void openUrl(e.url ?? '', 'new'),
        actions: [
          {
            icon: 'locate',
            label: 'Localizar na pasta',
            run: () => ctx.go('browse', { folderId: e.parentId ?? e.id, focusId: e.id }),
          },
          {
            icon: 'trash',
            label: 'Remover este favorito',
            run: async () => {
              const ok = await confirmDialog({
                title: 'Remover favorito?',
                body: h('div', null, where([e]), h('p', null, 'Você pode desfazer logo em seguida.')),
                confirmLabel: 'Remover',
                danger: true,
              });
              if (ok) await remove(ctx, [e], `Remover ${e.title}`);
            },
          },
        ],
      }),
    );
  }
  return h('section', { class: 'group' }, head, list);
}

export function renderDuplicates(ctx: Ctx, root: HTMLElement): void {
  const groups = findDuplicates(ctx.store.snapshot.entries);
  if (groups.length === 0) {
    root.replaceChildren(
      emptyState('check', 'Nenhum duplicado', 'Cada endereço aparece uma única vez nos seus favoritos.'),
    );
    return;
  }
  const extra = groups.reduce((n, g) => n + g.entries.length - 1, 0);
  root.replaceChildren(
    h(
      'div',
      { class: 'section-label' },
      h('span', null, `${groups.length} endereços repetidos`),
      h('span', { class: 'badge' }, icon('copies', 12), `${extra} cópias`),
    ),
    ...groups.map((g) => groupCard(ctx, g)),
  );
}
