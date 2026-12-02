import { createI18n } from '@alacarte/i18n';
import {
  type LanguagePreference,
  readLanguage,
  resolveLanguage,
  saveLanguage,
} from './preferences';

const browser = navigator.language.slice(0, 2);
/** What `auto` resolves to (SET-03 label). */
export const browserLanguage = resolveLanguage('auto', browser);
export const i18n = createI18n(resolveLanguage(readLanguage(), browser));

const syncHtmlLang = (lng: string) => {
  document.documentElement.lang = lng;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

/** SET-03/I18N-04: persist and switch at once. */
export function setLanguage(pref: LanguagePreference) {
  saveLanguage(pref);
  void i18n.changeLanguage(resolveLanguage(pref, browser));
}
