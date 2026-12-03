# packages/contract-tests — API contract suite

## Purpose

`@alacarte/contract-tests`: one vitest HTTP suite run against both API implementations, the Go image (`legacy/api-go`) and the Rust image (`apps/api`). It defines what "parity" means for the Rust port (plan phase 3): every test is derived from the real Go behaviour (routes, status codes, payloads, auth, errors).

## Ownership

- Code: `packages/contract-tests/`
- CI: job `contract` in `.github/workflows/ci.yml` (matrix `go`, `rust`)
- Plan: `docs/architecture/overhaul-plan.md` (PR 2.3, phase 3)

## Local Contracts

- The Go target must pass completely. A Go failure is a suite bug or a Go regression, never an entry in the gap list
- Rust is a skeleton, so unmet Rust tests are listed in `src/rust-gaps.ts`. Key = suite name (first argument of `suite()`), value = exact test titles, or a prefix ending in `*` (`'*'` = the whole suite; `'PUT /api/rating/:id*'` = every test of one route)
- On the Rust target a listed test runs as an expected failure. If it passes, the run fails with `now passes on rust: remove "<entry>"`. An entry that matches no test fails its suite (checked on both targets), so renames and deletions cannot leave dead entries
- Phase 3 PRs: implement the route in `apps/api`, run `CONTRACT_TARGET=rust pnpm --filter @alacarte/contract-tests contract`, delete the entries that now fail with `now passes on rust`, and commit. Narrow a `'*'` entry to the remaining titles when only part of a suite is done. The list is empty when parity is reached; phase 4 then removes the Go target (`CONTRACT_TARGET`, the `go` matrix entry, `rust-gaps.ts`, `src/suite.ts`)
- Tests use `suite(name, (test) => ...)` from `src/suite.ts`, not `describe`/`it`. The first argument names the gap key. `test.rustOnly(title, fn)` pins a deliberate difference from Go: it runs on Rust and is skipped on Go (list the difference under "Not asserted")
- Tests send raw HTTP with `call()` (`src/http.ts`). `packages/api-client` only describes `/health` so far: only the health test uses the typed client. Move tests to it as the Rust spec grows
- Auth: HS256 JWTs are minted in the test with `JWT_SECRET_KEY` and the Go claims (`user_id`, `email`, `display_name`, issuer `alacarte-api`). Users are inserted directly in Postgres (`src/auth.ts`) because Google sign-in cannot run in a test. The suite therefore needs `DATABASE_URL`
- Image tests create the schema through the API and insert the item in Postgres (`insertItem`), so they do not depend on the item routes; `image.test.ts` checks the stored object by fetching `image_url` (host `localhost:9000` must reach the RustFS port) and measures JPEG dimensions with `src/jpeg.ts`. `src/jpeg.ts` holds a 120x100 JPEG with EXIF orientation 6 for the orientation test
- The database is shared by every test and across runs: fixtures use random names, assertions filter on them, nothing deletes data. Reruns on the same database must pass
- Assert only what both implementations must honour. Status and `{error}` text are asserted where Go defines them. Bind failures (text/plain bodies from Gin) assert the status only
- `src/*.test.ts` are unit tests of the harness (project `unit`, run by `pnpm turbo run test`, no server). `tests/*.test.ts` are contract tests (project `contract`, need a running API)

### Environment

| Variable | Default | Used for |
|---|---|---|
| `CONTRACT_TARGET` | required: `go` or `rust` | selects gap handling |
| `API_URL` | `http://localhost:8080` | API under test |
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/postgres` | fixture inserts (same database the API uses) |
| `JWT_SECRET_KEY` | `contract-test-secret` | must equal the API's `JWT_SECRET_KEY` |
| `INITIAL_ADMIN_EMAIL` | `initial-admin@contract.test` | must equal the API's `INITIAL_ADMIN_EMAIL` |

`compose.yaml` starts Postgres, RustFS (S3-compatible; both APIs check the image bucket on startup, `storage-init` creates it and makes it public-read so the image tests can fetch stored URLs) and `${API_IMAGE}` with the matching values. Keep its `environment` block and this table in sync.

### Not asserted (Go behaviour that is wrong or unsafe to freeze)

Phase 3 decides these. Do not copy them into the Rust API without a decision.

- `DELETE /admin/user/:id` returns 500 `Failed to delete user` for an existing user (checked on a user without data) and the user stays. Only the 404 for an unknown user is asserted. The Rust API deletes the user (decided in PR 3.1)
- `POST /api/rating/new` with `grade: 0` returns 400 (Gin `required` binding) but the rating is persisted. Only the 400 is asserted. The Rust API writes nothing (decided in PR 3.4)
- `PATCH /api/user/me` with a display name already taken returns 500 `Failed to update user` (unhandled unique violation; `POST /profile/complete` answers 409). Only an error status and an unchanged name are asserted. The Rust API answers 409 (decided in PR 3.1)
- Re-rating an item after deleting the rating returns 400 (`SQLSTATE 23505` text in `error`): the soft-deleted row still holds the `(user_id, item_id)` unique index (issue #179, a production bug). The Rust API fixes it with a partial unique index (`0002_ratings_unique_live.sql`); `test.rustOnly` pins the re-rate and the clean `You have already rated this item` 400 for a live duplicate. The shared tests assert only the 400 and an `error` string. Drop the `rustOnly` wording with the Go target
- `previous_connections` is `null` instead of `[]` when empty on `GET /api/users/shareable`: the test accepts both. The Rust API sends `[]`
- Schema writes with a value too long for a column (name over 50 characters, color over 7...) fail in the database: 400 `Failed to create schema` on create, 500 `Failed to update schema` on update. The Rust API fails the same way; not asserted
- `PUT /admin/schemas/:type` answers `Settings updated` for an unchanged `unique_fields` list of two or more (compares compact JSON with jsonb text), and `POST /admin/schemas` returns `ID: 0` next to `id`. Rust copies both; not asserted
- `POST /api/items/:type/:id/image` with a WebP file returns 400 `failed to decode image: image: unknown format` (the decoder is not registered) although WebP is advertised as allowed. The Rust API stores it
- A schema with a field named `image_url` lets item create/update write the `image_url` column (Go `query_builder.go`), and `DELETE /api/items/:type/:id/image` then deletes the object that URL names, owned by someone else or not. Not asserted; the Rust API never writes the column from the item routes (decided in PR 3.3)
- Seed and validate `url` mode (Go reads a local path or fetches any URL) is not covered; only `data` mode is. The Rust API fetches only public `http(s)` hosts (decided in PR 3.3). Search through a `searchable` field (Go returns every item that has a value there) and the exact text of a seed validation error (Go prints a Go struct dump) are not asserted either
- Item tests insert ratings and sharings with `insertRating`, not through `/api/rating/*`
- `PUT /api/rating/:id/share` and `/hide` answer with full user rows (email, Google id, admin flag), share accepts any user id, and `PUT /api/rating/bulk/unshare/:userId` names any live user. The Rust API limits all three; deleting a rating also leaves its `rating_viewers` rows in Go, and Rust removes them (decided in PR 3.4): `test.rustOnly` pins them, so they are skipped on Go
- `Rating.item` is always the zero stub in Go (`ID: 0`, empty `name`). Rust fills it with the real item on every route that returns a rating (decided in #116, decision D-05): the shared tests assert only the key shape, `test.rustOnly` tests assert the values and are skipped on Go. Remove the shape-only wording with the Go target
- Gin bind errors answer 400 with a JSON body under a `text/plain` content type
- Google sign-in success (`POST /api/auth/google` with a real token) is not covered; its error paths are

## Work Guidance

- A new or changed Go-observable behaviour: add the test first, check it on Go, add a gap entry if Rust lacks it
- Give each test a title that starts with the route (`METHOD /path ...`) so gap prefixes can target one route
- Keep helpers in `src/`; tests stay declarative
- Run locally:
  ```bash
  docker build -t alacarte-api-go:local legacy/api-go        # or: docker build -f apps/api/Dockerfile -t alacarte-api-rust:local .
  API_IMAGE=alacarte-api-go:local docker compose -f packages/contract-tests/compose.yaml up -d --wait
  CONTRACT_TARGET=go pnpm --filter @alacarte/contract-tests contract
  docker compose -f packages/contract-tests/compose.yaml down -v
  ```
- The API images are distroless, so the stack has no in-container API healthcheck; `tests/global-setup.ts` polls `/health` for 60 s

## Verification

- `pnpm turbo run lint typecheck test --filter=@alacarte/contract-tests` (harness only)
- Full: run the recipe above against both images. Go: all tests pass. Rust: pass through the gap list
- CI check names are `contract (go)` and `contract (rust)`. Require `contract-ok` (always runs, passes when `contract` passed or was skipped), not the matrix names: a matrix job skipped by its job-level `if` reports one unexpanded check, so the expanded names would block PRs that do not touch the API

## Child DOX Index

No children.
