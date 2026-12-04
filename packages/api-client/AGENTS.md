# packages/api-client — OpenAPI spec and generated TS client

## Purpose

`@alacarte/api-client`: the committed OpenAPI spec of the Rust API, TypeScript types generated from it, and a typed client (openapi-fetch + openapi-react-query) for web, admin, mobile and contract-tests.

## Ownership

- Code: `packages/api-client/`
- Docs: `docs/api/rust-api.md` (OpenAPI section)
- The spec's source is `apps/api` (`ApiDoc`, `openapi` binary); this package owns the committed outputs

## Local Contracts

- `openapi.json` and `src/schema.d.ts` are generated, committed and excluded from Biome. Never edit them by hand
- `pnpm turbo run generate` runs `@alacarte/api#openapi` (cargo, writes `openapi.json`), then `openapi-typescript` (writes `src/schema.d.ts`). Regenerating twice gives no diff
- `openapi.json` `info.version` is the `apps/api` crate version; release-please bumps it in the api release PR (`extra-files`), so never hand-edit it
- CI job `api` runs `generate` and fails if `packages/api-client` changes; it also triggers on edits to this package
- Source-only package (no build): `main`/`types`/`exports` point to `src/index.ts`
- API: `createApiClient(baseUrl)` returns `{ client, $api }` (openapi-fetch client, openapi-react-query hooks); types `paths`, `components`, `Middleware` (so apps can type `client.use` middleware without depending on `openapi-fetch`)
- `@alacarte/api-client/status` (`src/status.ts`): `statusMiddleware` adds the HTTP `status` to every error body, because openapi-react-query rejects a query with the bare body (CACHE-06, D-19; a non-JSON body, e.g. a proxy page, becomes `{ status }` so its text never reaches `error.error`). Opt-in per client (web and mobile register it; admin and contract-tests do not, so their error bodies stay as the API sends them). Its own entry point because it needs `Response`, which `@alacarte/domain` (no DOM lib) typechecks through the index. Tested in `src/status.test.ts`
- `@tanstack/react-query` is a peer dependency: the consumer provides the `QueryClientProvider`

## Work Guidance

- After any route or schema change in `apps/api`, run `pnpm turbo run generate` and commit both generated files
- Needs the Rust toolchain (`rust-toolchain.toml`) to regenerate

## Verification

- `pnpm turbo run lint typecheck test --filter=@alacarte/api-client`; drift: `pnpm turbo run generate && git diff --exit-code packages/api-client`

## Child DOX Index

No children.
