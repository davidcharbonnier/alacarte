import i18next, { type i18n } from 'i18next';
import en from './locales/en.json';
import fr from './locales/fr.json';

export const languages = ['en', 'fr'] as const;
export type Language = (typeof languages)[number];

export const resources = { en: { translation: en }, fr: { translation: fr } };

/** New i18next instance with all messages bundled; init is synchronous, so `t` works immediately. */
export function createI18n(lng: Language = 'en'): i18n {
  const instance = i18next.createInstance();
  instance.init({
    resources,
    lng,
    fallbackLng: 'en',
    supportedLngs: languages,
    keySeparator: false, // flat keys, same names as the legacy Flutter ARB keys
    interpolation: { escapeValue: false }, // React and React Native already escape
    initAsync: false,
  });
  return instance;
}
