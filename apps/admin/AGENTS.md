# apps/admin — Vite + React SPA

## Purpose

SPA admin panel for the À la carte platform. Provides user management, item CRUD, schema management, bulk operations, and dashboard views for administrators.

## Ownership

- Code: `apps/admin/`
- Docs: `docs/admin/`
- Release tag: `admin-v*` (release-please, see root `AGENTS.md` Versioning)
- Deploy artifact: static `dist/` bundle (built by CI with `VITE_*` vars baked at build time; deployed to Cloudflare Pages by `.github/workflows/deploy-admin.yml`: PR previews, `staging` alias, production — no Docker image)

## Local Contracts

- Framework: Vite + React 19 + TypeScript (strict), Tailwind v4 + shadcn/ui from `@alacarte/ui` (`packages/ui`)
- Design system: semantic tokens from `@alacarte/ui/styles.css` (M3 palette from the deep purple seed, parity with Flutter client); components imported per file from `@alacarte/ui/components/<name>`. Token classes only — no hex, no palette classes, no MUI/Emotion. Missing component → add it to `packages/ui`. Link buttons use `Button asChild` + typed `Link`
- Shell: fixed header + permanent sidebar on `bg-popover`/`bg-card` — see `src/components/layout/app-shell.tsx`
- Routing: TanStack Router (file-based via `@tanstack/router-plugin`); route files in `src/routes/`, page components in `src/pages/` (router-agnostic, receive params as props)
- Auth: `@react-oauth/google` → `POST /auth/google` → JWT in `sessionStorage` → Axios interceptor. Admin check via `GET /api/auth/check-admin` post-login
- Data fetching: TanStack Query v5
- Forms: React Hook Form + Zod validation
- Icons: `lucide-react` via a curated registry in `src/lib/icons/icon-registry.ts` (no namespace import); stored schema icon names stay the legacy Material names
- Config-driven architecture: item types defined via backend schema registry at runtime
- Generic components: shared UI for all item types (table, detail, delete impact, seed form)
- Route pattern: `/items/:itemType`, `/schemas`, `/users`
- Environment: `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID` (baked in at build time, not runtime)

## Work Guidance

- Adding a new icon: extend `ICON_OPTIONS` and `ICON_MAP` in `src/lib/icons/icon-registry.ts` together
- Adding a route: create `src/routes/_dashboard.<segment>.tsx` exporting `createFileRoute(...)` (a `delete`/action page beside a detail route needs the `$id_` escape, e.g. `_dashboard.users.$id_.delete.tsx`, because the detail route has no `<Outlet />`); create `src/pages/<name>.tsx` with props-only signature
- API client: `src/lib/api/client.ts` (base), `src/lib/api/schema-api.ts`, `src/lib/api/users.ts`
- Schema context: `src/lib/context/schema-context.tsx` provides schema data to components
- Components: `src/components/shared/` — reusable generic components; `src/components/layout/` — `app-layout.tsx`, `app-shell.tsx` (sidebar and header live in the shell)
- Theme: tokens in `packages/ui/src/styles.css`; light/dark toggle in `src/theme-context.tsx`; `getAccentColor` lives in `icon-registry.ts`
- Auth: `src/lib/auth/auth-context.tsx` + `src/lib/auth/auth-guard.ts` (TanStack Router `beforeLoad`)

## Verification

- `pnpm biome check` from the repo root (admin `lint` script runs `biome check .`)
- `pnpm turbo build typecheck --filter=@alacarte/admin` from the repo root (`build` is Vite only; type errors come from `typecheck`)
- `pnpm --filter @alacarte/admin dev` — Vite dev server with HMR
- `pnpm --filter @alacarte/admin preview` — serve the built `dist/` locally

## Child DOX Index

No children. Flat structure under `apps/admin/`.
