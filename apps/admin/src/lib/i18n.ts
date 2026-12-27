import { createI18n, type LanguagePreference } from '@alacarte/i18n';
import { browserResolved, readLanguage, saveLanguage } from '@alacarte/i18n/browser';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale/fr';

export const browserLanguage = browserResolved('auto');
export const i18n = createI18n(browserResolved(readLanguage()));

const syncHtmlLang = (lng: string) => {
  document.documentElement.lang = lng;
};
syncHtmlLang(i18n.language);
i18n.on('languageChanged', syncHtmlLang);

export function setLanguage(pref: LanguagePreference) {
  saveLanguage(pref);
  void i18n.changeLanguage(browserResolved(pref));
}

export const timeAgo = (iso: string) =>
  formatDistanceToNow(new Date(iso), {
    addSuffix: true,
    locale: i18n.language === 'fr' ? fr : undefined,
  });
