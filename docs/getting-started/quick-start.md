# Quick Start Guide

Get À la carte running in 5 minutes.

## Prerequisites

- [Prerequisites installed](prerequisites.md)
- Docker & Docker Compose installed and running

## 1. Clone Repository

```bash
git clone <repository-url>
cd alacarte
```

## 2. Configure Environment

### API Configuration
```bash
# The Rust API reads environment variables (list: docs/api/rust-api.md#configuration).
# Set at least DATABASE_URL, JWT_SECRET_KEY, GOOGLE_CLIENT_ID, the STORAGE_* variables,
# INITIAL_ADMIN_EMAIL (your Google account; without it the first admin login lands on /access-denied)
# and ALLOWED_ORIGINS if a browser origin other than http://localhost:3000 / :8080 calls the API.
# Copy-paste block: docs/getting-started/local-development.md#api-only
```

### Admin Configuration
```bash
# Copy the example file (Docker Compose reads apps/admin/.env)
cp apps/admin/.env.example apps/admin/.env

# Edit apps/admin/.env with your configuration:
# - VITE_API_URL (http://localhost:8080)
# - VITE_GOOGLE_CLIENT_ID (Google OAuth Web Client ID)

```

### Web and Mobile Configuration
```bash
# Web: apps/web, VITE_API_URL=http://localhost:8080 and VITE_GOOGLE_CLIENT_ID
# Mobile: EXPO_PUBLIC_API_BASE_URL and EXPO_PUBLIC_GOOGLE_CLIENT_ID, see docs/mobile
```

## 3. Start Backend Services

```bash
# Start the backing services using Docker Compose
docker-compose up -d

# This will start:
# - Postgres on port 5432 (connection string in DATABASE_URL)
# - MinIO on ports 9000/9001
# - Admin panel on port 3000

# Run the API on port 8080 (needs the variables above)
cargo run -p api
```

## 4. Start Client Application

```bash
pnpm install
pnpm --filter @alacarte/web dev
```

The mobile app (Expo, Android) is built with Gradle: see [docs/mobile](/docs/mobile/README.md#build-an-apk-locally). On an emulator the API is `http://10.0.2.2:8080`.

## 5. Verify Services

Check that all services are running:

```bash
# Check Docker containers
docker-compose ps

# Check API health
curl http://localhost:8080/health

# Check Admin panel
curl -I http://localhost:3000
```

## Access Points

- **API:** http://localhost:8080
- **Admin Panel:** http://localhost:3000
- **Web app:** the URL `pnpm --filter @alacarte/web dev` prints
- **MinIO Console:** http://localhost:9001 (for file storage management)
- **Postgres:** localhost:5432 (`postgres://rest_api:rest_api@localhost:5432/rest_api`)

## Next Steps

- [Local Development Guide](local-development.md) - Complete setup details
- [Monorepo Strategy](/docs/architecture/monorepo-strategy.md) - Repository structure and versioning
