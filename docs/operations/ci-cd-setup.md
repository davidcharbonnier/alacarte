# CI/CD Setup Guide

This document explains the CI/CD workflows and required configuration.

## 📋 Required GitHub Secrets & Variables

### Repository Secrets

Navigate to: `Settings` → `Secrets and variables` → `Actions` → `Secrets`

1. **`GITHUB_TOKEN`**
   - ✅ Automatically provided by GitHub Actions (no setup needed)
   - Requires `contents: write` permissions for releases

2. **`RELEASE_APP_PRIVATE_KEY`** and variable **`RELEASE_APP_ID`**
   - Private key and ID of the release GitHub App (see [Release GitHub App](#release-github-app))
   - Used by: `release.yml` (release-please)

### Environment Variables

Navigate to: `Settings` → `Environments`

#### Create `dev` Environment

Variables:
- **`CLIENT_API_BASE_URL`**: Client development API URL
  - Example: `https://alacarte-api-dev-123456.run.app`
- **`CLIENT_GOOGLE_CLIENT_ID`**: Client Google OAuth Client ID
- **`ADMIN_VITE_API_URL`**: Admin development API URL (baked into the bundle as `VITE_API_URL`)
  - Example: `https://alacarte-api-dev-123456.run.app`
- **`ADMIN_VITE_GOOGLE_CLIENT_ID`**: Admin Google OAuth Web Client ID (baked in as `VITE_GOOGLE_CLIENT_ID`)

#### Create `prod` Environment

Variables:
- **`CLIENT_API_BASE_URL`**: Client production API URL
- **`CLIENT_GOOGLE_CLIENT_ID`**: Client Google OAuth Client ID
- **`ADMIN_VITE_API_URL`**: Admin production API URL
- **`ADMIN_VITE_GOOGLE_CLIENT_ID`**: Admin Google OAuth Web Client ID

## 🔄 Workflows Overview

### 0. CI (`ci.yml`) and PR Title (`pr-title.yml`)

**Trigger:** Pull requests to `master` (`pr-title.yml` also on title edits)

**Jobs (`ci.yml`):**
- `js`: `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm turbo run lint typecheck test build --affected`. Turbo diffs against `origin/<base branch>` (`TURBO_SCM_BASE`), so only affected workspace packages run; changes to `biome.json`, `.node-version` or any turbo task config affect all (`globalDependencies` in `turbo.json`). `.turbo/cache` is cached with `actions/cache` (reruns of the same PR only, since `ci.yml` does not run on `master`). `VITE_*` are unset, which is fine for a build check.
- `legacy-api-go`: `go test ./...`. Runs only if `legacy/api-go/**` or `ci.yml` changed.
- `legacy-client-flutter`: `flutter gen-l10n && flutter test` (Flutter 3.35.4). Runs only if `legacy/client-flutter/**` or `ci.yml` changed.
- `changes`: computes the legacy flags from `git diff`. (Legacy dirs are outside the pnpm workspace, so turbo cannot track them.)

**`pr-title.yml`:** runs commitlint (`commitlint.config.js`) on the PR title. Squash merge makes the title the commit on `master`.

**Required checks on `master`** (Settings → Branches → rule for `master`): `js`, `pr-title`, `changes`, `legacy-api-go`, `legacy-client-flutter`. `changes` must be required too: if it fails, the legacy jobs are skipped and would otherwise pass. Jobs skipped by a job-level `if` report as skipped and satisfy a required check, so a PR touching only one app is never blocked by the others. Do not add workflow-level `paths:` filters: filtered workflows never report and leave required checks pending. Drop the legacy checks from the rule when the legacy dirs are deleted.

**Renovate (`renovate.json`):** weekly (Monday before 6am UTC), 3-day minimum release age, `chore(deps)` titles (`fix(deps)` for production npm/cargo dependencies, per `config:recommended`; security PRs get a lowercase `[security]` suffix so they pass the title lint). One PR per ecosystem (npm, cargo, github actions, docker) for minor updates, plus a separate PR for major updates; all patch updates share one PR that automerges when required checks pass. `legacy/**` is ignored. Automerge relies on the required checks above; without them Renovate merges as soon as it sees no failing status.

`pr-snapshot.yml` still runs its own tests and builds on every non-docs PR change until it is rewritten (overhaul plan PR 1.4).

### 1. PR Snapshot (`pr-snapshot.yml`)

**Trigger:** Every commit on a pull request to `master`

**Environment:** Uses the `dev` environment for Client and Admin builds

**What it does:**
- Detects code changes excluding `.md` files (documentation-only changes skip build)
- Generates snapshot version: `pr-{number}.{increment}` (e.g., `pr-123.5`)
- Runs tests in parallel for all apps:
  - **API:** `go test ./...`
  - **Client:** `flutter gen-l10n && flutter test`
  - **Admin:** `pnpm turbo typecheck test --filter=@alacarte/admin` (the admin `test` script is a stub)
- Builds all apps in parallel (when any app has code changes):
  - **API:** Docker image with linux/amd64 (GHCR)
  - **Admin:** static `dist/` bundle (Vite build, uploaded as an artifact — no Docker image)
  - **Client:** Flutter APK (debug build with dev configuration)
- Pushes the API Docker image to GHCR:
  - Unique: `ghcr.io/{owner}/{repo}-api:pr-{number}.{increment}`
  - Convenience: `ghcr.io/{owner}/{repo}-api:pr-{number}-latest`
- Uploads Client APK (`alacarte-client-*`) and Admin `dist/` (`admin-dist-pr-{number}.{increment}`) as GitHub Actions artifacts
- Comments on PR with links and an API `docker pull` line

**Key Features:**
- Change detection: Excludes .md files, builds all apps when any app changes
- Tests run before builds (fails fast on test failures)
- Flutter 3.35.4 with Java 17 for Android builds
- Docker BuildKit caching for faster builds
- Parallel execution for speed

**Outputs:**
- API Docker image: `ghcr.io/{owner}/{repo}-api:pr-{number}.{increment}`
- Convenience tag: `ghcr.io/{owner}/{repo}-api:pr-{number}-latest`
- Client APK and Admin `dist/` artifacts (30-day retention)

### 2. Release (`release.yml`)

**Trigger:** Push to `master`, or `workflow_dispatch` with a `tag` input (rebuild).

**Versioning:** [release-please](https://github.com/googleapis/release-please) in manifest mode (`release-please-config.json`, `.release-please-manifest.json`). Versions come from squash-merge commits (the PR title) touching each app's directory — the scope does not matter, the files do:

| Path | Tag | Release type |
|---|---|---|
| `legacy/api-go` | `api-v*` | `simple` (`CHANGELOG.md`, `version.txt`) |
| `legacy/client-flutter` | `client-v*` | `simple` (`CHANGELOG.md`, `version.txt`) |
| `apps/admin` | `admin-v*` | `node` (`CHANGELOG.md`, `package.json`) |

`feat` → minor, `fix`/`perf`/`revert` → patch, `BREAKING CHANGE:` footer or `!` → major. Other types (`docs`, `chore`, `ci`, ...) do not release. Add a path to the config and manifest when a new app is added (`apps/api`, `apps/mobile`, `apps/web`, with its job in `release.yml`).

**Flow:**
1. A merge to `master` makes release-please open or update one release PR per app with releasable commits (`chore(release): release api 3.0.1`: bumps the version and changelog).
2. The PR is created with a GitHub App token, so `ci.yml`, `pr-title.yml` and `pr-snapshot.yml` run on it (events from `GITHUB_TOKEN` start no workflows).
3. Merging the release PR makes the next `release.yml` run create the tag and the GitHub Release (notes from the changelog) and set `<path>--release_created`. The matching build job runs in that same run (gated on the output, mapped to the `release-please` job outputs `api`, `client`, `admin`). A push without a merged release PR builds nothing.
4. Build jobs check out the tag, not `master` HEAD.

**Build jobs** (environment `prod`):
1. **`build-api`:** Docker image `ghcr.io/{owner}/{repo}-api:{version}` + `:latest`
2. **`build-client`:** Flutter 3.35.4 + Java 17, signed release APK with production configuration, attached to the GitHub Release as `alacarte-client-{version}.apk`
3. **`build-admin`:** Vite build with the `prod` environment's `ADMIN_VITE_*` variables, `dist/` zipped and attached to the GitHub Release as `admin-dist-{version}.zip`

**Rebuild:** run `release.yml` manually with a `tag` (e.g. `api-v3.0.1`): the matching job rebuilds that tag, re-pushes assets (`--clobber`) and does not create a Release (it must already exist). Rebuilding an API tag also re-points `:latest` to it. Only tags created after the monorepo move build: older tags have a different layout.

**Release PR notes:** squash-merge with the release PR's own title. First run: check that each release PR lists only commits since the last tag (the manifest holds the current versions: `api` 3.0.0, `client` 2.2.1, `admin` 2.1.0).

#### Release GitHub App

Needed once; `release.yml` fails at `Create App token` until it exists. Create under Settings → Developer settings → GitHub Apps:
- Repository permissions: Contents (read & write), Pull requests (read & write), Issues (read & write: labels)
- Install on this repository only
- Repository variable `RELEASE_APP_ID` = App ID; repository secret `RELEASE_APP_PRIVATE_KEY` = generated private key (`.pem` content)
- Required status checks apply to the release PR: the App token starts the checks, a maintainer merges
- Rulesets/branch protection that block direct pushes still allow release-please: it only pushes the release branch and tags, never `master`

**Outputs:**
- API Docker image: `ghcr.io/{owner}/{repo}-api:{version}` + `:latest`
- GitHub Release per app (tag, changelog notes), with the client APK or the admin `dist/` zip attached
- `CHANGELOG.md` per released app, committed by the release PR

## 🚀 Developer Workflow

### Working on a Feature

```bash
# 1. Create feature branch
git checkout -b feat/add-wine-support

# 2. Make changes across apps
# ... edit code ...

# 3. Commit and push
git commit -m "feat(api): add wine support"
git push origin feat/add-wine-support

# 4. Open PR with conventional commit messages
# → Snapshot builds automatically trigger
# → Tests run in parallel
# → Wait for comment with image tags

# Example commits:
git commit -m "feat(api): add wine item type support"
git commit -m "fix(api): resolve image upload issue"
git commit -m "docs(docs): update wine documentation"
```

### Release Process

```bash
# 1. Merge feature PRs to master (squash, PR title = conventional commit)
# → release.yml runs release-please: opens/updates one release PR per app with releasable commits

# 2. Review the release PR (version, CHANGELOG.md), wait for checks, squash-merge it
# → release.yml tags, creates the GitHub Release, then builds that app in the same run

# 3. Monitor release completion
# - Check the release.yml run in GitHub Actions
# - Verify the API image is published to GHCR
# - Confirm the APK / admin zip is attached to the GitHub Release
```

**Breaking Change Handling:**
- Add a `BREAKING CHANGE:` footer to the commit body (or `!` after the scope) to bump the major version

## 🧪 Manual QA Deployment

After snapshot build completes:

```bash
# Deploy API snapshot (image must be reachable by Cloud Run, e.g. via an Artifact Registry remote repo for ghcr.io)
gcloud run deploy alacarte-api-qa \
  --image=ghcr.io/owner/repo-api:pr-123.5 \
  --region=northamerica-northeast1

# Admin snapshot: download the admin-dist-pr-123.5 artifact and upload it to your static host
gh run download <run-id> -n admin-dist-pr-123.5

# Download Client APK
# Go to PR → Checks → build-client → Artifacts
# Or use GitHub CLI:
gh run download <run-id> -n alacarte-client-pr-123.5
```

## 📊 Monitoring

### Workflow Status
- **GitHub Actions Tab:** View all workflow runs
- **PR Checks:** See build status directly on PRs
- **Email Notifications:** Configure in GitHub settings

### GitHub Container Registry
- View published images: https://github.com/orgs/{org}/packages
- Check tag timestamps and sizes

### Release Verification
- **GitHub Releases:** All production releases listed
- **Git Tags:** Matches GitHub releases
- **Changelog:** Each app has `CHANGELOG.md`

## 🐛 Troubleshooting

### Snapshot Build Failures

**Issue:** API Docker build fails
- Check `legacy/api-go/Dockerfile` exists
- Verify GHCR credentials are set (GITHUB_TOKEN)
- Review build logs for specific errors
- Check if base images are accessible

**Issue:** Flutter APK build fails
- Verify Flutter version 3.35.4 is available
- Check if `pubspec.yaml` dependencies resolve
- Ensure localization files are valid
- Review Java 17 setup logs

**Issue:** Admin build fails
- Verify `ADMIN_VITE_API_URL` and `ADMIN_VITE_GOOGLE_CLIENT_ID` are set in the dev environment
- Check Vite build errors in logs

### Test Failures

**Issue:** API tests fail
- Run `go test ./...` locally in `legacy/api-go`
- Check for test flakiness

**Issue:** Client tests fail
- Run `flutter gen-l10n && flutter test` locally in `legacy/client-flutter`
- Check for test flakiness

**Issue:** Admin tests fail
- Run `pnpm turbo typecheck test --filter=@alacarte/admin` locally
- Check for test flakiness

### Release Issues

**Issue:** No release PR appears
- Only commits touching an app's directory with `feat`/`fix`/`perf`/breaking type release it
- Check the `release-please` job logs in the `release.yml` run
- `Create App token` failing means `RELEASE_APP_ID` / `RELEASE_APP_PRIVATE_KEY` are missing or the App is not installed on the repository

**Issue:** Production build fails
- Check environment variables in prod environment
- Verify the API Dockerfile builds locally
- Review build logs for specific errors

## 🔧 Configuration Reference

### release-please Configuration

`release-please-config.json` (packages, release types, components, release PR title pattern: must pass commitlint) and `.release-please-manifest.json` (current version per path; release-please updates it in each release PR). The GitHub Release is created by release-please; `release.yml` only builds and attaches assets.

### Action Versions
- `actions/checkout@v4`
- `actions/setup-node@v4` (admin jobs: `.node-version`)
- `pnpm/action-setup@v6` (version from `packageManager`)
- `actions/setup-go@v5` (Go 1.21 in `pr-snapshot.yml`; `ci.yml` reads `legacy/api-go/go.mod`)
- `actions/cache@v4` (`.turbo/cache` in `ci.yml`)
- `actions/setup-java@v3` (Java 17, Zulu)
- `actions/upload-artifact@v4`
- `actions/create-github-app-token@v2`
- `googleapis/release-please-action@v4`
- `docker/setup-buildx-action@v3`
- `docker/login-action@v3`
- `docker/build-push-action@v5`
- `subosito/flutter-action@v2` (Flutter 3.35.4)
- `actions/github-script@v7`

### Build Specifications
- **Flutter:** 3.35.4 (stable channel)
- **Java:** 17 (Zulu distribution)
- **Node:** 20.x
- **Go:** 1.21
- **Docker Platform:** linux/amd64
- **Gradle Cache:** Enabled for Flutter builds

### Environment Variables
- **Dev:** `CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID`, `ADMIN_VITE_API_URL`, `ADMIN_VITE_GOOGLE_CLIENT_ID`
- **Prod:** Same as dev (production values)

## 📝 Best Practices

### Commit Message Guidelines
- Use conventional commits (checked by the lefthook commitlint hook; CI lints the PR title)
- Commit types trigger version bumps for the apps whose directory they touch:
  - `feat:` → minor version bump (new features)
  - `fix:`/`perf:`/`revert:` → patch version bump (bug fixes)
  - `BREAKING CHANGE:` footer → major version bump
- Other types (`docs`, `chore`, `refactor`, `test`, `build`, `ci`, `style`) never release
- Write clear, descriptive commit messages
- Example: `feat(api): add wine item type support`

### PR Practices
- Keep PRs focused and small
- Test snapshot builds before requesting review
- Deploy to QA manually if needed
- Ensure all checks pass before merge
- Documentation-only changes (`.md` files) will skip builds

### Release Management
- release-please runs on every master push and keeps one release PR per app up to date
- Review the generated CHANGELOG.md in the release PR before merging it
- Monitor the `release.yml` run after merging a release PR

## 🎯 Quick Reference

**Required Secrets:** 4 for signed Android releases (`CLIENT_KEYSTORE_BASE64`, `CLIENT_KEYSTORE_PASSWORD`, `CLIENT_KEY_ALIAS`, `CLIENT_KEY_PASSWORD`) and `RELEASE_APP_PRIVATE_KEY` (see [github-secrets.md](github-secrets.md)). `GITHUB_TOKEN` is automatic.  
**Repository Variable:** `RELEASE_APP_ID`  
**Required Variables:** 8 (CLIENT_API_BASE_URL, CLIENT_GOOGLE_CLIENT_ID, ADMIN_VITE_API_URL, ADMIN_VITE_GOOGLE_CLIENT_ID in dev + prod)  
**Workflows:** 4 (ci, pr-title, pr-snapshot, release)  
**Environments:** 2 (dev, prod)

**Workflow Triggers:**
- PR → CI (affected-only lint/typecheck/test/build) + PR title lint
- PR commit → Snapshot build (excludes .md files)
- Master push → release-please (release PRs; builds when a release PR was merged)

**Artifact Retention:**
- Snapshot artifacts (client APK, admin `dist/`): 30 days
- Snapshot GHCR tags: never pruned automatically
- Release client APK and admin `dist/` zip: attached to the GitHub Release (no expiry)

## 📚 Additional Resources

- [release-please Documentation](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Docker BuildKit](https://docs.docker.com/build/buildkit/)
- [GitHub Actions Environments](https://docs.github.com/en/actions/deployment/targeting-different-environments)
- [Semantic Versioning](https://semver.org/)

---

**Last Updated:** February 2026
**Workflow Versions:** v2.0.0
