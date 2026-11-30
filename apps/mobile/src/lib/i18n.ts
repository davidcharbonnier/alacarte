import { createI18n, type Language, languages } from '@alacarte/i18n';
import { getLocales } from 'expo-localization';

// Device language when French or English, else English (I18N-03); a saved preference comes with settings.
const device = getLocales()[0]?.languageCode;
export const i18n = createI18n(languages.find((l: Language) => l === device) ?? 'en');
