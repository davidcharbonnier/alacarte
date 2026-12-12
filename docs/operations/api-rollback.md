# API cutover, promotion and rollback (Go → Rust)

Runbook for plan PR 4.1 ([#75](https://github.com/davidcharbonnier/alacarte/issues/75)). The Rust API (`apps/api`) replaced the Go API in place: same Cloud Run services, same URLs, same Neon databases. Deploy mechanics: [deployment-setup.md](deployment-setup.md).

The Go source was deleted from `master` in plan PR 4.2 ([#76](https://github.com/davidcharbonnier/alacarte/issues/76)); it stays at tag `api-v3.0.0` and in git history. Rollback needs only the Go **image**.

## Facts that make rollback cheap

- Go image: `ghcr.io/davidcharbonnier/alacarte-api:3.0.0` (last Go release, tag `api-v3.0.0`). Redeploy this exact tag. It is never rebuilt: every later release pushes its own version tag. Never delete this image tag, `go-final` or the `api-v3.0.0` GitHub release.
- `:latest` moves to Rust at the first release. Never use `latest` to roll back. Nothing in the repo consumes it.
- Rollback never needs `release.yml`: it would build `apps/api` at the old tag, whose layout is Go. Use the `Deploy API` workflow (below) or Cloud Run revisions.
- Sessions survive in both directions: the JWT format and `JWT_SECRET_KEY` are the same, so users stay signed in.

## Database compatibility

| Migration | What it does | Go after it |
|---|---|---|
| `0001_baseline.sql` | Never run in prod. You record it as applied once (below) | Go ignores `_sqlx_migrations` |
| `0002_ratings_unique_live.sql` | Runs at the first Rust start. Replaces `idx_ratings_user_item` (unique on `user_id, item_id`) by a partial unique index `WHERE deleted_at IS NULL`, same name | Safe. Go's AutoMigrate finds the index by name and skips it |
| `0003_field_values_only.sql` | Rebuilds `items.field_values` from the value rows, drops `item_field_values`, `json` to `jsonb` | **Not safe.** Go and Rust 4.0.x read `item_field_values`: only a Neon restore rolls back (see [Before deploying the json release](#before-deploying-the-json-release-migration-0003)) |
| `0004_token_names.sql` | Rewrites every schema's `icon` and `color` to design-system token names (lossy) | **Not safe.** No column changes, but the previous image fails to start while `_sqlx_migrations` lists version 4 (`VersionMissing`). Only a Neon restore rolls back (see [Before deploying the token-names release](#before-deploying-the-token-names-release-migration-0004)) |
| `0005_localized_schemas.sql` | Turns schema and field texts into `{fr, en}` maps, adds `groups`, rewrites options and the select values of `items.field_values` to slugs, extends `schema_versions` (lossy) | **Not safe.** The previous image reads plain-text columns and fails on the maps, and it fails to start while `_sqlx_migrations` lists version 5. Only a Neon restore rolls back (see [Before deploying the localized schemas release](#before-deploying-the-localized-schemas-release-migration-0005)) |

Rollback to Go after `0002` (before `0003`) is safe. No column or table changes, and the data Rust writes is read by Go (`item_field_values` rows, `rating_viewers`, `deleted_at`, image keys and URLs: pinned by the contract suite, which ran against both images until the Go target was removed in PR 4.2). What differs after a rollback:

- Go does not know the partial index: a rating deleted and re-created while Rust ran stays valid (a soft-deleted row and a live row for the same item). Go reads only live rows.
- Never set `RUN_CLEANUP_MIGRATION=true` on Go after `0002`: it drops the index and AutoMigrate cannot rebuild a full unique one once an item was re-rated.
- Do not drop `_sqlx_migrations` or index `idx_ratings_user_item` to "clean up". Going forward to Rust again needs nothing: the rows are still recorded.
- Data Rust refuses or fixes differs from Go in listed edge cases (e.g. clearing a field deletes its value row instead of soft-deleting it): [rust-api.md](/docs/api/rust-api.md), [apps/api/AGENTS.md](/apps/api/AGENTS.md).

## Before deploying the json release (migration `0003`)

`0003_field_values_only.sql` runs at the first start of the release that carries it and cannot be undone: it rewrites `items.field_values` and drops `item_field_values`, which every earlier image reads. Rolling back the Cloud Run revision after it breaks item reads and filters, so the rollback is the database.

1. **Drift count (read-only), on a Neon branch of prod, before the deploy.** The migration trusts `item_field_values` over `field_values` (reads trusted it). This counts live items where the two differ for the live fields of the item's schema, compared as text (a number stored as `7.0` in `field_values` and `7` in the value row shows as drift: harmless, the migration rewrites it as `7`):

   ```sql
   SELECT count(*) AS items, count(*) FILTER (WHERE eav <> fv) AS drifted
   FROM (
     SELECT
       COALESCE((SELECT jsonb_object_agg(f.key, v.value)
                 FROM item_field_values v
                 JOIN item_type_fields f
                   ON f.id = v.field_id AND f.schema_id = i.schema_id AND f.deleted_at IS NULL
                 WHERE v.item_id = i.id AND v.deleted_at IS NULL AND v.value IS NOT NULL),
                '{}'::jsonb) AS eav,
       COALESCE((SELECT jsonb_object_agg(e.key, e.value)
                 FROM jsonb_each_text(CASE WHEN jsonb_typeof(i.field_values) = 'object'
                                           THEN i.field_values ELSE '{}'::jsonb END) e
                 WHERE e.value IS NOT NULL
                   AND e.key IN (SELECT key FROM item_type_fields
                                 WHERE schema_id = i.schema_id AND deleted_at IS NULL)),
                '{}'::jsonb) AS fv
     FROM items i WHERE i.deleted_at IS NULL
   ) d;
   ```

   `drifted = 0` means no value the API shows today changes. The migration still drops keys that are not live fields and types number and checkbox values (`"9"` becomes `9`, `"1"` becomes `true`). Otherwise look at a few rows (`eav` is what the API shows today and what the migration keeps) before going on.
2. **Create a Neon branch from the production branch right before the prod deploy** (for example `pre-json-1`) and keep it until the release is verified.
3. Rollback, in this order: first send all traffic to the previous revision (revision pin, or the `Deploy API` workflow with the previous version), because a new-image instance that starts after the restore would run `0003` again. Then restore the production branch from `pre-json-1` in Neon. Then check that `SELECT version FROM _sqlx_migrations` does not list 3 (if it does, the old image cannot start). Everything written after the branch was created is lost: prefer fixing forward.

## Before deploying the token-names release (migration `0004`)

`0004_token_names.sql` runs at the first start of the release that carries it (design-system plan ds.2, issue #261). It rewrites `item_type_schemas.icon` (legacy Material name to a lucide name from `packages/tokens/icons.json`; no equivalent in the allowlist or unknown gives `utensils`) and `color` (`#RRGGBB` to the nearest of the ten tokens of `type-colors.json` by RGB distance to the light value; empty, shorthand `#abc`, `#AARRGGBB` or anything else gives `slate`) on every row, soft-deleted schemas included (a value that is already a token name is kept). It changes no column and no item data. It cannot be undone from the database itself: several Material names map to one lucide name and every hex is rounded. The API only accepts the new names from this release on, and old mobile builds (Flutter and the first Expo ones) read an unknown icon as `help-outline` and an unparsable colour as grey: they do not crash, but they look degraded until the new mobile release is installed. Ship that release close to this one.

1. **Save the old values (read-only), staging then prod.** This is the manual restore list:

   ```sql
   SELECT id, name, icon, color, deleted_at IS NOT NULL AS deleted FROM item_type_schemas ORDER BY id;
   ```

2. **Preview the result on a Neon branch of prod** (nothing is kept: the transaction rolls back):

   ```sql
   BEGIN;
   -- paste the contents of apps/api/migrations/0004_token_names.sql here
   SELECT name, icon, color FROM item_type_schemas ORDER BY id;
   ROLLBACK;
   ```

   Check each row: a schema that fell to `utensils` or `slate` can be set by hand in the admin after the deploy (it needs the new pickers, ds.3) or with `UPDATE item_type_schemas SET icon = '...', color = '...' WHERE name = '...'` (names from the two JSON lists).
3. **Create a Neon branch from the production branch right before the prod deploy** (for example `pre-token-names`) and keep it until the release is verified. Staging first: the API migrates on start, so the staging deploy runs it.
4. After the deploy: `SELECT icon, color, count(*) FROM item_type_schemas GROUP BY 1, 2` shows only token names, and `GET /api/schemas` answers them.
5. Rollback to the previous image: the database is the rollback, as for `0003`. The previous image does not know migration 4 and exits at startup while `_sqlx_migrations` lists it, so sending traffic back to the previous revision alone gives crashing cold starts. First send all traffic to the previous revision (a new-image instance that starts after the restore would run `0004` again), then restore the production branch from `pre-token-names` in Neon, then check that `SELECT version FROM _sqlx_migrations` does not list 4. Everything written after the branch is lost: prefer fixing forward. To fix a few schemas on the new image, use `UPDATE item_type_schemas SET icon = ..., color = ... WHERE id = ...` from the list saved in step 1. Never delete the version 4 row by hand to let the old image start: `0004` keeps token names it already wrote, but it cannot restore the old values.

## Before deploying the localized schemas release (migration `0005`)

`0005_localized_schemas.sql` runs at the first start of the release that carries it (i18n plan, PR B, issue #230). It converts `item_type_schemas.display_name`, `plural_name` and `item_type_fields.label` to `{fr, en}` jsonb maps (French and English catalog text for the five built-in types and the ten category fields; the current text copied into both languages for anything else), adds `item_type_schemas.groups` (built from the distinct field groups), rewrites `item_type_fields.options` to `[{value, label}]` with slugs, rewrites the select and enum values of `items.field_values` to those slugs, and adds `display_name`, `plural_name` and `groups` to `schema_versions` (the stored `fields` snapshots are converted too). It cannot be undone from the database itself: the maps and slugs have no inverse once an admin edits them, and an option value that matched no option of its field is left as it is. The wire format breaks with it, so web, mobile and admin ship together with the API; an old mobile build cannot read the new `GET /api/schemas`.

1. **Preview the result on a Neon branch of prod** (nothing is kept: the transaction rolls back):

   ```sql
   BEGIN;
   -- paste the contents of apps/api/migrations/0005_localized_schemas.sql here
   SELECT name, display_name, plural_name, groups FROM item_type_schemas ORDER BY id;
   SELECT s.name, f.key, f.label, f.options FROM item_type_fields f JOIN item_type_schemas s ON s.id = f.schema_id WHERE f.deleted_at IS NULL ORDER BY s.id, f."order";
   ROLLBACK;
   ```

   Check that option slugs read well and that no select field lost its options.
2. **Count item values that match no option** (read-only, before the deploy): they are left unchanged by the migration and fail validation on the next edit of the item. Compare the select and enum values of `items.field_values` with the `options` of their field and fix the text first if the count is not zero.
3. **Create a Neon branch from the production branch right before the prod deploy** (for example `pre-localized-schemas`) and keep it until the release is verified. Staging first: the API migrates on start.
4. After the deploy: `GET /api/schemas` answers `{fr, en}` maps, the built-in types show their French names with the language set to French, and one item of each type opens, edits and filters. Custom texts exist in both languages with the same text: fix the wrong side in admin.
5. Rollback to the previous image: the database is the rollback, as for `0003` and `0004`. The previous image exits at startup while `_sqlx_migrations` lists version 5. First send all traffic to the previous revision (a new-image instance that starts after the restore would run `0005` again), then restore the production branch from `pre-localized-schemas` in Neon, then check that `SELECT version FROM _sqlx_migrations` does not list 5. Everything written after the branch is lost: prefer fixing forward. Never delete the version 5 row by hand to let the old image start.

## Before the first Rust start (staging, then prod)

Per database, once. Do staging first and keep staging's deploy green before touching prod.

1. **Backup (prod).** Create a Neon branch from the production branch (`pre-rust-cutover`, instant copy-on-write) and keep Neon's point-in-time restore window in mind. Also dump: `pg_dump --format=custom "$PROD_DATABASE_URL" > alacarte-prod-pre-rust.dump`.
2. **Diff the schema** and **record the baseline** as applied, as described in [rust-api.md → Mark the baseline applied](/docs/api/rust-api.md#mark-the-baseline-applied-in-an-existing-database-prod-staging). Without the `_sqlx_migrations` row the Rust start fails on `CREATE TABLE users` and touches nothing: the staging deploy goes red and prod is not reached. A staging branch reset from prod later has prod's state: if prod has no row yet, record it again.
3. **Save the Go image** under a name no one retags: `docker buildx imagetools create -t ghcr.io/davidcharbonnier/alacarte-api:go-final ghcr.io/davidcharbonnier/alacarte-api:3.0.0` (needs `write:packages`). Check that `3.0.0` still pulls.
4. **Cloud Run env** (staging and prod, see [What Rust needs](#what-rust-needs-on-each-cloud-run-service)). Cloud Run keeps the env of the Go revision: only the image changes at deploy.
5. **GitHub `prod` environment**: Settings → Environments → `prod` has a required reviewer. Without it, merging the release PR deploys prod right after staging.
6. Note the current prod revision (`gcloud run revisions list --service alacarte-api --region <REGION>`): it is the instant rollback target.

## What Rust needs on each Cloud Run service

Same names as Go unless noted. Check each against the live service (`gcloud run services describe <service> --region <REGION> --format=export`).

| Variable | Rust API | Owner action |
|---|---|---|
| `DATABASE_URL` | required (secret). Neon's **direct** host, not `-pooler`: startup migrations take a session advisory lock ([rust-api.md](/docs/api/rust-api.md#configuration)) | **replace the secret value**: Go used the pooled string (deployment-setup step 1) |
| `JWT_SECRET_KEY` | required, non-empty, **same value as Go** | already set; never change it at cutover |
| `GOOGLE_CLIENT_ID` | required, non-empty, same value | already set |
| `INITIAL_ADMIN_EMAIL` | optional, always admin | already set |
| `STORAGE_BUCKET_NAME` | required | already set |
| `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | **required** (Go could fall back to a Cloud Run IAM role; Rust has no cloud SDK) | **add as Secret Manager secrets and `--set-secrets` if the Go service has none** (GCS: an HMAC key of a service account with object admin on the bucket) |
| `STORAGE_ENDPOINT` | `host[:port]`, no scheme; empty = AWS S3 | already set (GCS interop: `storage.googleapis.com`) |
| `STORAGE_PUBLIC_ENDPOINT` | host of the stored image URLs, defaults to `STORAGE_ENDPOINT`; **required if `STORAGE_ENDPOINT` is empty** | check; set the same value Go used |
| `STORAGE_REGION`, `STORAGE_USE_SSL` | defaults `us-east-1` / on | already set |
| `ALLOWED_ORIGINS` | CORS, `*` and `?` wildcards (never match `/`), default localhost only | already set; **new in the Rust API with this PR** (see Risks). Staging: the admin and web staging origins and PR preview pattern if used, e.g. `https://*.<PAGES_PROJECT>.pages.dev` |
| `PORT` | default `8080` (Cloud Run sets it) | none |
| `GIN_MODE`, `TRUSTED_PROXIES`, `RUN_SEEDING`, `RUN_CLEANUP_MIGRATION` | ignored | leave or remove; never set `RUN_CLEANUP_MIGRATION` |

Also:

- The bucket must be public by policy: Rust sends no `public-read` ACL (Go sent it for MinIO only). Images already uploaded stay readable.
- Memory: raise to at least 1 GiB (`gcloud run services update <service> --region <REGION> --memory=1Gi`). An 8000×8000 upload decodes to hundreds of MB, and the default 512 MiB can be OOM-killed.
- `--max-instances=1` was for Go's in-memory schema cache. Rust has none; keep 1 during the soak anyway, then decide.
- Startup runs pending migrations and lists the bucket once. A bad storage config exits at start, so the smoke test (`/health`) fails and Cloud Run keeps the previous revision serving.
- Health check: `GET /health`, 200, same path and behavior as Go (the deploy workflow's smoke test needs no change).

## Promotion checklist

Merging the first release PR (api `4.0.0`) builds `ghcr.io/davidcharbonnier/alacarte-api:4.0.0` from `apps/api`, deploys staging, smoke-tests it, then waits for the `prod` approval.

1. **This PR merged.** The breaking marker is the `BREAKING CHANGE:` footer of its `ci(api)!` commit (the repo merges by rebase, so commit messages are what release-please reads, not the PR title). release-please then rewrites the open release PR #106 (api 3.1.0, Go) **in place**: same branch, it becomes `chore(release): release api 4.0.0`. Do not close it. Check that it says `4.0.0` and lists `apps/api/Cargo.toml` and the root `Cargo.lock` (`version = "4.0.0"` for package `api`) before merging. Its changelog also lists older Go-era commits (release-please walks past the pre-monorepo `api-v3.0.0` commit): trim `apps/api/CHANGELOG.md` and the release body by hand if you want shorter notes.
2. Backup, baseline and env done on **staging** (above). Optional: test before the release PR. Actions → `Deploy API` → environment `staging`, version `pr-<PR number>.<n>` (the image in this PR's `PR snapshot` comment). Beware: the API migrates on start, so this applies the PR's migrations to the staging DB (a PR changed or dropped afterwards can block the next staging deploy). Run it from `master` (a workflow must be on the default branch to be dispatched).
3. Merge the release PR. Staging deploys `4.0.0`. Check the run's `Smoke test /health`.
4. **Manual test against staging** (mobile app and admin pointed at the staging API). Admin: the staging alias `https://staging.<PAGES_PROJECT>.pages.dev`. Mobile: an APK built with the staging service URL as `EXPO_PUBLIC_API_BASE_URL` (a PR snapshot APK takes it from the `staging` environment's `CLIENT_API_BASE_URL`; the Flutter APK needs `API_BASE_URL` the same way):
   - Sign in with Google, existing user: no new profile screen, the old session token still works
   - New user: complete the profile, display-name check, unique name conflict
   - Browse each item type: list, filter, sort, search, pagination, detail
   - Create, edit, delete an item; image upload (JPEG, PNG, one over 5 MiB, one phone photo with EXIF rotation); the image opens in the app; delete the image
   - Create, edit, delete a rating; re-rate the same item after deleting; share a rating; hide it; bulk private; bulk unshare; community stats
   - Privacy: a second user cannot read another user's rating or edit another's item
   - Admin: sign in, user list, promote and demote, delete-impact, schema create, update and delete, item seed (URL and file), validate
   - Admin and web in a browser: no CORS error in the console on any call (`Network Error` at login means `ALLOWED_ORIGINS`)
   - Existing images from before the cutover still load
5. **Roll back staging if anything is red** (below) and fix forward; do not approve prod.
6. Approve the `prod` deploy of `deploy-api-prod`. Check `Smoke test /health`, then repeat a short pass (sign in, one item list, one rating, one image) on the real mobile app and admin.
7. Watch Cloud Run logs (JSON, `severity`) for 10 minutes. Soak is over: `legacy/api-go` was deleted in plan PR 4.2 (#76).

## Rollback

Pick the fastest that fits. No database action is needed in either case.

**A. Previous Cloud Run revision (seconds).** Works while the Go revision still exists:

```bash
gcloud run services update-traffic alacarte-api --region <REGION> --to-revisions=<GO_REVISION>=100
# staging: alacarte-api-staging
```

The pin stays: later deploys (the workflow too) create their revision with no traffic, and their `/health` smoke test still passes because Go answers. After a pinned rollback, go forward only with `gcloud run services update-traffic <service> --region <REGION> --to-latest`.

**B. Redeploy the Go image with the workflow.** Actions → `Deploy API` → environment `prod` (approval), version `3.0.0`. It deploys `ghcr.io/davidcharbonnier/alacarte-api:3.0.0` (through the Artifact Registry `ghcr` remote repository) and smoke-tests `/health`. Staging first if there is time. Use `go-final` if `3.0.0` went missing. The Go source for debugging is at tag `api-v3.0.0` (`git checkout api-v3.0.0`).

**After a rollback:**

- Cloud Run env stays as Rust needed it (Go ignores the extra variables).
- Do not merge or re-run release PRs until the cause is fixed: the next `api` release re-points `latest` and deploys Rust on staging and prod (with no traffic while a revision pin from A is in place: see A).
- File an issue; keep the Neon backup branch until the fix is in prod.

**Last resort, data damage:** restore the Neon branch `pre-rust-cutover` (or point-in-time restore) and redeploy Go (B). Everything written after the backup is lost: prefer fixing forward.
