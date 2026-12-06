# Authentication System Documentation - Backend

> **Shared behavior (flow, token lifecycle, session rules) lives in [/docs/features/authentication.md](/docs/features/authentication.md).** This doc covers only backend-specific implementation.

**Last Updated:** November 2026  
**Related Documentation:**
- [Privacy Model](privacy-model.md)

---

## API Endpoints

Routes are registered in `apps/api/src/lib.rs`; guards are in `apps/api/src/auth/mod.rs`.

### POST /auth/google

Exchanges a Google `id_token` for a backend JWT.

- Request: `{ "id_token": "<google-id-token>", "access_token": "<optional>" }`
- Handler `auth::google_login` verifies the `id_token` locally against Google's published keys ([security.md](security.md)), finds or creates the user, updates `last_login_at`, and returns:
- Response: `{ "token": "<jwt>", "user": {...} }` (`user.is_admin` is the raw database flag only, so the bootstrap admin from `INITIAL_ADMIN_EMAIL` shows `false` here; call `GET /api/auth/check-admin` for the real answer)

There are intentionally no `/auth/refresh` or `/auth/logout` endpoints — see token lifecycle in the shared doc.

### Profile Routes (partial auth)

Both routes use the `require_partial` guard:

- **POST /profile/complete** — sets display name and discoverable flag; reachable with a valid JWT before profile setup is complete.
- **GET /profile/check-display-name** — availability check for the display name.

### Admin Check

`GET /api/auth/check-admin` (guard `require_full`) answers `{ "is_admin": true/false }`.

Admin routes additionally use `require_admin`.

## Middleware & Guards

Defined in `auth/mod.rs`:

- **`require_full`** — validates the JWT, loads the user, rejects with 401 if invalid and 403 unless the profile is complete (`display_name` set and `profile_completed`); stores `CurrentUser` in the request extensions.
- **`require_partial`** — validates the JWT but does not require a completed profile (used by the profile-completion routes).
- **`require_admin`** — requires `users::rules::is_admin`: `is_admin` database flag, or email matches `INITIAL_ADMIN_EMAIL`.

## JWT Internals

Defined in `auth/jwt.rs`:

- Claims: `user_id`, `email`, `display_name`, plus `iss` (`alacarte-api`), `sub`, `exp`, `iat`.
- `issue` signs HS256 tokens with a 24-hour expiry.
- `verify` accepts only HS256 and checks signature and expiry on every request.

## User Model

`users` table (`apps/api/migrations/0001_baseline.sql`, struct `users::User`): Google identity plus application fields.

| Column | Notes |
|---|---|
| `id`, `created_at`, `updated_at`, `deleted_at` | JSON keys `ID`, `CreatedAt`, `UpdatedAt`, `DeletedAt` |
| `google_id`, `email` | unique |
| `full_name`, `avatar` | from the Google profile |
| `display_name` | unique, 2–50 characters |
| `discoverable` | default `true` |
| `profile_completed`, `is_admin` | default `false` |
| `last_login_at` | updated at each sign-in |

A profile counts as complete when `display_name` is set and `profile_completed` is true.

## Environment Configuration

```bash
JWT_SECRET_KEY=your-super-secure-jwt-secret-key-here-64-chars-minimum
GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
INITIAL_ADMIN_EMAIL=admin@example.com

DATABASE_URL=postgres://user:password@localhost:5432/alacarte?sslmode=disable
```

No `GOOGLE_CLIENT_SECRET` is needed — the backend verifies the Google `id_token` locally against Google's published keys, not with a secret.

## Testing & Development

```bash
# Exchange a Google id_token for a JWT
curl -X POST http://localhost:8080/auth/google \
  -H "Content-Type: application/json" \
  -d '{"id_token": "GOOGLE_ID_TOKEN"}'

# Test a protected endpoint
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:8080/api/user/me
```

Auth tests: unit tests in `apps/api/src/auth/`, HTTP contract tests in `packages/contract-tests/tests/auth.test.ts`.
