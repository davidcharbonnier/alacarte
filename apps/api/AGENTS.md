# apps/api — Rust REST API

## Purpose

Rust replacement for the Go API (`legacy/api-go`), built as a drop-in (same routes, JSON, status codes, error shape, JWT, Google verification, CORS, image URLs) per `docs/architecture/overhaul-plan.md`. Currently a skeleton: config, tracing, `/health`, sqlx pool, baseline migration, OpenAPI export. Domain endpoints arrive in phase 3.

## Ownership

- Code: `apps/api/` (Cargo workspace root is the repo root: `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`)
- Docs: `docs/api/rust-api.md`
- Docker image: `apps/api/Dockerfile` (not yet published; release wiring comes with cutover, plan PR 4.1)
- Not in `release-please-config.json` yet: the Go API owns `api-v*` until cutover

## Local Contracts

- Stack: axum + sqlx (Postgres, rustls) + tokio + tracing. Lib crate (`src/lib.rs`: `router`) plus thin `src/main.rs` (config, pool, migrate, serve, SIGTERM shutdown)
- Config is env only (12-factor): `DATABASE_URL` (required), `PORT` (default `8080`), `RUST_LOG` (default `info`). Logs are JSON on stdout. No GCP SDKs
- `GET /health`: 200, empty body, no DB round trip (same as Go)
- DB schema is frozen until cutover. `migrations/0001_baseline.sql` is the current prod schema as produced by GORM AutoMigrate of `legacy/api-go/models`; it is marked applied in prod, never run there (`docs/api/rust-api.md`). Never edit an applied migration (sqlx checks the checksum); add `0002_*.sql` instead, and only after cutover
- The API runs pending migrations on startup (`sqlx::migrate!()`)
- Keep validation and SQL building pure (no I/O, no sqlx types in signatures); only the handler/DB edge touches sqlx
- Turbo wraps cargo through `package.json` (`@alacarte/api`: `build`, `lint` = clippy `-D warnings`, `test`); `turbo.json` declares the inputs (sources, migrations, Cargo and toolchain files). `build` has no outputs (the binary stays in `target/`)
- OpenAPI: utoipa. `ApiDoc` (`src/lib.rs`) lists every documented path (`#[utoipa::path]` on handlers); new endpoints must be added to its `paths(...)`. Binary `openapi` (`src/bin/openapi.rs`) writes `packages/api-client/openapi.json` (committed, owned by `packages/api-client`); turbo task `openapi` (uncached) wraps it
- Tests: unit tests in `src/`, HTTP tests in `tests/` (tower `oneshot`, no running server, no DB)

## Work Guidance

- The Docker image pins its own compiler (cargo-chef tag in `Dockerfile`): bump it together with `rust-toolchain.toml`
- Format and lint: `cargo fmt`, `cargo clippy --all-targets -- -D warnings` (lefthook runs `cargo fmt --check` on staged `*.rs`)
- Docker build from the repo root: `docker build -f apps/api/Dockerfile .` (cargo-chef, distroless `cc-debian12:nonroot`)
- Compile-time checked queries (`sqlx::query!`) need `DATABASE_URL` or a committed `.sqlx/` cache: after changing a query run `cargo sqlx prepare --workspace` and commit `.sqlx/`

## Verification

- CI job `api` (`.github/workflows/ci.yml`): `cargo fmt --check`, turbo `lint test`, OpenAPI drift check (`turbo run generate`, fails if `packages/api-client` changes), apply migrations to a Postgres service, `cargo sqlx prepare --workspace --check`, Docker build
- Locally: `pnpm turbo run lint test build --filter=@alacarte/api`; after changing routes or schemas run `pnpm turbo run generate` and commit `packages/api-client`

## Child DOX Index

No children.
