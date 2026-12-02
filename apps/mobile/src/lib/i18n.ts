import { createI18n } from '@alacarte/i18n';
import { getLocales } from 'expo-localization';
import {
  type LanguagePreference,
  readLanguage,
  resolveLanguage,
  saveLanguage,
} from './preferences';

const device = getLocales()[0]?.languageCode;
/** What `auto` resolves to (SET-03 label). */
export const deviceLanguage = resolveLanguage('auto', device);
export const i18n = createI18n(resolveLanguage(readLanguage(), device));

/** SET-03/I18N-04: persist and switch at once. */
export function setLanguage(pref: LanguagePreference) {
  saveLanguage(pref);
  void i18n.changeLanguage(resolveLanguage(pref, device));
}
