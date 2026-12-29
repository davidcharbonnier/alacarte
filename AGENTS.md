## Project Context

À la carte — multi-platform rating and sharing system for consumables (cheese, gin, wine, coffee, chili sauce, and extensible dynamic types).

Monorepo (pnpm workspace + turbo): `apps/api` (Rust API), `apps/admin` (Vite + React SPA), `apps/web` (Vite + React SPA for end users), `apps/mobile` (Expo app, Android), `packages/tsconfig` (shared TS configs), `packages/ui` (shared shadcn/Tailwind UI), `packages/ui-native` (React Native Reusables/Uniwind components for mobile), `packages/tokens` (design tokens: theme CSS, fonts, type colours, icon allowlist, illustration drawings), `packages/storybook` (Storybook of `packages/ui`, with the Storybook of `packages/ui-native` composed in), `packages/storybook-native` (that second Storybook), `packages/i18n` (shared EN/FR i18next messages), `packages/domain` (runtime zod validators and form/display helpers from `GET /schemas`), `packages/api-client` (OpenAPI spec exported by the Rust API + generated TS client), `packages/contract-tests` (HTTP suite run against the Rust API image), `docs/`. Overhaul plan: `docs/architecture/overhaul-plan.md`. Design system reference (brand, tokens, wording, illustrations, accessibility, web and native component parity, rollout record): `docs/architecture/design-system-plan.md`.

Rust: Cargo workspace at the repo root (`Cargo.toml`, member `apps/api`); turbo wraps cargo via `apps/api/package.json`. Toolchain pins: `packageManager` (pnpm) in the root `package.json`, `.node-version`, `rust-toolchain.toml`. Workspace globs: `apps/*`, `packages/*`. Run JS/TS tasks from the repo root: `pnpm turbo lint typecheck test build`. Lint/format: `pnpm biome check`.

Infrastructure: Google Cloud Run (`staging` + `prod`) + Neon Postgres (`staging` branch), Cloudflare Pages (admin, web, Storybook), Docker, GitHub Actions CI/CD.

CI (`.github/workflows/ci.yml`, PRs to `master`): job `js` installs without `--ignore-scripts` (keep it so: the install fails on a dependency build script missing from `allowBuilds` in `pnpm-workspace.yaml`), then runs `pnpm turbo run lint typecheck test build --affected --filter='!@alacarte/api'` (plus `turbo run test --filter=@alacarte/domain` when `apps/api/tests/fixtures/validation.json` changed, and checks the `apps/api/tokens.lock` pin that lets a token change release the API; the Storybook packages' `test` runs every story in headless Chromium and fails on an axe violation in light or dark); job `api` (Rust: fmt, clippy, test, OpenAPI drift check, sqlx offline check; needs a toolchain and Postgres) runs only when `apps/api/`, `packages/api-client/`, `packages/tokens/` (the API embeds its icon and colour JSON), `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` changes; job `contract` (builds the API image, starts `packages/contract-tests/compose.yaml`, runs the suite; doubles as the Docker build check) runs only when `apps/api/`, `packages/api-client/`, `packages/contract-tests/`, `packages/tokens/`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` changes (job-level `if`, so skipped jobs still satisfy required checks — never use workflow-level `paths:` filters on workflows that provide required checks). `pr-snapshot.yml` (PRs to `master`, not a required check) builds only affected apps (`turbo run build --affected --dry=json` for workspace packages, path diff for `apps/api` and `packages/tokens`): API image `pr-N.M` to GHCR, mobile APK artifact (`apps/mobile` via `expo prebuild` + Gradle, debug-signed as expected: `staging` provides no keystore secrets), links to the admin, web and Storybook Pages previews (repository variables `CLOUDFLARE_PAGES_PROJECT`, `CLOUDFLARE_PAGES_PROJECT_WEB` and `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`); one sticky PR comment (marker `<!-- pr-snapshot -->`) lists every artifact — a new app adds a `changes` output, a build job and a row in the `comment` script. `storybook-preview.yml` deploys the Storybook to its own Pages project (PR previews, and the production branch on a push to `master`; repository variable `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`), and `pr-snapshot.yml` links it. `pr-title.yml` lints the PR title (release PR titles must pass it too: see `pull-request-title-pattern` in `release-please-config.json`). `release.yml` (push to `master`) runs release-please and the release builds. `renovate.json` configures dependency updates (weekly, grouped, patch automerge). Any new JS workspace package must expose `lint`/`typecheck`/`test`/`build` scripts as relevant so `js` picks it up. Required checks on `master`: `js`, `pr-title`, `changes`, `api`, `contract`. Details: `docs/operations/ci-cd-setup.md`.

Deploys: reusable `deploy-api.yml` (Cloud Run via Workload Identity Federation, image pulled from GHCR through an Artifact Registry remote repository, `/health` smoke test) and `deploy-admin.yml` (Cloudflare Pages; `app` input `admin` default, `web` or `storybook`, with separate build/deploy steps), each the only job that knows its platform. `release.yml` calls them `staging` then `prod` after `build-api` (api) or directly on the release output (admin, web) (a manual `tag` rebuild redeploys, which is the rollback); `admin-preview.yml`, `web-preview.yml` and `storybook-preview.yml` deploy PR previews (`pr-<number>`; admin and web use the staging API, no sign-in); `web-preview.yml` also deploys the selected ref to the `staging` alias on manual dispatch (prod comes from `release.yml` on a `web-v*` release). Config lives in the GitHub environments `staging` and `prod` (variables `GCP_*`, `CLOUD_RUN_SERVICE`, `ADMIN_VITE_*`, `WEB_VITE_*`), the repository variables `CLOUDFLARE_PAGES_PROJECT`, `CLOUDFLARE_PAGES_PROJECT_WEB` and `CLOUDFLARE_PAGES_PROJECT_STORYBOOK` (also read by `pr-snapshot.yml`'s comment job, which has no environment) and secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`; cloud resources are created by hand: `docs/operations/deployment-setup.md`. Keep `staging` free of protection rules (previews run in it).

## Global Rules

### Commit Convention (mandatory)

Format: `<type>(<scope>): <subject>` — rules in `commitlint.config.js`, checked by the lefthook `commit-msg` hook (installed on `pnpm install`). CI (`.github/workflows/pr-title.yml`) lints the PR title with the same rules. PRs are rebase merged (the only method allowed): each commit lands on `master` as is, so every commit message counts.

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`
- Scopes (required): `api`, `mobile`, `web`, `admin`, `ui`, `api-client`, `domain`, `i18n`, `contract-tests`, `ci`, `deps`, `docs`, `release`, `repo`
- `feat` → minor bump, `fix`/`perf`/`revert` → patch bump, `BREAKING CHANGE:` footer or `!` → major bump (other types never release; release-please reads each commit, not the PR title)
- Branch naming: `feat/`, `fix/`, `refactor/`, `docs/`, `chore/`

### Issues

Forms in `.github/ISSUE_TEMPLATE/`; labels are one type (`bug`, `enhancement`, `maintenance`, `epic`) plus `area:*`. Epics are titled `Epic: subject`; their sub-issues are native sub-issues titled `[slug.N] type(scope): subject` (digits only). Blockers use the Blocked by link, not text; prose only for a condition the link cannot say.

### Versioning

release-please, manifest mode (`release-please-config.json`, `.release-please-manifest.json`), run by `.github/workflows/release.yml` on push to `master`. One release PR per app (`apps/api` → `api-v*` (release type `rust`, `Cargo.lock` and the spec's `info.version` through `extra-files`; Go's last release is `api-v3.0.0`: source at that tag, image redeployable per `docs/operations/api-rollback.md`), `apps/admin` → `admin-v*`, `apps/web` → `web-v*`, `apps/mobile` → `mobile-v*`; the Flutter client's last release is `client-v2.2.1`, kept because `build-mobile` verifies the signing certificate against its APK); a commit releases the apps whose directory it touches, whatever its scope. Merging a release PR tags, creates the GitHub Release and builds that app in the same run (`build-*` jobs gated on `<path>--release_created` outputs). `always-update` is on: every push to `master` rebases the open release PRs, so they stop conflicting on `.release-please-manifest.json` (hand edits to a release PR are overwritten). `pr-snapshot.yml`, `admin-preview.yml` and `web-preview.yml` skip release PRs (`release-please--*` branches). `workflow_dispatch` with a `tag` rebuilds a tag. The release PR is opened with a GitHub App token (`RELEASE_APP_ID` variable, `RELEASE_APP_PRIVATE_KEY` secret) so CI runs on it. A new released app needs an entry in the config and manifest and a build job in `release.yml`. CHANGELOG.md per released app, written by release-please. PR snapshots: `pr-{number}.{increment}`. Details: `docs/operations/ci-cd-setup.md`.

### Documentation

- Feature/behavior docs live in `docs/features/`, app-specific docs in `docs/api|mobile|web|admin/`
- Update docs when adding features or changing behavior
- Cross-reference related docs

### Code Style

- Rust: `cargo fmt`, `cargo clippy -- -D warnings`
- TypeScript: strict mode, no `any`; Biome (`biome.json`) lints and formats JS/TS/JSON/CSS (single quotes, width 100). Run `pnpm biome check` (add `--write` to fix); `noExplicitAny` is a warning until existing `any` is removed; the CSS parser has `tailwindDirectives` on
- Git hooks: lefthook (`lefthook.yml`), installed by `pnpm install` — pre-commit runs `biome check --staged` and `cargo fmt --check` (only when `*.rs` files are staged), and writes and stages `apps/api/tokens.lock` when the token JSON the API embeds is staged; commit-msg runs commitlint
- Follow existing patterns, keep code DRY, comments only for complex logic

## DOX Framework

- DOX is highly performant AGENTS.md hierarchy installed here
- Agent must follow DOX instructions across any edits

## Core Contract

- AGENTS.md files are binding work contracts for their subtrees
- Work products, source materials, instructions, records, assets, and durable docs must stay understandable from the nearest applicable AGENTS.md plus every parent AGENTS.md above it

## Read Before Editing

1. Read the root AGENTS.md
2. Identify every file or folder you expect to touch
3. Walk from the repository root to each target path
4. Read every AGENTS.md found along each route
5. If a parent AGENTS.md lists a child AGENTS.md whose scope contains the path, read that child and continue from there
6. Use the nearest AGENTS.md as the local contract and parent docs for repo-wide rules
7. If docs conflict, the closer doc controls local work details, but no child doc may weaken DOX

Do not rely on memory. Re-read the applicable DOX chain in the current session before editing.

## Update After Editing

Every meaningful change requires a DOX pass before the task is done.

Update the closest owning AGENTS.md when a change affects:

- purpose, scope, ownership, or responsibilities
- durable structure, contracts, workflows, or operating rules
- required inputs, outputs, permissions, constraints, side effects, or artifacts
- user preferences about behavior, communication, process, organization, or quality
- AGENTS.md creation, deletion, move, rename, or index contents

Update parent docs when parent-level structure, ownership, workflow, or child index changes. Update child docs when parent changes alter local rules. Remove stale or contradictory text immediately. Small edits that do not change behavior or contracts may leave docs unchanged, but the DOX pass still must happen.

## Hierarchy

- Root AGENTS.md is the DOX rail: project-wide instructions, global preferences, durable workflow rules, and the top-level Child DOX Index
- Child AGENTS.md files own domain-specific instructions and their own Child DOX Index
- Each parent explains what its direct children cover and what stays owned by the parent
- The closer a doc is to the work, the more specific and practical it must be

## Child Doc Shape

- Create a child AGENTS.md when a folder becomes a durable boundary with its own purpose, rules, responsibilities, workflow, materials, or quality standards
- Work Guidance must reflect the current standards of the project or user instructions; if there are no specific standards or instructions yet, leave it empty
- Verification must reflect an existing check; if no verification framework exists yet, leave it empty and update it when one exists

Default section order:

- Purpose
- Ownership
- Local Contracts
- Work Guidance
- Verification
- Child DOX Index

## Style

- Keep docs concise, current, and operational
- Document stable contracts, not diary entries
- Put broad rules in parent docs and concrete details in child docs
- Prefer direct bullets with explicit names
- Do not duplicate rules across many files unless each scope needs a local version
- Delete stale notes instead of explaining history
- Trim obvious statements, repeated rules, misplaced detail, and warnings for risks that no longer exist

## Closeout

1. Re-check changed paths against the DOX chain
2. Update nearest owning docs and any affected parents or children
3. Refresh every affected Child DOX Index
4. Remove stale or contradictory text
5. Run existing verification when relevant
6. Report any docs intentionally left unchanged and why

## User Preferences

When the user requests a durable behavior change, record it here or in the relevant child AGENTS.md

## Child DOX Index

- `apps/api/AGENTS.md` — Rust REST API (axum + sqlx), in production since the cutover: env config, CORS, tracing, `/health`, baseline migration, auth + users, schemas + validation engine, Dockerfile, turbo cargo wrapper
- `apps/mobile/AGENTS.md` — Expo mobile app (skeleton): Expo Router, `@alacarte/api-client` + TanStack Query/MMKV, expo-secure-store JWT, Google sign-in, `packages/ui-native` + tokens through Uniwind, bottom tabs, Gradle APK with the former Flutter app ID + keystore
- `apps/web/AGENTS.md` — Vite + React 19 SPA for end users (skeleton): Tailwind + shadcn/ui via `packages/ui`, TanStack Router (file-based), `@alacarte/i18n`, `@alacarte/api-client` + TanStack Query, Google sign-in adapter → JWT in sessionStorage, Cloudflare Pages
- `apps/admin/AGENTS.md` — Vite + React 19 SPA admin: Tailwind + shadcn/ui via `packages/ui`, TanStack Router (file-based), `@react-oauth/google` → JWT in sessionStorage, `packages/api-client` (openapi-fetch + React Query) + `packages/domain`, dynamic schema system
- `packages/tsconfig/AGENTS.md` — shared TypeScript configs (`base.json`, `react.json`)
- `packages/ui/AGENTS.md` — shared shadcn/ui components, Tailwind v4 preset over the tokens (`@alacarte/ui`), consumed by web and admin
- `packages/ui-native/AGENTS.md` — `@alacarte/ui-native`: React Native Reusables on Uniwind over the tokens, same component names and props as `packages/ui`, 44 px touch targets, per-icon lucide imports, consumed by mobile
- `packages/tokens/AGENTS.md` — `@alacarte/tokens`: Sage & Terracotta `theme.css`, self-hosted fonts, type colour list, lucide icon allowlist, AA contrast test
- `packages/storybook/AGENTS.md` — `@alacarte/storybook`: Storybook (react-vite + axe) of `packages/ui` and the tokens, deployed to Cloudflare Pages with the native Storybook composed in under `native/`
- `packages/storybook-native/AGENTS.md` — `@alacarte/storybook-native`: Storybook (react-native-web-vite + Uniwind + axe) of `packages/ui-native`, copied into the `packages/storybook` site
- `packages/domain/AGENTS.md` — runtime validators (TS port of the Rust validation engine, pinned by the shared fixture `apps/api/tests/fixtures/validation.json`) and framework-neutral form/display helpers, for web, admin and mobile
- `packages/i18n/AGENTS.md` — shared EN/FR i18next messages (JSON converted from the former Flutter ARB files) and `createI18n`
- `packages/api-client/AGENTS.md` — committed `openapi.json` (exported by `apps/api`), generated types, openapi-fetch + openapi-react-query client
- `packages/contract-tests/AGENTS.md` — vitest HTTP suite run against the Rust API image
- `docs/AGENTS.md` — Centralized documentation hub: purpose-organized, cross-app features, architecture, operations
