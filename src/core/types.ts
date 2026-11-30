/**
 * Modelo de domínio independente da API do navegador.
 * Tudo em `core/` é puro (sem `chrome.*`), o que permite testar sem navegador.
 */

export interface BookmarkNode {
  readonly id: string;
  readonly parentId?: string | undefined;
  readonly index?: number | undefined;
  readonly title: string;
  readonly url?: string | undefined;
  readonly children?: readonly BookmarkNode[] | undefined;
}

export type EntryKind = 'bookmark' | 'folder';

/** Um nó achatado, com o caminho completo (da raiz até a pasta que o contém). */
export interface IndexedEntry {
  readonly id: string;
  readonly kind: EntryKind;
  readonly title: string;
  readonly url: string | undefined;
  readonly parentId: string | undefined;
  /** Posição dentro da pasta pai (0-based). */
  readonly index: number;
  /** Títulos das pastas ancestrais, da mais externa para a mais interna. */
  readonly path: readonly string[];
  /** IDs das pastas ancestrais, alinhados com `path`. */
  readonly pathIds: readonly string[];
  /** Pastas: quantidade de filhos diretos. */
  readonly childCount: number;
}

export type PadMode = 'auto' | 2 | 3 | 4;

export interface NumberingOptions {
  /** Primeiro número da sequência (o padrão é 0, ou seja "00 - "). */
  readonly start: number;
  readonly pad: PadMode;
  readonly separator: string;
  readonly uppercase: boolean;
  /** Se pastas também recebem número. */
  readonly includeFolders: boolean;
  /** Favoritos sem nome (só ícone na barra) são preservados e não consomem número. */
  readonly skipUntitled: boolean;
}

export interface RenameChange {
  readonly id: string;
  readonly before: string;
  readonly after: string;
}
