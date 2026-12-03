# packages/ui — Shared shadcn/ui + Tailwind package

## Purpose

`@alacarte/ui`: shadcn/ui components and Tailwind v4 theme tokens shared by `apps/web` and `apps/admin`.

## Ownership

- Code: `packages/ui/`
- Consumers declare `"@alacarte/ui": "workspace:*"` in `dependencies`
- Web only (DOM, Radix, `react-dom` peer): `apps/mobile` (React Native) must not consume it. Its `src/theme.ts` mirrors the tokens of `src/styles.css` by hand, so change both together until a platform-neutral tokens file exists

## Local Contracts

- Source-only: no build step, exports point at `.ts`/`.tsx`/`.css`; the consumer's bundler compiles them
- Exports: `@alacarte/ui/styles.css`, `@alacarte/ui/lib/utils` (`cn`), `@alacarte/ui/components/<name>` (one file per shadcn component in `src/components/`)
- `src/styles.css` is the Tailwind "preset" (v4 is CSS-first): `@import 'tailwindcss'`, `@source` for this package, shadcn semantic tokens (`--background`, `--primary`, …) on `:root` and `.dark`, mapped by `@theme inline`. Palette = M3 tokens from the deep purple seed (primary/surface/outline, plus M3 container roles), plus `--community`, `--personal`, `--recommendation` (rating badges: community, own grade, ratings from others) and `--success`, `--warning`, `--info` with their `-foreground` (semantic fills: toasts, DSN-01; light and dark, same values as the matching colours in `apps/mobile/src/theme.ts`). Dark mode = `.dark` class on `<html>`
- Consumer setup: depend on `tailwindcss` and `@tailwindcss/vite` (plugin in `vite.config.ts`), then `import '@alacarte/ui/styles.css'` once in the entry. Tailwind is a peer dependency, never bundled here
- Components: `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `radio-group`, `select`, `separator`, `skeleton`, `sonner`, `switch`, `table`, `tabs`, `textarea`, `tooltip`
- Radix primitives come from the single `radix-ui` dependency; `sonner` is the only non-Radix component library
- `sonner` exports `Toaster` and `toast`: mount `<Toaster />` once in the app root, surface colors come from the CSS tokens (no `next-themes`); toasts are solid fills per type (success green, error and warning orange, loading and info blue) through `toastOptions.classNames`, which set sonner's `--normal-*` variables from the semantic tokens (`apps/admin` does not mount the `Toaster`); apps/web wraps `toast` in `notify` (`src/lib/toast.ts`) for the durations and the `Dismiss` action; `theme` defaults to `system` (matches web), pass `theme` when `.dark` is toggled by hand. Wrap the app in `TooltipProvider` (from `tooltip`) once so tooltips work
- `DialogContent` takes `closeLabel` (default `Close`) for the localized aria-label of its close button
- Icons: components use `lucide-react` (a dependency here); consumers add it too when they render icons
- Components import `cn` by relative path (`../lib/utils`), never `@/…`: consumers map `@` to their own `src`

## Work Guidance

- Add a component: `pnpm dlx shadcn@latest add <name>` from `packages/ui` (`components.json`), then rewrite every `@/…` import (`@/lib/utils`, `@/components/*`) to a relative path, run `pnpm biome check --write packages/ui`
- Change colors only via the tokens in `src/styles.css`; no hex or palette classes in components
- Keep the `@/*` path in `tsconfig.json`: the shadcn CLI reads it

## Verification

- `pnpm turbo typecheck lint --filter=@alacarte/ui` from the repo root
- Consumption check: a workspace Vite app with `@tailwindcss/vite` importing `styles.css` and a component builds, and its CSS has the component's utilities and the `.dark` tokens

## Child DOX Index

No children.
