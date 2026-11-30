import { formatPath } from '../core/tree';
import type { IndexedEntry } from '../core/types';
import type { OpenTarget } from '../platform/settings';
import { toast } from './feedback';

const isPanel = new URLSearchParams(location.search).get('surface') === 'panel';
export const surface: 'popup' | 'panel' = isPanel ? 'panel' : 'popup';

/** Esquemas que uma extensão não deve (ou não consegue) abrir programaticamente. */
const BLOCKED = /^(javascript|data|vbscript):/iu;

export async function openUrl(url: string, target: OpenTarget): Promise<void> {
  if (BLOCKED.test(url)) {
    toast('Bookmarklets e links "javascript:" só podem ser abertos pela barra de favoritos.', { kind: 'err' });
    return;
  }
  if (target === 'new') {
    await chrome.tabs.create({ url, active: true });
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id !== undefined) await chrome.tabs.update(tab.id, { url });
    else await chrome.tabs.create({ url });
  }
  if (surface === 'popup') window.close();
}

/** Abre o gerenciador de favoritos do navegador já na pasta do item. */
export async function revealInManager(entry: IndexedEntry): Promise<void> {
  const folderId = entry.kind === 'folder' ? entry.id : entry.parentId;
  const isEdge = navigator.userAgent.includes('Edg/');
  const base = isEdge ? 'edge://favorites/' : 'chrome://bookmarks/';
  await chrome.tabs.create({ url: folderId ? `${base}?id=${encodeURIComponent(folderId)}` : base });
  if (surface === 'popup') window.close();
}

export function fullPath(entry: IndexedEntry): string {
  return formatPath([...entry.path, entry.title.trim() || '(sem nome)']);
}

export async function copyPath(entry: IndexedEntry): Promise<void> {
  try {
    await navigator.clipboard.writeText(fullPath(entry));
    toast('Caminho copiado', { kind: 'ok' });
  } catch {
    toast('Não foi possível copiar o caminho', { kind: 'err' });
  }
}

export function faviconUrl(pageUrl: string): string {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', pageUrl);
  u.searchParams.set('size', '32');
  return u.toString();
}

export function hostOf(url: string | undefined): string {
  if (!url) return '';
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./u, '') || u.protocol.replace(':', '');
  } catch {
    return '';
  }
}
