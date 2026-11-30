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
- API: `createI18n(lng)` (sync-initialised i18next instance), `languages`, `Language`, `resources`
- `react-i18next`, language detection and persistence belong to the consumer apps, not this package
- `escapeValue` is off: React and React Native escape output

## Work Guidance

- Add or change a message in both `en.json` and `fr.json`
- Until `legacy/client-flutter` is deleted, mirror message changes in its ARB files by hand, except keys for strings Flutter hard-codes (decision D-08 in the feature inventory, e.g. `continueWithGoogle`, `signingIn`): those exist in the JSON catalogs only

## Verification

- `pnpm turbo lint typecheck test --filter=@alacarte/i18n` from the repo root

## Child DOX Index

No children.
