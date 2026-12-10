# packages/ui — Shared shadcn/ui + Tailwind package

## Purpose

`@alacarte/ui`: shadcn/ui components and the Tailwind v4 preset (over `@alacarte/tokens`) shared by `apps/web` and `apps/admin`. Its Storybook is `packages/storybook`.

## Ownership

- Code: `packages/ui/`
- Consumers declare `"@alacarte/ui": "workspace:*"` in `dependencies`
- Web only (DOM, Radix, `react-dom` peer): `apps/mobile` (React Native) must not consume it: its twin is `packages/ui-native` (same component names and props). `apps/mobile/src/theme.ts` still holds the old M3 purple by hand until ds.9 (#268) moves the screens onto `packages/ui-native`

## Local Contracts

- Source-only: no build step, exports point at `.ts`/`.tsx`/`.css`; the consumer's bundler compiles them
- Exports: `@alacarte/ui/styles.css`, `@alacarte/ui/lib/utils` (`cn`), `@alacarte/ui/components/<name>` (one file per shadcn component in `src/components/`)
- `src/styles.css` is the Tailwind "preset" (v4 is CSS-first): `@import 'tailwindcss'`, `@alacarte/tokens/fonts.css` (self-hosted Fraunces and Figtree) and `@alacarte/tokens/theme.css` (the Sage & Terracotta tokens on `:root` and `.dark`, mapped by `@theme inline`; see `packages/tokens/AGENTS.md`), `@source` for this package, the `dark` variant and the base layer (`h1`–`h3` in `font-serif`). Dark mode = `.dark` class on `<html>`. No color is defined here
- `accent` is terracotta, not a hover color: hover and focus states use `secondary` (outline and ghost `Button`, menu and select items); `Alert variant="warning"` and warning toasts use `warning`/`warning-foreground` (amber), error toasts `destructive`
- Consumer setup: depend on `tailwindcss` and `@tailwindcss/vite` (plugin in `vite.config.ts`), then `import '@alacarte/ui/styles.css'` once in the entry. Tailwind is a peer dependency, never bundled here
- Components: `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `radio-group`, `select`, `separator`, `skeleton`, `sonner`, `switch`, `table`, `tabs`, `textarea`, `tooltip`; own components `chip`, `color-picker`, `icon-picker`, `type-icon`
- `Button` and `Chip` are pills (`rounded-full`) at every size; `Button size="sm"` (h-9) is the compact one for admin tables and forms. `Chip pressed` is the toggle pill (filters, field choices)
- Item types: `type-icon.tsx` holds `TYPE_ICONS` (one entry per name of `packages/tokens/icons.json`), `TYPE_COLORS` (from `type-colors.json`) and `TypeIcon` (`icon` name, `color` name, `size` px, `tile` for the tinted tile, `theme` to force one theme in previews). The colour is two CSS variables (`--type-light`, `--type-dark`) read through `text-(color:--type-light) dark:text-(color:--type-dark)`, so it follows the `.dark` class; `typeColorVars` + `TYPE_COLOR_CLASS` do the same for text. Unknown icon → help icon, unknown colour → muted foreground. `IconPicker` (popover, search, radio grid: arrows move and select, Enter, Escape or a click closes) and `ColorPicker` (swatch radio group plus a light and a dark preview on `PREVIEW_SURFACE`, the two `--card` values, checked by `type-icon.test.ts`)
- Radix primitives come from the single `radix-ui` dependency; `sonner` is the only non-Radix component library
- `sonner` exports `Toaster` and `toast`: mount `<Toaster />` once in the app root, surface colors come from the CSS tokens (no `next-themes`); toasts are solid fills per type (success green, error crimson, warning amber, loading and info blue) through `toastOptions.classNames`, which set sonner's `--normal-*` variables from the semantic tokens (`apps/admin` does not mount the `Toaster`); apps/web wraps `toast` in `notify` (`src/lib/toast.ts`) for the durations and the `Dismiss` action; `theme` defaults to `system` (matches web), pass `theme` when `.dark` is toggled by hand. Wrap the app in `TooltipProvider` (from `tooltip`) once so tooltips work
- `DialogContent` takes `closeLabel` (default `Close`) for the localized aria-label of its close button
- Icons: components use `lucide-react` (a dependency here); consumers add it too when they render icons
- Components import `cn` by relative path (`../lib/utils`), never `@/…`: consumers map `@` to their own `src`

## Work Guidance

- Add a component: `pnpm dlx shadcn@latest add <name>` from `packages/ui` (`components.json`), then rewrite every `@/…` import (`@/lib/utils`, `@/components/*`) to a relative path, run `pnpm biome check --write packages/ui`
- Change colors only via the tokens in `packages/tokens/theme.css`; no hex or palette classes in components
- Keep the `@/*` path in `tsconfig.json`: the shadcn CLI reads it

## Verification

- `pnpm turbo typecheck lint test --filter=@alacarte/ui` from the repo root (`vitest`: registry against `icons.json`, preview surfaces against `theme.css`)
- Stories of new or changed components go in `packages/storybook` (see its AGENTS.md)
- Consumption check: a workspace Vite app with `@tailwindcss/vite` importing `styles.css` and a component builds, and its CSS has the component's utilities and the `.dark` tokens

## Child DOX Index

No children. Tokens: `packages/tokens/AGENTS.md`; stories: `packages/storybook/AGENTS.md`.
