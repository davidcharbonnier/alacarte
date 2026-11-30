# apps/api — Rust REST API

## Purpose

Rust replacement for the Go API (`legacy/api-go`), built as a drop-in (same routes, JSON, status codes, error shape, JWT, Google verification, CORS, image URLs) per `docs/architecture/overhaul-plan.md`. Phase 3 so far: config, tracing, `/health`, sqlx pool, baseline migration, OpenAPI export, auth + users (PR 3.1), schemas (PR 3.2), images (PR 3.5). Remaining domains (items, ratings) arrive in later phase 3 PRs.

## Ownership

- Code: `apps/api/` (Cargo workspace root is the repo root: `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`)
- Docs: `docs/api/rust-api.md`
- Docker image: `apps/api/Dockerfile` (not yet published; release wiring comes with cutover, plan PR 4.1)
- Not in `release-please-config.json` yet: the Go API owns `api-v*` until cutover

## Local Contracts

- Stack: axum + sqlx (Postgres, rustls) + tokio + tracing. Lib crate (`src/lib.rs`: `router`) plus thin `src/main.rs` (config, pool, migrate, serve, SIGTERM shutdown)
- Config is env only (12-factor): `DATABASE_URL`, `JWT_SECRET_KEY` and `GOOGLE_CLIENT_ID` (required, non-empty; same names and values as the Go API), `INITIAL_ADMIN_EMAIL` (optional, always admin and never demotable), `STORAGE_BUCKET_NAME`, `STORAGE_ACCESS_KEY` and `STORAGE_SECRET_KEY` (required, non-empty), `STORAGE_ENDPOINT` (`host[:port]`, no scheme; empty = AWS S3), `STORAGE_PUBLIC_ENDPOINT` (host of the stored image URLs, default `STORAGE_ENDPOINT`; required when that is empty), `STORAGE_REGION` (default `us-east-1`), `STORAGE_USE_SSL` (default on, off only for `false`; same names and meaning as the Go API), `PORT` (default `8080`), `RUST_LOG` (default `info`). Logs are JSON on stdout. No GCP SDKs
- Auth lives in `src/auth/` only: `jwt.rs` (session token), `google.rs` (the one Google adapter: swapping the OAuth provider replaces this file, the rest sees `Identity`), `mod.rs` (guards `require_partial`/`require_full`/`require_admin`, `CurrentUser`, `/auth/google`, `/profile/*`, `/api/auth/check-admin`). Handlers elsewhere only read `Extension<CurrentUser>`
- The session JWT must stay interchangeable with the Go API (sessions survive cutover and rollback): HS256 over `JWT_SECRET_KEY`, claims `user_id`, `email`, `display_name`, `iss` = `alacarte-api`, `sub`, `exp` (24 h), `iat`. Pinned in both directions: `src/auth/jwt.rs` tests verify a token minted by Go's `GenerateJWT` and reproduce its claims byte for byte; `legacy/api-go/utils/jwt_test.go` verifies a Rust-minted token. Change the token format only in both places
- Google ID tokens are verified locally against Google's JWKS (cached 1 h): RS256, `iss`, `aud` = `GOOGLE_CLIENT_ID`, `exp`, and `email_verified` (stricter than Go). Tests use the fixture key in `tests/fixtures/` (throwaway, never a real credential)
- Users: `src/users/` (`rules.rs` pure rules and tests, `db.rs` all SQL, `mod.rs` handlers + response types). Queries are runtime `sqlx::query_as` (columns are nullable in the baseline, so no `query!` and no `.sqlx/` cache yet). Soft-deleted rows (`deleted_at`) are invisible, like GORM
- Images live in `src/images/` only: `rules.rs` (validation, `fit`, key naming: pure), `process.rs` (decode, EXIF orientation, shrink, JPEG encode: pure bytes in/out), `storage.rs` (the one S3 adapter, `object_store`; swapping the provider is env, swapping the client library replaces this file), `db.rs` (all SQL), `mod.rs` (`POST|DELETE /api/items/:type/:id/image`). Pinned to `legacy/api-go`: routes, messages, 5 MiB / 100-8000 px limits, extension then size then magic-byte check, stored as JPEG q85 (longest side shrunk to 1200 px with Lanczos3 plus sharpen 0.5, alpha flattened on black), key `<type>_<uuid>.jpg`, URL `<scheme>://<STORAGE_PUBLIC_ENDPOINT>/<bucket>/<key>` (path style, so URLs already in the database keep resolving), `Cache-Control: public, max-age=86400`, only the item owner may upload or delete (admins get no bypass). Startup lists the bucket once and exits if it fails (Go: `HeadBucket`)
- Image decisions vs Go: WebP uploads are really decoded (Go accepts the extension and content type, then fails with `image: unknown format`); the previous file is deleted after the new URL is saved (Go deletes it first, so a failed save leaves a dangling URL); the upload body is capped at 64 MiB (413 above; Go has no cap) and one image is decoded at a time (a decoded 8000x8000 image is hundreds of MB); no `public-read` ACL is sent (R2 and GCS reject or ignore it): the bucket must be public by policy or CDN. EXIF orientation also applies to PNG and WebP (Go reads JPEG only). Static keys are required (Go's IAM-role fallback is gone: no cloud SDK credential chain). Object keys are stored verbatim (`Path::parse`), an empty key never reaches S3 (it would address the bucket). Open hazard for the items port (3.3): Go lets item create/update write `image_url`, and image delete removes the object that URL names, so a user could delete another user's image; `image_url` must be read-only there
- Behaviour decisions vs Go (contract-tests AGENTS lists the frozen/unfrozen ones): `PATCH /api/user/me` validates like `/profile/complete` and answers 409 for a taken name; `DELETE /admin/user/:id` works (shares dropped, ratings and user soft-deleted) but refuses the `INITIAL_ADMIN_EMAIL` user (403; `DELETE /api/user/me` still allows it, like Go; a soft-deleted account cannot sign in again because its unique values stay taken); `GET /profile/check-display-name` also counts soft-deleted users (they hold the unique index); `/api/users/shareable` ignores soft-deleted authors and ratings and always returns arrays
- Schemas: `src/schemas/` (`registry.rs` data model and ETag hash, `engine.rs` the validation engine, `rules.rs` request bodies and change detection, `db.rs` all SQL, `mod.rs` handlers + response types). Public read (`/api/schemas`), admin write. Runtime queries again; no in-process cache (Go caches and so needs one instance, Rust reads Postgres per request). Deleting a schema soft-deletes it and keeps its unique name taken (409 on re-create), like Go. The Go quirks kept on purpose are listed in `docs/api/rust-api.md`
- The validation engine (`schemas/engine.rs`) is pure and mirrors Go's `ValidationEngine` rule for rule. Its rule set is pinned by `tests/fixtures/validation.json`, which `tests/validation.rs` (Rust) and `legacy/api-go/services/validation_fixtures_test.go` (Go) both check. Change a rule only by changing the fixture and both engines; `packages/domain` (plan PR 5.3) must match the fixture too
- `GET /health`: 200, empty body, no DB round trip (same as Go)
- DB schema is frozen until cutover. `migrations/0001_baseline.sql` is the current prod schema as produced by GORM AutoMigrate of `legacy/api-go/models`; it is marked applied in prod, never run there (`docs/api/rust-api.md`). Never edit an applied migration (sqlx checks the checksum); add `0002_*.sql` instead, and only after cutover
- The API runs pending migrations on startup (`sqlx::migrate!()`)
- Keep validation and SQL building pure (no I/O, no sqlx types in signatures); only the handler/DB edge touches sqlx
- Turbo wraps cargo through `package.json` (`@alacarte/api`: `build`, `lint` = clippy `-D warnings`, `test`); `turbo.json` declares the inputs (sources, migrations, Cargo and toolchain files). `build` has no outputs (the binary stays in `target/`)
- OpenAPI: utoipa. `ApiDoc` (`src/lib.rs`) lists every documented path (`#[utoipa::path]` on handlers); new endpoints must be added to its `paths(...)`. Binary `openapi` (`src/bin/openapi.rs`) writes `packages/api-client/openapi.json` (committed, owned by `packages/api-client`); turbo task `openapi` (uncached) wraps it
- Tests: unit tests in `src/` (the S3 adapter runs against `object_store`'s in-memory store), HTTP tests in `tests/` (tower `oneshot`, no running server, no DB), the shared engine fixture test `tests/validation.rs`. The image endpoints themselves are covered by the contract suite (`packages/contract-tests/tests/image.test.ts`)

## Work Guidance

- The Docker image pins its own compiler (cargo-chef tag in `Dockerfile`): bump it together with `rust-toolchain.toml`. The distroless runtime must be the same Debian release as the cargo-chef builder (trixie = `cc-debian13`): C dependencies (aws-lc) link against the builder's glibc and fail to start (`GLIBC_2.38 not found`) on an older runtime
- Format and lint: `cargo fmt`, `cargo clippy --all-targets -- -D warnings` (lefthook runs `cargo fmt --check` on staged `*.rs`)
- Docker build from the repo root: `docker build -f apps/api/Dockerfile .` (cargo-chef, distroless `cc-debian13:nonroot`)
- Compile-time checked queries (`sqlx::query!`) need `DATABASE_URL` or a committed `.sqlx/` cache: after changing a query run `cargo sqlx prepare --workspace` and commit `.sqlx/`

## Verification

- CI job `api` (`.github/workflows/ci.yml`): `cargo fmt --check`, turbo `lint test`, OpenAPI drift check (`turbo run generate`, fails if `packages/api-client` changes), apply migrations to a Postgres service, `cargo sqlx prepare --workspace --check`, Docker build
- Locally: `pnpm turbo run lint test build --filter=@alacarte/api`; after changing routes or schemas run `pnpm turbo run generate` and commit `packages/api-client`

## Child DOX Index

No children.
