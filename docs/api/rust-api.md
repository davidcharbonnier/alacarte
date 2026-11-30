# Rust API (`apps/api`)

Rust replacement for the Go API. Plan: [overhaul plan](/docs/architecture/overhaul-plan.md). It serves `GET /health` and, since PR 3.1, auth and users, since PR 3.2 schemas, since PR 3.5 item images; the other domains arrive with the rest of phase 3. The Go API ([legacy/api-go](/legacy/api-go/README.md)) stays in production until cutover.

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `DATABASE_URL` | required | Postgres URL (`sslmode=require` for Neon). Use Neon's direct host, not `-pooler`: startup migrations take a session advisory lock, unsafe behind PgBouncer transaction pooling |
| `JWT_SECRET_KEY` | required | HMAC secret of the session JWT. Must equal the Go API's value during the cutover so existing sessions stay valid |
| `GOOGLE_CLIENT_ID` | required | Expected `aud` of Google ID tokens (same client as the Go API) |
| `INITIAL_ADMIN_EMAIL` | empty | Account that is always admin and cannot be demoted |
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

Sign-in verifies the Google ID token locally against Google's published keys (RS256 signature, issuer, audience `GOOGLE_CLIENT_ID`, expiry, verified email), then finds or creates the user by Google `sub` and returns a session JWT. The JWT is the Go API's: HS256, 24 h, claims `user_id`, `email`, `display_name`, `iss`, `sub`, `exp`, `iat`. A token issued by one API verifies on the other (tested in both code bases). The guards reload the user from the database on every request, so deleting a user or changing admin rights applies immediately.

### Manual staging check (real Google credentials)

Tests use a fixture key set, so the live Google path needs one manual pass on staging before cutover:

1. Deploy with `GOOGLE_CLIENT_ID` and `JWT_SECRET_KEY` equal to the Go staging values.
2. Sign in from the Flutter APK (or admin) against the Rust API: expect 200 with `token` and `user`, and a new row in `users`.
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

Same payloads, status codes and error texts as the Go API (derived from `legacy/api-go/controllers/schemaController.go`, checked by the contract suite on both). A schema is a row in `item_type_schemas`, its live fields are rows in `item_type_fields`, and every change of the field list adds a `schema_versions` row holding the definitions as sent. `GET /api/schemas/:type` answers with the active version's `version_hash` as `ETag` (sha256 of `<schema_id>-<version>-<fields text>`) and `Cache-Control: public, max-age=300`, and 304 for an exact `If-None-Match`.

Go behaviours kept on purpose, because clients and tests see them:

- Deleting a schema soft-deletes it, its fields and its versions. Its name stays taken: creating it again answers 409
- `PUT` with a field list equal to the active version's changes nothing; with a different list it adds a version, rewrites the fields it already has by `key` (omitted columns become empty), adds new ones and soft-deletes the rest. `fields: []` soft-deletes every field and adds no version
- `validation` is `[]` and `display` is `{}` in responses when a field has none; `unique_fields` is `null` in the detail of a schema whose column is empty; `GET /api/schemas` answers `{"schemas": null}` when nothing is listed
- `POST` answers with the GORM row (`ID` is always `0`, `unique_fields` is JSON text). `PUT` reports `Settings updated` for a `unique_fields` list of two or more even when equal (it compares compact JSON text with the column's jsonb text)
- Values too long for a column surface as database errors: 400 `Failed to create schema` on create, 500 `Failed to update schema` on update

Differences from Go: no in-process schema cache (each request reads Postgres), so the API can run several instances where Go needs `max-instances: 1`; a non-JSON `Content-Type` is ignored (the body is parsed as JSON, like the auth routes).

### Validation engine

`apps/api/src/schemas/engine.rs` validates item values against a schema: pure functions `validate_create` / `validate_update`, no I/O. The item routes (PR 3.3) call it. Its rules (documented at the top of the file) are the Go `ValidationEngine`'s, down to the `%v` text conversions and the error codes and messages, and `apps/api/tests/fixtures/validation.json` pins them: `apps/api/tests/validation.rs` runs it on the Rust engine and `legacy/api-go/services/validation_fixtures_test.go` on the Go one. `packages/domain` (plan PR 5.3) must give the same results on that file. Known differences: `pattern` uses the `regex` crate (Unicode `\w`, `\d`; no `\Q…\E`, no octal escapes) where Go's RE2 is ASCII, hex floats are not numbers, `minLength`/`maxLength` of 2^63 or more saturate (Go wraps), and errors come in schema order on create and sorted key order on update (Go's order is random).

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

`apps/api/migrations/0001_baseline.sql` is the production schema as built by the Go API's GORM AutoMigrate of `legacy/api-go/models` (users, item_type_schemas, item_type_fields, schema_versions, items, item_field_values, ratings, rating_viewers). It was generated by running AutoMigrate on an empty Postgres 16 and dumping the schema; the SQL here was checked to produce an identical dump. The schema is frozen until cutover.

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

Job `api` in `ci.yml` runs only when `apps/api/**`, `packages/api-client/**`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` change: `cargo fmt --check`, `pnpm turbo run lint test --filter=@alacarte/api` (clippy, tests), OpenAPI drift check, migrations applied to a Postgres service, `cargo sqlx prepare --workspace --check`, Docker build. See [CI/CD setup](/docs/operations/ci-cd-setup.md).

Job `contract` runs the shared HTTP suite in [`packages/contract-tests`](/packages/contract-tests/AGENTS.md) against the Go and Rust images. Routes Rust does not serve yet are listed in `packages/contract-tests/src/rust-gaps.ts`; a phase 3 PR that implements a route removes its entries (the run fails with `now passes on rust` until it does).
