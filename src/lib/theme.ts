import type { ThemePreference } from '../types';

const STORAGE_KEY = 'color-scheme';

export function getThemePreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark') return v;
  } catch {
    // ignore
  }
  return 'system';
}

export function getResolvedTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemePreference(pref: ThemePreference): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = pref === 'system' ? 'light dark' : pref;
  if (meta) {
    meta.content = content;
  }
  try {
    if (pref === 'system') {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, pref);
    }
  } catch {
    // Theme still applied via meta even if localStorage is blocked
  }
}

export function subscribeThemeChanges(onChange: () => void): () => void {
  const mql = window.matchMedia('(prefers-color-scheme: dark)');
  const onMedia = () => onChange();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      const pref = getThemePreference();
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) meta.content = pref === 'system' ? 'light dark' : pref;
      onChange();
    }
  };
  mql.addEventListener('change', onMedia);
  window.addEventListener('storage', onStorage);
  return () => {
    mql.removeEventListener('change', onMedia);
    window.removeEventListener('storage', onStorage);
  };
}
