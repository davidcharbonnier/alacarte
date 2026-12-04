# À la carte Monorepo Strategy

## 🎯 Overview

This document defines the versioning strategy, tooling, and release management approach for the À la carte monorepo.

**Last Updated:** November 2026
**Status:** Active - Using release-please with Conventional Commits
**Key Principle:** Each app is versioned and released independently from its own commit history

## 📦 Monorepo Structure

```
alacarte/
├── .github/
│   └── workflows/
│       ├── pr-snapshot.yml       # affected-only PR snapshot builds + sticky comment
│       └── release.yml           # release-please on master push + build/publish of the released app
├── apps/
│   └── admin/                    # Vite + React 19 SPA
│       ├── Dockerfile            # local dev only (repo-root context); CI ships a static dist/ artifact
│       └── ... (React code)
├── packages/
│   ├── tsconfig/                 # Shared TS configs (@alacarte/tsconfig)
│   └── ui/                       # shadcn/ui + Tailwind theme (@alacarte/ui)
├── legacy/                       # Pending replacement (see overhaul-plan.md); outside the pnpm workspace
│   ├── api-go/                   # Go REST API (Gin + GORM, Cloud Run + Neon Postgres)
│   │   ├── Dockerfile
│   │   ├── CHANGELOG.md          # maintained by release-please
│   │   └── ... (Go code)
│   └── client-flutter/           # Flutter app (Android APK + Web + desktop)
│       ├── CHANGELOG.md
│       └── ... (Flutter code)
├── package.json                  # Root: packageManager pin, turbo scripts
├── pnpm-workspace.yaml           # apps/*, packages/*
├── turbo.json                    # build / typecheck / test / dev tasks
├── .node-version                 # Node pin
├── rust-toolchain.toml           # Rust pin
├── release-please-config.json    # release-please packages, release types, tag components
├── .release-please-manifest.json # current released version per package
├── commitlint.config.js          # Commit message validation rules
├── biome.json                    # Biome lint/format config (JS/TS/JSON/CSS)
├── lefthook.yml                  # Git hooks: biome, cargo fmt, commitlint
├── docker-compose.yml            # Root orchestration
├── docs/                         # Centralized documentation (see docs/README.md)
└── README.md                     # Monorepo overview
```

Notes:

- The root `package.json` only drives the pnpm workspace and turbo; release-please runs only in `release.yml` (no local install). commitlint, Biome and lefthook are root `devDependencies`; `pnpm install` installs the git hooks (see [Troubleshooting](#issue-git-hook-not-working)). `pr-title.yml` runs commitlint on PR titles.
- The client has **no Dockerfile** — it ships as a signed Android APK artifact, plus web/desktop targets built locally.
- Admin has a Dockerfile for local use, but CI builds a static `dist/` artifact (no Docker release).

## 🛠️ Tooling Stack

### **release-please** - Release Management

**Purpose:** Version bumping, tagging, GitHub Releases and changelog generation from conventional commits, through one reviewable release PR per app.

**Why chosen:** native monorepo (manifest mode), Node and Rust support for the upcoming apps, release PRs are visible and CI runs on them (the workflow uses a GitHub App token, since `GITHUB_TOKEN` events start no workflows).

**Configuration:** `release-please-config.json` (one entry per released path, with its release type and tag `component`) and `.release-please-manifest.json` (current version per path):

| Path | Tag | Release type |
|---|---|---|
| `apps/api` | `api-v*` | `rust` (also bumps the root `Cargo.lock` and `packages/api-client/openapi.json` `info.version` through `extra-files`); was `legacy/api-go` (`simple`) up to `api-v3.0.0` |
| `legacy/client-flutter` | `client-v*` | `simple` |
| `apps/admin` | `admin-v*` | `node` (also bumps `package.json`) |
| `apps/web` | `web-v*` | `node` (also bumps `package.json`); first release `1.0.0` |

Add the new path to both files when an app is added and a build job to `release.yml`. The manifest is updated by each release PR; do not edit it by hand except to bootstrap an app.

### **Conventional Commits** - Commit Format Standard

**Purpose:** Structured commit messages that drive automated versioning.

**Format:**

```
<type>(<scope>): <subject>

type: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert
scope: api, mobile, web, admin, ui, api-client, domain, i18n, contract-tests, ci, deps, docs, release, repo (REQUIRED)
subject: Brief description in lower-case
```

**Version bumps** (per app, from the commits that touch its directory — the scope does not select the app):

- `feat:` → **minor** bump (2.3.2 → 2.4.0)
- `fix:`, `perf:`, `revert:` → **patch** bump
- `BREAKING CHANGE:` footer or `!` after the scope → **major** bump
- Other types (`docs`, `test`, `build`, `ci`, `chore`, `refactor`, `style`) do not release on their own

**Examples** (subject must be lower-case):

```bash
feat(api): add wine filtering endpoint
fix(mobile): resolve cache invalidation bug
docs(admin): update deployment guide
chore(deps): bump dependencies
```

### **commitlint** - Commit Message Validation

**Purpose:** Enforce conventional commit format via git hooks.

**Configuration:** (`commitlint.config.js`) — extends `@commitlint/config-conventional` with:

- `scope-enum`: only `api`, `mobile`, `web`, `admin`, `ui`, `api-client`, `domain`, `i18n`, `contract-tests`, `ci`, `deps`, `docs`, `release`, `repo`
- `scope-empty: never` — scope is required
- `subject-case: lower-case` — lower-case subjects

**Git Hook:** (`lefthook.yml`, `commit-msg` job)

```bash
pnpm commitlint --edit {1}
```

**Result:** With the hook enabled, an invalid message rejects the commit; rewrite and retry. `pnpm install` installs the hook (lefthook, `allowBuilds` in `pnpm-workspace.yaml`); CI lints only the PR title (`pr-title.yml`), not individual commit messages.

### **GitHub Actions** - Build Orchestration

**Purpose:** Affected-only CI on PRs; release-please plus per-app builds on master.

**Workflows (all of them — there is no cleanup workflow):**

- `ci.yml`, `pr-title.yml` - CI and PR title lint
- `pr-snapshot.yml` - Affected-only snapshot builds for PRs + sticky comment
- `release.yml` - release-please on master push; builds and publishes the app whose release PR was merged

## 📌 Versioning Strategy

### **Independent Releases Per App**

**Approach:**

- Commits in conventional format drive versioning; each app only sees the commits touching its directory
- On every push to `master`, `release.yml` runs release-please, which opens or updates one release PR per app with releasable commits (version bump + `CHANGELOG.md`)
- Merging a release PR makes the next run create the tag (`api-v3.0.1`, ...) and the GitHub Release, and build that app in the same run
- Squash merge makes the PR title the commit release-please reads, so the title must be a valid conventional commit (`pr-title.yml` enforces it, release PR titles too: `chore(release): release api 3.0.1`)

**Example timeline:**

```
Merge feat(api): add wine filtering endpoint
└── release PR "chore(release): release api 3.1.0" opens (admin unchanged)

Merge the release PR
└── api-v3.1.0 tag + GitHub Release, API image pushed to ghcr.io in the same run
```

Current versions are in `.release-please-manifest.json` (and `git tag`).

**Benefits:** per-app changelogs and versions; every release is a reviewed PR with CI; no tag pushed by hand; build and publish in one run.

**Trade-offs:** one extra PR to merge per release; versions follow file paths, so a change shared between apps (a future `packages/*`) must be reflected in each consuming app's entry (`extra-files` / `paths`) to release it.

### **Rebuilding a Release**

Run `release.yml` manually (`workflow_dispatch`) with an existing tag: the matching job checks out that tag, rebuilds and re-uploads assets. No release PR or Release is created. Only tags created after the monorepo move have the layout the jobs expect.

## 🎨 Commit Best Practices

- **Scope always matches the code changed**: `legacy/api-go` → `(api)`, etc. Scope is informational; releases follow the files a commit touches.
- **Multiple apps changed?** Make multiple scoped commits:

```bash
feat(api): add wine endpoints
feat(mobile): add wine browsing ui
feat(admin): add wine management interface
```

- **Breaking changes** use a footer:

```bash
feat(api): redesign authentication system

BREAKING CHANGE: oauth flow now requires additional redirect_uri parameter
```

**PR review checklist:**

- ✅ Valid type, required scope from the allowed list, lower-case subject
- ✅ Scope matches the code actually changed
- ✅ PR touching several apps: its single squash commit releases each touched app (split PRs to release independently)
- ✅ `feat` for features, `fix` for bug fixes, `BREAKING CHANGE:` footer where needed

Full walkthrough: [Contributing Guide](../guides/contributing.md).

## 🔄 Developer Workflow

**1. Branch + commit** (checked only if the commit-msg hook is enabled):

```bash
git checkout -b feat/add-wine-filtering
git commit -m "feat(api): add wine filtering endpoint"
git push origin feat/add-wine-filtering
```

**2. PR → snapshot build** (`pr-snapshot.yml`): builds only affected apps (`turbo --affected` for JS, path diff for legacy) as `pr-{number}.{increment}`; updates a single bot comment on the PR (details in [Snapshot Builds](#-snapshot-builds-for-qa)).

**3. Merge → release PR → release** (`release.yml`):

1. Merge to `master`: release-please opens or updates a release PR per app with releasable commits; CI runs on it
2. Merge the release PR: release-please tags and creates the GitHub Release; the matching build job runs in the same run (gated on `<path>--release_created`)
3. Builds: API Docker image (`{version}` + `latest`) → ghcr.io; client signed release APK and admin `dist/` zip attached to the GitHub Release

## 🎭 Snapshot Builds for QA

### **Snapshot Versions**

**Purpose:** Build and publish every PR commit's affected apps for manual QA.

**Version format** (`pr-snapshot.yml`):

```
pr-{pr_number}.{increment}
```

- `increment` = number of commits in the PR (`github.event.pull_request.commits`), bumped when the PR's commit count grows (an amend or force-push with the same count reuses the tag)
- **One snapshot version is shared by all apps in a PR** (it is not derived from app versions)
- Examples: `pr-123.1`, `pr-123.5`

**Artifacts produced:**

| App | Artifact | Where |
|---|---|---|
| API | Docker image `ghcr.io/{owner}/{repo}-api:pr-{n}.{i}` + convenience tag `:pr-{n}-latest` | ghcr.io |
| Client | Debug APK artifact `alacarte-client-pr-{n}.{i}` (30-day retention) | Workflow artifacts |
| Admin | Cloudflare Pages preview `pr-{n}.{project}.pages.dev`, deployed by `admin-preview.yml` | Cloudflare Pages |
| Web | Cloudflare Pages preview `pr-{n}.{web-project}.pages.dev`, deployed by `web-preview.yml` | Cloudflare Pages |

**PR comment:** A single `github-actions[bot]` comment on the PR lists the snapshot version, commit, run link and one entry per affected artifact, plus one `docker pull` line for the API image. It is updated in place on each push; unaffected apps are not listed.

**No automated cleanup:** Snapshot Docker tags on ghcr.io are not pruned by any workflow. Remove stale `pr-*` tags manually via the ghcr.io package page if they accumulate.

### **Snapshots vs Tagged Releases**

| | PR snapshot | Tagged release |
|---|---|---|
| Trigger | PR opened/synchronized | Merge of a release-please release PR on master |
| Version | `pr-{n}.{increment}` | Semver from conventional commits |
| Client build | Debug APK artifact | Signed release APK on GitHub Release |
| Admin build | Pages preview URL | `dist/` zip on GitHub Release |
| API build | Docker image on ghcr.io | Docker image `{version}` + `latest` on ghcr.io |
| Changelog | None | App CHANGELOG.md + GitHub Release notes (from the release PR) |

## 📝 Changelog Strategy

### **Auto-Generated Markdown Changelogs Per App**

Each released app maintains a standard **Markdown** `CHANGELOG.md` at its root (`apps/api/CHANGELOG.md`, `legacy/client-flutter/CHANGELOG.md`, `apps/admin/CHANGELOG.md`), updated by release-please in each release PR. The GitHub Release body is the same entry.

**Format:** `### Features`, `### Bug Fixes` sections, each entry linking to the commit, plus compare links between tags:

```markdown
## [2.3.0](https://github.com/davidcharbonnier/alacarte/compare/api-v2.2.2...api-v2.3.0) (2026-06-29)

### Bug Fixes

* **api:** disable FK checks during cleanup index migration ([e06799e](https://github.com/davidcharbonnier/alacarte/commit/e06799e...))

### Features

* **api:** migrate from MySQL to Postgres ([...](...))
```

- Older entries (up to `api-v2.3.2`, `client-v1.4.1`) come from the previous release tooling; there is none for admin before its first release PR.

## 🏗️ CI/CD Pipeline

Two stages: **PR snapshots** for QA (affected-only `pr-{n}.{increment}` builds, no version bump) and **releases** on master push (release-please release PR → merge → tag + GitHub Release → build, in one `release.yml` run).

`.github/workflows/`: `pr-snapshot.yml` (stage 1), `release.yml` (stage 2: release-please, then `build-api` / `build-client` / `build-admin` / `build-web` gated on the release outputs). `release.yml` can also be triggered manually (`workflow_dispatch`) with an existing tag to rebuild it.

## 📚 Resources

- [release-please](https://github.com/googleapis/release-please) — release automation
- [Conventional Commits](https://www.conventionalcommits.org/) — commit format standard
- [commitlint](https://commitlint.js.org/) — commit message linting
- [Contributing Guide](../guides/contributing.md) — commit conventions and PR workflow in practice
- [CI/CD Setup](../operations/ci-cd-setup.md) — operational details: secrets, environments, snapshot deployment
- [GitHub Secrets](../operations/github-secrets.md) — required repository secrets

## 📋 Common Issues & Solutions

### Issue: Commit rejected by git hook (when enabled)

```bash
git commit -m "feat: add feature"         # ❌ No scope
git commit -m "feat(api): add feature"    # ✅ With scope
git commit -m "feat(api): Add feature"    # ❌ Subject must be lower-case
git commit -m "feat(api): add feature"    # ✅ Lower-case subject
```

### Issue: No release PR after merging to master

**Solution:**

- Check that at least one commit since the app's last tag is releasable (see Version bumps): `feat`/`fix`/`perf`/breaking, touching the app's directory
- Check the `release-please` job of the `release.yml` run in the GitHub Actions tab for errors (a missing App token fails the first step: see [ci-cd-setup.md](/docs/operations/ci-cd-setup.md#release-github-app))
- `docs`/`chore`/`test`/`build`/`ci`/`refactor`/`style` commits never release on their own

### Issue: Wrong app versioned

**Solution:** release-please bumps an app when a releasable commit touches its directory, whatever the scope. Keep PRs focused on one app, or accept that a multi-app PR releases each touched app. Track deployments by tag.

### Issue: Git hook not working

**Problem:** Commits not being validated. Usually `core.hooksPath` is set (lefthook cannot install) or `pnpm install` was skipped.

**Solution:**

```bash
git config --unset core.hooksPath  # lefthook refuses to install if set
pnpm install                       # reinstalls hooks (or: pnpm lefthook install)
ls "$(git rev-parse --git-path hooks)/commit-msg"  # Hook must exist
```

---

**Last reviewed:** November 2026
**Next review:** When release tooling or workflow files change
