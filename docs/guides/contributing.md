# Contributing to À la carte

## 🎯 Overview

This guide covers the development workflow, commit conventions, and contribution guidelines for the À la carte monorepo.

Our monorepo uses automated versioning powered by **release-please** and **conventional commits**. There's no manual versioning or changesets: version bumps are derived from your commit messages, and a release PR per app carries them (see [ci-cd-setup.md](/docs/operations/ci-cd-setup.md)).

## 🔄 Development Workflow

### 1. Create a Feature Branch

```bash
# Create and checkout feature branch
git checkout -b feat/your-feature-name

# Or for bug fixes
git checkout -b fix/bug-description
```

**Branch Naming Convention:**

- `feat/` - New features
- `fix/` - Bug fixes
- `refactor/` - Code refactoring
- `docs/` - Documentation changes
- `chore/` - Maintenance tasks

### 2. Make Your Changes

- Edit code in `legacy/api-go`, `legacy/client-flutter`, or `apps/admin`
- Follow existing code style and patterns
- Add tests if applicable
- Update documentation if needed

### 3. Commit Your Changes

⚠️ **IMPORTANT:** All commits MUST follow the [conventional commit format](/docs/guides/contributing.md#-commit-message-convention) with a required scope.

```bash
git add .
git commit -m "feat(api): add wine filtering endpoint"
```

**The lefthook commit-msg hook validates your message format** (installed by `pnpm install`; if `core.hooksPath` is set, unset it; see [Monorepo Strategy](/docs/architecture/monorepo-strategy.md#commitlint---commit-message-validation)). CI lints only the PR title with the same rules (squash merge makes it the commit on `master`). Always use a scope (commitlint requires one).

### 4. Push and Create a Pull Request

```bash
git push origin your-branch-name
```

Open a PR on GitHub. CI will automatically build snapshot versions for testing.

## 📝 Commit Message Convention

We use **conventional commits** with **required scopes** to enable automated versioning.

### Format

```
<type>(<scope>): <subject>
```

### Commit Types

- `feat` - New feature (triggers minor version bump)
- `fix` - Bug fix (triggers patch version bump)
- `docs` - Documentation changes (patch bump with the `api` scope (`client` is retired))
- `chore` - Maintenance tasks (patch bump with the `api` scope (`client` is retired))
- `revert` - Revert a previous commit
- `refactor` - Code refactoring (patch bump with the `api` scope (`client` is retired))
- `style` - Code style changes (never releases)
- `test` - Adding or updating tests (patch bump with the `api` scope (`client` is retired))
- `build` - Build system changes (patch bump with the `api` scope (`client` is retired))
- `ci` - CI configuration changes (patch bump with the `api` scope (`client` is retired))
- `perf` - Performance improvements (patch bump, both apps, whatever the scope)

### Required Scopes

Every commit MUST include one of these scopes:

- `api` - Backend API changes
- `client` - Flutter app changes
- `admin` - Admin panel changes
- `deps` - Dependency updates
- `ci` - CI/CD workflow changes
- `docs` - Documentation updates
- `release` - Release-related changes

### Breaking Changes

To indicate a breaking change, add a `BREAKING CHANGE:` footer:

```bash
feat(api): redesign authentication system

BREAKING CHANGE: OAuth flow now requires additional redirect_uri parameter
```

Breaking changes trigger major version bumps.

### Examples

✅ **Good commit messages:**

```bash
feat(api): add wine filtering endpoint
fix(mobile): resolve authentication timeout issue
docs(admin): update deployment guide
chore(deps): bump dependencies
refactor(api): restructure user controller
```

❌ **Invalid commit messages:**

```bash
# Missing scope
feat: add wine filtering endpoint

# Invalid scope
feat(server): add wine filtering endpoint

# Not lower case (commitlint enforces subject-case: lower-case)
feat(api): Add wine filtering endpoint
```

## 🚀 Versioning & Releases

Versioning is driven by your commit messages and automated by `release.yml` (release-please; see [ci-cd-setup.md](/docs/operations/ci-cd-setup.md)).

### How It Works

1. **Commits determine version bumps** (per app, from the commits that touch its directory; the scope does not select the app):
   - `feat` → minor bump (0.1.0 → 0.2.0)
   - `fix`, `perf`, `revert` → patch bump (0.1.0 → 0.1.1)
   - `BREAKING CHANGE:` footer or `!` → major bump (0.1.0 → 1.0.0)
   - `docs`, `chore`, `refactor`, `test`, `build`, `ci`, `style` never release on their own

2. **Independent versioning:** api (`legacy/api-go`), client (`legacy/client-flutter`) and admin (`apps/admin`) are versioned separately, tags `api-vX.Y.Z`, `client-vX.Y.Z`, `admin-vX.Y.Z`

3. **Release PRs:** after each merge to master, release-please opens or updates one release PR per app with releasable commits (version bump + `CHANGELOG.md`). CI runs on it. Merge it when you want to release.

4. **Release automation:** merging a release PR makes `release.yml` tag and create the GitHub Release, then build that app in the same run (API image pushed to ghcr.io; client APK or admin `dist/` zip attached to the release)

### Example Workflow

```bash
# January 10 - Merge PR with feat(api): add wine filtering endpoint
# Result: release PR "chore(release): release api 1.1.0" opens (client and admin untouched)

# January 12 - Merge PR with fix(admin): fix authentication bug
# Result: release PR "chore(release): release admin 1.0.1" opens; the api PR stays open

# January 13 - Merge the api release PR
# Result: api-v1.1.0 tag + GitHub Release, API image built in the same run
```

## 📦 Snapshot Builds

Every PR commit automatically creates snapshot versions for testing:

**Version Format:** `pr-{pr_number}.{increment}`
**Example:** `pr-123.5`

**What Gets Built:**

- ✅ All apps are built whenever any non-`.md` file changes (docs-only PRs skip the build)
- ✅ Docker image for API
- ✅ Static `dist/` bundle for Admin
- ✅ APK artifact for Client

**How to Use:**

1. **Check PR comments** for snapshot version links
2. **Deploy manually to QA** (if needed):
   ```bash
   docker pull ghcr.io/{owner}/{repo}-api:pr-123.5
   ```
3. **Download Client APK** from GitHub Actions artifacts
4. **Test the changes** before merge

**Snapshots are not pruned automatically** — delete old `pr-*` image tags by hand if needed.

## 🐛 Bug Fixes

### Hotfix Workflow

For urgent production bugs:

```bash
# Create hotfix branch from master
git checkout master
git pull
git checkout -b fix/critical-auth-bug

# Make minimal changes to fix the bug
# ... edit code ...

# Commit with conventional format
git add .
git commit -m "fix(mobile): resolve critical authentication bug"

git push origin fix/critical-auth-bug

# Open PR with "HOTFIX" in title
# Example: "HOTFIX: Fix critical authentication bug"

# After review and merge, merge the release PR release-please opens to release it
```

### Regular Bug Fixes

For non-urgent bugs, follow normal workflow:

- Create feature branch
- Fix bug
- Commit with `fix(scope)` format
- Normal PR review process

## 🎨 Code Style Guidelines

### General Principles

- Follow existing patterns in the codebase
- Keep code DRY (Don't Repeat Yourself)
- Write self-documenting code
- Add comments for complex logic only
- Prefer readability over cleverness

### Go (API)

- Follow [Effective Go](https://golang.org/doc/effective_go.html)
- Use `gofmt` for formatting
- Use meaningful variable names
- Handle errors explicitly

### Dart/Flutter (Client)

- Follow [Effective Dart](https://dart.dev/guides/language/effective-dart)
- Use `dart format` for formatting
- Use Riverpod for state management
- Follow existing widget patterns

### TypeScript/React (Admin)

- Follow [React best practices](https://react.dev/learn)
- Use TypeScript strictly (no `any`)
- Lint/format with Biome: `pnpm biome check` (`--write` to fix)
- Use shadcn components from `@alacarte/ui` and Tailwind token classes (see `docs/admin/design-system.md`)
- Follow existing route/page patterns (TanStack Router file-based routes)

## 📚 Documentation

### When to Update Documentation

Update docs when you:

- Add a new feature
- Change existing behavior
- Add a new API endpoint
- Change environment variables
- Update deployment process
- Add or remove dependencies

### Where to Add Documentation

- **General features:** `docs/features/`
- **API-specific:** `docs/api/`
- **Client-specific:** `docs/client/`
- **Admin-specific:** `docs/admin/`
- **Architecture:** `docs/architecture/`
- **Operations:** `docs/operations/`

### Documentation Style

- Use markdown
- Include code examples
- Add screenshots for UI changes
- Keep it concise and actionable
- Link to related documentation

## 🔍 PR Review Checklist

### Before Requesting Review

- [ ] All tests pass locally
- [ ] Code follows existing patterns and style
- [ ] Documentation updated if needed
- [ ] **Commit messages follow conventional format with required scopes**
- [ ] **Breaking changes clearly documented in commit body**

### For Reviewers

- [ ] **Commit messages follow conventional format**
- [ ] **Appropriate scope used** (api, mobile, admin, etc.)
- [ ] **Correct commit type** (feat for features, fix for bugs)
- [ ] **Breaking changes properly indicated**
- [ ] **Clear subject line** in lower case (commitlint `subject-case`)

## ❓ Getting Help

### Resources

- **Monorepo Strategy:** [architecture/monorepo-strategy.md](../architecture/monorepo-strategy.md)
- **Adding Item Types:** [adding-new-item-types.md](adding-new-item-types.md)
- **Authentication:** [features/authentication.md](../features/authentication.md)

### Common Questions

**Q: What happened to changesets?**
A: We've moved to automated versioning with release-please. No manual changesets needed!

**Q: My commit was rejected - what do I do?**
A: Fix the commit message to follow the conventional format with required scope:

```bash
git commit -m "feat(api): add wine filtering endpoint"
```

**Q: Do I need to bump versions manually?**
A: No, versions are derived from your commits by release-please and land through a release PR (see [ci-cd-setup.md](/docs/operations/ci-cd-setup.md)).

**Q: How do I indicate a breaking change?**
A: Add a `BREAKING CHANGE:` footer to your commit:

```bash
feat(api): redesign authentication system

BREAKING CHANGE: OAuth flow now requires additional redirect_uri parameter
```

---

**Questions?** Open an issue or reach out to the team.
