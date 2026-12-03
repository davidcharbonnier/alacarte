# packages/i18n — Shared i18n messages

## Purpose

`@alacarte/i18n`: EN/FR messages and i18next setup shared by the web and mobile (Expo) clients. Catalogs were converted from the Flutter ARB files in `legacy/client-flutter/lib/l10n/`.

## Ownership

- Code: `packages/i18n/`
- Docs: `docs/features/internationalization.md`
- Consumers (`apps/web`, `apps/mobile`) declare `"@alacarte/i18n": "workspace:*"` in `dependencies`

## Local Contracts

- Source-only package (no build): `main`/`types`/`exports` point to `src/index.ts`; the consumer's bundler (Vite, Metro) compiles it
- Catalogs: `src/locales/en.json`, `src/locales/fr.json`: flat keys (`keySeparator: false`), key names identical to the ARB keys; `en` is the fallback language
- Interpolation `{{name}}`; plurals as `key_one` / `key_other` (call `t(key, { count })`)
- Plural forms follow CLDR (`Intl.PluralRules`): FR 0 is singular. Mobile: if Hermes lacks `Intl.PluralRules`, load the `intl-pluralrules` polyfill before `createI18n`
- Both catalogs hold the same keys with the same placeholders (enforced by `src/index.test.ts`)
- Item type and category names (D-20, D-11) are looked up in the catalog by the consumer: type `cheese|gin|wine|coffee` → key of the same name, `chili-sauce` → `chiliSauce`; category `type|origin|producer|country|region` → same name, `profile` → `profileLabel`, `color` → `colorLabel`, `roaster` → `roasterLabel`, `processing_method` → `processingMethodLabel`, `roast_level` → `roastLevelLabel`. Anything else falls back to the schema `display_name` / `label`, not to a key here
- Messages with a decimal (`averageRating`, `originalRating`) take a pre-formatted `{{rating}}` string; the locale-aware format (`4,5` in French, I18N-09) belongs to the caller, not the catalog. `averageRating` keeps its fixed `/ 5.0` suffix (mirrors the ARB); change both together when the Flutter client is deleted
- Theme labels: `theme`, `themeSystem`, `themeLight`, `themeDark` (SET-02); `darkMode` / `darkModeDescription` stay for Flutter only
- Dynamic form and `ValidationRule` messages are `validation*` keys (`validationMinLength` / `validationMaxLength` are plurals taking `count`)
- API: `createI18n(lng)` (sync-initialised i18next instance), `languages`, `Language`, `resources`
- `react-i18next`, language detection and persistence belong to the consumer apps, not this package
- `escapeValue` is off: React and React Native escape output

## Work Guidance

- Add or change a message in both `en.json` and `fr.json`
- Until `legacy/client-flutter` is deleted, mirror message changes in its ARB files by hand, except keys for strings Flutter hard-codes (decision D-08 in the feature inventory, e.g. `continueWithGoogle`, `signingIn`): those exist in the JSON catalogs only. New-client-only keys (no Flutter string at all, e.g. `ratingAlreadyExists`, the duplicate-rating API error of #132, `failedToLoadUsers`, the share dialog's load error of #133, `cameraPermissionDenied` and `imageProcessFailed` of the item photo, #131) are JSON-only too

## Verification

- `pnpm turbo lint typecheck test --filter=@alacarte/i18n` from the repo root

## Child DOX Index

No children.
