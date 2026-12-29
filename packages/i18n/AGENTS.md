# packages/i18n — Shared i18n messages

## Purpose

`@alacarte/i18n`: EN/FR messages and i18next setup shared by the web, mobile (Expo) and admin clients. Catalogs were converted from the ARB files of the deleted Flutter client (tag `client-v2.2.1`, `legacy/client-flutter/lib/l10n/`).

## Ownership

- Code: `packages/i18n/`
- Docs: `docs/features/internationalization.md`
- Consumers (`apps/web`, `apps/mobile`, `apps/admin`) declare `"@alacarte/i18n": "workspace:*"` in `dependencies`

## Local Contracts

- Source-only package (no build): `main`/`types`/`exports` point to `src/index.ts`; the consumer's bundler (Vite, Metro) compiles it
- Catalogs: `src/locales/en.json`, `src/locales/fr.json`: flat keys (`keySeparator: false`), only keys a client uses (delete a message with its last use), names identical to the ARB keys (keys added after the port, e.g. the app shell labels `skipToContent`, `mainNavigation`, `browse`, `profile`, `itemTypes`, `searchAllTypes`, are new and have no ARB twin); `en` is the fallback language
- Interpolation `{{name}}`; plurals as `key_one` / `key_other` (call `t(key, { count })`)
- Plural forms follow CLDR (`Intl.PluralRules`): FR 0 is singular. Mobile: if Hermes lacks `Intl.PluralRules`, load the `intl-pluralrules` polyfill before `createI18n`
- Both catalogs hold the same keys with the same placeholders (enforced by `src/index.test.ts`)
- Item type, field, group and option names are not in the catalog: they are `{fr, en}` texts of the schema (the API serves them, `@alacarte/domain` `localized` picks the language). Do not add catalog keys for schema content
- Messages with a decimal (`averageRating`, `originalRating`) take a pre-formatted `{{rating}}` string; the locale-aware format (`4,5` in French, I18N-09) belongs to the caller, not the catalog. `averageRating` keeps its fixed `/ 5.0` suffix (inherited from the ARB)
- Admin copy is `admin.*` (dotted, like `landing.*`: `keySeparator` is off); a word the other apps already have (`back`, `cancel`, `delete`, `yes`, `no`, `signOut`, `displayLanguage`) reuses that key. `count` is only passed to keys with `_one` / `_other` forms
- Landing copy (ds.6) is `landing.*` (dotted like `admin.*`: `keySeparator` is off, so the dot is part of the name); the pre-render of `apps/web` uses `landing.metaTitle` and `landing.metaDescription` for the title and Open Graph tags
- `admin.icon.<name>` is built at run time (one per name of `packages/tokens/icons.json`, enforced by `src/index.test.ts`): a new icon needs both messages. Same for `admin.color.<name>` (one per colour of `type-colors.json`)
- Theme labels: `theme`, `themeSystem`, `themeLight`, `themeDark` (SET-02)
- Dynamic form and `ValidationRule` messages are `validation*` keys (`validationMinLength` / `validationMaxLength` are plurals taking `count`)
- API: `createI18n(lng)` (sync-initialised i18next instance), `languages`, `Language`, `resources`, and the language preference (`LanguagePreference` `auto|en|fr`, `parseLanguage`, `resolveLanguage`: saved choice, else a supported device language, else `en`)
- `@alacarte/i18n/browser` (web and admin only: DOM): `readLanguage` / `saveLanguage` (`localStorage` `language`, safe when storage is blocked) and `browserResolved(pref)`. Mobile keeps its MMKV storage and calls `parseLanguage` / `resolveLanguage`
- EN and FR copy is sentence case (`Sign out`, `Display name`); only proper nouns, product names (`À la carte Admin`, the Google Cloud Console labels in `admin.oauthSteps`) and acronyms (`JSON`, `URL`, `ID`) keep capitals. `Internet` is capitalised in French only
- `react-i18next`, `<html lang>`, device detection on mobile and applying a choice belong to the consumer apps, not this package
- `escapeValue` is off: React and React Native escape output

## Work Guidance

- Add or change a message in both `en.json` and `fr.json`
- Keys for strings the Flutter client hard-coded (decision D-08 in the feature inventory, e.g. `continueWithGoogle`, `signingIn`) and keys added after the rewrite (e.g. `ratingAlreadyExists`, the duplicate-rating API error of #132, `failedToLoadUsers`, the share dialog's load error of #133, `cameraPermissionDenied` and `imageProcessFailed` of the item photo, #131) exist in the JSON catalogs only

## Verification

- `pnpm turbo lint typecheck test --filter=@alacarte/i18n` from the repo root

## Child DOX Index

No children.
