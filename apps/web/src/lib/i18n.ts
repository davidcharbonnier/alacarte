import { createI18n, type Language, languages } from '@alacarte/i18n';

// Browser language when French or English, else English (I18N-03, D-10).
const browser = navigator.language.slice(0, 2);
export const i18n = createI18n(languages.find((l: Language) => l === browser) ?? 'en');
