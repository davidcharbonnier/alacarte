# Deployment Setup (one-time, manual)

The deploy workflows are in the repo; the cloud resources, secrets and variables they need are not. Create them once, in this order. Run the shell blocks in bash (`read -rsp` is not zsh-compatible). A new service account can take up to a minute to become visible: if a binding fails with "does not exist", wait and re-run it. Replace `<PROJECT_ID>`, `<PROJECT_NUMBER>`, `<REGION>` and `<OWNER>/<REPO>` (the GitHub repository, lowercase).

Overview: [ci-cd-setup.md](ci-cd-setup.md#3-deploys). Variable/secret reference: [github-secrets.md](github-secrets.md).

## What deploys

| Trigger (`release.yml`) | Result |
|---|---|
| API release PR merged (or manual run with an `api-v*` tag) | image built to GHCR → Cloud Run `staging` (pulls through the Artifact Registry remote repository `ghcr`), smoke test `/health` → Cloud Run `prod`, smoke test |
| Admin release PR merged (or manual run with an `admin-v*` tag) | Pages `staging` alias (staging API) → Pages production (prod API) |
| Web release PR merged (or manual run with a `web-v*` tag) | Pages `staging` alias of the web project (staging API) → Pages production (prod API) |
| PR touching `apps/web/**`, `packages/**` (`web-preview.yml`) | Pages preview `pr-<number>.<web-project>.pages.dev` (staging API vars, no sign-in), never production. Manual run of `Web Preview` (`workflow_dispatch`): the selected ref to the `staging` alias. |
| PR or push to `master` touching `packages/**` (`storybook-preview.yml`) | Storybook Pages preview `pr-<number>.<storybook-project>.pages.dev` (no API, no sign-in); a push to `master` updates the project's production branch |
| PR touching `apps/admin/**`, `packages/**` | Pages preview `pr-<number>.<project>.pages.dev` (staging API vars, no sign-in), URL shown as a GitHub deployment and in the job summary |

Rollback: for the API, run `Deploy API` (`workflow_dispatch`) with an environment and an existing image tag (Go `3.0.0` too), or shift Cloud Run traffic: [api-rollback.md](api-rollback.md). For admin and web, run `release.yml` manually with an older tag (`admin-v*` / `web-v*`); it rebuilds that tag and redeploys it to staging then prod.

## 1. Neon (database)

1. In the existing Neon project, create a branch `staging` from the production branch (Branches → New branch). Reset it from production whenever you want fresh data; the API applies migrations at startup (Rust: `apps/api/migrations`), so staging gets each new schema first.
2. Copy the connection string of each branch: the **direct** host for the Rust API (migrations take a session advisory lock: not the `-pooler` host). They become the `DATABASE_URL` secrets in step 3.

## 2. Google Cloud: Workload Identity Federation

No JSON keys: GitHub's OIDC token is exchanged for short-lived credentials.

Cloud Run cannot pull from ghcr.io, so each project needs an Artifact Registry **remote repository** of `https://ghcr.io`, named `ghcr` (variable `GCP_ARTIFACT_REPOSITORY`) in `<REGION>`: Console → Artifact Registry → Create repository → Docker → Remote → Custom → `https://ghcr.io` (a private package also needs a GitHub username and a Secret Manager secret holding a `read:packages` token as the repository credential). The workflow does not push anything: it deploys `<REGION>-docker.pkg.dev/<PROJECT_ID>/ghcr/<OWNER>/<REPO>-api:<version>` and Cloud Run pulls through the repository.

```bash
gcloud config set project <PROJECT_ID>
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

# One pool/provider, restricted to this repository
gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc github \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping='google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition="assertion.repository=='<OWNER>/<REPO>'"
```

Provider resource name (variable `GCP_WORKLOAD_IDENTITY_PROVIDER`):
`projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/providers/github`

One deployer service account per environment, each usable only from its own GitHub environment (the OIDC `sub` claim is `repo:<OWNER>/<REPO>:environment:<env>`):

```bash
for env in staging prod; do
  sa=alacarte-deployer-$env
  gcloud iam service-accounts create $sa
  member=serviceAccount:$sa@<PROJECT_ID>.iam.gserviceaccount.com

  # read the image through the ghcr remote repository (Cloud Run deploy rights are granted per service in step 3)
  gcloud artifacts repositories add-iam-policy-binding ghcr --location=<REGION> \
    --member=$member --role=roles/artifactregistry.reader

  # let GitHub (this environment only) impersonate the account
  gcloud iam service-accounts add-iam-policy-binding $sa@<PROJECT_ID>.iam.gserviceaccount.com \
    --role=roles/iam.workloadIdentityUser \
    --member="principal://iam.googleapis.com/projects/<PROJECT_NUMBER>/locations/global/workloadIdentityPools/github/subject/repo:<OWNER>/<REPO>:environment:$env"
done
```

Variable `GCP_SERVICE_ACCOUNT` = `alacarte-deployer-<env>@<PROJECT_ID>.iam.gserviceaccount.com`.

## 3. Google Cloud: Cloud Run services

The workflow only swaps the image: env vars, secrets and scaling stay as configured on the service. Create each service once. Runtime variables are described in [../api/deployment.md](../api/deployment.md#environment-variables).

Secrets (one Secret Manager secret per sensitive value, per environment), the runtime service account and the deployer's rights on it:

```bash
for env in staging prod; do
  run_sa=alacarte-run-$env@<PROJECT_ID>.iam.gserviceaccount.com
  gcloud iam service-accounts create alacarte-run-$env

  # repeat for each secret: database-url, jwt-secret-key, storage-access-key, storage-secret-key
  for name in database-url jwt-secret-key storage-access-key storage-secret-key; do
    read -rsp "$env $name: " v; echo   # prompts: nothing lands in shell history
    printf %s "$v" | gcloud secrets create alacarte-$env-$name --data-file=-
    gcloud secrets add-iam-policy-binding alacarte-$env-$name \
      --member=serviceAccount:$run_sa --role=roles/secretmanager.secretAccessor
  done

  # deployer may run the service as its runtime account
  gcloud iam service-accounts add-iam-policy-binding $run_sa \
    --member=serviceAccount:alacarte-deployer-$env@<PROJECT_ID>.iam.gserviceaccount.com \
    --role=roles/iam.serviceAccountUser
done
```

`alacarte-staging-database-url` holds the Neon `staging` branch string, `alacarte-prod-database-url` the production one.

Create both services. `--set-env-vars='^;^...'` switches the separator to `;` because `ALLOWED_ORIGINS` is comma-separated and `INITIAL_ADMIN_EMAIL` contains `@`:

```bash
gcloud run deploy alacarte-api-staging --region=<REGION> --allow-unauthenticated \
  --image=us-docker.pkg.dev/cloudrun/container/hello \
  --service-account=alacarte-run-staging@<PROJECT_ID>.iam.gserviceaccount.com \
  --min-instances=0 --max-instances=1 --memory=1Gi \
  --set-secrets=DATABASE_URL=alacarte-staging-database-url:latest,JWT_SECRET_KEY=alacarte-staging-jwt-secret-key:latest,STORAGE_ACCESS_KEY=alacarte-staging-storage-access-key:latest,STORAGE_SECRET_KEY=alacarte-staging-storage-secret-key:latest \
  --set-env-vars='^;^GOOGLE_CLIENT_ID=<id>;INITIAL_ADMIN_EMAIL=<email>;ALLOWED_ORIGINS=https://staging.<PAGES_PROJECT>.pages.dev;STORAGE_BUCKET_NAME=<bucket>;STORAGE_ENDPOINT=<host>;STORAGE_REGION=<region>'
```

Repeat for `alacarte-api` (prod): same command with the prod secrets, `alacarte-run-prod`, and `ALLOWED_ORIGINS=<prod admin origin>,<prod web origin>`. Keep `--max-instances=1` during the soak after the Rust cutover (only Go needed it: in-memory schema cache) and keep `--memory=1Gi` (large image decode). The Rust API requires `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` (the `storage-*` secrets, set above), plus `STORAGE_PUBLIC_ENDPOINT` when `STORAGE_ENDPOINT` is empty. Cutover checklist: [api-rollback.md](api-rollback.md). The placeholder image is replaced by the first deploy.

Then let each deployer manage only its own service:

```bash
gcloud run services add-iam-policy-binding alacarte-api-staging --region=<REGION> \
  --member=serviceAccount:alacarte-deployer-staging@<PROJECT_ID>.iam.gserviceaccount.com --role=roles/run.developer
gcloud run services add-iam-policy-binding alacarte-api --region=<REGION> \
  --member=serviceAccount:alacarte-deployer-prod@<PROJECT_ID>.iam.gserviceaccount.com --role=roles/run.developer
```

Service URLs (`gcloud run services describe <service> --region=<REGION> --format='value(status.url)'`) go into the admin `ADMIN_VITE_API_URL` variables (step 5).

## 4. Cloudflare Pages (admin and web)

1. Create one Pages project with direct upload and production branch `master`: `npx wrangler pages project create <PAGES_PROJECT> --production-branch=master`. SPA routing needs no config (no `404.html` in `dist/`: Pages serves `index.html` for unknown paths).
2. Create an API token (My Profile → API Tokens → Custom): permission **Account → Cloudflare Pages → Edit**, scoped to the account. Note the account ID (dashboard sidebar).
3. Optional: attach a custom domain to the project for production.
4. Google Cloud Console → Credentials → admin Web OAuth client → add authorized JavaScript origins: the production origin and `https://staging.<PAGES_PROJECT>.pages.dev`. Preview URLs (`pr-N.…`) are not added: sign-in does not work there.

Web: create a second Pages project (`npx wrangler pages project create <PAGES_PROJECT_WEB> --production-branch=master`) with the same token, set the repository variable `CLOUDFLARE_PAGES_PROJECT_WEB` = `<PAGES_PROJECT_WEB>`, and add `https://staging.<PAGES_PROJECT_WEB>.pages.dev` and the production origin to the Google web OAuth client and to the API `ALLOWED_ORIGINS` (each app has its own origin). Environment variables `WEB_VITE_API_URL` and `WEB_VITE_GOOGLE_CLIENT_ID` go in `staging` and `prod` (the web release builds read `prod`), next to `ADMIN_VITE_*`. Web releases (`web-v*`) deploy `staging` then `master` like the admin's; they need no new secret.

Storybook: a third Pages project (`npx wrangler pages project create <PAGES_PROJECT_STORYBOOK> --production-branch=master`) with the same token, repository variable `CLOUDFLARE_PAGES_PROJECT_STORYBOOK` = `<PAGES_PROJECT_STORYBOOK>`. No OAuth origin, environment variable or secret: the catalogue has no sign-in or API. `storybook-preview.yml` deploys PR previews and, on a push to `master`, the production branch.

Deployments from the workflow use `--branch=master` (production), `--branch=staging` (alias `staging.<PAGES_PROJECT>.pages.dev`) and `--branch=pr-<number>` (preview).

## 5. GitHub: secrets, variables, environments

Settings → Secrets and variables → Actions.

Repository **secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`. Repository **variable**: `CLOUDFLARE_PAGES_PROJECT` = `<PAGES_PROJECT>` (repository level, not per environment: the PR snapshot comment builds the preview link from it).

Settings → Environments: create `staging` (keep it free of protection rules and branch restrictions: PR previews run in it) and use the existing `prod` (restrict its deployment branches to `master`; optionally add yourself as required reviewer: it gates the prod deploy jobs; builds and staging deploys of api, admin and web run unattended, only `build-mobile` also runs in `prod`). Environment **variables**, set in both:

| Variable | `staging` | `prod` |
|---|---|---|
| `GCP_PROJECT_ID` | `<PROJECT_ID>` | same |
| `GCP_REGION` | `<REGION>` | same |
| `GCP_ARTIFACT_REPOSITORY` | `ghcr` | same |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | provider resource name (step 2) | same |
| `GCP_SERVICE_ACCOUNT` | `alacarte-deployer-staging@…` | `alacarte-deployer-prod@…` |
| `CLOUD_RUN_SERVICE` | `alacarte-api-staging` | `alacarte-api` |
| `ADMIN_VITE_API_URL` | staging Cloud Run URL | prod Cloud Run URL |
| `ADMIN_VITE_GOOGLE_CLIENT_ID` | admin Web OAuth client ID | same |
| `WEB_VITE_API_URL` | staging Cloud Run URL | prod Cloud Run URL |
| `WEB_VITE_GOOGLE_CLIENT_ID` | web app Web OAuth client ID | same |

The `prod` environment already holds `ADMIN_VITE_*` and `CLIENT_*` variables for the release builds.

## Verify

1. Actions → Release → Run workflow with an existing `api-v*` tag: `deploy-api-staging` then `deploy-api-prod` go green (smoke test hits `/health`).
2. Same with an `admin-v*` tag: `https://staging.<PAGES_PROJECT>.pages.dev` and the production URL load the SPA.
3. Open a PR touching `apps/admin/`: the `Admin Preview` run lists a preview URL.
4. Web (after the first web release): same as 2 with a `web-v*` tag (`https://staging.<PAGES_PROJECT_WEB>.pages.dev` and the production URL).

Limits: the first run after a long idle waits for the Neon cold start (~1s; the smoke test retries). Cloud Run keeps the previous revision, so `gcloud run services update-traffic <service> --to-revisions=<rev>=100` also rolls back instantly.
