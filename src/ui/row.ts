import type { Range } from '../core/search';
import { formatPath } from '../core/tree';
import type { IndexedEntry } from '../core/types';
import { faviconUrl, hostOf } from './actions';
import { h, highlighted } from './dom';
import { type IconName, icon } from './icons';

export interface RowAction {
  readonly icon: IconName;
  readonly label: string;
  readonly run: () => void;
}

export interface RowOptions {
  readonly ranges?: readonly Range[];
  readonly showPath?: boolean;
  readonly meta?: Node | string;
  readonly actions?: readonly RowAction[];
  /** Ação principal (clique, Enter). */
  readonly activate: () => void;
  /** Ação alternativa (Ctrl/Cmd + clique, Ctrl/Cmd + Enter). */
  readonly activateAlt?: () => void;
}

/** Linhas navegáveis pelo teclado. A tecla Enter no campo de busca dispara estes handlers. */
const handlers = new WeakMap<HTMLElement, Pick<RowOptions, 'activate' | 'activateAlt'>>();

export function activateRow(row: HTMLElement, alt: boolean): void {
  const hnd = handlers.get(row);
  if (!hnd) return;
  if (alt && hnd.activateAlt) hnd.activateAlt();
  else hnd.activate();
}

/** As pastas mais próximas do item são as que importam; o início vira "…". Caminho completo no title. */
export function shortPath(path: readonly string[], keep = 2): string {
  return path.length <= keep ? formatPath(path) : `… › ${formatPath(path.slice(-keep))}`;
}

export function entryRow(entry: IndexedEntry, opts: RowOptions): HTMLLIElement {
  const isFolder = entry.kind === 'folder';
  const title = entry.title.trim();

  const iconBox = h('span', { class: isFolder ? 'row-icon folder' : 'row-icon' });
  if (isFolder) {
    iconBox.append(icon('folder', 17));
  } else if (entry.url) {
    const img = h('img', {
      src: faviconUrl(entry.url),
      alt: '',
      width: 16,
      height: 16,
      loading: 'lazy',
      decoding: 'async',
    });
    img.addEventListener('error', () => img.replaceWith(icon('globe', 16)), { once: true });
    iconBox.append(img);
  }

  const titleEl = h('div', { class: title ? 'row-title' : 'row-title untitled' });
  if (title) titleEl.append(opts.ranges?.length ? highlighted(entry.title, opts.ranges) : entry.title);
  else titleEl.append(isFolder ? 'Pasta sem nome' : 'Sem nome (só ícone)');

  const sub = h('div', { class: 'row-sub' });
  const host = hostOf(entry.url);
  if (host) sub.append(h('span', { class: 'host' }, host));
  if (opts.showPath && entry.path.length > 0) {
    if (host) sub.append(h('span', { 'aria-hidden': 'true' }, '·'));
    sub.append(h('span', { class: 'crumbs', title: formatPath(entry.path) }, shortPath(entry.path)));
  }

  const actions = h('div', { class: 'row-actions' });
  for (const a of opts.actions ?? []) {
    actions.append(
      h(
        'button',
        {
          class: 'icon-btn',
          type: 'button',
          title: a.label,
          'aria-label': a.label,
          tabindex: -1,
          onclick: (ev: Event) => {
            ev.stopPropagation();
            a.run();
          },
        },
        icon(a.icon, 15),
      ),
    );
  }

  const row = h(
    'li',
    {
      class: 'row',
      role: 'option',
      'aria-selected': 'false',
      'data-id': entry.id,
      title: entry.url ?? undefined,
      onclick: (ev: Event) => {
        const e = ev as MouseEvent;
        if ((e.ctrlKey || e.metaKey) && opts.activateAlt) opts.activateAlt();
        else opts.activate();
      },
      onauxclick: (ev: Event) => {
        if ((ev as MouseEvent).button === 1 && opts.activateAlt) opts.activateAlt();
      },
    },
    iconBox,
    h('div', { class: 'row-main' }, titleEl, sub.childNodes.length ? sub : null),
    h('div', { class: 'row-end' }, opts.meta ? h('span', { class: 'row-meta' }, opts.meta) : null, actions),
  );
  handlers.set(row, { activate: opts.activate, ...(opts.activateAlt ? { activateAlt: opts.activateAlt } : {}) });
  return row;
}

export function emptyState(glyph: IconName, title: string, text: string, action?: Node): HTMLElement {
  return h(
    'div',
    { class: 'empty' },
    h('span', { class: 'glyph' }, icon(glyph, 20)),
    h('strong', null, title),
    h('p', null, text),
    action ?? null,
  );
}
