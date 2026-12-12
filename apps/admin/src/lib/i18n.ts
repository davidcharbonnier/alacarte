import { createI18n, type Language, languages } from '@alacarte/i18n';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale/fr';

export type LanguagePreference = 'auto' | Language;

const LANGUAGE_KEY = 'language';
const browser = navigator.language.slice(0, 2);

export function readLanguage(): LanguagePreference {
  try {
    const v = localStorage.getItem(LANGUAGE_KEY);
    return v === 'auto' ? v : (languages.find((l) => l === v) ?? 'auto');
  } catch {
    return 'auto'; // storage unavailable: default
  }
}

/** `auto` picks the browser language when supported, else English. */
const resolve = (pref: LanguagePreference): Language =>
  pref !== 'auto' ? pref : (languages.find((l) => l === browser) ?? 'en');

export const browserLanguage = resolve('auto');
export const i18n = createI18n(resolve(readLanguage()));

const syncHtmlLang = (lng: string) => {
  document.documentElement.lang = lng;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export function setLanguage(pref: LanguagePreference) {
  try {
    localStorage.setItem(LANGUAGE_KEY, pref);
  } catch {
    // storage unavailable: the choice lasts until reload
  }
  void i18n.changeLanguage(resolve(pref));
}

export const timeAgo = (iso: string) =>
  formatDistanceToNow(new Date(iso), {
    addSuffix: true,
    locale: i18n.language === 'fr' ? fr : undefined,
  });
