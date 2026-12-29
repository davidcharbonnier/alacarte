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

3. **`CLOUDFLARE_API_TOKEN`** and **`CLOUDFLARE_ACCOUNT_ID`**
   - Cloudflare Pages deploy credentials (token permission: Account → Cloudflare Pages → Edit)
   - Used by: `deploy-admin.yml`. Setup: [deployment-setup.md](deployment-setup.md#4-cloudflare-pages-admin-and-web)

### Environment Variables

Navigate to: `Settings` → `Environments`

#### Create `staging` Environment

Used by `deploy-api.yml`, `deploy-admin.yml` and the admin, web and PR snapshot APK builds. No protection rules or branch restrictions (PR previews run in it). Variables: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_ARTIFACT_REPOSITORY`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT`, `CLOUD_RUN_SERVICE`, `ADMIN_VITE_API_URL` (staging API), `ADMIN_VITE_GOOGLE_CLIENT_ID`, `WEB_VITE_API_URL`, `WEB_VITE_GOOGLE_CLIENT_ID`, and `CLIENT_API_BASE_URL` (staging API) / `CLIENT_GOOGLE_CLIENT_ID` for the mobile PR snapshot APKs. Full table and cloud-side setup: [deployment-setup.md](deployment-setup.md).

#### Create `prod` Environment

Same `GCP_*` and `CLOUD_RUN_SERVICE` variables as `staging` (prod values: [deployment-setup.md](deployment-setup.md#5-github-secrets-variables-environments)). Optional required reviewers gate the prod deploy jobs. Other variables:
- **`CLIENT_API_BASE_URL`**: Client production API URL
- **`CLIENT_GOOGLE_CLIENT_ID`**: Client Google OAuth Client ID
- **`ADMIN_VITE_API_URL`**: Admin production API URL
- **`ADMIN_VITE_GOOGLE_CLIENT_ID`**: Admin Google OAuth Web Client ID

## 🔄 Workflows Overview

### 0. CI (`ci.yml`) and PR Title (`pr-title.yml`)

**Trigger:** Pull requests to `master` (`pr-title.yml` also on title edits)

**Jobs (`ci.yml`):**
- `js`: `pnpm install --frozen-lockfile` (see dependency build scripts below), installs Playwright's headless Chromium (the `test` task of `@alacarte/storybook` and `@alacarte/storybook-native` runs every story in light and dark and fails on an axe violation), then `pnpm turbo run lint typecheck test build --affected --filter='!@alacarte/api'`. Turbo diffs against `origin/<base branch>` (`TURBO_SCM_BASE`), so only affected workspace packages run; changes to `biome.json`, `.node-version` or any turbo task config affect all (`globalDependencies` in `turbo.json`). A fixture change in `apps/api/tests/fixtures/validation.json` is not seen by `--affected` (the file belongs to `@alacarte/api`), so a later step runs `turbo run test --filter=@alacarte/domain` when it changed. The last step checks `apps/api/tokens.lock` (see [Release](#2-release-releaseyml)). `.turbo/cache` is cached with `actions/cache` (reruns of the same PR only, since `ci.yml` does not run on `master`). `VITE_*` are unset, which is fine for a build check.
- `api`: Rust API (`apps/api`). Runs only if `apps/api/**`, `packages/api-client/**`, `packages/tokens/**`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` changed. `cargo fmt --check`, `pnpm turbo run lint test --filter=@alacarte/api` (clippy, tests), regenerates the OpenAPI spec and TS types (`pnpm turbo run generate --filter=@alacarte/api-client`) and fails if `packages/api-client` differs from the commit, applies the migrations to a Postgres service, `cargo sqlx prepare --workspace --check`. `actions-rust-lang/setup-rust-toolchain` reads `rust-toolchain.toml` and caches cargo (rust-cache). The `js` job excludes this package (`--filter='!@alacarte/api'`).
- `contract`: runs only if `apps/api/**`, `packages/api-client/**`, `packages/contract-tests/**`, `packages/tokens/**`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` or `ci.yml` changed. Builds the Rust API image (the only required Docker build check: its paths include the `api` ones), starts `packages/contract-tests/compose.yaml` (Postgres, RustFS, the image), runs `pnpm --filter @alacarte/contract-tests contract`, dumps the compose logs on failure and tears the stack down. Every test must pass (see [its AGENTS.md](/packages/contract-tests/AGENTS.md)). The Go target and its gap list were removed in plan PR 4.2.
- `changes`: computes the `api` and `contract` flags from `git diff`. (`api` needs its own toolchain job: turbo does not run it.)

**Dependency build scripts:** `js` is the only CI job that installs without `--ignore-scripts`, which would hide an unlisted build script. As a local install does, it fails with `ERR_PNPM_IGNORED_BUILDS` on a dependency build script that `allowBuilds` in `pnpm-workspace.yaml` does not list, without running it; only scripts set to `true` run. To fix it, run `pnpm approve-builds`, or set the entry to `true` or `false` by hand. The runner is Linux x64: dependencies that pnpm skips there (other `os` or `cpu`) are not checked.

**`pr-title.yml`:** runs commitlint (`commitlint.config.js`) on the PR title. PRs are rebase merged, so the commits, not the title, land on `master`.

**Required checks on `master`** (Settings → Rules → Rulesets → `master`): `js`, `pr-title`, `changes`, `api`, `contract`. `changes` must be required too: if it fails, the `api` and `contract` jobs are skipped and would otherwise pass. Jobs skipped by a job-level `if` report as skipped and satisfy a required check, so a PR touching only one app is never blocked by the others. Do not add workflow-level `paths:` filters: filtered workflows never report and leave required checks pending.

**Renovate (`renovate.json`):** weekly (Monday before 6am UTC), 3-day minimum release age, `chore(deps)` titles (`fix(deps)` for production npm/cargo dependencies, per `config:recommended`; security PRs get a lowercase `[security]` suffix so they pass the title lint). One PR per ecosystem (npm, cargo, github actions, docker) for minor updates, plus a separate PR for major updates; all patch updates share one PR that automerges when required checks pass. Automerge relies on the required checks above; without them Renovate merges as soon as it sees no failing status.

### 1. PR Snapshot (`pr-snapshot.yml`)

**Trigger:** Pull request to `master` opened, updated or reopened. Fork PRs are skipped (read-only token, no variables). Not a required check, so unaffected apps and docs-only PRs simply build nothing.

**Jobs:**
- `changes`: decides what the PR affects, against `origin/<base>` (`TURBO_SCM_BASE`, like `ci.yml`). JS apps: `turbo run build --affected --dry=json` lists tasks of affected packages **and their dependents**, so a change in a shared package affects `@alacarte/admin` and `@alacarte/mobile`. API (`apps/api/`, `packages/tokens/`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`) by `git diff`; editing `pr-snapshot.yml` itself affects the API and the mobile app. Also outputs the version `pr-{number}.{increment}`, where `increment` is the number of commits in the PR (`github.event.pull_request.commits`).
- `build-api` (`apps/api`, Cargo files or `rust-toolchain.toml` affected): Docker image from `apps/api/Dockerfile` to GHCR as `ghcr.io/{owner}/{repo}-api:pr-{number}.{increment}` and `:pr-{number}-latest`. Docker layer cache in GHA.
- `build-mobile` (Expo mobile affected, environment `staging`: the APK talks to the staging API): `expo prebuild --platform android` + `./gradlew assembleRelease` (Java 17, arm64-v8a only: it will not install on 32-bit phones or x86_64 emulators), with `CLIENT_API_BASE_URL` / `CLIENT_GOOGLE_CLIENT_ID` baked in as `EXPO_PUBLIC_API_BASE_URL` / `EXPO_PUBLIC_GOOGLE_CLIENT_ID`. The APK uses the Flutter app's `applicationId` but is signed with the debug keystore, as expected (the `staging` environment provides no `CLIENT_KEYSTORE_*` / `CLIENT_KEY_*` secrets), so it does not install over a release build; the comment says which keystore signed it. The workflow would use the release keystore if the secrets were provided, and only for PRs opened by the repository owner (the Gradle build runs `node_modules` code, so bot PRs such as Renovate must not see the key). Uploaded as a raw (unzipped) artifact `alacarte-mobile-pr-{number}.{increment}.apk` (30 days). The Gradle home/build cache (`setup-gradle`) is cached per PR (owner PRs only, so bot PRs always build cold): GitHub only lets a PR read its own caches and the base branch's, and nothing runs on `master`, so the first build of a PR is cold and later pushes are faster. Details: [docs/mobile](/docs/mobile/README.md).
- Admin has no build job: its preview is built and deployed by `admin-preview.yml` (Cloudflare Pages, see `deployment-setup.md`, added by #97). `comment` only links `https://pr-{number}.{CLOUDFLARE_PAGES_PROJECT}.pages.dev` when the admin is affected. Tests, lint and typecheck are `ci.yml`'s job.
- Web (`apps/web`) has no build job, like the admin: `changes` outputs `web` when `@alacarte/web` is affected and `comment` links `https://pr-{number}.{CLOUDFLARE_PAGES_PROJECT_WEB}.pages.dev`, or "unavailable" while the repository variable `CLOUDFLARE_PAGES_PROJECT_WEB` is not set. `web-preview.yml` deploys that preview (same alias scheme as the admin: `pr-{number}`).
- Storybook (`packages/storybook`) has no build job either: `changes` outputs `storybook` when `@alacarte/storybook` is affected (any change in `packages/ui`, `packages/ui-native` or `packages/tokens`) and `comment` links `https://pr-{number}.{CLOUDFLARE_PAGES_PROJECT_STORYBOOK}.pages.dev`, or "unavailable" while that repository variable is not set. `storybook-preview.yml` deploys it.
- `comment`: always runs after `changes` (even when a build failed). It creates or updates **one** comment per PR, identified by the hidden marker `<!-- pr-snapshot -->`, with version, commit, run link and one entry per affected artifact (failed builds show a link to the logs). Nothing affected and no earlier comment: no comment. Nothing affected now but an earlier comment exists: it is rewritten to "No app affected by this PR".

**Admin preview URL (depends on PR #97 / issue #64):** the Pages project, `CLOUDFLARE_*` secrets and `admin-preview.yml` come from #97. Until it merges and `CLOUDFLARE_PAGES_PROJECT` is set as a **repository** variable, the comment shows "Admin preview: unavailable, repository variable `CLOUDFLARE_PAGES_PROJECT` is not set". It is a repository variable, not a per-environment one: the `comment` job runs without an environment, and the deploy jobs read it too. The alias is `pr-{number}` (the branch name `admin-preview.yml` passes to Pages), so the link is stable; it answers once `Admin Preview` has finished deploying (it runs in parallel and may take a minute longer).

**Manual setup:** none beyond the above. `GITHUB_TOKEN` pushes to GHCR (`packages: write` on `build-api`) and comments (`pull-requests: write` on `comment`). After the first API snapshot, set the package visibility/access under github.com → Packages → `alacarte-api` if other people or Cloud Run need to pull it.

**Outputs:**
- API Docker image `ghcr.io/{owner}/{repo}-api:pr-{number}.{increment}` + `:pr-{number}-latest` (never pruned automatically)
- Client and mobile APK artifacts (30 days)
- Admin Pages preview link
- The sticky PR comment with all of the above

**Adding an app later** (Rust API in `apps/api`, web in `apps/web`; `apps/mobile` is the model: `changes` output + `build-mobile`): add its build job gated on a `changes` output (turbo for workspace packages: `any(.tasks[]; .package == "@alacarte/<name>")`) and one row in the `comment` script; keep the single comment.

### 2. Release (`release.yml`)

**Trigger:** Push to `master`, or `workflow_dispatch` with a `tag` input (rebuild).

**Versioning:** [release-please](https://github.com/googleapis/release-please) in manifest mode (`release-please-config.json`, `.release-please-manifest.json`). Versions come from the commits on `master` (PRs are rebase merged) touching each app's directory — the scope does not matter, the files do:

| Path | Tag | Release type |
|---|---|---|
| `apps/api` | `api-v*` | `rust` (`CHANGELOG.md`, `Cargo.toml`, plus `/Cargo.lock` and `/packages/api-client/openapi.json` (`info.version`, which follows the crate version) through `extra-files`); first Rust release `4.0.0` (the `BREAKING CHANGE:` footer of the cutover `ci(api)!` commit over manifest `3.0.0`; release-please reads commit messages, and this repo merges by rebase). Go releases up to `api-v3.0.0` came from `legacy/api-go` |
| `apps/admin` | `admin-v*` | `node` (`CHANGELOG.md`, `package.json`) |
| `apps/web` | `web-v*` | `node` (`CHANGELOG.md`, `package.json`); first release `1.0.0` (`initial-version`, manifest `0.0.0`) |
| `apps/mobile` | `mobile-v*` | `node` (`CHANGELOG.md`, `package.json`); first release `3.0.0` (`initial-version`, manifest `0.0.0`), see [docs/mobile](/docs/mobile/README.md#first-release) |

`feat` → minor, `fix`/`perf`/`revert` → patch, `BREAKING CHANGE:` footer or `!` → major. Other types (`docs`, `chore`, `ci`, ...) do not release. Add a path to the config and manifest when a new app is added, with its job in `release.yml`.

**API and design tokens:** the API embeds `packages/tokens/icons.json` and `type-colors.json`, but release-please only counts files under `apps/api` (manifest mode has `exclude-paths`, nothing to include an outside path, as of 17.13). `apps/api/tokens.lock` holds the git blob ids of both files, so a commit changing either also changes `apps/api/` and opens the API release PR. The `js` job therefore rejects a commit that changes them unless it releases (`feat`, `fix`, `perf`, `revert` or breaking); reword Git's default `Revert "…"` as `revert(scope): …`. The lefthook pre-commit hook writes it; the `js` job fails when it is stale or missing from a commit that changes the tokens. Without hooks (GitHub web editor, a bot), or to fix a failed check: `git add` the JSON, run `git rev-parse :packages/tokens/icons.json :packages/tokens/type-colors.json > apps/api/tokens.lock`, and put the file in the commit that changes the tokens. The hook does not run on `git rebase --continue`, so redo the pin after resolving a conflict. After `git commit <path>` (not `git add` + `git commit`) the old pin stays staged: run `git add apps/api/tokens.lock`. Other files in `packages/tokens` are not in the API and do not release it.

**Flow:**
1. A merge to `master` makes release-please open or update one release PR per app with releasable commits (`chore(release): release api 3.0.1`: bumps the version and changelog).
2. The PR is created with a GitHub App token, so `ci.yml` and `pr-title.yml` run on it (events from `GITHUB_TOKEN` start no workflows).
3. Merging the release PR makes the next `release.yml` run create the tag and the GitHub Release (notes from the changelog) and set `<path>--release_created`. The matching build or deploy job runs in that same run (gated on the output, mapped to the `release-please` job outputs `api`, `mobile`, `admin`, `web`). A push without a merged release PR builds nothing.
   `always-update` is set in `release-please-config.json`: every push to `master` rebases the open release PRs, otherwise release-please would leave them on the old `.release-please-manifest.json` and they would conflict with `master` once another release merged. Hand edits to a release PR are overwritten on the next push to `master`: make them right before merging. `pr-snapshot.yml`, `admin-preview.yml` and `web-preview.yml` skip release PRs (`release-please--*` branches): `release.yml` builds and deploys them at the tag.
4. Build jobs check out the tag, not `master` HEAD.

**Build jobs** (`build-api` has no environment; `build-mobile` runs in `prod`, so a prod reviewer approves it; admin and web build inside their deploy jobs):
1. **`build-api`:** Rust image from `apps/api/Dockerfile` (context = repo root), `ghcr.io/{owner}/{repo}-api:{version}` + `:latest`. Go images (`3.0.0` and older) stay under their tags: [rollback](api-rollback.md)
2. **Admin / web:** no build job. `deploy-admin.yml` builds per environment; the prod deploy (`attach_to_release`) also zips the prod `dist/` and attaches it to the GitHub Release as `admin-dist-{version}.zip` / `web-dist-{version}.zip`
3. **`build-mobile`:** `expo prebuild` + Gradle `assembleRelease` (Java 17, all ABIs) with the `prod` environment's `CLIENT_API_BASE_URL` / `CLIENT_GOOGLE_CLIENT_ID` (as `EXPO_PUBLIC_*`), signed with the release keystore of the last Flutter release (`CLIENT_KEYSTORE_*`, `CLIENT_KEY_*` secrets; fails when the secret is missing instead of debug-signing). Checks that `apps/mobile/package.json` matches the tag, then the APK's `applicationId`, `versionCode` and signing certificate (same as the `client-v2.2.1` APK) before attaching it to the GitHub Release as `alacarte-mobile-{version}.apk`. Details and why Gradle instead of EAS: [docs/mobile](/docs/mobile/README.md#first-release)

**Rebuild:** run `release.yml` manually with a `tag` (e.g. `api-v3.0.1`): the matching job rebuilds that tag, re-pushes assets (`--clobber`) and does not create a Release (it must already exist). Rebuilding an API tag also re-points `:latest` to it. Only tags created after the monorepo move build (never `api-v3.0.0` and older: Go layout; redeploy that image with `Deploy API`, see [api-rollback.md](api-rollback.md)).

**Release PR notes:** rebase merge, keeping the commit message release-please wrote. First run: check that each release PR lists only commits since the last tag (the manifest holds the current versions: `api` 3.0.0, `admin` 3.0.0, `web` 1.0.0, `mobile` 3.0.0). The Flutter client (`client-v*`, last release `client-v2.2.1`) is gone from the config; its GitHub Release and APK stay because `build-mobile` verifies the signing certificate against them. Mobile first-release notes: [docs/mobile](/docs/mobile/README.md#first-release).

#### Release GitHub App

Needed once; `release.yml` fails at `Create App token` until it exists. Create under Settings → Developer settings → GitHub Apps:
- Repository permissions: Contents (read & write), Pull requests (read & write), Issues (read & write: labels)
- Install on this repository only
- Repository variable `RELEASE_APP_ID` = App ID; repository secret `RELEASE_APP_PRIVATE_KEY` = generated private key (`.pem` content)
- Required status checks apply to the release PR: the App token starts the checks, a maintainer merges
- Rulesets/branch protection that block direct pushes still allow release-please: it only pushes the release branch and tags, never `master`

**Deploy jobs** (same run; api after `build-api`, admin and web gated on the release outputs; staging runs unattended, prod waits for the `prod` reviewers): `deploy-api-staging` → `deploy-api-prod`, `deploy-admin-staging` → `deploy-admin-prod`, `deploy-web-staging` → `deploy-web-prod`. Details in [Deploys](#3-deploys). A manual rebuild of a tag redeploys it (rollback).

**Outputs:**
- API Docker image: `ghcr.io/{owner}/{repo}-api:{version}` + `:latest`
- GitHub Release per app (tag, changelog notes), with the mobile APK or the admin or web `dist/` zip attached
- `CHANGELOG.md` per released app, committed by the release PR

### 3. Deploys

One-time cloud setup (Neon `staging` branch, WIF, Artifact Registry remote repository, Cloud Run, Cloudflare Pages, secrets and variables): [deployment-setup.md](deployment-setup.md).

**`deploy-api.yml`** (reusable and `workflow_dispatch`, inputs `environment` + `version` = any tag already in GHCR, e.g. a rollback or a PR snapshot; runs in the GitHub environment of that name): authenticates to GCP with Workload Identity Federation (`google-github-actions/auth`, no keys), deploys the GHCR image with `google-github-actions/deploy-cloudrun` (image only: env vars and secrets stay as set on the service) through the Artifact Registry remote repository `ghcr` (`GCP_ARTIFACT_REPOSITORY`; Cloud Run cannot pull from ghcr.io directly), then `curl /health`. `release.yml` calls it for `staging`, then `prod` (`needs`), so a failed staging deploy or smoke test stops the rollout. It is the only job that knows about GCP: moving the API elsewhere means replacing this file.

**`deploy-admin.yml`** (reusable, inputs `environment`, `branch`, `ref`, `attach_to_release` for prod only, needs `contents: write`): builds the SPA with that environment's `ADMIN_VITE_*` variables and runs `wrangler pages deploy` (`cloudflare/wrangler-action`). Pages branch `master` = production, `staging` = stable alias for auth tests against the staging API, `pr-<number>` = PR preview. `release.yml` deploys `staging` then `prod` on an admin release.

**Web:** `deploy-admin.yml` takes an `app` input (`admin` default, `web` or `storybook`): `web` has its own build step (`@alacarte/web`, `WEB_VITE_*` variables) and deploy step (project `CLOUDFLARE_PAGES_PROJECT_WEB`). `web-preview.yml` deploys PR previews (paths `apps/web/**`, `packages/**`, `pnpm-lock.yaml`, its workflow and `deploy-admin.yml`) and, on `workflow_dispatch`, the selected ref to the `staging` alias (auth tests). A web release runs `deploy-web-staging` and `deploy-web-prod` with `ref` = the `web-v*` tag (the prod build uses the `prod` environment's `WEB_VITE_*`); rebuild with `workflow_dispatch` and a `web-v*` tag. Setup: [deployment-setup.md](deployment-setup.md#4-cloudflare-pages-admin-and-web).

**Storybook:** `deploy-admin.yml` with `app: storybook` builds `@alacarte/storybook` (`packages/storybook/dist`; its `build` also copies the React Native Storybook of `@alacarte/storybook-native` to `dist/native`, composed as a `refs` entry, so one Pages project serves both) and deploys it to the project `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`. `storybook-preview.yml` runs on PRs and pushes to `master` touching `packages/**`, `pnpm-lock.yaml` or the two workflows: PRs deploy `pr-<number>`, a push to `master` deploys the production branch. Skipped for fork and release PRs and while `CLOUDFLARE_PAGES_PROJECT_STORYBOOK` is unset. Setup: [deployment-setup.md](deployment-setup.md#4-cloudflare-pages-admin-and-web).

**`admin-preview.yml`**: PRs to `master` touching `apps/admin/**`, `packages/**`, `pnpm-lock.yaml` or the two admin workflows deploy a preview (`pr-<number>.<project>.pages.dev`, built with the `staging` variables). The URL shows as a GitHub deployment on the PR and in the job summary (the sticky comment is overhaul plan PR 1.4). Skipped for fork PRs (no secrets). Previews have no sign-in: Google OAuth origins are fixed, so test auth on the `staging` alias. Not a required check, hence the workflow-level `paths:` filter.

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
# → Affected apps build automatically (pr-snapshot.yml)
# → CI runs affected-only checks (ci.yml)
# → Wait for the sticky comment with the artifact links

# Example commits:
git commit -m "feat(api): add wine item type support"
git commit -m "fix(api): resolve image upload issue"
git commit -m "docs(docs): update wine documentation"
```

### Release Process

```bash
# 1. Rebase merge feature PRs to master (every commit is a conventional commit)
# → release.yml runs release-please: opens/updates one release PR per app with releasable commits

# 2. Review the release PR (version, CHANGELOG.md), wait for checks, rebase merge it
# → release.yml tags, creates the GitHub Release, then builds that app in the same run

# 3. Monitor release completion
# - Check the release.yml run in GitHub Actions
# - Verify the API image is published to GHCR
# - Confirm the APK / admin zip is attached to the GitHub Release (mobile: also read the `Verify APK` step log, see [docs/mobile](/docs/mobile/README.md#first-release))
```

**Breaking Change Handling:**
- Add a `BREAKING CHANGE:` footer to the commit body (or `!` after the scope) to bump the major version

## 🧪 Manual QA Deployment

After snapshot build completes:

```bash
# Deploy API snapshot (Cloud Run pulls ghcr.io only through an Artifact Registry remote repository)
gcloud run deploy alacarte-api-qa \
  --image=<REGION>-docker.pkg.dev/<PROJECT_ID>/ghcr/<OWNER>/<REPO>-api:pr-123.5 \
  --region=northamerica-northeast1

# Admin snapshot: open the preview link from the PR comment (no sign-in on previews)

# Mobile APK: open the link from the PR comment (raw .apk; `gh run download` cannot fetch unzipped artifacts)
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
- Check `apps/api/Dockerfile` exists (build context: the repo root)
- Verify GHCR credentials are set (GITHUB_TOKEN)
- Review build logs for specific errors
- Check if base images are accessible

**Issue:** No admin preview link, or the link does not load
- The comment says `CLOUDFLARE_PAGES_PROJECT` is not set: add it as a repository variable (see [PR Snapshot](#1-pr-snapshot-pr-snapshotyml))
- The link answers only after the `Admin Preview` workflow run succeeded for that commit

**Issue:** Mobile APK build fails
- `expo prebuild` or Gradle errors: reproduce locally, see [docs/mobile](/docs/mobile/README.md#build-an-apk-locally)
- The `Generate the Android project` step fails with `... is not set in the staging environment`: add the `staging` environment variables `CLIENT_API_BASE_URL` / `CLIENT_GOOGLE_CLIENT_ID` (Metro would not catch it; the APK would crash on start)

**Issue:** App missing from the snapshot comment
- Only affected apps are listed. Check the `Detect affected apps` step of the `changes` job

### Test Failures

**Issue:** API tests fail
- Run `cargo test -p api` locally (needs `DATABASE_URL`, see `apps/api/AGENTS.md`)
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
- `actions/cache@v4` (`.turbo/cache` in `ci.yml`)
- `gradle/actions/setup-gradle@v4` (`pr-snapshot.yml` and `release.yml`, after `expo prebuild`)
- `actions/setup-java@v4` in `release.yml` (`build-mobile`) and `pr-snapshot.yml` (Java 17, Zulu)
- `actions/upload-artifact@v7`
- `actions/create-github-app-token@v2`
- `google-github-actions/auth@v3`, `google-github-actions/deploy-cloudrun@v3`
- `cloudflare/wrangler-action@v3`
- `googleapis/release-please-action@v4`
- `docker/setup-buildx-action@v3`
- `docker/login-action@v3`
- `docker/build-push-action@v5`
- `actions/github-script@v7` (sticky comment in `pr-snapshot.yml`)

### Build Specifications
- **Java:** 17 (Zulu distribution)
- **Node:** 20.x
- **Docker Platform:** linux/amd64
- **Gradle Cache:** Enabled for the mobile snapshot and `build-mobile` (`setup-gradle`)

### Environment Variables
- **Staging / Prod:** `GCP_*`, `CLOUD_RUN_SERVICE`, `ADMIN_VITE_*` (see deployment-setup.md); repository variable `CLOUDFLARE_PAGES_PROJECT`; web: `WEB_VITE_*` and repository variable `CLOUDFLARE_PAGES_PROJECT_WEB`
- **Dev:** `CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID`
- **Prod:** same plus `ADMIN_VITE_API_URL`, `ADMIN_VITE_GOOGLE_CLIENT_ID`, `WEB_VITE_API_URL`, `WEB_VITE_GOOGLE_CLIENT_ID` (production values)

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
- Only affected apps build; documentation-only changes build nothing

### Release Management
- release-please runs on every master push and keeps one release PR per app up to date
- Review the generated CHANGELOG.md in the release PR before merging it
- Monitor the `release.yml` run after merging a release PR

## 🎯 Quick Reference

**Required Secrets:** 4 for signed Android releases (`CLIENT_KEYSTORE_BASE64`, `CLIENT_KEYSTORE_PASSWORD`, `CLIENT_KEY_ALIAS`, `CLIENT_KEY_PASSWORD`) and `RELEASE_APP_PRIVATE_KEY` (see [github-secrets.md](github-secrets.md)). `GITHUB_TOKEN` is automatic.  
**Repository Variables:** `RELEASE_APP_ID`, `CLOUDFLARE_PAGES_PROJECT`, `CLOUDFLARE_PAGES_PROJECT_WEB`, `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`  
**Required Variables:** 6 (CLIENT_API_BASE_URL, CLIENT_GOOGLE_CLIENT_ID in staging + prod; ADMIN_VITE_API_URL, ADMIN_VITE_GOOGLE_CLIENT_ID in prod), plus the deploy variables in `staging` and `prod`  
**Deploy secrets:** `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (GCP uses WIF: no secret)  
**Workflows:** 9 (ci, pr-title, pr-snapshot, release, deploy-api, deploy-admin, admin-preview, web-preview, storybook-preview)  
**Environments:** 2 (staging, prod)

**Workflow Triggers:**
- PR → CI (affected-only lint/typecheck/test/build) + PR title lint
- PR commit → Snapshot builds of the affected apps + one sticky comment with the links
- Master push → release-please (release PRs; builds and deploys staging → prod when a release PR was merged)
- PR touching admin → Cloudflare Pages preview; PR touching web → web preview; PR touching `packages/**` → Storybook preview

**Artifact Retention:**
- Snapshot mobile APK artifact: 30 days
- Snapshot GHCR tags: never pruned automatically
- Release mobile APK and admin or web `dist/` zip: attached to the GitHub Release (no expiry)

## 📚 Additional Resources

- [release-please Documentation](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md)
- [Conventional Commits](https://www.conventionalcommits.org/)
- [Docker BuildKit](https://docs.docker.com/build/buildkit/)
- [GitHub Actions Environments](https://docs.github.com/en/actions/deployment/targeting-different-environments)
- [Semantic Versioning](https://semver.org/)

---

**Last Updated:** February 2026
**Workflow Versions:** v2.0.0
