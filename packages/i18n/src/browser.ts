// Web clients only: `localStorage` and `navigator`.
import { type LanguagePreference, parseLanguage, resolveLanguage } from './preference';

const KEY = 'language';

export function readLanguage(): LanguagePreference {
  try {
    return parseLanguage(localStorage.getItem(KEY));
  } catch {
    return 'auto'; // storage unavailable: default
  }
}

export function saveLanguage(pref: LanguagePreference) {
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    // storage unavailable: the choice lasts until reload
  }
}

/** The preference applied to this browser's language. */
export const browserResolved = (pref: LanguagePreference) =>
  resolveLanguage(pref, navigator.language.slice(0, 2));
