# Dynamic Item Validation (`packages/domain`)

`@alacarte/domain` validates the dynamic fields of an item and describes forms and item display, from the schemas served by `GET /api/schemas` (types from `@alacarte/api-client`). It is plain TypeScript plus `zod`: no DOM, Node API or React, so web, admin and mobile (React Native) share it. It never imports `packages/ui`.

## Validation

`validateCreate(name, schema, fields)` and `validateUpdate(name, schema, fields)` return a list of `{ field, label?, code, message, details? }`, the same shape, codes and messages as the API's 400 errors. They are a port of the Rust engine (`apps/api/src/schemas/engine.rs`, itself ported from the Go `ValidationEngine`):

- `required`: missing or `null`; text fields also when blank. On update, any blank value (checkbox excepted) counts as `null` and only fails when required
- `text`/`textarea`: `minLength`, `maxLength` (UTF-8 bytes, not characters), `pattern` (unanchored, an invalid pattern never matches), all on the text the field stores: a JSON number is its plain text (`1000000`), not Go's `%v` (`1e+06`)
- `number`: the value's text (Go `%v`) must parse like `strconv.ParseFloat`, then `min`, `max`
- `select`/`enum`: the text the field stores must be the `value` (slug) of one of the options (a JSON number is its plain text, `1000000`, not `1e+06`); the message lists the English option labels, `details.allowed` the slugs
- `checkbox`: a boolean or the strings `true`, `false`, `1`, `0`
- Create: keys not in the schema are `unknown_field`; a missing or inactive schema is `unknown_schema`

For forms, `itemSchema(schema, 'create' | 'update')` (the whole `fields` object) and `fieldSchema(field, mode)` (one value) wrap the engine in zod. The server code, label and details are on each issue: `issueParams(issue)`.

```ts
import { formFields, initialValues, itemSchema, toPayload } from '@alacarte/domain';

const fields = formFields(schema, 'fr'); // plain data in `order`, texts in French
const values = initialValues(fields); // form state
const result = itemSchema(schema).safeParse(toPayload(fields, values));
```

### Same rules as the API

`apps/api/tests/fixtures/validation.json` (schemas, payloads and expected errors) is checked by the Rust engine (`apps/api/tests/validation.rs`) and this package (`packages/domain/src/engine.test.ts`). To change a rule, change the fixture and both engines. CI runs the domain tests when the fixture changes.

Known differences from the API (the API stays authoritative and re-validates):

- `pattern` is a JavaScript `RegExp` (flag `u`); the API uses the Rust `regex` crate. `\d` and `\w` are ASCII here and Unicode there; lookaround and backreferences exist only here, `\pL` only there; inline flags such as `(?i)` are not JavaScript syntax, so that pattern never matches here. A pattern the `u` flag rejects (`\-`) is retried without it
- `GET /schemas` turns an unreadable `options` column into `[]`, so the server's `Invalid options configuration` message becomes `must be one of: ` (same `invalid_option` code). An empty `validation` array means no rules
- Hex floats are not numbers; rule values beyond 2^53 are not mirrored

## Form and display helpers

Framework-neutral data (behavior inherited from the former Flutter client):

- `formFields(schema, lng)`: fields in `order`, `{ key, label, input, required, group?, options, constraints }` with `label` and option labels resolved in `lng` (`group` is the group key); `enum` is a select, an unknown `field_type` is a text input. `constraints` are hints for the input (keyboard, maxLength); the engine judges
- `initialValues(fields, item?)` and `toPayload(fields, values)`: blank inputs become `null` (a field without a value is left out), number inputs become numbers when they parse, checkboxes are booleans
- `sentValues(fields, values, item, edits)`: drops from an edit the untouched selects whose stored value is not among the options, and the untouched optional ones without a stored value, so the API keeps what it has. Offered values stay. `hasStaleSelect(fields, item)`: a stored select value is not among the options. `sameOptions(a, b)`: two copies of a select offer the same slugs; after an `invalid_option` answer the item forms refetch the schemas and the item, and keep that field's API error only while this holds (once it is dropped they say the item is not saved yet, `optionsUpdatedSaveAgain`)
- `displayValue(field, value, lng)`: text (a select value shows the label of its option in `lng`, the stored slug when the option is gone), `''` when blank, and a real `boolean` for a checkbox (D-25). Never the strings `true`/`false`: the app renders localized Yes/No with a check or empty-circle icon
- `itemDisplay(schema, fields, lng)`: `badge` (field with `display.badge`), `subtitle` (`display.secondary`, else `display.primary` unless it is `name`) and detail `rows` (schema order, no blank values, no `name`, `description` or badge field). `description` is not a row: the app renders `fields.description` itself, last, as Flutter does. `value`, `badge` and `subtitle` may be a `boolean` (checkbox): test `typeof value === 'boolean'` before rendering, because JSX draws nothing for `true`/`false`
- Error `label` and `message` are the API's English text; the app builds its own message from `code`, `details` and the field's label in the active language (see `apps/web/src/lib/item-form.ts`). Checkbox rows carry a boolean, the app localizes Yes/No
- `localized(text, lng)`: the `{fr, en}` text in `lng`, else its English text; the one place that resolves a schema text

## Client view helpers

Pure helpers shared by web and mobile (`src/client.ts`), behaviour from the feature inventory; strings are returned raw, the app localizes. No `Intl`: ordering folds with `normalize('NFD')` and a regex, then compares code units. `œ æ ø ł ß` are not split by NFD, so they fold to `oe ae o l ss`.

- `suggestedDisplayName(fullName)` (PROF-03): `First L.` for two or more words, else the single word, `''` when blank
- `initials({display_name, full_name})` (BAR-01): first letters of the first and last word of the display name, full name when it is blank
- `filterOptions(field, lng)` and `filterChips(fields, lng)` (FIL-04): options (`{value, label}`) sorted by their label in `lng` ignoring case and diacritics; one chip per `select`/`enum` field with options, labelled by the field label in `lng`
- `ratingBadges(ratings, itemId, userId, stats?)` (LIST-09/10): `personal` (own `grade`; apps format it with `formatGrade`), `recommendation` (ratings by others that list the user as a viewer) and `community` (`avg (count)`, or `0` with `count: 0`)
- `mergeShareableUsers({previous_connections, discoverable})` (SHARE-03): previous connections first, then discoverable, sorted by display name (full name fallback) ignoring case
- `shareDiff(original, selected)` (SHARE-08): `{share, hide}` user ids; `applyShare(diff, share, hide)` runs share first, then hide, and the first failure aborts the rest and is thrown (D-23); `shareToast(diff)` (SHARE-09) returns the toast key (and `count` for a hide-only change) for the app to localize; `withViewers(users, viewers, myId)` adds current viewers (minus the author) missing from the shareable users to the merged list (#133/#148)
- `privacySummary(ratings, userId)` (PRIV-02): `{sharedRatings, recipients}` over the user's own ratings with a viewer other than the author; recipients are counted by user id, so two users with one display name count twice
- `otherViewerCount(rating, userId)` (PRIV-08): viewers other than the author, those without an id skipped
- `sharedRatings(ratings, userId)` (PRIV-07): the user's own ratings with a viewer other than the author, sorted by `item.name` ignoring case and diacritics
- `sharedRecipients(ratings, userId)` (PRIV-06): `{id, name, avatar, count}` per distinct recipient (by user id, read from the ratings' viewers so a non-discoverable recipient is included), `count` = shared ratings they see, sorted by name
