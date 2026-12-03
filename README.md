# À la carte - Monorepo

Multi-platform rating and sharing system for consumables (cheese, gin, wine, beer, coffee, etc.)

## 📦 Project Structure

```
alacarte/
├── apps/
│   ├── admin/            # Vite + React admin SPA
│   └── web/              # Vite + React web app for end users
├── packages/
│   ├── tsconfig/         # Shared TS configs
│   └── ui/               # Shared shadcn/ui + Tailwind (@alacarte/ui)
├── legacy/               # Pending replacement (see docs/architecture/overhaul-plan.md)
│   ├── api-go/           # Go REST API (Gin + GORM + Postgres)
│   └── client-flutter/   # Flutter cross-platform app
├── docs/             # Consolidated documentation
└── .github/
    └── workflows/    # CI/CD pipelines
```

## 🚀 Quick Start

### Prerequisites
- Node.js (see `.node-version`) and pnpm (`corepack enable`)
- Go >= 1.25
- Flutter SDK >= 3.32
- Docker & Docker Compose

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd alacarte

# Install dependencies for all apps (pnpm workspace: apps/*, packages/*)
pnpm install
(cd legacy/api-go && go mod download)
(cd legacy/client-flutter && flutter pub get)

# Build all JS/TS apps through turbo
pnpm turbo build
```

### Development

```bash
# Start backend services (API + Postgres + MinIO + Admin)
docker-compose up -d

# Run Flutter client (separate terminal)
cd legacy/client-flutter && flutter run -d android   # Google sign-in works on Android only (see legacy/client-flutter/README.md)
```

See [Getting Started Guide](./docs/getting-started/) for detailed setup instructions.

## 🔄 Versioning & Releases

This monorepo uses **[release-please](https://github.com/googleapis/release-please)** with **[Conventional Commits](https://www.conventionalcommits.org/)**: merging a release PR tags, publishes and builds an app (see the [CI/CD Setup Guide](./docs/operations/ci-cd-setup.md)).

### Making Commits

All commits must follow the conventional format:

```bash
<type>(<scope>): <subject>

# Examples:
git commit -m "feat(api): add wine filtering endpoint"
git commit -m "fix(mobile): resolve cache invalidation"
git commit -m "docs(admin): update deployment guide"
```

**Valid types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`  
**Valid scopes:** `api`, `mobile`, `web`, `admin`, `ui`, `api-client`, `domain`, `i18n`, `contract-tests`, `ci`, `deps`, `docs`, `release`, `repo`

The rules live in `commitlint.config.js` and are checked by a lefthook `commit-msg` hook (`lefthook.yml`), which `pnpm install` installs automatically. CI lints the PR title with the same rules (squash merge makes it the commit on `master`), not individual commit messages. If `core.hooksPath` is set, unset it so lefthook can install. Always use a scope (commitlint requires one).

### Release Process

1. **Make conventional commits** and squash-merge to `master`
2. **release-please runs on master push** (`release.yml`) and opens or updates one **release PR per app** (version bump + `CHANGELOG.md`), only for apps whose directory has releasable commits
3. **Merge the release PR**: the same `release.yml` run tags, creates the GitHub Release and builds that app (API image to GHCR, client APK or admin `dist/` zip attached to the release)

**Version bumps** (per app, from commits touching its directory; the scope does not matter):
- `feat:` → minor bump (0.3.1 → 0.4.0)
- `fix:`, `perf:`, `revert:` → patch bump (0.3.1 → 0.3.2)
- `BREAKING CHANGE:` footer or `!` → major bump (0.3.1 → 1.0.0)
- Other types (`docs`, `chore`, `test`, `build`, `ci`, `refactor`, `style`) never release

Each app (api, client, admin, web) is versioned independently with tags:
- `api-v1.2.3` - API releases
- `client-v1.2.3` - Client releases
- `admin-v1.2.3` - Admin releases
- `web-v1.2.3` - Web releases

See [CI/CD Setup Guide](./docs/operations/ci-cd-setup.md) for complete details (including the one-time release GitHub App setup).

## 🎭 Prerelease (Snapshot) Versions

Every PR commit builds the affected apps only (docs-only changes build nothing) for manual QA:

```
Format: pr-{number}.{increment}
Example: pr-123.5
```

The API Docker image is published automatically to GHCR:
- `ghcr.io/{owner}/alacarte-api:pr-123.5`

The client APK is uploaded as a GitHub Actions artifact (`alacarte-client-pr-123.5`); admin PRs get a Cloudflare Pages preview. One sticky PR comment links every affected artifact.

## 🏗️ Technology Stack

- **API:** Go + Gin + GORM + Postgres
- **Client:** Flutter + Riverpod
- **Admin:** Vite + React 19 + TypeScript
- **Infrastructure:** Google Cloud Run + Neon Postgres
- **CI/CD:** GitHub Actions + GHCR (GitHub Container Registry)
- **Release Automation:** release-please + Conventional Commits

## 🧩 Dynamic Schema System

À la carte uses a **dynamic schema system** that allows administrators to define new consumable types through the admin panel without code changes.

### Key Features

- **Schema Management UI** - Create, edit, and manage item type schemas in the admin panel
- **Dynamic API Endpoints** - `/api/items/:type` automatically adapts to any active schema
- **Client Discovery** - Flutter client fetches schemas at startup and renders forms dynamically
- **Validation Engine** - Server-side validation based on schema-defined rules
- **Hybrid Storage** - JSON column for fast reads + EAV pattern for efficient filtering
- **Schema Versioning** - Immutable versions preserve data integrity as schemas evolve

### Adding a New Item Type

```bash
# No code changes needed! Just use the admin panel:
# 1. Go to /schemas in the admin SPA
# 2. Click "New Schema"
# 3. Define fields, validation, and display hints
# 4. Save - the new type is immediately available in API and client
```

See [Schema Management Guide](/docs/admin/schema-management.md) for detailed instructions.

### Supported Field Types

- `text` - Single-line text
- `textarea` - Multi-line text
- `number` - Numeric values with min/max validation
- `select` - Dropdown with predefined options
- `checkbox` - Boolean toggles
- `enum` - Categorized selections

### Migration from Legacy System

Hardcoded item types were migrated to the dynamic schema system once, in production. The migration scripts no longer build (they still reference MySQL). See the [Migration Process Guide](/docs/guides/migration-process.md) for the historical procedure.

## 📚 Documentation

- [CI/CD Setup Guide](./docs/operations/ci-cd-setup.md)
- [Local Development Guide](./docs/getting-started/local-development.md)
- [API Documentation](./docs/api/README.md)
- [Client Documentation](./docs/client/README.md)
- [Admin Documentation](./docs/admin/README.md)
- [Schema Management Guide](./docs/admin/schema-management.md) - Admin UI for managing item types
- [Adding New Item Types](./docs/guides/adding-new-item-types.md) - Dynamic schema guide
- [Migration Process](./docs/guides/migration-process.md) - Historical: legacy to dynamic schemas (MySQL era)

## 🔧 Monorepo Tools

- **release-please:** Release PRs, versioning and changelogs
- **commitlint:** Conventional commit rules (`commitlint.config.js`; lefthook `commit-msg` hook; CI lints the PR title)
- **Docker Compose:** Local development orchestration
- **GitHub Actions:** CI/CD (see the CI/CD Setup Guide)

## 🤝 Contributing

**Quick workflow:**
1. Create a feature branch
2. Make changes with **conventional commits** (format rules in `commitlint.config.js`; lefthook hook installed by `pnpm install`)
3. Push and open PR
4. `pr-snapshot.yml` builds the affected apps and posts one comment with the links
5. After merge, release-please opens a release PR per app; merging it builds and publishes the release

**Important:**
- Commit messages must follow conventional format (lefthook hook; CI lints the PR title)
- Choose correct scope: `api`, `mobile`, `admin`, etc.
- Use correct type: `feat` for features, `fix` for bugs, etc.
- See [CI/CD Setup Guide](./docs/operations/ci-cd-setup.md) for details

## 📄 License

Private - All Rights Reserved
