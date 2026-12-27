export const languages = ['en', 'fr'] as const;
export type Language = (typeof languages)[number];
export type LanguagePreference = 'auto' | Language;

const preferences: readonly LanguagePreference[] = ['auto', ...languages];

/** A stored value, `auto` when absent or unknown. */
export const parseLanguage = (stored: string | null | undefined): LanguagePreference =>
  preferences.find((p) => p === stored) ?? 'auto';

/** I18N-03/D-10: saved preference, else the device or browser language when supported, else English. */
export const resolveLanguage = (
  pref: LanguagePreference,
  device: string | null | undefined,
): Language => (pref !== 'auto' ? pref : (languages.find((l) => l === device) ?? 'en'));
