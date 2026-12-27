import { createI18n, type LanguagePreference } from '@alacarte/i18n';
import { browserResolved, readLanguage, saveLanguage } from '@alacarte/i18n/browser';

/** What `auto` resolves to (SET-03 label). */
export const browserLanguage = browserResolved('auto');
export const i18n = createI18n(browserResolved(readLanguage()));

// No `document` when a node-run test renders a page that reaches `notify` (lib/toast.ts).
const syncHtmlLang = (lng: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

/** SET-03/I18N-04: persist and switch at once. */
export function setLanguage(pref: LanguagePreference) {
  saveLanguage(pref);
  void i18n.changeLanguage(browserResolved(pref));
}
