# Internationalization (i18n)

## Overview
À la carte supports French (primary) and English (fallback) in the web and mobile (Expo) clients through `packages/i18n` (i18next).

## Shared Package (`packages/i18n`)

`@alacarte/i18n` is the i18next-based message package for the web and mobile (Expo) clients. Its JSON catalogs were converted from the ARB files of the deleted Flutter client (tag `client-v2.2.1`).

- Catalogs: `packages/i18n/src/locales/{en,fr}.json`, flat keys with the same names as the old ARB keys
- Interpolation: `{{name}}` (ARB `{name}`)
- Plurals: ARB `{count, plural, =1{a} other{b}}` became `key_one` / `key_other`; call `t('key', { count })`; French treats 0 as singular (CLDR rules), so 0 reads "0 évaluation"
- Mobile: `apps/mobile` binds the package with `react-i18next` and picks the device language when French or English, else English. If Hermes lacks `Intl.PluralRules`, i18next falls back to `count === 1` (wrong for French 0); the first plural screen must check this on a device (see [docs/mobile](/docs/mobile/README.md#manual-checks-before-the-first-release-cannot-run-in-ci)) and load the `intl-pluralrules` polyfill before `createI18n` if needed
- Usage: `createI18n('fr')` returns an i18next instance with all messages bundled and initialised synchronously (fallback `en`); bind it to the UI with `react-i18next` in the consumer
- Web: `apps/web` binds the package with `react-i18next`; language is the saved Settings choice (`localStorage` `language`: `auto`, `fr`, `en`), where `auto` picks the browser language when French or English, else English (D-10, I18N-03); switching applies at once and sets `<html lang>` (I18N-04)
- Language detection and persistence stay in each app
- Strings the Flutter client hard-coded in English (D-08) have JSON-only keys, next to related keys: sign-in (`privacyFirst`, `privacyFirstDescription`, `googleIdTokenFailed`, `googleAuthorizationFailed`, `authenticationFailed`, `signInFailed`), startup (`restoringSession`), hub and list (`failedToLoadItemTypes`, `allItemsLoaded`, `failedToLoadRatings`, `clearSearch`), item detail and form (`editNotSupported`, `unableToLoadCommunityStats`, `failedToLoadItem`, `unknownItem`, `item`, `noViewers`, `imageUploadFailed`, `imageRemoveFailed`, `validation*`), ratings and sharing (`ratingOutOfRange`, `noteTooLong`, `validAuthorRequired`, `validItemRequired`, `selectAtLeastOneUser`, `sharingFailed`), profile (`couldNotCompleteProfile`), settings theme (`theme`, `themeDescription`, `themeSystem`, `themeLight`, `themeDark`), errors (`requestTimeout`, `serverError`, `unknownError`), routing (`pageNotFound`, `pageNotFoundDescription`, `invalidItemId`, `invalidRatingId`) and web (`chooseFile`; the light server-unavailable panel, OFF-08, reuses `serverUnavailableTitle`, `serverUnavailableDescription` and `retry`)
- Item type and category names use existing keys (mapping in `packages/i18n/AGENTS.md`); yes/no (D-25), retry, and the display-name availability messages (D-16) already existed. Decimals: callers format with the active locale (`4,5` in French, I18N-09) and pass the string as `{{rating}}`; the web list badges do the same (`formatGrade`), the mobile list badges still show the dotted `ratingBadges(...).text`. `recommendationsFromFriends` has `_one` and `_other` forms
- Adding a message: add the key to both `en.json` and `fr.json` (same placeholders); `pnpm turbo test --filter=@alacarte/i18n` fails on a missing key or placeholder mismatch
