export type ThemePreference = 'system' | 'light' | 'dark';

const themes: readonly ThemePreference[] = ['system', 'light', 'dark'];

// index.html applies the saved theme with the same keys before first paint (no flash).
const THEME_KEY = 'theme';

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
