import type { ThemePreference } from '../platform/settings';

const media = window.matchMedia('(prefers-color-scheme: dark)');

export type ResolvedTheme = 'light' | 'dark';

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === 'system') return media.matches ? 'dark' : 'light';
  return pref;
}

let current: ThemePreference = 'system';

export function applyTheme(pref: ThemePreference): void {
  current = pref;
  document.documentElement.dataset.theme = resolveTheme(pref);
}

/** Acompanha a troca de tema do sistema quando a preferência é "system". */
media.addEventListener('change', () => {
  if (current === 'system') applyTheme('system');
});

/** Alternância rápida do botão do topo: sempre inverte o que está visível agora. */
export function toggled(pref: ThemePreference): ThemePreference {
  return resolveTheme(pref) === 'dark' ? 'light' : 'dark';
}

/* Aplica o último tema conhecido antes do primeiro paint para não piscar. */
try {
  const cached = localStorage.getItem('theme');
  if (cached === 'light' || cached === 'dark' || cached === 'system') applyTheme(cached);
  else applyTheme('system');
} catch {
  applyTheme('system');
}

export function cacheTheme(pref: ThemePreference): void {
  try {
    localStorage.setItem('theme', pref);
  } catch {
    // Armazenamento indisponível: o tema ainda vem de chrome.storage, só pode piscar na abertura.
  }
}
