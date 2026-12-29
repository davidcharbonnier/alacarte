# Rust API (`apps/api`)

Rust replacement for the Go API. Plan: [overhaul plan](/docs/architecture/overhaul-plan.md). It serves `GET /health` and, since PR 3.1, auth and users, since PR 3.2 schemas, since PR 3.3 dynamic items, since PR 3.5 item images, since PR 3.4 ratings, sharing and privacy. Production runs Rust since the cutover ([api-rollback.md](/docs/operations/api-rollback.md): promotion checklist, rollback to the Go image). The Go source was deleted in plan PR 4.2: it lives at git tag `api-v3.0.0`, and `api-v3.0.0:apps/api/path` below means a file of the Go API at that tag (`git show api-v3.0.0:apps/api/path`); files added after the tag are at commit `4cc141d5` under `legacy/api-go/`.

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | required | Postgres URL (`sslmode=require` for Neon). Use Neon's direct host, not `-pooler`: startup migrations take a session advisory lock, unsafe behind PgBouncer transaction pooling |
| `JWT_SECRET_KEY` | required | HMAC secret of the session JWT. Must equal the Go API's value during the cutover so existing sessions stay valid |
| `GOOGLE_CLIENT_ID` | required | Expected `aud` of Google ID tokens (same client as the Go API) |
| `INITIAL_ADMIN_EMAIL` | empty | Account that is always admin and cannot be demoted |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://localhost:8080` | CORS origins, comma-separated, `*` and `?` wildcards as Go's `path.Match` (never match `/`): `src/cors.rs`. Credentials allowed; an unknown origin gets 403, a preflight 204 (same as Go) |
| `STORAGE_BUCKET_NAME` | required | S3 bucket for item images |
| `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | required | Static S3 credentials (R2 API token, GCS HMAC key, RustFS user). No IAM-role fallback |
| `STORAGE_ENDPOINT` | empty | S3 API `host[:port]` without scheme (`<account>.r2.cloudflarestorage.com`, `storage:9000`); empty = AWS S3 (then `STORAGE_PUBLIC_ENDPOINT` is required) |
| `STORAGE_PUBLIC_ENDPOINT` | `STORAGE_ENDPOINT` (required if that is empty) | Host written into stored image URLs: `<scheme>://<public endpoint>/<bucket>/<key>` |
| `STORAGE_REGION` | `us-east-1` | `auto` for R2 |
| `STORAGE_USE_SSL` | on | `false` switches both the S3 API and the URLs to `http` |
| `PORT` | `8080` | Same default as the Go API |
| `RUST_LOG` | `info` | `tracing` filter; logs are JSON on stdout |

## Run locally

```bash
docker run -d --name alacarte-pg -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=alacarte -p 5432:5432 postgres:16-alpine
DATABASE_URL=postgres://postgres:pw@localhost:5432/alacarte cargo run -p api
curl -i localhost:8080/health   # 200
```

## Auth and users

| Route | Guard |
|---|---|
| `POST /auth/google` | none (body `{id_token}`) |
| `POST /profile/complete`, `GET /profile/check-display-name` | valid token (profile may be incomplete) |
| `GET /api/auth/check-admin`, `GET/PATCH/DELETE /api/user/me`, `GET /api/users/shareable` | valid token + completed profile |
| `GET /admin/users/all`, `GET/DELETE /admin/user/:id`, `GET /admin/user/:id/delete-impact`, `PATCH /admin/user/:id/promote\|demote` | completed profile + admin |

Sign-in verifies the Google ID token locally against Google's published keys (RS256 signature, issuer, audience `GOOGLE_CLIENT_ID`, expiry, verified email), then finds or creates the user by Google `sub` and returns a session JWT. The JWT is the Go API's: HS256, 24 h, claims `user_id`, `email`, `display_name`, `iss`, `sub`, `exp`, `iat`. A token issued by one API verifies on the other (Rust tests verify a Go-minted token). The guards reload the user from the database on every request, so deleting a user or changing admin rights applies immediately.

### Manual staging check (real Google credentials)

Tests use a fixture key set, so the live Google path needs one manual pass on staging before cutover:

1. Deploy with `GOOGLE_CLIENT_ID` and `JWT_SECRET_KEY` equal to the Go staging values.
2. Sign in from the mobile APK (or admin) against the Rust API: expect 200 with `token` and `user`, and a new row in `users`.
3. Reuse a session issued by the Go API (same secret) on the Rust API: `GET /api/user/me` returns 200. Do the reverse with a Rust-issued token.
4. Sign in with the initial admin account: `GET /api/auth/check-admin` returns `{"is_admin": true}`.
5. Delete a throwaway user from the admin UI (`DELETE /admin/user/:id`): the one write path no automated test covers. It must answer 200 and the user must disappear from the list.
6. A token for another client ID (or a garbage one) returns 400 `Invalid Google ID token or missing profile data`.

On start the API applies pending migrations, so an empty database gets the full baseline schema.

## Schemas

| Route | Guard |
|---|---|
| `GET /api/schemas` (`include_counts`, `include_inactive`), `GET /api/schemas/:type` | none (public) |
| `POST /admin/schemas`, `PUT/DELETE /admin/schemas/:type`, `GET /admin/schemas/:type/versions/:version` | completed profile + admin |

Same payloads, status codes and error texts as the Go API (derived from `api-v3.0.0:apps/api/controllers/schemaController.go`, checked by the contract suite). A schema is a row in `item_type_schemas`, its live fields are rows in `item_type_fields`, and every change of the field list adds a `schema_versions` row holding the definitions as sent. `GET /api/schemas/:type` answers with the active version's `version_hash` as `ETag` (sha256 of `<schema_id>-<version>-<display_name>-<plural_name>-<groups>-<fields text>-<icon>-<color>`, so an icon, colour or translation change moves it too) and `Cache-Control: public, max-age=300`, and 304 for an exact `If-None-Match`.

Go behaviours kept on purpose, because clients and tests see them:

- `icon` and `color` are design-system token names, not free text (decision of the design-system plan, `docs/architecture/design-system-plan.md`): `icon` a lucide name from `packages/tokens/icons.json`, `color` a key of `packages/tokens/type-colors.json`. `POST` rejects anything else, an empty value included, with 400 `Invalid icon '<value>'` / `Invalid color '<value>'`; `PUT` rejects a non-empty value outside the lists the same way (an empty or absent one keeps the stored value). The API reads those two files at compile time (`include_str!` in `schemas/rules.rs`), so the JSON is the only list. Legacy Material names and hex colours are not accepted anywhere: migration `0004` rewrote the stored ones
- Deleting a schema soft-deletes it, its fields and its versions. Its name stays taken: creating it again answers 409
- `PUT` with a field list equal to the active version's changes nothing; with a different list it adds a version, rewrites the fields it already has by `key` (omitted columns become empty), adds new ones and soft-deletes the rest. `fields: []` is a list like any other: it soft-deletes every field and adds a version with `fields: []`, unless the active version has no fields already
- `validation` is `[]` and `display` is `{}` in responses when a field has none; `unique_fields` is `null` in the detail of a schema whose column is empty; `GET /api/schemas` answers `{"schemas": null}` when nothing is listed
- `POST` answers with the GORM row (`ID` is always `0`, `unique_fields` is JSON text). `PUT` reports `Settings updated` for a `unique_fields` list of two or more even when equal (it compares compact JSON text with the column's jsonb text)
- Values too long for a column surface as database errors: 400 `Failed to create schema` on create, 500 `Failed to update schema` on update

Differences from Go: no in-process schema cache (each request reads Postgres), so the API can run several instances where Go needs `max-instances: 1`; a non-JSON `Content-Type` is ignored (the body is parsed as JSON, like the auth routes); `PUT` with `fields: []` adds a version (Go drops the fields without one).

### Validation engine

`apps/api/src/schemas/engine.rs` validates item values against a schema: pure functions `validate_create` / `validate_update`, no I/O. The item routes call it. Its rules (documented at the top of the file) are the Go `ValidationEngine`'s, down to the `%v` text conversions and the error codes and messages (except that a JSON number in a text, select or enum field is read as its stored plain text, see the item rules below), and `apps/api/tests/fixtures/validation.json` pins them: `apps/api/tests/validation.rs` runs it on the Rust engine (the Go engine's test, `legacy/api-go/services/validation_fixtures_test.go`, went with the Go tree: last at commit `4cc141d5`). `packages/domain` (`src/engine.test.ts`) runs it on the TypeScript port the clients use ([dynamic item validation](/docs/features/dynamic-item-validation.md)). Known differences: `pattern` uses the `regex` crate (Unicode `\w`, `\d`; no `\Q…\E`, no octal escapes) where Go's RE2 is ASCII, hex floats are not numbers, `minLength`/`maxLength` of 2^63 or more saturate (Go wraps), and errors come in schema order on create and sorted key order on update (Go's order is random).

## Items

| Route | Guard |
|---|---|
| `GET/POST /api/items/:type`, `GET/PUT/DELETE /api/items/:type/:id`, `GET /api/stats/type/:type` | completed profile |
| `GET /admin/items/:type/:id/delete-impact`, `POST /admin/items/:type/seed`, `POST /admin/items/:type/validate` | completed profile + admin |

Same routes, payloads, status codes and error texts as the Go API (derived from `api-v3.0.0:apps/api/controllers/dynamicItemController.go` and `services/query_builder.go`, checked by the contract suite). The routes work for any active schema; an unknown or inactive one is 404. Request and response shapes are in [endpoints](/docs/api/endpoints.md) and `packages/api-client/openapi.json`.

An item is one row of `items`; its values are the `jsonb` object in `field_values` (`NOT NULL`, default `{}`, checked to be an object), the only store of item values. Reads put every field of the schema that has a value at the top level of the item, typed by the field (`number` as a number, `checkbox` as a boolean), next to `field_values`, which is always sent (required in the OpenAPI spec). Field sorts order by the jsonb value `field_values->key`, filters and the duplicate check use containment (`@>`), search reads text field values only. A schema update keeps the values in step in its own transaction: a retired key is stripped from every item of the schema, and a key whose `field_type` changed is re-typed (a number that does not parse stays a string, a checkbox is `true` only for `true`/`1`). A GIN index (`jsonb_path_ops`) covers `field_values`. Postgres JSON plan: [postgres-json-plan.md](/docs/architecture/postgres-json-plan.md).

Query building is pure (`apps/api/src/items/query.rs`): it returns SQL made of constant text and `$n` placeholders plus the values to bind, and never sees a client string as SQL. A sort or filter key is looked up in the schema and travels as a bind; a key that is not a field is ignored (a sort falls back to `name`), so no client text can reach an identifier.

List parameters: `page` (from 1), `per_page` (default 20, at most 100; invalid or lower values fall back), `sort` (`name`, `created_at`, `updated_at` or a field key, `-` for descending), `search`, `filter[<field key>]=value` (exact match on the value read as the field's type, several are ANDed, empty ones ignored), `filter[has_image]=true|false`, `rated=true` (items the caller rated or was shared). The page body is `{items, total, page, per_page, total_pages}`.

Go behaviours kept on purpose, because clients and tests see them:

- Create reads the values flat or under `field_values`, a top-level non-empty string or number `name` wins; the `name` column gets the same text as `field_values.name` (a number too: `12345` is `"12345"` in both, and the duplicate check on `name` looks for that text; Go wrote strings only); unknown keys are validation errors. Update changes only the keys sent (`null` removes the key) by merging them into `field_values`, each value typed by its field (`"9"` for a number field is stored as `9`). The duplicate check compares the JSON value by containment (`Cond::Json`), so large numbers match (`1234567` is not Go's `1.234567e+06`) and so do other spellings of a number (a stored `4.0` or `1e5` matches `4` and `100000`). A JSON number sent to a `text`, `select` or `enum` field is stored as its plain text (`1234567`, `4.5`; Go: `%v`, `1.234567e+06`), the same text a stored number becomes when its field is re-typed to `text`, so the duplicate check and a field type change agree; limits: values Go already stored keep their `%v` text (a number sent today does not match a legacy `1.234567e+06` as a duplicate), an integer of 9e15 or more is the text of its f64 (`9000000000000000.0`), and re-typing a legacy number with more than 17 significant digits to `text` rounds it to f64
- The duplicate check (`duplicate item`, 400) on create runs only when the body carries every unique field (updates differ, below)
- Only the item owner may update (403, admins get no bypass); the owner or an admin may delete. Delete is a soft delete: the item gets `deleted_at`, ratings stay
- Seed adds items one by one: a unique-field match is `skipped`, an invalid item is listed in `errors`, the rest are added. The duplicate check uses the unique fields the item carries, even a partial set. Validate reports every message plus every missing unique field, numbered from 1, and writes nothing

Differences from Go:

- An update that sends any unique field is checked on the item as it will be: the stored values and `name` with the body on top, the item itself excluded. It is skipped when that leaves a unique field without a value (cleared by `null`, or never set), as on create, and when the body sends no unique field, so existing duplicates stay editable that way. Go checked the body alone and only when it carried every unique field, so a partial update could save a duplicate
- `image_url` is read-only here: the item routes never write it (a schema field named `image_url` could in Go, and image delete removes the object the URL names). Only the image endpoints set it
- Sorting by a field uses the jsonb order of its value: numbers sort numerically (`9` before `10`), strings by the database collation, and items without a value come last (first when descending). Go compared the stored text (`10` before `9`)
- A filter reads its URL value as the field's type before matching: `filter[score]=4` and `4.0` both match a stored `4`, `filter[organic]=true` matches `true`, a number that does not parse matches only that text. Go compared the value text
- `search` matches only the values of `text` and `textarea` fields (`name` included when it is one), case-insensitively, with `strpos`: `%` and `_` are literal, key names and the values of other field types never match. Go also matches every item that has a value in a field flagged `searchable` (its subquery does not compare the term) and treats `%`/`_` as wildcards
- Seed duplicate check: a unique field that is not a schema field is ignored, and so is an empty-string unique value. Go's filter then matches every item (or any item with a row for the field), so it skips seed items it should create
- A schema update never creates duplicates (issue #339; no unique index backs the check, and Go rewrote item values without it). An update that changes the fields or `unique_fields` compares, in its transaction and under the schema lock, which live items are duplicates (the duplicate check's own conditions) before and after. If items become duplicates that were not before (an option `replacements`, a `defaults` value, a `field_type` change that makes values equal, a shorter or new `unique_fields` list), it answers 400 `Nothing was saved: the update would create duplicate items (unique fields: name, color). Colliding items: #1 "X", #2 "X"` (groups separated by `; `; at most 10 groups and 10 items per group are named, the rest counted) and writes nothing. Duplicates that already existed, as the same set or part of it, do not block an update; an item joining them does. An item missing a unique value is never a duplicate. When an update rewrites a `name` value (default, replacement, type change), the `name` column takes the same text. A default for a newly required `name` goes only to items with neither a `name` value nor a `name` column: the others (the field was removed and added back, or an optional name was cleared) get their column back as the value. A rewritten name over 255 characters (the column's size) is a 400
- A deleted field cannot turn the duplicate check off (issue #345). The unique fields in force are the stored `unique_fields` keys that are fields of the schema: item writes, seed, validate and the schema reads (`GET`) use and show only those. A schema update that changes the fields or sends `unique_fields` stores the list (the one sent, else the stored one) without the other keys, silently, before the duplicate comparison above, so deleting a unique field that makes items duplicates is refused like a shorter list. It is a 400 `Nothing was saved: no unique field would be left, ...` when a non-empty list (stored or sent) would end up empty; `unique_fields: []` asks for none. A schema left without any field (`fields: []`) keeps its list, and a `unique_fields: []` sent to it without `fields` is ignored: the schema shows `[]`, so clients send it back with other settings. A create with fields is a 400 `Nothing was saved: unique_fields names keys that are not fields: nmae` when a sent key is not one of them (issue #354; unlike an update, nothing is dropped silently). A create without fields (absent, `null` or `[]`) stores the list as sent, to name fields added later: the update that adds them applies the rules above. See [schemas that listed a key that is not a field](#schemas-that-listed-a-key-that-is-not-a-field)
- Rows written before issue #338 was fixed can still have a numeric name in `field_values` and an empty or older `name` column; nothing repairs them, and the duplicate check on `name` misses them until then. To list them: `SELECT id, schema_id, name, field_values->>'name' AS value FROM items WHERE deleted_at IS NULL AND name IS DISTINCT FROM field_values->>'name' AND field_values->>'name' ~ '^-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?$';`. Repair only after reviewing the list, by setting `name` to the value: an older schema update that filled or changed `name` values never wrote the column either, so there the column can be the right one (mismatches with a non-numeric value come from that, not from #338). The repair skips the duplicate check, so look first for another item with the same unique fields. A number an older write stored as `1.234567e+06` keeps that text
- Database failures: the 400 texts are fixed (`failed to create item`, `failed to update item`, `failed to delete item`, seed's `Failed to check duplicates`); Go appends the database message. Only a value the database refuses (SQLSTATE class 22 or 23) is 400, any other failure is 500; Go answers 404 to a failed item read and ignores a failed ratings read in delete-impact (200)
- Seed and validate `url` mode fetches only public `http(s)` hosts: no local paths, no loopback, private, link-local (cloud metadata) or other non-public addresses, no redirects, at most 5 MiB in 10 s. The address checked is the address connected to. Go reads any path and follows any URL. A seed item that fails validation is reported as `Validation failed: <messages>` (Go prints a Go struct dump)
- Clearing a field removes its key from `field_values` (Go soft-deleted its value row, so the field could never be set again). Create stores the values typed by their field like an update does (`"4"` for a number field is stored as `4`, a `null` is dropped), so filters, sort and the duplicate check see one type
- Item writes (create, update, seed), schema updates and schema deletes of one schema run one at a time (a transaction-scoped advisory lock). Item writes and schema updates read the schema under the lock, so an item write never lands a key an update just retired or a value in the type it just replaced, two requests cannot both pass the duplicate check (seed's included), and a delete counts the items under the lock, after any create that held it first (a second delete of the same schema answers 200 too, as the first); the list has an `id` tie-break so pages never overlap
- The stats count of rated items ignores deleted items; delete-impact lists affected users by id (Go's order is random) and keeps the id of a deleted user (Go answers 0)

### Schemas that listed a key that is not a field

A schema can hold such a key from before issue #345 was fixed (deleting a unique field left it in `unique_fields`, and no item of the type was checked) or issue #354 (a create stored a misspelled key). No data migration is needed: the API ignores the key, so the other unique fields are checked. Two things can be left to do by hand. The first query (read only) finds the affected schemas, plus schemas without fields that name keys ahead of time (leave those). Run it before the next schema save, which drops the key. A schema with no other unique field has its duplicate check off and needs a new choice in the admin **Settings** tab. If the key is a misspelling, select the intended field there even when other unique fields remain: until then the check compares fewer fields than meant and refuses items that are not duplicates.

```sql
SELECT s.id, s.name, s.unique_fields
FROM item_type_schemas s
WHERE s.deleted_at IS NULL AND EXISTS (
  SELECT 1
  FROM jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(s.unique_fields) = 'array' THEN s.unique_fields ELSE '[]'::jsonb END
  ) AS u(key)
  WHERE NOT EXISTS (
    SELECT 1 FROM item_type_fields f
    WHERE f.schema_id = s.id AND f.deleted_at IS NULL AND f.key = u.key
  )
);
```

Items added twice in the meantime stay, and do not block schema updates. To list them for one schema, group by the unique fields it still has (here `name` and `origin`), then delete or edit one of each pair:

```sql
SELECT name, field_values->'origin' AS origin, array_agg(id ORDER BY id) AS ids
FROM items
WHERE schema_id = 1 AND deleted_at IS NULL AND name <> '' AND field_values->'origin' IS NOT NULL
GROUP BY 1, 2
HAVING count(*) > 1;
```

## Ratings, sharing and privacy

| Route | Guard |
|---|---|
| `POST /api/rating/new` | completed profile (any item, one rating per user and item) |
| `PUT/DELETE /api/rating/:id`, `PUT /api/rating/:id/share\|hide` | completed profile, author only (403 otherwise) |
| `GET /api/rating/author/:id`, `GET /api/rating/viewer/:id` | completed profile, `:id` must be the caller (403 `Access denied`) |
| `GET /api/rating/:itemId` | completed profile; only ratings shared with the caller |
| `PUT /api/rating/bulk/private`, `PUT /api/rating/bulk/unshare/:userId` | completed profile; only the caller's own ratings |
| `GET /api/stats/community/:itemId` | completed profile; anonymous aggregate over every rating of the item |

Same routes, payloads, status codes and error texts as the Go API (derived from `api-v3.0.0:apps/api/controllers/ratingController.go`, checked by the contract suite). A rating is private to its author; `rating_viewers` rows list who else can read it. Only the author can edit, delete, share or unshare (admins get no bypass). Every route is enforced server-side: anonymous callers get 401, other users 403 (or 404 for an unknown rating, checked first), and the lists never contain a rating the caller does not own or was not given. The decisions are pure functions (`apps/api/src/ratings/rules.rs`: `authorize_owner`, `is_own_list`, `shareable`); the SQL is in `db.rs` and only binds values.

Go behaviours kept on purpose, because clients and tests see them:

- Responses carry `user` (the author) and `viewers` with only the columns Go selects (`id`, `display_name`, `avatar`, `discoverable` for the author); the other user fields are zero values. `item` carries the real item (`ID`, `id`, `name`, `schema_id`, `user_id`, `CreatedAt`, `UpdatedAt`, `DeletedAt`; a soft-deleted item stays with its `ID`, `id`, `schema_id` and `DeletedAt` but an empty `name` and `user_id` 0, because create and edit accept any item id and no item route shows deleted items) on every route, joined in the same query, so a client names the item and maps `schema_id` through `GET /schemas` (Go: always the zero item, decision D-05). `viewers` is omitted when empty. Create and edit answer with an empty `user`
- `GET /api/rating/:itemId` lists only the ratings shared with the caller, never their own; a recipient also sees the other viewers of a rating shared with them
- No range check on `grade` (only non-zero and finite; Go's `required`), `item_id` must reference an item (a deleted item still counts, only the foreign key is checked). A second live rating of the same item is a 400 `You have already rated this item`. Re-rating after a delete works (issue #179; Go answers 400 `SQLSTATE 23505` on a database without 0002, a production bug): delete is a soft delete, and `0002_ratings_unique_live.sql` replaced the unique index `idx_ratings_user_item` by a partial one, `(user_id, item_id) WHERE deleted_at IS NULL`, so only live ratings hold a slot. The new rating is a new row (new `ID`) with no viewers: the old one's shares were removed by the delete
- Edit can move a rating to another `item_id`, and an empty `note` keeps the old one (Go's `Updates` skips zero values). Share and hide ignore unknown user ids; hide with `user_ids` and `user_id` uses `user_ids` when it is not empty. Share bumps the rating's `updated_at`
- Database refusals answer 400 with a fixed text, not Go's `ERROR: ... (SQLSTATE ...)` (raw SQL, now only in the log): `You have already rated this item` for a unique violation (a second create while a live rating exists, or an edit onto an item already rated), `Invalid rating` for the rest (unknown item); the community stats count ratings of deleted items and users, and `ratings_affected` of the bulk-private route counts every rating of the caller, shared or not
- A non-numeric `:id` is 400 with `strconv.Atoi: parsing ...` on the read and share/hide routes and 404 `Rating not found` on edit and delete (Go passes the segment to GORM)

Differences from Go (privacy and safety, not reproduced on purpose):

- Share only reaches users the caller's `GET /api/users/shareable` offers (completed profile, discoverable or a previous connection) and never the caller; any other id is skipped silently, like an unknown one. Go shares with any id, so a hidden user could be reached and probed by guessing ids. Existing shares keep working and can always be removed
- Share and hide answer with the same limited user data as the lists. Go answers the author and every viewer with full user rows (email, Google id, admin flag, last login)
- `PUT /api/rating/bulk/unshare/:userId` names (display name) only a current recipient of the caller's ratings or a user the sharing list offers them, else 404 `Target user not found`; Go names any live user id. A user who is no longer a recipient but is still offered (a stale client list, a double tap) gets 200 with `ratings_affected: 0`, like Go; one who is neither (for example hidden and never shared with the caller) gets 404
- A bad body is a clean 400 `Invalid request body` and writes nothing. Go answers 400 for a zero grade on an existing item after already saving the rating (Gin binding does not stop the handler); the row stays
- Deleting a rating also deletes its `rating_viewers` rows (Go leaves them behind the soft delete); hide also removes the rows of soft-deleted users (Go skips them)
- A write that fails for a reason other than a refused value (connection, timeout) is 500 with a fixed message; Go answers 400 with the driver text
- `GET /api/rating/0` is `[]`; Go drops the zero item id from its filter and returns every rating shared with the caller
- The list order is by id (Go has no `ORDER BY`)

## Cross-type lists

`apps/api/src/cross_type/` serves the lists that span item types; the response shape is in [endpoints.md](/docs/api/endpoints.md#️-cross-type-endpoints). They have no Go counterpart. The visible types (live and active) are loaded first and the queries are restricted to their ids, so an entry is something `GET /api/items/:type/:id` would also show the caller.

| Route | Who |
|---|---|
| `GET /api/me/items` | completed profile; the items behind the caller's own live ratings, latest rating change first |
| `GET /api/search?q=` | completed profile; items of every visible type by name and `text`/`textarea` values; no rating data |

Search scans the live items (`strpos`, no text index).

## Images

`POST /api/items/:type/:id/image` (multipart field `image`) and `DELETE /api/items/:type/:id/image`, completed profile required, item owner only (admins get no bypass). Same behaviour as the Go API:

- Accepts `.jpg`, `.jpeg`, `.png`, `.webp` up to 5 MiB, 100 to 8000 px per side, checked by extension, size, then magic bytes. WebP is really decoded (Go rejected it at decode time)
- The EXIF orientation is applied, the image is shrunk to fit 1200x1200 (Lanczos3, light sharpen) and stored as JPEG quality 85, transparency on black
- Key `<type>_<uuid>.jpg`, URL `<scheme>://<STORAGE_PUBLIC_ENDPOINT>/<bucket>/<key>`: URLs already in the database keep resolving after the cutover. The previous file is deleted after the new URL is saved
- The API sends no object ACL: make the bucket publicly readable by policy (R2 public bucket or custom domain, GCS `allUsers` viewer, `rc anonymous set download` on RustFS)
- On start the API lists the bucket once and exits if the storage config is wrong

## Docker

```bash
docker build -f apps/api/Dockerfile -t alacarte-api .   # context = repo root
docker run --rm -p 8080:8080 -e DATABASE_URL=... alacarte-api
```

cargo-chef caches dependencies; the runtime image is distroless `cc-debian13:nonroot`.

## Migrations

`apps/api/migrations/0001_baseline.sql` is the production schema as built by the Go API's GORM AutoMigrate of the Go models (tag `api-v3.0.0`) (users, item_type_schemas, item_type_fields, schema_versions, items, item_field_values, ratings, rating_viewers). It was generated by running AutoMigrate on an empty Postgres 16 and dumping the schema; the SQL here was checked to produce an identical dump. The schema is frozen until cutover, except `apps/api/migrations/0002_ratings_unique_live.sql` (partial unique index on live ratings, issue #179; same index name, so Go's AutoMigrate leaves it alone on rollback; never run Go's one-off `RUN_CLEANUP_MIGRATION` job after it: it drops this index and AutoMigrate cannot recreate it as a full unique index once a deleted rating was rated again). `apps/api/migrations/0003_field_values_only.sql` (Postgres JSON plan, PR A) is destructive and ends Go compatibility: it rebuilds `items.field_values` from the live `item_field_values` rows of live fields, constrains the column, drops `item_field_values`, turns `item_type_fields.display`, `item_type_fields.options` and `schema_versions.fields` into `jsonb` (every schema ETag changes once, clients refetch once) and adds the GIN index. Rollback is a Neon branch restore: [api-rollback.md](/docs/operations/api-rollback.md#before-deploying-the-json-release-migration-0003). `apps/api/migrations/0004_token_names.sql` (design-system plan, ds.2) rewrites every `item_type_schemas.icon` (legacy Material name, PascalCase or snake_case, to a lucide name; no equivalent in the allowlist or unknown gives `utensils`) and `color` (`#RRGGBB` to the nearest of the ten colour tokens by RGB distance to the light value; anything else gives `slate`). It is lossy and has no down migration: [api-rollback.md](/docs/operations/api-rollback.md#before-deploying-the-token-names-release-migration-0004). `apps/api/migrations/0005_localized_schemas.sql` (i18n plan, PR B) turns `display_name`, `plural_name` and every field `label` into `{fr, en}` jsonb maps (catalog text for the five built-in types and the ten category fields, the current text in both languages for anything else), adds `item_type_schemas.groups` (built from the distinct field groups, fields then hold the group key), rewrites `item_type_fields.options` to `[{value, label}]` with slugs, rewrites the select and enum values of `items.field_values` to those slugs, and adds `display_name`, `plural_name` and `groups` to `schema_versions` (backfilled from the schema; stored `fields` snapshots are converted too). It is lossy and has no down migration: [api-rollback.md](/docs/operations/api-rollback.md#before-deploying-the-localized-schemas-release-migration-0005). Schema texts live in `schemas/rules.rs` (`localized`, `slug`, `normalize_fields`) and the all-locales rule in `LOCALES` (`schemas/registry.rs`); `PUT` also takes `replacements` and `defaults` (see [endpoints.md](/docs/api/endpoints.md#update-schema)).

### Mark the baseline applied in an existing database (prod, staging)

Prod already has these tables, so `0001` must be recorded as applied, not executed. Do this once per database, before the first Rust start:

1. Diff first: dump prod (`pg_dump --schema-only --no-owner --no-privileges`) and compare with a fresh database migrated by the Rust API. Differences mean prod drifted from the models (GORM only adds, so old leftovers are possible); resolve them before continuing.
2. Record the migration. sqlx stores the SHA-384 of the file:

```bash
SUM=$(sha384sum apps/api/migrations/0001_baseline.sql | cut -d' ' -f1)
psql "$DATABASE_URL" <<SQL
CREATE TABLE IF NOT EXISTS _sqlx_migrations (
  version BIGINT PRIMARY KEY, description TEXT NOT NULL,
  installed_on TIMESTAMPTZ NOT NULL DEFAULT now(), success BOOLEAN NOT NULL,
  checksum BYTEA NOT NULL, execution_time BIGINT NOT NULL);
INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time)
VALUES (1, 'baseline', true, decode('$SUM','hex'), 0);
SQL
```

The Rust API then starts without touching the schema. If the row is missing, startup fails on `CREATE TABLE users` (relation exists) instead of altering prod. A fresh database (CI, local, a new Neon branch) needs no marking.

The Go API keeps running AutoMigrate on its own startup; it does not know `_sqlx_migrations` and ignores it.

## OpenAPI

The spec is generated from the code with utoipa: `ApiDoc` in `src/lib.rs` plus `#[utoipa::path]` on each handler (add new handlers to `paths(...)`). The `openapi` binary writes it to `packages/api-client/openapi.json`, which is committed; [`@alacarte/api-client`](/packages/api-client/AGENTS.md) generates TypeScript types from it.

```bash
pnpm turbo run generate    # cargo run --bin openapi, then openapi-typescript
git diff packages/api-client
```

CI regenerates both files and fails when the committed copies differ, so a contract change always shows up in the PR diff.

## CI

Job `api` in `ci.yml` runs only when `apps/api/**`, `packages/api-client/**`, `packages/tokens/**`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` change: `cargo fmt --check`, `pnpm turbo run lint test --filter=@alacarte/api` (clippy, tests), OpenAPI drift check, migrations applied to a Postgres service, `cargo sqlx prepare --workspace --check` (the Docker build runs in job `contract`). See [CI/CD setup](/docs/operations/ci-cd-setup.md).

Job `contract` runs the shared HTTP suite in [`packages/contract-tests`](/packages/contract-tests/AGENTS.md) against the Rust image; every test must pass.
