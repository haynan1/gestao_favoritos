import type { Store } from './store';

export type Tab = 'search' | 'browse' | 'number' | 'dupes';

export interface NavState {
  tab: Tab;
  query: string;
  /** Pasta aberta na aba Navegar. */
  browseId: string;
  /** Pasta selecionada na aba Numerar. */
  numberId: string;
  /** Item a destacar depois de "Localizar". */
  focusId: string | undefined;
}

export interface GoOptions {
  readonly folderId?: string;
  readonly focusId?: string;
}

export interface Ctx {
  readonly store: Store;
  readonly nav: Readonly<NavState>;
  go(tab: Tab, opts?: GoOptions): void;
  rerender(): void;
}

/** ID da Barra de favoritos no Chrome e no Edge. */
export const BOOKMARK_BAR_ID = '1';
