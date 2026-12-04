# GitHub Secrets and Variables Configuration

This document lists all required secrets and variables for the CI/CD workflows.

## 📋 Repository Secrets

Navigate to: `Settings` → `Secrets and variables` → `Actions` → `Secrets`

### Required Secrets (Repository Level)

#### Android Signing (Client App)

1. **`CLIENT_KEYSTORE_BASE64`**
   - Base64-encoded Android release keystore file
   - Create the keystore with `keytool` first: see [Release Keystore Setup](/docs/client/setup/android-oauth-setup.md#release-keystore-setup)
   - How to encode it:
     ```bash
     base64 -i release-keystore.jks | tr -d '\n' > keystore.txt
     # Copy content of keystore.txt
     ```
   - Used by: Production release builds of Flutter client (`build-client`) and Expo mobile app (`build-mobile`), and PR snapshot builds of the Expo mobile app (the other `CLIENT_KEY*` secrets too: same keystore, so the APK installs over the Flutter app). The mobile snapshot exposes them only to PRs opened by the repository owner

2. **`CLIENT_KEYSTORE_PASSWORD`**
   - Password for the keystore file
   - Used by: Production release builds of Flutter client

3. **`CLIENT_KEY_ALIAS`**
   - Alias of the key in the keystore
   - Example: `release` or `alacarte`
   - Used by: Production release builds of Flutter client

4. **`CLIENT_KEY_PASSWORD`**
   - Password for the specific key (often same as keystore password)
   - Used by: Production release builds of Flutter client

5. **`RELEASE_APP_PRIVATE_KEY`**
   - Private key (`.pem` content) of the release GitHub App; the App ID goes in the repository **variable** `RELEASE_APP_ID` (Settings → Secrets and variables → Actions → Variables)
   - App setup: [ci-cd-setup.md](ci-cd-setup.md#release-github-app)
   - Used by: `release.yml` (release-please creates release PRs with an App token so CI runs on them)

6. **`CLOUDFLARE_API_TOKEN`** and **`CLOUDFLARE_ACCOUNT_ID`**
   - Cloudflare Pages deploy credentials (token permission: Account → Cloudflare Pages → Edit)
   - Setup: [deployment-setup.md](deployment-setup.md#4-cloudflare-pages-admin-and-web)
   - Used by: `deploy-admin.yml` (release deploys and PR previews)

7. **`GITHUB_TOKEN`**
   - ✅ Automatically provided by GitHub Actions
   - No setup needed

---

## 📝 Environment Variables

Navigate to: `Settings` → `Environments`

You need **three environments**: `dev`, `staging` and `prod`. `staging` and the `GCP_*` / `CLOUD_RUN_SERVICE` variables below are used by the deploy workflows; cloud-side setup is in [deployment-setup.md](deployment-setup.md).

### Environment: `dev` (for PR snapshots)

Variables to add:

1. **`CLIENT_API_BASE_URL`**
   - Development API URL for Flutter client
   - Example: `https://alacarte-api-dev-123456.run.app`
   - Or: `http://10.0.2.2:8080` (for Android emulator)
   - Used by: PR snapshot builds of Flutter client

2. **`CLIENT_GOOGLE_CLIENT_ID`**
   - Development Google OAuth Client ID for Flutter client
   - Format: `xxxxx-yyyyy.apps.googleusercontent.com`
   - Get from: Google Cloud Console → APIs & Services → Credentials
   - Used by: PR snapshot builds of Flutter client

### Environment: `staging` (staging deploys, admin, web and mobile PR previews)

No protection rules or branch restrictions: PR previews run in it.

| Variable | Description |
|---|---|
| `GCP_PROJECT_ID`, `GCP_REGION` | Google Cloud project and Cloud Run / Artifact Registry region |
| `GCP_ARTIFACT_REPOSITORY` | Artifact Registry Docker repo that receives the API image |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/<number>/locations/global/workloadIdentityPools/github/providers/github` |
| `GCP_SERVICE_ACCOUNT` | Deployer service account (`alacarte-deployer-staging@<project>.iam.gserviceaccount.com`) |
| `CLOUD_RUN_SERVICE` | Staging Cloud Run service (`alacarte-api-staging`) |
| `ADMIN_VITE_API_URL` | Staging API URL (baked into staging and preview admin builds) |
| `ADMIN_VITE_GOOGLE_CLIENT_ID` | Admin Google OAuth Web Client ID |
| `WEB_VITE_API_URL` | Staging API URL (baked into staging and preview web builds) |
| `WEB_VITE_GOOGLE_CLIENT_ID` | Web app Google OAuth Web Client ID |
| `CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID` | Staging API URL and Google OAuth client ID baked into the Expo mobile PR snapshot APK (`EXPO_PUBLIC_*`). The Flutter client snapshot still uses `dev` |

### Environment: `prod` (for production releases)

Variables to add:

1. **`CLIENT_API_BASE_URL`**
   - Production API URL for Flutter client
   - Example: `https://alacarte-api-prod-123456.run.app`
   - Used by: Production release builds of Flutter client and Expo mobile app (`EXPO_PUBLIC_API_BASE_URL`)

2. **`CLIENT_GOOGLE_CLIENT_ID`**
   - Production Google OAuth Client ID for Flutter client
   - Format: `xxxxx-yyyyy.apps.googleusercontent.com`
   - Get from: Google Cloud Console → APIs & Services → Credentials
   - ⚠️ Must be different from dev client ID
   - Used by: Production release builds of Flutter client and Expo mobile app (`EXPO_PUBLIC_GOOGLE_CLIENT_ID`, the web client ID)

3. **`ADMIN_VITE_API_URL`**
   - Production API URL for Admin SPA
   - Example: `https://alacarte-api-prod-123456.run.app`
   - Used by: Production release builds of Admin SPA (baked into the bundle as `VITE_API_URL`)

4. **`ADMIN_VITE_GOOGLE_CLIENT_ID`**
   - Production Google OAuth Web Client ID for Admin SPA
   - Used by: Production release builds of Admin SPA (baked into the bundle as `VITE_GOOGLE_CLIENT_ID`)

5. **`WEB_VITE_API_URL`** and **`WEB_VITE_GOOGLE_CLIENT_ID`**
   - Production API URL and Google OAuth Web Client ID for the web app (its own client, not the admin's)
   - Used by: `build-web` and `deploy-web-prod` (baked into the bundle as `VITE_API_URL` / `VITE_GOOGLE_CLIENT_ID`)

6. **Deploy variables**: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_ARTIFACT_REPOSITORY`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` (`alacarte-deployer-prod@…`), `CLOUD_RUN_SERVICE` (`alacarte-api`): same meaning as in `staging`

---

## 📊 Summary Table

### Secrets (Repository Level)
| Secret Name | Type | Description |
|-------------|------|-------------|
| `CLIENT_KEYSTORE_BASE64` | Base64 | Android release keystore (base64 encoded) |
| `CLIENT_KEYSTORE_PASSWORD` | String | Keystore password |
| `CLIENT_KEY_ALIAS` | String | Key alias in keystore |
| `CLIENT_KEY_PASSWORD` | String | Key password |
| `RELEASE_APP_PRIVATE_KEY` | String | Private key of the release GitHub App |
| `CLOUDFLARE_API_TOKEN` | String | Cloudflare Pages deploy token |
| `CLOUDFLARE_ACCOUNT_ID` | String | Cloudflare account ID |
| `GITHUB_TOKEN` | Auto | Provided automatically by GitHub |

### Variables (Repository Level)
| Variable Name | Description |
|---------------|-------------|
| `RELEASE_APP_ID` | ID of the release GitHub App |
| `CLOUDFLARE_PAGES_PROJECT` | Cloudflare Pages project name (used by the deploy workflows and by the PR snapshot comment, which builds the admin preview link from it; repository level only, not per environment) |
| `CLOUDFLARE_PAGES_PROJECT_WEB` | Same for the web app's own Pages project (`web-preview.yml`, snapshot comment) |

### Variables (Environment Level)

#### Dev Environment
| Variable Name | Description | Example |
|---------------|-------------|---------|
| `CLIENT_API_BASE_URL` | Dev API URL for client | `https://api-dev.example.com` |
| `CLIENT_GOOGLE_CLIENT_ID` | Dev Google OAuth client ID | `123-abc.apps.googleusercontent.com` |

#### Prod Environment
| Variable Name | Description | Example |
|---------------|-------------|---------|
| `CLIENT_API_BASE_URL` | Prod API URL for client | `https://api.example.com` |
| `CLIENT_GOOGLE_CLIENT_ID` | Prod Google OAuth client ID | `456-xyz.apps.googleusercontent.com` |
| `ADMIN_VITE_API_URL` | Prod API URL for admin | `https://api.example.com` |
| `ADMIN_VITE_GOOGLE_CLIENT_ID` | Prod Google OAuth web client ID for admin | `456-xyz.apps.googleusercontent.com` |
| `WEB_VITE_API_URL` | Prod API URL for the web app (baked into the `web-v*` release build) | `https://api.example.com` |
| `WEB_VITE_GOOGLE_CLIENT_ID` | Prod Google OAuth web client ID for the web app | `456-xyz.apps.googleusercontent.com` |

---

## ✅ Setup Checklist

- [ ] **Repository Secrets**
  - [ ] `CLIENT_KEYSTORE_BASE64` added (base64 encoded keystore)
  - [ ] `CLIENT_KEYSTORE_PASSWORD` added
  - [ ] `CLIENT_KEY_ALIAS` added
  - [ ] `CLIENT_KEY_PASSWORD` added
  - [ ] `RELEASE_APP_PRIVATE_KEY` added, `RELEASE_APP_ID` variable added (release GitHub App created and installed)
  - [ ] `CLOUDFLARE_PAGES_PROJECT` repository variable added
  - [ ] `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` added

- [ ] **Staging Environment Created** (variables from the `staging` table above, no protection rules)

- [ ] **Dev Environment Created**
  - [ ] `CLIENT_API_BASE_URL` added
  - [ ] `CLIENT_GOOGLE_CLIENT_ID` added

- [ ] **Prod Environment Created**
  - [ ] deploy variables added (same names as `staging`)
  - [ ] `CLIENT_API_BASE_URL` added
  - [ ] `CLIENT_GOOGLE_CLIENT_ID` added
  - [ ] `ADMIN_VITE_API_URL` added
  - [ ] `ADMIN_VITE_GOOGLE_CLIENT_ID` added

---

## 🔍 Verification

After setting up all secrets and variables, verify by:

1. **Check Repository Secrets:**
   - Settings → Secrets and variables → Actions → Secrets
   - Should see: `CLIENT_KEYSTORE_BASE64`, `CLIENT_KEYSTORE_PASSWORD`, `CLIENT_KEY_ALIAS`, `CLIENT_KEY_PASSWORD`, `RELEASE_APP_PRIVATE_KEY`

2. **Check Dev Environment:**
   - Settings → Environments → dev → Environment variables
   - Should see: `CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID`

3. **Check Prod Environment:**
   - Settings → Environments → prod → Environment variables
   - Should see: `CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID`, `ADMIN_VITE_API_URL`, `ADMIN_VITE_GOOGLE_CLIENT_ID`

---

## 📝 Notes

- **The Expo mobile app reuses the `CLIENT_*` secrets and variables** (`CLIENT_API_BASE_URL`, `CLIENT_GOOGLE_CLIENT_ID` become `EXPO_PUBLIC_API_BASE_URL` / `EXPO_PUBLIC_GOOGLE_CLIENT_ID`); no new secret
- **Client variables are prefixed with `CLIENT_`** to avoid conflicts
- **Admin variables are prefixed with `ADMIN_`** to avoid conflicts
- **API app doesn't need any variables** (no build-time configuration needed)
- **Environment separation** ensures dev builds use dev services, prod builds use prod services
- **Google OAuth requires separate client IDs** for dev and prod environments

---

## 🔄 Future Apps

When adding new apps (e.g., Wine, Beer), follow this pattern:

**Dev Environment:**
- `NEWAPP_VAR_NAME` = dev value

**Prod Environment:**
- `NEWAPP_VAR_NAME` = prod value

This maintains consistency and prevents naming conflicts across all applications.

---

**Last Updated:** January 2025
