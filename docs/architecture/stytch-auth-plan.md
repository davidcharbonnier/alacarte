# Stytch Authentication Plan

Replace direct Google sign-in with Stytch (Consumer). v1 still offers only Google, but the model is ready for more providers, local accounts and account linking. Identity data lives only in Stytch: the database keeps app data keyed by an opaque Stytch user id. Delivered in three PRs (see [Rollout](#rollout)).

## Goals

- Stytch owns identity: providers, emails, names, pictures, sessions.
- The database stores **no user identity data**: no email, name, avatar or provider id. The only exception is `google_id`, kept 90 days to link existing accounts.
- One app account can sign in with several methods. Linking ships in a later phase, and v1 needs no schema change for it.
- Admin rights, deletion and privacy rules keep working as today, or get stricter.

## Non-goals (v1)

- Linking UI, local accounts (email OTP, passkeys), Google One Tap on web.
- A provider abstraction layer. `users.stytch_user_id` is the only coupling (see [Lock-in](#lock-in)).
- Changes to `legacy/api-go`, which is dropped before this plan starts.

## Data model

`users` keeps: `id` (bigint, still the FK everywhere), `stytch_user_id`, `display_name`, `discoverable`, `profile_completed`, `is_admin`, `created_at`, `updated_at`, `deleted_at`, `last_login_at`.

| Column | Change |
|---|---|
| `stytch_user_id` | New, `varchar`, partial unique index (`WHERE stytch_user_id IS NOT NULL`), so many NULLs are allowed |
| `email`, `full_name`, `avatar` | Nulled for all users in step 3, dropped after 90 days |
| `google_id` | Kept 90 days for lazy linking, then dropped |

New table `auth_meta(stytch_project_id text)`, one row: the Stytch project the stored ids belong to (see [Staging](#staging)).

`display_name` is app data: user-chosen, unique, used by sharing. It stays.

## Authentication flow

1. The client signs in with the Stytch SDK (Google OAuth).
2. The client calls `POST /auth/session` with `Authorization: Bearer <stytch session_jwt>`.
3. The API checks the JWT locally (see [Token verification](#token-verification)) and provisions the account:
   1. Run the [project marker check](#staging).
   2. A row with `stytch_user_id = sub` exists: update `last_login_at` and return it.
   3. Otherwise, fetch the Stytch user (Management API). If its Google `provider_subject` matches a legacy `google_id`, set `stytch_user_id` on that row and null its `email`, `full_name`, `avatar`.
   4. Otherwise, create a row: empty `display_name`, `profile_completed = false`.
   5. Return the user.
4. After that, every request sends the session JWT as a Bearer token. The SDK refreshes it, and the API never reads cookies.

`POST /auth/session` is idempotent and is the only place rows are created or linked, and the only Management API call on sign-in. Guards only read: an unknown `sub` gets **401**. Guards still load the DB row on every request, so deletion and admin changes apply at once.

There are no profile-setup exceptions. Every new account, the initial admin included, completes `/setup` before any `/api/*` or `/admin/*` route works. The client suggests a display name from the Stytch SDK user's name.

### Token verification

- Stytch session JWT, checked locally against the project JWKS. Keys are cached in memory and fetched again on an unknown `kid`.
- Checks: signature, `iss`, `aud` = `STYTCH_PROJECT_ID`, `exp`.
- `sub` = Stytch user id. The JWT carries no app claims.
- The API's own HS256 JWT and `JWT_SECRET_KEY` go away in step 3.

### Sessions

| App | Stytch session duration | Storage (SDK default) |
|---|---|---|
| Web | 30 days, sliding | SDK-managed persistent storage (replaces per-tab `sessionStorage`) |
| Mobile | 30 days, sliding | SDK secure storage |
| Admin | 1 day | SDK-managed |

The session JWT lives about 5 minutes and the SDK refreshes it. A Stytch-side revocation therefore takes up to about 5 minutes to reach the API. Deletion is still instant because of the per-request row check.

## Authorization

- **Admin** = `is_admin` set, **or** JWT `sub` equals `INITIAL_ADMIN_STYTCH_USER_ID`. This is a live check, nothing is stored. That user can't be demoted or deleted, as with `INITIAL_ADMIN_EMAIL` today.
- **Admin session age:** `require_admin` also rejects sessions older than 24 h, read from the session `started_at` in the JWT. This runs only on `/admin/*`. `/api/*` and `/profile/*` accept any valid session, including calls from the admin app.
- **Last-admin guard:** demoting, admin-deleting or self-deleting the last remaining admin returns **409**.
- Bootstrapping a new environment: create the admin user in the Stytch dashboard (their email). Copy the id into `INITIAL_ADMIN_STYTCH_USER_ID`. Their first Google sign-in with that verified email merges into that user.

## Identity data in the clients

| Where | Before | After |
|---|---|---|
| Own email, name, avatar (settings, user menu, setup suggestion) | API `User` | Stytch SDK user object |
| Other users' avatars (share dialog, privacy page) | Google `avatar` | Initials only (item detail already does this) |
| Admin user list | email, full name, avatar | display name + id |
| Admin user detail, promote and demote dialogs | stored email | `GET /admin/users/:id` fetches email and name live from Stytch, server-side |

The API `User` schema drops `google_id`, `email`, `full_name`, `avatar`. This breaking contract change ships in step 3.

## Client integration

- **Web and admin:** headless `@stytch/react` with the existing UI. OAuth redirect start, plus a new `/authenticate` callback route in each app. Redirect URLs are whitelisted in Stytch, replacing the Google console JavaScript origins. Remove `@react-oauth/google`. PR previews still have no sign-in.
- **Mobile:** `@stytch/react-native` (not the deprecated `@stytch/react-native-expo`, not the beta KMP SDK), with native Google One Tap (Credential Manager). This needs two Google OAuth clients: Web (set in the Stytch dashboard) and Android (signing SHA). Remove `@react-native-google-signin/google-signin`. A dev build is already required.

## Deletion

Self-delete and admin delete remove the DB row first, then the Stytch user. The Stytch call is idempotent and retried, and a Stytch **404 counts as success**.

## Staging

Staging uses the Stytch **test** environment, never live. With live, a staging delete would remove the prod Stytch user, and staging sessions would be prod sessions.

The staging Neon branch is reset from prod by hand (Neon console, "reset from parent"). A reset brings prod `stytch_user_id`s, which mean nothing to the test project. The **project marker check** handles this inside the API, with no DB secret in GitHub and no manual SQL. It runs at API startup and at the start of `POST /auth/session`; the second covers a warm Cloud Run instance during a reset.

| `auth_meta` vs `STYTCH_PROJECT_ID` | Action |
|---|---|
| No marker | Write the marker |
| Match | Nothing |
| Mismatch, configured project is `project-test-…` | `UPDATE users SET stytch_user_id = NULL`, then write the marker (once per reset) |
| Mismatch, configured project is `project-live-…` | Refuse to start (startup check) or return 500 (sign-in check), and log an error. Prod links are never wiped |

After a reset:

- Synced data stays realistic, and nobody can sign in as a synced user.
- During the 90-day window, lazy linking through `google_id` maps testers back to their synced rows: the Google `provider_subject` is the same in every Stytch environment.
- After the purge, testers get fresh rows and choose a display name not held by a synced row. If needed, a manual SQL (`UPDATE users SET stytch_user_id = '<staging id>' WHERE id = <internal id>`) maps a tester to their synced row.
- The staging admin is unaffected: `INITIAL_ADMIN_STYTCH_USER_ID` is a Cloud Run env var holding the staging Stytch id, not DB data.

## Configuration

| Env var | Step | Notes |
|---|---|---|
| `STYTCH_PROJECT_ID` | 1 | Also the expected JWT `aud`. The `project-test-` / `project-live-` prefix drives the marker check |
| `STYTCH_SECRET` | 1 | Cloud Run secret, Management API only |
| `STYTCH_API_BASE` | 1 | Optional, points tests at a stub |
| `INITIAL_ADMIN_STYTCH_USER_ID` | 1 | Per environment |
| `INITIAL_ADMIN_EMAIL` | removed in 3 | Keeps working through steps 1–2 |
| `JWT_SECRET_KEY`, `GOOGLE_CLIENT_ID` | removed in 3 | |

Each client gets its Stytch public token per environment (staging, prod).

## Rollout

Three PRs, deployed in order, with release-please majors for `api`, `web`, `admin`, `mobile`. Each PR updates the docs its step changes. There is no forced-update gate: once step 3 lands, old mobile builds fail to sign in.

### PR 1: API adds Stytch next to Google

- Migration: `stytch_user_id` (nullable, partial unique index), `auth_meta`.
- JWKS verification, Stytch Management API client, `POST /auth/session`, project marker check.
- Guards accept both the legacy HS256 JWT and the Stytch session JWT.
- Admin rule: `is_admin` or `INITIAL_ADMIN_STYTCH_USER_ID` or (legacy) `INITIAL_ADMIN_EMAIL`. 24 h session-age check on `/admin/*` for Stytch sessions. Last-admin guard.
- Deletion also deletes the Stytch user (404 = success).
- Logs carry the internal id and `stytch_user_id`, never email.
- Tests: Stytch-shaped JWTs signed with a local key plus fixture JWKS, and a stubbed Management API. No live Stytch in CI. Contract tests updated the same way.

### PR 2: clients switch to Stytch

- Web, admin and mobile use the Stytch SDKs, plus the `/authenticate` routes on web and admin.
- Own identity data from the SDK, initials for other users, admin list and detail as above.
- Setup suggests the name from the SDK user.
- Mobile store release.

### PR 3: remove Google (after the mobile release is live in the store)

- Before merging: the prod admin signs in once, their `stytch_user_id` goes into `INITIAL_ADMIN_STYTCH_USER_ID`.
- Remove `/auth/google`, the legacy JWT, `INITIAL_ADMIN_EMAIL`, `JWT_SECRET_KEY`, `GOOGLE_CLIENT_ID`.
- Drop `google_id`, `email`, `full_name`, `avatar` from the API `User` schema.
- Migration: null `email`, `full_name`, `avatar` for all users.
- Contract tests use a fixed fake `INITIAL_ADMIN_STYTCH_USER_ID`.

### After 90 days

- Migration: delete users still unlinked (existing cascade rules), then drop `google_id`, `email`, `full_name`, `avatar`.

## Compliance

Stytch appears to host data only in the US, and the EU-US Data Privacy Framework covers the transfer. Sign the Stytch DPA (data processing agreement) and name Stytch as a processor on the privacy page. Google already processes sign-in data in the US today.

## Lock-in

Internal ids stay the FK everywhere. Leaving Stytch means exporting its users and remapping `users.stytch_user_id`. Stytch Consumer is free up to 10k MAU (Twilio acquired Stytch in Nov 2025).

## Docs to update

- `docs/features/authentication.md`, `docs/api/authentication-system.md`, `docs/api/privacy-model.md`, `docs/admin/authentication-system.md`: rewrite.
- `docs/mobile/oauth-setup.md`: replace with Stytch plus Google console setup (Web + Android clients).
- `docs/operations/deployment-setup.md`: Stytch env vars and secrets, staging on the test project, Neon reset note (the marker check runs automatically).

## Later phase

- **Linking:** Stytch merges sign-ins that share a *verified* email into one user. A logged-in "add sign-in method" in settings links methods with different emails. Never link on an unverified email.
- **Local accounts:** email OTP and passkeys, no passwords (no reset flow, no breach handling).
