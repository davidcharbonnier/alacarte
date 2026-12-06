# Security - Backend

> **Concepts first:** the cross-app authentication model (flow, token lifecycle, session rules) lives in [/docs/features/authentication.md](/docs/features/authentication.md) and the privacy model in [/docs/features/privacy-model.md](/docs/features/privacy-model.md). This document covers only the backend security implementation.

**Last Updated:** December 2026  
**Related Documentation:**
- [Authentication System (backend)](authentication-system.md)
- [Privacy Model (canonical)](/docs/features/privacy-model.md)
- [Deployment](deployment.md)

---

## Overview

Security in the API rests on five pillars, each mapped to code:

| Pillar | Implementation | Source |
|--------|----------------|--------|
| Identity verification | Google `id_token` verified locally against Google's published keys | `apps/api/src/auth/google.rs` |
| Session tokens | HS256 JWTs signed with `JWT_SECRET_KEY` | `apps/api/src/auth/jwt.rs` |
| Route protection | axum middleware per route group | `apps/api/src/auth/mod.rs`, `apps/api/src/lib.rs` |
| Cross-origin access | Origin allowlist with wildcard patterns | `apps/api/src/cors.rs` |
| Error hygiene | Generic client errors, detailed server-side logs | `apps/api/src/error.rs` |

---

## Authentication (Google Sign-In)

### Flow

The API never touches OAuth authorization codes or client secrets. The client obtains a Google `id_token`, and the API exchanges it for its own JWT via `POST /auth/google`:

1. Client sends `{ "id_token": "<google-id-token>" }` to `/auth/google`.
2. `auth/google.rs` verifies the token **locally**: RS256 signature against Google's published keys (JWKS, cached for 1 h), `iss` (`accounts.google.com`), `aud` and `exp`.
3. **Audience check:** the token's `aud` must exactly match `GOOGLE_CLIENT_ID`. Mismatch → rejected with a generic error.
4. The claims give the profile (`sub`, `email`, `name`, ...). `email_verified` must be true and `sub`, `email` and `name` must be present; the API requires complete profile data.
5. User is found or created by `google_id` and a backend JWT is returned.

### Why no client secret

`GOOGLE_CLIENT_SECRET` is not used anywhere in the API. Verification relies on Google's public signing keys plus the audience check, so only `GOOGLE_CLIENT_ID` is required. This is intentional (backend-for-frontend style token exchange) — do not "fix" it by adding a secret-based flow.

### Trust boundary notes

- Signature, issuer and expiry are checked by the API itself; never skip the audience check, or tokens minted for other apps would authenticate here.
- Google's keys are fetched from `https://www.googleapis.com/oauth2/v3/certs`; a failed fetch rejects the sign-in.

---

## Session Tokens (JWT)

`auth/jwt.rs` issues and validates all session tokens:

- **Algorithm:** HS256. Validation rejects any token whose `alg` header is not HS256 — this blocks `alg: none` and algorithm-confusion attacks.
- **Secret:** `JWT_SECRET_KEY`. The API refuses to start with an empty value. **Use 64+ characters in production.**
- **Expiry:** 24 hours (`exp` + `iat` claims; `exp` is enforced on every request, no leeway).
- **Claims:** `user_id`, `email`, `display_name`, plus registered claims (`iss: alacarte-api`, `sub` = user ID).

There are intentionally **no refresh or logout endpoints** — see token lifecycle in the shared [authentication doc](/docs/features/authentication.md).

---

## Authorization Middleware

`auth/mod.rs` provides three middlewares (`require_full`, `require_partial`, `require_admin`). The first two read the `Authorization: Bearer <jwt>` header, validate the JWT, and load the user from the database on every request (a valid token for a deleted user is rejected). `require_admin` runs after `require_full` and only reads the user from the request extensions.

| Middleware | Behavior | Failure response |
|------------|----------|------------------|
| `require_full` | Valid JWT **and** completed profile | 401 `Authentication required` / 403 `Profile setup required` |
| `require_partial` | Valid JWT only (profile may be incomplete) | 401 `Authentication required` |
| `require_admin` | Valid JWT **and** admin status | 401 / 403 `Admin access required` |

`require_admin` is always layered after `require_full` (see the admin route group in `lib.rs`).

### Admin status

Single source of truth: `users::rules::is_admin` — admin if either:

- `user.is_admin` (database flag, manageable via promote/demote admin endpoints), or
- the user's email equals `INITIAL_ADMIN_EMAIL` (env config; the initial admin also bypasses profile setup at first login).

### Route protection map (`lib.rs`)

| Route group | Protection |
|-------------|------------|
| `/auth/google` | Public (token exchange itself) |
| `/health` | Public |
| `/profile/*` | `require_partial` (profile completion, display name check) |
| `GET /api/schemas`, `GET /api/schemas/:type` | Public (read-only) |
| Other item/rating routes | `require_full` (`require_partial` is used only on `/profile/*`) |
| `/admin/*` (users, schemas, item admin) | `require_full` + `require_admin` |

For per-endpoint details see [endpoints.md](endpoints.md).

---

## CORS

`apps/api/src/cors.rs` (same `ALLOWED_ORIGINS` semantics as the retired Go API):

- Origins come from `ALLOWED_ORIGINS` (comma-separated). Default if unset: `http://localhost:3000,http://localhost:8080`.
- Each entry is a shell-style pattern (like Go's `path.Match`: `*` and `?` never match `/`), e.g. `https://*.example.com` (useful for Cloud Run preview URLs).
- Unknown origins get no CORS headers; the browser blocks the request.

---

## Error Handling & Information Disclosure

### Client responses

Handlers return generic, stable messages and never expose internal causes (parsing errors, Google responses, SQL). Examples:

- `Invalid Google ID token or missing profile data`
- `Authentication required` / `Profile setup required` / `Admin access required`
- `Failed to create user` / `Failed to generate token`

This prevents attackers from learning validation logic, expected audiences, or backend internals from error text.

### Server-side logging

Detailed error causes are logged server-side with `tracing::error!` (JSON on stdout, `error.rs`), so developers keep full debugging information without exposing it to clients. Errors logged this way can include internal detail — ship logs to a trusted sink only.

---

## Additional Hardening

- **Upload limits:** image uploads capped at 5 MB per file (`images/rules.rs`) and 64 MiB per request, 8000 px per side.
- **Password-less auth:** no passwords are stored anywhere; credential theft surface is limited to stolen JWTs (24h window) and Google tokens.

---

## Security Checklist for Deployment

- [ ] `JWT_SECRET_KEY` set, 64+ random characters, never reused across environments
- [ ] `GOOGLE_CLIENT_ID` matches the client app's OAuth client
- [ ] `ALLOWED_ORIGINS` lists only production frontend origins (wildcards kept narrow)
- [ ] `INITIAL_ADMIN_EMAIL` set to the operator account; promote/demote used for ongoing admin management

---

**Related Documentation:**
- [Authentication System](authentication-system.md) — endpoints and flows
- [Privacy Model](/docs/features/privacy-model.md) — data visibility and sharing guarantees
- [Deployment](deployment.md) — environment configuration
