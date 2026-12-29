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
- Favicon: `public/favicon.svg` (placeholder mark, `index.html` links it)
- Design system: semantic tokens from `@alacarte/ui/styles.css` (Sage & Terracotta from `@alacarte/tokens`, Fraunces + Figtree, the same as web and mobile); components imported per file from `@alacarte/ui/components/<name>`. Token classes only — no hex, no palette classes, no MUI/Emotion. Missing component → add it to `packages/ui`. Link buttons use `Button asChild` + typed `Link`
- Shell: one `nav` sidebar on `bg-card`, an icon rail below `xl` (tooltips give the names) and a labelled 240 px sidebar from `xl`; brand, Dashboard, item types (`TypeIcon`), Users, Schemas, then account menu and theme toggle; below `md` the sidebar is a left `Sheet` drawer opened from a top bar menu button (closes on navigation), otherwise no top header; skip link to `#main`. Active link = `data-[status=active]` — see `src/components/layout/app-shell.tsx`
- Routing: TanStack Router (file-based via `@tanstack/router-plugin`); route files in `src/routes/`, page components in `src/pages/` (router-agnostic, receive params as props)
- Auth: `@react-oauth/google` → `POST /auth/google` → JWT in `sessionStorage` → `openapi-fetch` middleware (`Authorization` header, 401 clears the token and goes to `/login`). Admin check via `GET /api/auth/check-admin` post-login
- Data fetching: `@alacarte/api-client` (`$api` = openapi-react-query on TanStack Query v5, `client` = openapi-fetch) typed from the committed `openapi.json`. No hand-written API calls or response types: use `$api.useQuery/useMutation('<method>', '<path>')` and `components['schemas'][...]`. A failed call throws the `{ error }` body (use `errorMessage`)
- Dynamic item fields: `@alacarte/domain` (`SchemaField`, `displayValue`) renders values. Admin has no item create/edit form, so no client validation (the server validates seed/validate)
- Localized schemas (i18n plan PR B): schema texts are `{fr, en}` maps; admin shows them with `localized(text, i18n.language)` and edits them with `LocalizedInput` (`src/components/shared/localized-input.tsx`, one input per `@alacarte/i18n` language, side by side). The editor (`src/pages/schema-editor.tsx`) has a Groups card (saved together with the fields in one request; a new group has a `temp` id the fields point at and gets its key on save: the body sends it as `temp_key` and the API swaps it), a group picker and an FR/EN option list per select/enum field (the slug of a saved option is an input: an edit sets `was` and the body sends `renames`, the API rewrites the items; a new one gets its slug from the API). Removing an option or making a field required opens `SchemaChangesDialog` (`src/components/shared/schema-changes-dialog.tsx`) which collects the body's `replacements` and `defaults`; the API rewrites the items in the update transaction. The editor's error toast stays until closed (the API's refusal of an update that would create duplicates names the items); the success one closes after 3 s. `SchemaListPage` also has a create dialog and an import dialog (`ImportSchemaForm`: JSON text or file), both posted as `POST /admin/schemas`, API errors shown in the dialog. The item seed example uses an option slug for select fields
- i18n: `@alacarte/i18n` through `react-i18next` (`I18nextProvider` in `src/main.tsx`, instance in `src/lib/i18n.ts`, `auto|fr|en` preference in `localStorage` `language` through `@alacarte/i18n/browser` (shared with web), picked in the account menu, `<html lang>`). No hard-coded user-facing string: `t('key')` with a key in both catalogs (admin-only copy is `admin.*`), `Trans` for markup, `timeAgo` and `toLocale*String(i18n.language)` for dates. API messages stay as sent
- Forms: React Hook Form + Zod validation
- Item-type icons and colours: stored as a lucide name and a colour token name (`packages/tokens`); rendered with `TypeIcon`, edited with `IconPicker` and `ColorPicker`, all from `@alacarte/ui/components/*`. No admin icon map; `IconPicker` strings come from `useIconPickerLabels` (`src/lib/icon-picker-labels.ts`, keys `admin.iconPicker.*` and `admin.icon.<name>`), `ColorPicker` strings from `useColorPickerLabels` (`src/lib/color-picker-labels.ts`, keys `admin.colorPicker.*` and `admin.color.<name>`). Other icons: `lucide-react` named imports
- Density: tables and forms use `Button size="sm"` and `py-2` rows where a screen is table-heavy; buttons and chips are pills (`rounded-full`) at every size
- Config-driven architecture: item types defined via backend schema registry at runtime
- Generic components: shared UI for all item types (table, detail, delete impact, seed form)
- Route pattern: `/items/:itemType`, `/schemas`, `/users`
- Environment: `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID` (baked in at build time, not runtime). The Rust API sends no CORS headers yet, so a browser on another origin needs a proxy in front of it

## Work Guidance

- Adding an item-type icon or colour: `packages/tokens` JSON + `apps/api/src/schemas/rules.rs` (see `packages/tokens/AGENTS.md`), then `TYPE_ICONS` in `packages/ui/src/components/type-icon.tsx` (a test checks it against the JSON)
- Adding a string: add the key to `packages/i18n` `en.json` and `fr.json` (see `packages/i18n/AGENTS.md`), never inline text in JSX, `aria-label`, `placeholder` or `title`
- Adding a route: create `src/routes/_dashboard.<segment>.tsx` exporting `createFileRoute(...)` (a `delete`/action page beside a detail route needs the `$id_` escape, e.g. `_dashboard.users.$id_.delete.tsx`, because the detail route has no `<Outlet />`); create `src/pages/<name>.tsx` with props-only signature
- API client: `src/lib/api/client.ts` only (`client`, `$api`, auth/401 middleware, `errorMessage`, router ref). Invalidate with the key prefix `['get', '<path>']`, e.g. `['get', '/api/items/{type}']`; set cache with `$api.queryOptions(...).queryKey`. A route missing or wrong in the spec is fixed in `apps/api` (utoipa) and regenerated (`pnpm turbo run generate`), never typed by hand
- Schema context: `src/lib/context/schema-context.tsx` provides schema data to components
- Components: `src/components/shared/` — reusable generic components; `src/components/layout/` — `app-layout.tsx`, `app-shell.tsx` (sidebar and header live in the shell)
- Theme: tokens in `packages/tokens/theme.css`; light/dark toggle in `src/theme-context.tsx`
- Auth: `src/lib/auth/auth-context.tsx` + `src/lib/auth/auth-guard.ts` (TanStack Router `beforeLoad`)

## Verification

- `pnpm biome check` from the repo root (admin `lint` script runs `biome check .`)
- `pnpm turbo build typecheck --filter=@alacarte/admin` from the repo root (`build` is Vite only; type errors come from `typecheck`)
- `pnpm --filter @alacarte/admin dev` — Vite dev server with HMR
- `pnpm --filter @alacarte/admin preview` — serve the built `dist/` locally

## Child DOX Index

No children. Flat structure under `apps/admin/`.
