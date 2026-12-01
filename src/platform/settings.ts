import { DEFAULT_NUMBERING } from '../core/numbering';
import type { NumberingOptions, PadMode } from '../core/types';

export type ThemePreference = 'system' | 'light' | 'dark';
export type OpenTarget = 'current' | 'new';

export interface WatchedFolder {
  readonly id: string;
  /** Também mantém numeradas as subpastas. */
  readonly recursive: boolean;
}

export interface Settings {
  readonly theme: ThemePreference;
  readonly openIn: OpenTarget;
  readonly numbering: NumberingOptions;
  readonly autoNumber: {
    readonly enabled: boolean;
    readonly folders: readonly WatchedFolder[];
  };
}

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  theme: 'system',
  openIn: 'new',
  numbering: DEFAULT_NUMBERING,
  autoNumber: Object.freeze({ enabled: true, folders: Object.freeze([]) }),
});

const KEY = 'settings.v1';
/**
 * Versão do formato salvo. v2: o padrão de "abrir favorito" passou de mesma aba para nova aba;
 * preferências salvas antes disso herdaram o padrão antigo sem escolha explícita, então são reiniciadas.
 */
const SCHEMA = 2;

/* ---------- Validação: nunca confiar no que está salvo (pode vir de versão antiga ou corrompido) ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const pick = <T>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const PADS: readonly PadMode[] = ['auto', 2, 3, 4];
const SEPARATORS = [' - ', ' – ', ' — ', '. ', ' ', '-', ') '] as const;

export const SEPARATOR_CHOICES: readonly string[] = SEPARATORS;

function parseNumbering(v: unknown): NumberingOptions {
  const d = DEFAULT_NUMBERING;
  if (!isObj(v)) return d;
  const start =
    typeof v.start === 'number' && Number.isInteger(v.start) && v.start >= 0 && v.start <= 999 ? v.start : d.start;
  return {
    start,
    pad: pick(v.pad, PADS, d.pad),
    separator: pick(v.separator, SEPARATORS as readonly string[], d.separator),
    uppercase: bool(v.uppercase, d.uppercase),
    includeFolders: bool(v.includeFolders, d.includeFolders),
    skipUntitled: bool(v.skipUntitled, d.skipUntitled),
  };
}

export function parseSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (!isObj(raw)) return d;
  const auto = isObj(raw.autoNumber) ? raw.autoNumber : {};
  const folders = Array.isArray(auto.folders)
    ? auto.folders
        .filter((f): f is Record<string, unknown> => isObj(f) && typeof f.id === 'string' && f.id.length > 0)
        .map((f) => ({ id: String(f.id), recursive: bool(f.recursive, false) }))
    : [];
  return {
    theme: pick(raw.theme, ['system', 'light', 'dark'] as const, d.theme),
    openIn: raw.schema === SCHEMA ? pick(raw.openIn, ['current', 'new'] as const, d.openIn) : d.openIn,
    numbering: parseNumbering(raw.numbering),
    autoNumber: { enabled: bool(auto.enabled, d.autoNumber.enabled), folders },
  };
}

export async function loadSettings(storage: chrome.storage.StorageArea = chrome.storage.sync): Promise<Settings> {
  const data = await storage.get(KEY);
  return parseSettings(data[KEY]);
}

export async function saveSettings(
  next: Settings,
  storage: chrome.storage.StorageArea = chrome.storage.sync,
): Promise<Settings> {
  const clean = parseSettings(next);
  await storage.set({ [KEY]: { ...clean, schema: SCHEMA } });
  return clean;
}

export function onSettingsChanged(cb: (s: Settings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string): void => {
    if (area === 'sync' && KEY in changes) cb(parseSettings(changes[KEY]?.newValue));
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

export function withWatched(s: Settings, folder: WatchedFolder): Settings {
  const rest = s.autoNumber.folders.filter((f) => f.id !== folder.id);
  return { ...s, autoNumber: { ...s.autoNumber, folders: [...rest, folder] } };
}

export function withoutWatched(s: Settings, id: string): Settings {
  return { ...s, autoNumber: { ...s.autoNumber, folders: s.autoNumber.folders.filter((f) => f.id !== id) } };
}
