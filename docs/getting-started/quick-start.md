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
# Copy the production template to .env
cp legacy/api-go/.env.example legacy/api-go/.env

# Edit legacy/api-go/.env with your configuration:
# - Database credentials
# - JWT secret
# - GOOGLE_CLIENT_ID (Google OAuth)
# - STORAGE_PUBLIC_ENDPOINT: set it to localhost:9000 (host only, no scheme); the example file's http://localhost:9000 would give image URLs like http://http://localhost:9000/...
# - INITIAL_ADMIN_EMAIL (your Google account; without it the first admin login lands on /access-denied)
# - ALLOWED_ORIGINS (the example value is a placeholder and replaces the localhost default;
#   use e.g. http://localhost:3000 for the admin (plus any other browser origin that calls the API), or the browser blocks requests with a CORS error)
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
# Start all services using Docker Compose
docker-compose up -d

# This will start:
# - API on port 8080
# - Postgres on port 5432 (connection string in DATABASE_URL)
# - MinIO on ports 9000/9001
# - Admin panel on port 3000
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
- **Postgres:** localhost:5432 (connection string: see `legacy/api-go/.env.example`)

## Next Steps

- [Local Development Guide](local-development.md) - Complete setup details
- [Monorepo Strategy](/docs/architecture/monorepo-strategy.md) - Repository structure and versioning
