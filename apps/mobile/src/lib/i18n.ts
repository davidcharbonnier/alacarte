import { createI18n, type LanguagePreference, resolveLanguage } from '@alacarte/i18n';
import { getLocales, useLocales } from 'expo-localization';
import { useEffect } from 'react';
import { readLanguage, saveLanguage } from './preferences';

const device = () => getLocales()[0]?.languageCode;
export const i18n = createI18n(resolveLanguage(readLanguage(), device()));

/** What `auto` resolves to (SET-03 label); re-renders on a device language change. */
export function useDeviceLanguage() {
  return resolveLanguage('auto', useLocales()[0]?.languageCode);
}

/** I18N-03: on `auto`, a device language change applies while the app runs. Mount once, at the root. */
export function useFollowDeviceLanguage() {
  const language = useDeviceLanguage();
  useEffect(() => {
    void i18n.changeLanguage(resolveLanguage(readLanguage(), language));
  }, [language]);
}

/** SET-03/I18N-04: persist and switch at once. */
export function setLanguage(pref: LanguagePreference) {
  saveLanguage(pref);
  void i18n.changeLanguage(resolveLanguage(pref, device()));
}
