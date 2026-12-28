# packages/domain — Runtime validators and form/display helpers

## Purpose

`@alacarte/domain`: validation and form/display helpers for dynamic item fields, built at runtime from the schemas of `GET /api/schemas`. Shared by web, admin and mobile (React Native).

## Ownership

- Code: `packages/domain/`
- Docs: `docs/features/dynamic-item-validation.md`
- Rule set owner: `apps/api/src/schemas/engine.rs`. This package is a port of it, pinned by `apps/api/tests/fixtures/validation.json`

## Local Contracts

- Source-only package (no build): `main`/`types`/`exports` point to `src/index.ts`
- Runs everywhere: no DOM, no Node API, no `Intl`, no `TextEncoder`, no `packages/ui`, no React. `tsconfig.json` sets `lib: ["ES2022"]` and `types: []` so typecheck fails on a DOM or Node global. Only `zod` and type imports from `@alacarte/api-client`
- Types come from `@alacarte/api-client` (`SchemaSummary`, `FieldOut`); never redeclare them
- `src/engine.ts`: pure port of the Rust engine (`validateCreate`, `validateUpdate`, `validateField`), same codes, messages and `details` as the fixture. Text and option rules read `valueText` (a number is its plain text, as stored, like Rust `value_text`; every other check reads Go's `%v` text). Go's `%v` text, `strconv.ParseFloat`, UTF-8 byte lengths and the Unicode blank set are re-implemented there. Known differences (`pattern` regex flavour, lossy `options`) are listed in the file header and in the feature doc
- `src/zod.ts`: `itemSchema(schema, mode)` and `fieldSchema(field, mode)` wrap the engine in zod (`superRefine`); the server code, label and details ride in the issue's `params` (`issueParams(issue)`). Do not re-express rules with zod primitives: they would drift from the engine
- `src/form.ts` / `src/display.ts`: framework-neutral plain data (`formFields`, `initialValues`, `sentValues`, `hasStaleSelect`, `toPayload`, `itemDisplay`), not components; `formFields`, `displayValue` and `itemDisplay` take the language and return resolved strings; the former Flutter client's behaviour (field order, `enum` as select, unknown type as text, badge/secondary/primary hints) is the reference. `toPayload` leaves out a field without a value (the update API keeps an absent key, `null` clears). Forms pass their values through `sentValues` first: on edit, an untouched select is not sent when the schema does not offer its stored value, or when it is optional with none (the cached item and schema can disagree on a renamed slug). An offered value is always sent: the API checks duplicates only when the body has every unique field
- `src/client.ts`: pure view helpers for web and mobile (display-name prefill, initials, filter chips and options (`filterChips(fields, lng)` and `filterOptions(field, lng)` resolve the schema's `{fr, en}` texts), `pruneCategories` (both apps' `useItemFilters` take the schema fields and drop chosen options it no longer offers), rating badges, shareable users, share/hide diff, `applyShare` / `shareToast` / `withViewers` (#193, formerly copied in both apps; the cache-key lists, `invalidatePrivacy` and `usePrivacyActions` stay per app because they need React and the query client), privacy summary, shared ratings and recipients). Structural inputs built from `@alacarte/api-client` types; they return raw data and the app localizes. Sorting folds case and diacritics with `normalize('NFD')` and a regex (no `Intl`, no `localeCompare`). Behaviour is pinned by `src/client.test.ts` and the inventory IDs in the feature doc
- `src/profile.ts`: profile-setup rules, used by web (mobile still has its own `useAvailability` hook in `apps/mobile/src/lib/availability.ts` with the same behaviour; move it onto this helper when it is next touched): `displayNameError` (trimmed 2..50 characters, returns the `@alacarte/i18n` message key), `confirmsDeletion` (D-13/SET-07 typed-name check for account deletion, trimmed exact match, never against an empty name; used by web and mobile) and `createAvailabilityChecker` (debounce, stale-answer drop, failed check = `error` not `taken`, D-16). Timers are injected (`schedule`), so the package stays free of DOM/Node globals; the consumer owns the request and the React state. Pinned by `src/profile.test.ts` (PROF-04..06)
- `src/request-error.ts`: CACHE-06, D-19. `failureKey(e, fallback)` maps a failed request to an `@alacarte/i18n` key (timeout/abort `name` → `requestTimeout`, `TypeError` → `connectionFailedCheckNetwork`, numeric `status` ≥ 500 → `serverError`, else the action's own `fallback`: a 4xx keeps its message), and `HttpError` (status only, no server text). Plain `name` / `status` reads, so a `DOMException` of another realm works; no `Response`, no `Intl`, no i18n lib: the apps own the `t` call and the toast. Used by web and mobile (formerly copied in both, #202); pinned by `src/request-error.test.ts`
- `localized(text, lng)` (`src/engine.ts`) is the one place that picks a `{fr, en}` schema text: `text[lng]`, else `text.en` (`Object.hasOwn` guard, so `constructor` is not a language). The engine reads the English texts (`label.en`, option `label.en`) and compares options by slug (`value`), like the server; the shared fixture keeps plain labels and the test converts them to maps
- `displayValue` returns a `boolean` for checkbox fields (D-25), never `'true'`/`'false'`; admin formats checkboxes itself before calling it
- The shared fixture is the contract: `src/engine.test.ts` runs every case of `apps/api/tests/fixtures/validation.json`. Change a rule only in the fixture and the Rust and TS engines together. The fixture holds the DB form of a schema; the test converts it to the API form. CI step `Shared validation fixture` (`ci.yml`) runs this package's tests when the fixture changes, because `turbo --affected` does not link them; the `test` task lists the fixture in `turbo.json` inputs

## Work Guidance

- Keep it pure and synchronous. Anything that needs React, the network or storage belongs in the consumer app
- Adding a rule: fixture case first, then Rust and TS

## Verification

- `pnpm turbo lint typecheck test --filter=@alacarte/domain` from the repo root

## Child DOX Index

No children.
