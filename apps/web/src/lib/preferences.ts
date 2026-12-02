import { type Language, languages } from '@alacarte/i18n';

export type ThemePreference = 'system' | 'light' | 'dark';
export type LanguagePreference = 'auto' | Language;

const themes: readonly ThemePreference[] = ['system', 'light', 'dark'];
const languagePreferences: readonly LanguagePreference[] = ['auto', ...languages];

// index.html applies the saved theme with the same keys before first paint (no flash).
const THEME_KEY = 'theme';
const LANGUAGE_KEY = 'language';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage unavailable: defaults
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable: the choice lasts until reload
  }
}

/** SET-02: saved choice, default `system`. */
export function readTheme(): ThemePreference {
  const v = read(THEME_KEY);
  return themes.find((t) => t === v) ?? 'system';
}

export const isDark = (pref: ThemePreference, systemDark: boolean) =>
  pref === 'dark' || (pref === 'system' && systemDark);

/** Persists and applies the choice: `.dark` on `<html>`. */
export function setTheme(pref: ThemePreference) {
  save(THEME_KEY, pref);
  document.documentElement.classList.toggle(
    'dark',
    isDark(pref, matchMedia('(prefers-color-scheme: dark)').matches),
  );
}

/** While the preference is `system`, follow the OS when it flips. */
export function followSystemTheme() {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (readTheme() === 'system') setTheme('system');
  });
}

export function readLanguage(): LanguagePreference {
  const v = read(LANGUAGE_KEY);
  return languagePreferences.find((l) => l === v) ?? 'auto';
}

export const saveLanguage = (v: LanguagePreference) => save(LANGUAGE_KEY, v);

/** I18N-03/D-10: saved preference, else the browser language when supported, else English. */
export function resolveLanguage(pref: LanguagePreference, browser: string | null | undefined) {
  return pref !== 'auto' ? pref : (languages.find((l) => l === browser) ?? 'en');
}
