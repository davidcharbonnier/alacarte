# Production Deployment Guide - Admin Panel

**Last Updated:** November 2026  
**Status:** Production-Ready

---

## Quick Deployment Checklist

### Prerequisites

- [ ] Cloudflare Pages project and the GitHub secrets/variables for it ([Deployment Setup](../operations/deployment-setup.md))
- [ ] Backend API deployed and accessible
- [ ] Google OAuth Web Client configured with the admin origin

---

## Environment Variables

### Required Variables

```bash
# API Configuration (baked into bundle at build time)
VITE_API_URL=https://alacarte-api-xxx.northamerica-northeast1.run.app

# Google OAuth Web Client ID (baked into bundle at build time)
VITE_GOOGLE_CLIENT_ID=<your-google-client-id>
```

---

## Google OAuth Setup

### Add Authorized JavaScript Origins

In Google Cloud Console → APIs & Services → Credentials:

**Production:**
- Authorized JavaScript origins: `https://admin.example.com`

**Important:** Must use the exact deployed domain (your static-host URL). No server-side redirect URI is needed — the SPA uses Google Identity Services (`@react-oauth/google`) and sends the `id_token` to the backend, which verifies it and issues its own JWT (stored in `sessionStorage`).

---

## Deployment Methods

### Method 1: GitHub Actions (Recommended)

`deploy-admin.yml` builds the SPA with the target environment's `ADMIN_VITE_API_URL` / `ADMIN_VITE_GOOGLE_CLIENT_ID` variables and uploads `dist/` to Cloudflare Pages (`wrangler pages deploy`).

| Trigger | Pages branch | URL | API |
|---|---|---|---|
| PR touching `apps/admin/**` or `packages/**` (`admin-preview.yml`) | `pr-<number>` | `pr-<number>.<project>.pages.dev` (shown on the PR as a deployment) | staging, no sign-in |
| Admin release PR merged (`release.yml`) | `staging`, then `master` | `staging.<project>.pages.dev`, then production | staging, then prod |

Previews cannot sign in (Google OAuth origins are fixed): test auth on the `staging` alias. The prod deploy also attaches `admin-dist-{version}.zip` (prod build) to the GitHub Release. Rollback: run `release.yml` manually with an older `admin-v*` tag.

```bash
git checkout -b feat/admin-enhancements
git commit -m "feat(admin): add user management"
git push
# PR → preview URL
# Merge → release-please opens an admin release PR; merge it → tag admin-vX.Y.Z, staging then prod deploy
```

### Method 2: Manual Static Build

```bash
cd <repo root>

# VITE_* values are baked into the bundle at build time — set them before building
export VITE_API_URL=https://alacarte-api-xxx.northamerica-northeast1.run.app
export VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com

pnpm install --frozen-lockfile --ignore-scripts
pnpm turbo build --filter=@alacarte/admin   # output: apps/admin/dist/

# Upload dist/ to any static host (the workflow uses Cloudflare Pages)
# The router uses browser history: rewrite all paths to /index.html on the host,
# or refreshing /users/3 or /schemas/wine returns 404.
```

No runtime env vars exist for the admin SPA — changing `VITE_*` requires a rebuild.

---

## Post-Deployment

### Verify Deployment

1. **Access admin panel:** your static-host URL (e.g. `https://admin.example.com`)
2. **Click "Sign in with Google"**
3. **Authenticate with admin account**
4. **Should redirect to dashboard**

### Test Error Handling

**Test with non-admin account:**
- Should see "Access Denied" error
- Clear message explaining admin privileges required

**Test with backend stopped:**
- The login page alert shows the raw `fetch` message (e.g. "Failed to fetch")
- No redirect happens: the SPA redirects to `/login` only on an HTTP 401

### Set Initial Admin

The first admin is configured via environment variable:

```bash
# In backend .env
INITIAL_ADMIN_EMAIL=your-admin@gmail.com
```

This user can login immediately and promote other users to admin via the UI.

---

## Security Considerations

### Production Security

- ✅ HTTPS enforced (automatic on Cloud Run and all major static hosts)
- ✅ Backend verifies Google `id_token` before issuing its own JWT
- ✅ Admin verification at login
- ✅ Backend JWT validation on all API calls
- ✅ JWT held in `sessionStorage` (cleared when the tab closes)

### Secrets Management

The admin SPA needs no secrets — both env vars are public build-time values (the backend needs no Google secret either; see the API deployment guide).

**Never commit to git:**
- `.env.local`
- `.env.production`
- Any file containing secrets

---

## Troubleshooting

### Access Denied for Admin User

**Symptom:** Known admin sees access denied  
**Solution:**
1. Check `INITIAL_ADMIN_EMAIL` in backend matches Google account email
2. Or set `is_admin = true` in database

### Backend Connection Failed

**Symptom:** "Network Error" alert on the login page  
**Solution:**
1. Verify `VITE_API_URL` is correct (rebuild after changing)
2. Check backend is deployed and running
3. Verify the API's `ALLOWED_ORIGINS` includes the admin's static-host origin (a CORS block shows as "Network Error" on the login page)

### OAuth Redirect Mismatch

**Symptom:** Google OAuth error after clicking sign in  
**Solution:**
1. Add the exact deployed admin URL to Google OAuth authorized JavaScript origins
2. Verify `VITE_GOOGLE_CLIENT_ID` matches the OAuth client used by the client app

---

## Monitoring

### Check Logs

The admin SPA is a static bundle — no server logs exist for it. Debug via the browser's Network tab (see Key Log Patterns below) and the API's Cloud Run logs for backend-side auth events.

### Key Log Patterns

The admin SPA is a static bundle — it produces no server logs and the code writes nothing to the console. Watch requests in the browser's Network tab:

**Successful login:**
```
POST /auth/google → 200 (JWT stored in sessionStorage)
GET /api/auth/check-admin → 200 {"is_admin": true}
```

**Failed admin check:**
```
GET /api/auth/check-admin → 200 {"is_admin": false}
```

**Backend unreachable:**
```
Request fails with no HTTP response → login page alert shows "Network Error" (no redirect; /login redirects happen only on a 401)
```

Backend-side auth logs are in the API service's Cloud Run logs.

---

## Admin Panel Status

All authentication, authorization, and error handling is complete.
