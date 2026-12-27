# Local Development Setup

This guide explains how to run all À la carte applications locally.

## Prerequisites

- Docker & Docker Compose
- Node.js >= 20 (for the admin SPA)
- Rust (pinned by `rust-toolchain.toml`; `rustup`) to run the API
- JDK 17 and the Android SDK (only for the mobile app)

## Quick Start - All Apps

### 1. Start Backend Services (Database + MinIO + Admin) and the API

```bash
# From monorepo root
docker-compose up -d
```

This will start:
- **Postgres**: localhost:5432
- **MinIO**: http://localhost:9000 (API), http://localhost:9001 (Console)
- **Admin Panel**: http://localhost:3000

Then run the API on http://localhost:8080 (see [API Only](#api-only)). A new database is empty: see [Database Seeding](#database-seeding).

### 2. Run the Clients

```bash
pnpm install
pnpm --filter @alacarte/web dev   # web app (VITE_API_URL, VITE_GOOGLE_CLIENT_ID)
```

The mobile app (Expo, Android) needs a generated native project: see [docs/mobile](/docs/mobile/README.md#build-an-apk-locally). On an emulator the API is `http://10.0.2.2:8080`.

## Individual App Development

### API Only

```bash
# Postgres and MinIO
docker-compose up -d postgres minio create-bucket
```

Then run the API from the repo root (all variables: [Rust API](../api/rust-api.md#configuration)):

```bash
export DATABASE_URL=postgres://rest_api:rest_api@localhost:5432/rest_api
export JWT_SECRET_KEY=dev-secret GOOGLE_CLIENT_ID=<your Google OAuth client id>
export INITIAL_ADMIN_EMAIL=<your Google account>
export STORAGE_BUCKET_NAME=alacarte-images STORAGE_ACCESS_KEY=minioadmin STORAGE_SECRET_KEY=minioadmin
export STORAGE_ENDPOINT=localhost:9000 STORAGE_USE_SSL=false   # image URLs: http://localhost:9000/alacarte-images/...
cargo run -p api
```

### Admin Panel Only

```bash
# Start admin (the API must be running on port 8080)
docker-compose up admin

# Or run without Docker:
pnpm install
pnpm --filter @alacarte/admin dev
```

### Web Only

```bash
pnpm --filter @alacarte/web dev   # requires the API
```

### Mobile Only

See [docs/mobile](/docs/mobile/README.md#build-an-apk-locally).

## Environment Variables

Each app has its own environment configuration:

- **API**: environment variables, see [API Only](#api-only) and [Rust API](../api/rust-api.md#configuration)
- **Admin**: Copy `apps/admin/.env.example` to `apps/admin/.env` (Docker) or `.env.local` (bare Vite)
- **Web**: `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID`; **mobile**: `EXPO_PUBLIC_API_BASE_URL` and `EXPO_PUBLIC_GOOGLE_CLIENT_ID` (see [docs/mobile](/docs/mobile/README.md#configuration))

Make sure these are configured before running.

## Networking

Postgres and MinIO share the `alacarte-network` bridge network (the admin container is only on `default`). The API runs on the host. The admin and web SPAs and the mobile app call the API from the browser/device through the published port (`http://localhost:8080`), not through container networking. Postgres and MinIO ports are published for direct debugging.

## Stopping Services

```bash
# Stop all services
docker-compose down

# Stop and remove volumes (clean database)
docker-compose down -v
```

## Troubleshooting

### Port Conflicts

If ports are already in use, modify `docker-compose.yml`:
- Postgres: Change `5432:5432`
- Admin: Change `3000:3000`
- MinIO: Change `9000:9000` and `9001:9001`

### Admin Can't Connect to API

1. Verify API is running: `curl http://localhost:8080/health`
2. Check admin `.env` has `VITE_API_URL=http://localhost:8080` (rebuild/restart after changing)

### Postgres Connection Issues

```bash
# Check Postgres is ready
docker-compose logs postgres

# Connect directly to debug
docker-compose exec postgres psql -U rest_api -d rest_api
```

### Client Can't Connect to API

1. Set the API URL (`VITE_API_URL` for web, `EXPO_PUBLIC_API_BASE_URL` for mobile)
2. For Android emulator, use `10.0.2.2:8080` instead of `localhost:8080`
3. For web, use `http://localhost:8080`

### MinIO File Storage

- Console: http://localhost:9001
- Default credentials: minioadmin/minioadmin
- Bucket creation is automated via the `create-bucket` service

## Database Seeding

A fresh database has no item types, and the API does not seed any at startup. To add the five default ones (cheese, gin, wine, coffee, chili sauce), start the API once so it creates the tables, then run from the repo root:

```bash
docker-compose exec -T postgres psql -v ON_ERROR_STOP=1 -U rest_api -d rest_api \
  < apps/api/seeds/default_schemas.sql
curl http://localhost:8080/api/schemas
```

Running it again changes nothing: a type whose name already exists, edited or deleted, is left as it is. It is for local databases only; never run it against `staging` or `prod`.

The definitions come from the Go API's seeder (tag `api-v3.0.0`), converted to today's schema model like production's data was:

- The Go icon names `cheese`, `gin` and `chili-sauce` are not in the icon allowlist, so those types get `utensils` (pick another in the admin SPA if you like); the hex colours become the nearest colour tokens.
- French texts exist only for the type names and the wine colour, processing method and roast level labels. Other labels are English, and option labels are the Go ones (French or English), in both locales. Fix them in the admin SPA if needed.

Item data can be bulk-imported via the admin endpoint `POST /admin/items/:type/seed` (JSON URL payload — see [API endpoints](../api/endpoints.md)).

## Logs

```bash
# View logs for all services
docker-compose logs -f

# View logs for specific service
docker-compose logs -f admin
docker-compose logs -f postgres
docker-compose logs -f minio
```

## Clean Start

```bash
# Remove all containers, volumes, and start fresh
docker-compose down -v
docker-compose up --build
```
