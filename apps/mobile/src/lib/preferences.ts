import { type Language, languages } from '@alacarte/i18n';
import { prefs } from './storage';

export type ThemePreference = 'system' | 'light' | 'dark';
const themes: readonly ThemePreference[] = ['system', 'light', 'dark'];
export type LanguagePreference = 'auto' | Language;
const languagePreferences: readonly LanguagePreference[] = ['auto', ...languages];

// MMKV is synchronous, so both are known before the first render (no flash, SET-02, I18N-03).
export function readTheme(): ThemePreference {
  const v = prefs.getString('theme');
  return themes.find((t) => t === v) ?? 'system';
}
export const saveTheme = (v: ThemePreference) => prefs.set('theme', v);

export function readLanguage(): LanguagePreference {
  const v = prefs.getString('language');
  return languagePreferences.find((l) => l === v) ?? 'auto';
}
export const saveLanguage = (v: LanguagePreference) => prefs.set('language', v);

/** I18N-03: saved preference, else the device language when supported, else English. */
export function resolveLanguage(pref: LanguagePreference, device: string | null | undefined) {
  return pref !== 'auto' ? pref : (languages.find((l) => l === device) ?? 'en');
}
