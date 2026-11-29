# Deployment

The API runs on Google Cloud Run backed by a serverless Postgres database (Neon).

## Infrastructure

| Component | Service | Notes |
|-----------|---------|-------|
| Compute | Cloud Run | Scale-to-zero, `min-instances: 0`. Keep `max-instances: 1`: the schema registry cache is in-memory and only the instance that handled a schema write is invalidated |
| Database | Neon | Serverless Postgres 16, free tier; ~1s cold-start on first request after idle (always-on is a paid toggle) |
| Storage | MinIO / S3-compatible | Image uploads |
| Registry | GitHub Container Registry (ghcr.io), copied to Artifact Registry at deploy time | Cloud Run cannot pull from ghcr.io |
| Environments | Cloud Run `staging` (Neon `staging` branch) and `prod` | Deployed in that order by `release.yml` |

## Environment Variables

### Required

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Postgres connection string (from Neon dashboard) |
| `JWT_SECRET_KEY` | HMAC-SHA256 signing key (≥64 chars) |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 client ID |
| `INITIAL_ADMIN_EMAIL` | Email of the initial admin user |

### Image Storage (required: the API exits at startup if the bucket is not configured and reachable)

| Variable | Description |
|----------|-------------|
| `STORAGE_BUCKET_NAME` | S3/MinIO bucket name |
| `STORAGE_ENDPOINT` | S3 endpoint as `host[:port]`, no scheme (e.g. `minio:9000`) |
| `STORAGE_REGION` | S3 region |
| `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` | S3 credentials (optional on Cloud Run with an IAM role; the client falls back to it) |

### Optional

| Variable | Description |
|----------|-------------|
| `GIN_MODE` | `release` (default) or `debug` |
| `TRUSTED_PROXIES` | Comma-separated proxy CIDRs |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins. Must include the admin SPA's static-host origin and any Flutter web origin. If unset, defaults to `http://localhost:3000,http://localhost:8080`; if set, the default no longer applies |
| `RUN_SEEDING` | Set to `true` to seed default schemas on startup |
| `RUN_CLEANUP_MIGRATION` | Set to `true` for post-migration cleanup job mode |

## Database Connection

`DATABASE_URL` format:

```
postgres://user:password@host:5432/database?sslmode=require
```

Neon provides this string directly from the dashboard. For local development, use `sslmode=disable`.

## Deploy

### Automated (release)

Merging an API release PR runs `release.yml`: build image to GHCR, then `deploy-api.yml` for `staging` and, if its `/health` smoke test passes, `prod`. Authentication is Workload Identity Federation (no keys). The workflow only replaces the image: env vars, secrets and scaling live on the Cloud Run service. Rollback: run `release.yml` manually with an older `api-v*` tag, or shift traffic to a previous revision with `gcloud run services update-traffic`. See [CI/CD Setup](../operations/ci-cd-setup.md#3-deploys).

### First Setup

Create the Neon `staging` branch, Artifact Registry repo, WIF pool, deployer service accounts and both Cloud Run services once: [Deployment Setup](../operations/deployment-setup.md).

On startup, GORM `AutoMigrate` creates or updates the Postgres schema before the server accepts requests (staging gets each schema change before prod). Verify: `curl https://<service-url>/health`.

## Local Development

See [Local Development Setup](../getting-started/local-development.md).
