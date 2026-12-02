# Monorepo Overhaul Plan

Rewrite the API in Rust, replace the Flutter client with Expo (React Native), add a React web app, move to pnpm + turborepo, and rebuild CI/CD. Delivered as many independent PRs, tracked by one GitHub epic with one issue per PR.

## Target State

### Apps

| Path | Stack | Replaces |
|---|---|---|
| `apps/api` | Rust: axum + utoipa + sqlx + tokio | Go API (`legacy/api-go`) |
| `apps/mobile` | Expo (Android; iOS later) | Flutter client (`legacy/client-flutter`) |
| `apps/web` | Vite + React, TanStack Router, Tailwind + shadcn/ui | — (new, non-mobile clients) |
| `apps/admin` | Vite + React, TanStack Router, Tailwind + shadcn/ui (MUI removed) | itself |

### Packages

| Path | Content | Consumers |
|---|---|---|
| `packages/api-client` | Committed `openapi.json` (exported by Rust) + openapi-typescript types + openapi-fetch + openapi-react-query | web, admin, mobile, contract-tests |
| `packages/domain` | Runtime zod validators and form/display helpers built from `GET /schemas` (dynamic item fields) | web, admin, mobile |
| `packages/i18n` | EN/FR messages (converted from Flutter ARB to JSON), i18next setup | web, mobile |
| `packages/ui` | shadcn/ui components, Tailwind preset, theme tokens | web, admin |
| `packages/contract-tests` | vitest HTTP suite using `packages/api-client` | CI |
| `packages/tsconfig` | Shared TS configs | all TS |

Root: `Cargo.toml` (workspace, members `["apps/api"]`), `pnpm-workspace.yaml`, `turbo.json`, `biome.json`, `lefthook.yml`, `rust-toolchain.toml`, `.node-version`, `packageManager` field, `renovate.json`, `release-please-config.json` + manifest.

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Migration | Rust API is a drop-in for Go: same routes, JSON, status codes, error shape, JWT (secret/alg/claims), Google verification, CORS, image URLs | Swap in place; Flutter + admin keep working; rollback = redeploy Go image |
| Parity proof | `packages/contract-tests` runs against Go and Rust images, plus Rust unit tests and manual tests | Proves the drop-in claim; doubles as client test |
| DB schema | sqlx migrations; `0001` = baseline of current prod schema, marked applied in prod. DB schema frozen until cutover (dynamic item types are JSON data, unaffected) | Rust cannot use GORM AutoMigrate |
| Spec flow | `cargo run --bin openapi` writes `packages/api-client/openapi.json` (committed); turbo `api-client#generate` depends on `api#openapi`; CI fails on drift | Contract changes visible in PR diffs |
| Dynamic items | Spec types the envelope (`fields: Record<string, unknown>`); `packages/domain` validates at runtime | Item fields depend on runtime schemas |
| Turbo + Rust | `apps/api/package.json` wraps cargo (`build`, `test`, `lint` = clippy, `openapi`); turbo inputs `src/**`, `Cargo.lock`; `Swatinem/rust-cache` in CI | One orchestrator |
| Lint/format | Biome (JS/TS), rustfmt + clippy (Rust) | One binary, one config |
| Git hooks | lefthook, auto-installed on `pnpm install`: biome on staged, `cargo fmt --check`, commitlint | Polyglot, no Python; CI still enforces |
| Toolchains | `rust-toolchain.toml`, `packageManager: pnpm@x`, `.node-version` | Read natively by CI actions |
| Deps | Renovate, grouped weekly (npm, cargo, actions, docker), automerge patch on green | One config for pnpm + Cargo workspaces |
| Turbo cache | Local + GitHub Actions cache of `.turbo`; Vercel remote cache only if CI gets slow | Single developer |
| Releases | release-please manifest mode; tags `api-v*`, `admin-v*`, `mobile-v*`, `web-v*` | Native Rust + Node monorepo support |
| Release trigger | One `release.yml` on push to `master`: release-please runs with a GitHub App token; build/publish/deploy jobs run on its `<pkg>--release_created` outputs in the same run; `workflow_dispatch` rebuilds a given tag | `GITHUB_TOKEN` events do not trigger workflows; App token makes CI run on release PRs |
| Versions | Rust API: next `api-v` major. Expo: `mobile-v*` from `client-v*` major + 1. Web: `web-v1.0.0`. Admin: automated `admin-v*` | Rewrite marker; continuity |
| Commits | Scopes `api`, `mobile`, `web`, `admin`, `ui`, `api-client`, `domain`, `i18n`, `contract-tests`, `ci`, `deps`, `docs`, `release`, `repo`; squash merge; PR title linted in CI | release-please reads squash commits |
| API deploy | Cloud Run staging + prod via Workload Identity Federation (no JSON keys); Neon `staging` branch | Automated, keyless |
| API portability | Plain container: 12-factor env config, stdout logs, `/health`, no GCP SDKs, S3-compatible storage (works with R2); deploy isolated in one workflow job | Cloud Run may move (e.g. Cloudflare Containers) |
| Web/admin hosting | Cloudflare Pages, prod + per-PR previews | Free CDN, SPA fallback, previews |
| PR snapshots | `turbo --affected` only: API image `pr-N.M` to GHCR, APK, Pages preview URLs, one sticky PR comment | Today every app builds on any change |
| Mobile build | `expo prebuild` + Gradle in GitHub Actions; no EAS, no OTA | No external quota |
| Mobile identity | Reuse Flutter `applicationId` + keystore (already in GitHub secrets), higher `versionCode` | Installs as update; existing Android OAuth client keeps working (same SHA-1) |
| Mobile stack | Expo Router, `@react-native-google-signin/google-signin` (ID token to `/auth/google`), `expo-secure-store` (JWT), TanStack Query + MMKV persister (startup speed only; the app is blocked offline, inventory D-03), i18next | Replaces Flutter auth; the cache is new |
| Targets | Android (Expo), desktop browsers (web). Linux native dropped. iOS later, config kept ready | Web covers desktop |
| Web router | TanStack Router (file-based), same as admin | One mental model |
| UI | Tailwind + shadcn/ui in shared `packages/ui` for web and admin | One design system |
| Auth | Google OAuth unchanged. Pages previews have no sign-in; test auth flows on staging (stable `staging` Pages alias + staging API). Auth isolated: one Rust module, one adapter per client | OAuth provider migration planned later |
| Frontend tests | vitest for packages and hooks, Jest + RNTL for critical Expo logic, contract suite for API. No UI e2e yet | Manual testing covers UI for now |

## Guidelines

- Every PR updates its docs and the owning `AGENTS.md` (DOX).
- Keep the Rust validation engine and SQL query building pure (no I/O, no sqlx types in signatures). Only the handler/DB edge changes if the API ever targets Cloudflare Workers. No abstraction layer beyond that.
- A client feature PR (phases 6.2, 7.x, 8.x) depends on the phase 3 PR that adds its endpoints to the spec.

## Phases and PRs

### Phase 0 — Repo foundation

| PR | Scope | Depends on | Done when |
|---|---|---|---|
| 0.1 | pnpm workspace, turbo, `packages/tsconfig`, toolchain pins; move Go to `legacy/api-go`, Flutter to `legacy/client-flutter`; admin to pnpm; patch existing workflow and compose paths | — | `pnpm install && pnpm turbo build` works; existing CI green |
| 0.2 | Biome replaces ESLint; lefthook; new commitlint scopes | 0.1 | `pnpm biome check` clean; hooks install on `pnpm install` |

### Phase 1 — CI/CD

| PR | Scope | Depends on | Done when |
|---|---|---|---|
| 1.1 | CI workflow: `turbo --affected` lint/typecheck/test/build; legacy Go + Flutter jobs; PR title lint; Renovate config | 0.2 | Required checks on `master` run only for affected apps |
| 1.2 | release-please manifest (App token) + single `release.yml` with output-gated builds; remove semantic-release, `.releaserc`, `version.yml` | 1.1 | Merging a release PR builds and publishes the right app in one run |
| 1.3 | Deploys: WIF, Cloud Run staging + prod (Go image), Neon staging branch, Cloudflare Pages for admin (prod + previews) | 1.2 | A release deploys the API to staging then prod; admin PRs get preview URLs |
| 1.4 | PR snapshots: affected builds, `pr-N.M` image, APK, sticky comment | 1.1 | One comment per PR with every affected artifact link |

### Phase 2 — Rust skeleton and contract

| PR | Scope | Depends on | Done when |
|---|---|---|---|
| 2.1 | `apps/api` skeleton: axum, env config, tracing, `/health`, sqlx pool, baseline migration `0001`, Dockerfile (cargo-chef, distroless), turbo wrapper; CI fmt/clippy/test/sqlx offline check | 1.1 | Image builds and `/health` answers against a migrated DB |
| 2.2 | `openapi` binary, `packages/api-client`, CI drift check | 2.1 | Spec and generated types regenerate identically in CI |
| 2.3 | `packages/contract-tests` harness; CI job runs it against Go and Rust images with a Postgres service | 2.2 | Suite runs against both targets |

### Phase 3 — Rust parity (one PR per domain)

Each PR adds Rust endpoints, their spec, and contract tests passing on both Go and Rust.

| PR | Domain | Depends on |
|---|---|---|
| 3.1 | Auth + users (Google token verification, Go-compatible JWT) | 2.3 |
| 3.2 | Schemas (registry, validation engine) | 3.1 |
| 3.3 | Dynamic items (query builder, filters, pagination) | 3.2 |
| 3.4 | Ratings, sharing, privacy | 3.3 |
| 3.5 | Images (S3-compatible upload, EXIF, resize) | 3.1 |
| 3.6 | Cleanup jobs, seed/reset binaries | 3.4 |

### Phase 4 — Cutover

| PR | Scope | Depends on | Done when |
|---|---|---|---|
| 4.1 | Deploy Rust to staging, manual test with Flutter APK + admin; promote to prod with `api` major bump; rollback runbook in `docs/operations/` | Phase 3, 1.3 | Prod runs Rust; Go image tagged for rollback |
| 4.2 | After soak: delete `legacy/api-go` and the Go contract target | 4.1 | No Go left in repo |

### Phase 5 — Shared packages

| PR | Scope | Depends on |
|---|---|---|
| 5.1 | `packages/ui` (shadcn, Tailwind preset, tokens) | 0.2 |
| 5.2 | `packages/i18n` (ARB to JSON, i18next) | 0.2 |
| 5.3 | `packages/domain` (zod from schemas) | 3.2 |

### Phase 6 — Admin

| PR | Scope | Depends on |
|---|---|---|
| 6.1 | Big-bang Tailwind + shadcn rewrite, remove MUI | 5.1 |
| 6.2 | Switch to `packages/api-client` + `packages/domain` | Phase 3, 5.3 |

### Phase 7 — Expo mobile

| PR | Scope | Depends on |
|---|---|---|
| 7.0 | [Flutter feature inventory](flutter-feature-inventory.md) as acceptance checklist (screens, offline, sharing, filters, i18n, image upload) | — |
| 7.1 | Skeleton: Expo Router, i18n, Query + MMKV, secure-store, Google sign-in, Gradle APK in CI with Flutter app ID + keystore | 3.1, 5.2, 1.4 |
| 7.x | Feature PRs ticking the checklist | Matching phase 3 PR, 5.3 |
| 7.n | First `mobile-v*` release, installs over Flutter | Checklist complete |

### Phase 8 — Web

| PR | Scope | Depends on |
|---|---|---|
| 8.1 | Skeleton: Vite, TanStack Router, `packages/ui`, auth, Pages deploy | 3.1, 5.1, 5.2 |
| 8.x | Feature PRs against the same checklist | Matching phase 3 PR, 5.3 |

### Phase 9 — Cleanup

| PR | Scope | Depends on |
|---|---|---|
| 9.1 | Delete `legacy/client-flutter`, final docs/DOX pass | 7.n |

### Parallel tracks

- Critical path: 0 → 1 → 2 → 3 → 4.
- After phase 0: 5.1, 5.2, 6.1, 7.0.
- During phase 3: each finished domain unblocks matching 6.2 / 7.x / 8.x work.

## Out of Scope (later)

- Playwright e2e for web and admin
- iOS build and release
- OAuth provider migration (wildcard redirect support for previews)
- Cloudflare Workers for the API: needs `workers-rs` (wasm32, no native tokio), Hyperdrive + `tokio-postgres` or Neon HTTP instead of sqlx, R2 binding, Cloudflare Images for resizing
