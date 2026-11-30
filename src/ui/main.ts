import './styles.css';
import { stats } from '../core/tree';
import { surface } from './actions';
import { BOOKMARK_BAR_ID, type Ctx, type GoOptions, type NavState, type Tab } from './context';
import { debounce, h } from './dom';
import { toast } from './feedback';
import { type IconName, icon } from './icons';
import { activateRow } from './row';
import { Store } from './store';
import { applyTheme, cacheTheme, resolveTheme, toggled } from './theme';
import { renderBrowse } from './views/browse';
import { renderDuplicates } from './views/duplicates';
import { renderNumbering } from './views/numbering';
import { renderSearch } from './views/search';
import { openSettings } from './views/settings';

const TABS: readonly { id: Tab; label: string; icon: IconName }[] = [
  { id: 'search', label: 'Buscar', icon: 'search' },
  { id: 'browse', label: 'Navegar', icon: 'folder' },
  { id: 'number', label: 'Numerar', icon: 'hash' },
  { id: 'dupes', label: 'Duplicados', icon: 'copies' },
];

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} ausente no HTML`);
  return el as T;
};

async function boot(): Promise<void> {
  document.body.dataset.surface = surface;
  const store = new Store();
  await store.init();

  const nav: NavState = {
    tab: 'search',
    query: '',
    browseId: BOOKMARK_BAR_ID,
    numberId: BOOKMARK_BAR_ID,
    focusId: undefined,
  };
  const view = $('view');
  const input = $<HTMLInputElement>('q');
  const tabsEl = $('tabs');
  const statusEl = $('status');
  let renderSeq = 0;

  const ctx: Ctx = {
    store,
    nav,
    go(tab: Tab, opts: GoOptions = {}) {
      nav.tab = tab;
      nav.focusId = opts.focusId;
      if (opts.folderId && tab === 'browse') nav.browseId = opts.folderId;
      if (opts.folderId && tab === 'number') nav.numberId = opts.folderId;
      // Ao abrir "Numerar" a partir de "Navegar", herda a pasta aberta.
      if (tab === 'number' && !opts.folderId) nav.numberId = nav.browseId;
      void render();
      if (tab !== 'search') view.scrollTop = 0;
    },
    rerender: () => void render(),
  };

  /* ---------- Tema ---------- */
  const syncTheme = (): void => {
    applyTheme(store.settings.theme);
    cacheTheme(store.settings.theme);
    themeBtn.replaceChildren(icon(resolveTheme(store.settings.theme) === 'dark' ? 'sun' : 'moon', 17));
    const next = resolveTheme(toggled(store.settings.theme)) === 'dark' ? 'escuro' : 'claro';
    themeBtn.setAttribute('aria-label', `Mudar para tema ${next}`);
    themeBtn.title = `Mudar para tema ${next}`;
  };

  const themeBtn = h('button', {
    class: 'icon-btn',
    type: 'button',
    onclick: () => void store.updateSettings((s) => ({ ...s, theme: toggled(s.theme) })),
  });

  const windowId = (await chrome.windows.getCurrent()).id;
  const topActions = $('top-actions');
  if (surface === 'popup') {
    topActions.append(
      h(
        'button',
        {
          class: 'icon-btn',
          type: 'button',
          'aria-label': 'Abrir no painel lateral',
          title: 'Abrir no painel lateral',
          // sidePanel.open precisa ser chamado dentro do gesto do usuário: sem await antes dele.
          onclick: () => {
            if (windowId === undefined) return;
            chrome.sidePanel
              .open({ windowId })
              .then(() => window.close())
              .catch((e: unknown) => toast(`Não foi possível abrir o painel: ${String(e)}`, { kind: 'err' }));
          },
        },
        icon('panel', 17),
      ),
    );
  }
  topActions.append(
    themeBtn,
    h(
      'button',
      {
        class: 'icon-btn',
        type: 'button',
        'aria-label': 'Configurações',
        title: 'Configurações',
        onclick: () => openSettings(ctx),
      },
      icon('settings', 17),
    ),
  );
  $('search-icon').append(icon('search', 17));

  /* ---------- Abas ---------- */
  const tabButtons = new Map<Tab, HTMLButtonElement>();
  for (const [i, t] of TABS.entries()) {
    const btn = h(
      'button',
      {
        class: 'tab',
        type: 'button',
        role: 'tab',
        id: `tab-${t.id}`,
        'aria-controls': 'view',
        title: `${t.label} (Alt+${i + 1})`,
        onclick: () => ctx.go(t.id),
      },
      icon(t.icon, 15),
      t.label,
    );
    tabButtons.set(t.id, btn);
    tabsEl.append(btn);
  }

  /* ---------- Render ---------- */
  async function render(): Promise<void> {
    const seq = ++renderSeq;
    // Fonte da verdade é o próprio campo: cobre o texto digitado antes do boot terminar.
    nav.query = input.value;
    for (const [id, btn] of tabButtons) {
      btn.setAttribute('aria-selected', String(id === nav.tab));
      btn.tabIndex = id === nav.tab ? 0 : -1;
    }
    view.setAttribute('aria-labelledby', `tab-${nav.tab}`);
    syncTheme();

    // Renderiza fora da tela e só troca se ainda for o render mais recente (evita corrida entre teclas).
    const next = h('div');
    try {
      switch (nav.tab) {
        case 'search':
          await renderSearch(ctx, next);
          break;
        case 'browse':
          renderBrowse(ctx, next);
          break;
        case 'number':
          await renderNumbering(ctx, next);
          break;
        case 'dupes':
          renderDuplicates(ctx, next);
          break;
      }
    } catch (e) {
      if (seq === renderSeq)
        toast(`Erro ao exibir a tela: ${e instanceof Error ? e.message : String(e)}`, { kind: 'err' });
      return;
    }
    if (seq !== renderSeq) return;
    view.replaceChildren(...next.childNodes);
    if (nav.focusId) {
      view.querySelector<HTMLElement>(`[data-id="${CSS.escape(nav.focusId)}"]`)?.scrollIntoView({ block: 'center' });
    }
    if (nav.tab === 'search') select(0);

    const { bookmarks, folders } = stats(store.snapshot.entries);
    statusEl.replaceChildren(
      h('span', null, `${bookmarks.toLocaleString('pt-BR')} favoritos · ${folders.toLocaleString('pt-BR')} pastas`),
      h(
        'span',
        { class: 'hints', 'aria-hidden': 'true' },
        h('span', null, h('kbd', null, '↑↓'), 'navegar'),
        h('span', null, h('kbd', null, '↵'), 'abrir'),
        h('span', null, h('kbd', null, 'Esc'), 'limpar'),
      ),
    );
  }

  /* ---------- Seleção por teclado ---------- */
  let selected = -1;
  const rows = (): HTMLElement[] => [...view.querySelectorAll<HTMLElement>('.row[role="option"]')];
  function select(i: number): void {
    const list = rows();
    if (list.length === 0) {
      selected = -1;
      input.removeAttribute('aria-activedescendant');
      return;
    }
    selected = Math.max(0, Math.min(i, list.length - 1));
    list.forEach((r, idx) => {
      r.setAttribute('aria-selected', String(idx === selected));
      if (!r.id) r.id = `row-${idx}`;
    });
    const cur = list[selected];
    if (cur) {
      input.setAttribute('aria-activedescendant', cur.id);
      cur.scrollIntoView({ block: 'nearest' });
    }
  }

  const runSearch = debounce(() => {
    nav.query = input.value;
    if (nav.tab !== 'search') nav.tab = 'search';
    void render();
  }, 60);
  input.addEventListener('input', runSearch);

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      select(selected + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      const row = rows()[selected];
      if (row) {
        e.preventDefault();
        activateRow(row, e.ctrlKey || e.metaKey);
      }
    } else if (e.key === 'Escape' && input.value) {
      e.preventDefault();
      input.value = '';
      nav.query = '';
      void render();
    }
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement | null;
    const typing =
      target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target?.isContentEditable;
    if (e.key === '/' && !typing) {
      e.preventDefault();
      input.focus();
      input.select();
    } else if (e.altKey && /^[1-4]$/u.test(e.key)) {
      e.preventDefault();
      const tab = TABS[Number(e.key) - 1];
      if (tab) ctx.go(tab.id);
    }
  });

  store.subscribe(() => void render());
  await render();
  input.focus();
}

boot().catch((e: unknown) => {
  toast(`Falha ao carregar: ${e instanceof Error ? e.message : String(e)}`, { kind: 'err', durationMs: 10000 });
});
