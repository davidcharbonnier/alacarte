# Dynamic Item Validation (`packages/domain`)

`@alacarte/domain` validates the dynamic fields of an item and describes forms and item display, from the schemas served by `GET /api/schemas` (types from `@alacarte/api-client`). It is plain TypeScript plus `zod`: no DOM, Node API or React, so web, admin and mobile (React Native) share it. It never imports `packages/ui`.

## Validation

`validateCreate(name, schema, fields)` and `validateUpdate(name, schema, fields)` return a list of `{ field, label?, code, message, details? }`, the same shape, codes and messages as the API's 400 errors. They are a port of the Rust engine (`apps/api/src/schemas/engine.rs`, itself the Go `ValidationEngine`):

- `required`: missing or `null`; text fields also when blank. On update, any blank value (checkbox excepted) counts as `null` and only fails when required
- `text`/`textarea`: `minLength`, `maxLength` (UTF-8 bytes, not characters), `pattern` (unanchored, an invalid pattern never matches)
- `number`: the value's text (Go `%v`) must parse like `strconv.ParseFloat`, then `min`, `max`
- `select`/`enum`: the value's text must be one of the options
- `checkbox`: a boolean or the strings `true`, `false`, `1`, `0`
- Create: keys not in the schema are `unknown_field`; a missing or inactive schema is `unknown_schema`

For forms, `itemSchema(schema, 'create' | 'update')` (the whole `fields` object) and `fieldSchema(field, mode)` (one value) wrap the engine in zod. The server code, label and details are on each issue: `issueParams(issue)`.

```ts
import { formFields, initialValues, itemSchema, toPayload } from '@alacarte/domain';

const fields = formFields(schema); // plain data, in `order`
const values = initialValues(fields); // form state
const result = itemSchema(schema).safeParse(toPayload(fields, values));
```

### Same rules as the API

`apps/api/tests/fixtures/validation.json` (schemas, payloads and expected errors) is checked by the Rust engine (`apps/api/tests/validation.rs`), the Go engine (`legacy/api-go/services/validation_fixtures_test.go`) and this package (`packages/domain/src/engine.test.ts`). To change a rule, change the fixture and all three engines. CI runs the domain tests when the fixture changes.

Known differences from the API (the API stays authoritative and re-validates):

- `pattern` is a JavaScript `RegExp` (flag `u`); the API uses the Rust `regex` crate. `\d` and `\w` are ASCII here and Unicode there; lookaround and backreferences exist only here, `\pL` only there; inline flags such as `(?i)` are not JavaScript syntax, so that pattern never matches here. A pattern the `u` flag rejects (`\-`) is retried without it
- `GET /schemas` turns an unreadable `options` column into `[]`, so the server's `Invalid options configuration` message becomes `must be one of: ` (same `invalid_option` code). An empty `validation` array means no rules
- Hex floats are not numbers; rule values beyond 2^53 are not mirrored

## Form and display helpers

Framework-neutral data, following the Flutter client:

- `formFields(schema)`: fields in `order`, `{ key, label, input, required, group?, options, constraints }`; `enum` is a select, an unknown `field_type` is a text input. `constraints` are hints for the input (keyboard, maxLength); the engine judges
- `initialValues(fields, item?)` and `toPayload(fields, values)`: blank inputs become `null`, number inputs become numbers when they parse, checkboxes are booleans
- `itemDisplay(schema, fields)`: `badge` (field with `display.badge`), `subtitle` (`display.secondary`, else `display.primary` unless it is `name`) and detail `rows` (schema order, no blank values, no `name`, `description` or badge field). `description` is not a row: the app renders `fields.description` itself, last, as Flutter does
- Labels shown by the UI (checkbox `true`/`false`, errors) are the API's English text; translate in the app if needed
