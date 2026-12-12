# Schema localization plan

Localize every user-facing string in FR and EN: codebase strings in all apps through `@alacarte/i18n`, and dynamic schema texts (type names, field labels, groups, option labels) stored per locale in the database and edited in admin. Decisions and PR roadmap.

## Precondition

The [Postgres JSON plan](postgres-json-plan.md) (epic [#216](https://github.com/davidcharbonnier/alacarte/issues/216)) has fully landed: `items.field_values` is the only item value store, `item_field_values` is dropped, `options` / `display` / `schema_versions.fields` are `jsonb`, schema update already rewrites items (retired keys stripped, changed keys re-typed) in its transaction, and search covers `text`/`textarea` values only. The Go API is gone; nothing below has to stay readable by Go.

## Current state

- `@alacarte/i18n` (flat FR/EN catalogs) is used by web and mobile. Admin has no i18n: every string is hard-coded English.
- Schema texts are single-language columns: `item_type_schemas.display_name`, `plural_name`, `item_type_fields.label`, `group` (free string repeated on each field), `options` (array of strings, sent as `{value, label}` with `label = value`).
- The five built-in types and ten built-in categories are translated by a hard-coded key map (`typeName`, `CATEGORY_LABEL_KEYS` in `packages/domain`, matching catalog keys). Any other type or field shows the raw DB text.
- An item stores the selected option string itself in `field_values`; filters match it exactly.
- Server validation messages embed the English `label`; clients already localize from `code` + `details` with the `validation*` keys.
- The schema ETag (`version_hash`) covers only the `fields` snapshot: editing `display_name` does not bust client caches.

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Codebase strings | Admin moves to `@alacarte/i18n` (same catalogs, same parity test); language setting `auto\|fr\|en` in `localStorage` with `<html lang>`, as on web | One source of messages for every app |
| Locales | Fixed in code (`languages = ['fr', 'en']`), no DB-managed list | Codebase strings cannot follow a language the catalogs lack |
| Localized schema texts | `display_name`, `plural_name`, field `label`, groups, option labels | Everything a user reads from a schema |
| Out of scope | Item names, free-text values, rating notes, user data; no machine translation | User content |
| Storage | A `jsonb` map `{"fr": "...", "en": "..."}` replaces each text column in place | Read and written with its row, no joins, fits the per-request registry |
| Required locales | Every map needs every locale in `languages`; the API answers 400 on a partial map | No missing string on any client, trivial fallback |
| Wire shape | Breaking: each text becomes the map in place (`display_name: {fr, en}`, `label: {fr, en}`, ...), no `_i18n` duplicates; `GET /schemas` returns every locale | Two users, API and all clients ship together; language switch needs no refetch, mobile cache stays valid, ETag does not vary by language, admin needs every locale to edit |
| Groups | Schema-level `groups: [{key, label: {fr, en}}]`; a field references `group: key` | One translation per group instead of one per field; the editor gets a group picker |
| Options | `[{value: slug, label: {fr, en}}]`; items store only the slug | Labels change, stored values must not |
| Slug | Derived once from the EN label at creation (lowercase, accents stripped, non-alphanumerics to `_`, unique within the field), editable only as an explicit rename (`renames`, items rewritten in the update transaction) | Stable key without asking admin for one |
| Option labels | Editable anytime; adding options is free | Labels live only in the schema, items are untouched |
| Removing a used option | Admin must pick a replacement slug (or "clear" when the field is not required); the API rewrites `field_values` of the affected items in the schema-update transaction | Items stay valid, also for required fields; reuses json.1's rewrite step |
| Field becomes required | When a field is added as required, or switched to required, on a schema with items, admin supplies a default value written to every item lacking one, same transaction | Same hole as option removal, same mechanism |
| Versioning | The version snapshot and `version_hash` cover `display_name`, `plural_name`, `groups` and `fields`; any translation edit creates a version | Otherwise a type-name edit hides behind a 304 |
| Built-in types | The migration writes the catalog's FR/EN for the five types and ten categories into the DB; `typeName`, `CATEGORY_LABEL_KEYS` and their catalog keys are deleted | One source; the catalog would otherwise override admin edits |
| Existing texts | The migration copies the current text into both locales and builds option slugs from the current strings; admin fixes the wrong-language side afterwards | The language of existing custom texts is unknown |
| Server messages | Stay English with the `en` label (dev fallback); `details` carries slugs; clients render labels in the active locale from `code` + `details` | Clients already localize this way |
| Client resolver | `localized(map, lng)` = `map[lng] ?? map.en` in `packages/domain`; `formFields`, `itemDisplay`, `filterChips` take `lng` and return resolved strings | Pure lookup, no `Intl`; apps pass `i18n.language` |
| Filters and search | Filter chips send slugs, show labels; select values are not searched (json.2) | Nothing locale-aware in SQL |
| Imports | Schema JSON import requires the map shape (old shape → 400); item seed / bulk import use option slugs, no label matching | Labels drift, slugs do not |
| Admin editor | FR and EN inputs side by side (stacked on narrow screens) for each text; group picker (a group created in the same save is assignable through a `temp_key`); editable slugs sent as `renames`; replacement / default dialogs; a schema JSON import dialog on the schema list | Missing translations visible at a glance |

## PR roadmap

### PR A: admin codebase strings

- Admin binds `@alacarte/i18n` with `react-i18next`; every hard-coded string becomes a catalog key in `en.json` and `fr.json`
- Language setting `auto|fr|en` (`localStorage` `language`), `<html lang>`, as on web
- Done when: no hard-coded user-facing string left in `apps/admin/src`; the i18n parity test passes; `docs/features/internationalization.md` and `packages/i18n/AGENTS.md` list admin as a consumer

### PR B: localized dynamic schemas

*Status: implemented in PR B (issue #230); the import dialog, slug renames and same-save groups came with #308.* The import rule applies to the API bodies (`POST` and `PUT /admin/schemas`, which the admin import dialog posts) and to item seed (`/admin/items/:type/seed`).

One atomic PR (breaking wire change), reviewable commit by commit:

- Migration: text columns to `{fr, en}` maps (catalog values for built-ins, current text in both locales otherwise); `groups` column built from the distinct field groups, fields reference group keys; options to `[{value, label}]` with slugs; `items.field_values` rewritten to slugs
- API: map shape on read and write with all-locales validation, groups, option slugs, replacement on option removal, default on newly required field, version snapshot and hash over all localized texts; OpenAPI and `@alacarte/api-client` regenerated
- Validation fixture and both engines (Rust, TS): options compared by slug, `details` carries slugs
- `packages/domain`: `localized`, helpers take `lng`; `typeName` and `CATEGORY_LABEL_KEYS` removed with their catalog keys
- Web and mobile read through the resolver; admin schema editor per the decisions above; import formats updated
- Done when: contract tests pin the map shape, slug storage, replacement and default rewrites; `docs/features/internationalization.md`, `docs/features/dynamic-item-validation.md`, `docs/api/`, `docs/admin/` and the owning `AGENTS.md` files describe localized schemas

Depends on PR A.

## Out of scope (follow-ups)

- More locales
- Locale-aware search on labels: not needed, search is value-only (#216, select values and labels are never searched)
- Machine translation of user content
