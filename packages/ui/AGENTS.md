# packages/ui — Shared shadcn/ui + Tailwind package

## Purpose

`@alacarte/ui`: shadcn/ui components and the Tailwind v4 preset (over `@alacarte/tokens`) shared by `apps/web` and `apps/admin`. Its Storybook is `packages/storybook`.

## Ownership

- Code: `packages/ui/`
- Consumers declare `"@alacarte/ui": "workspace:*"` in `dependencies`
- Web only (DOM, Radix, `react-dom` peer): `apps/mobile` (React Native) must not consume it: its twin is `packages/ui-native` (same component names and props). the screens use it since ds.9 (#268)

## Local Contracts

- Source-only: no build step, exports point at `.ts`/`.tsx`/`.css`; the consumer's bundler compiles them
- Exports: `@alacarte/ui/styles.css`, `@alacarte/ui/lib/<name>` (`utils` with `cn`, `link` with the `LinkComponent` type), `@alacarte/ui/components/<name>` (one file per shadcn component in `src/components/`)
- `src/styles.css` is the Tailwind "preset" (v4 is CSS-first): `@import 'tailwindcss'`, `@alacarte/tokens/fonts.css` (self-hosted Fraunces and Figtree) and `@alacarte/tokens/theme.css` (the Sage & Terracotta tokens on `:root` and `.dark`, mapped by `@theme inline`; see `packages/tokens/AGENTS.md`), `@source` for this package, the `dark` variant and the base layer (`h1`–`h3` in `font-serif`). Dark mode = `.dark` class on `<html>`. No color is defined here
- `accent` is terracotta, not a hover color: hover and focus states use `secondary` (outline and ghost `Button`, menu and select items); `Alert variant="warning"` and warning toasts use `warning`/`warning-foreground` (amber), error toasts `destructive`
- Consumer setup: depend on `tailwindcss` and `@tailwindcss/vite` (plugin in `vite.config.ts`), then `import '@alacarte/ui/styles.css'` once in the entry. Tailwind is a peer dependency, never bundled here
- Components: `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `input`, `label`, `popover`, `radio-group`, `select`, `separator`, `skeleton`, `sonner`, `switch`, `table`, `tabs`, `textarea`, `tooltip`; `sheet`; own components `chip`, `color-picker`, `icon-picker`, `type-icon`, `type-badge`, `star-rating`, `star-input`, `rating-badge`, `item-thumb`, `item-card`, `filter-bar`, `filter-chip`, `state-panel`, `illustration`, `logo-mark`, `share-sheet`, `image-lightbox`, `page-header`, `app-shell`
- `Button` and `Chip` are pills (`rounded-full`) at every size; `Button size="sm"` (h-9) is the compact one for admin tables and forms. `Chip pressed` is the toggle pill (filters, field choices). `FilterBar` takes `leading` (tabs: above the controls on phones, left of them from `md`) and `trailing` (after the toggle); `ImageLightbox` takes `className` for the thumbnail image (the item detail hero). An empty star is `text-input` (3:1)
- Item types: `type-icon.tsx` holds `TYPE_ICONS` (one entry per name of `packages/tokens/icons.json`), `TYPE_COLORS` (from `type-colors.json`) and `TypeIcon` (`icon` name, `color` name, `size` px, `tile` for the tinted tile, `theme` to force one theme in previews). The colour is two CSS variables (`--type-light`, `--type-dark`) read through `text-(color:--type-light) dark:text-(color:--type-dark)`, so it follows the `.dark` class; `typeColorVars` + `TYPE_COLOR_CLASS` do the same for text. Unknown icon → help icon, unknown colour → muted foreground. `IconPicker` (popover, search, radio grid: arrows move and select, Enter, Escape or a click closes) and `ColorPicker` (swatch radio group plus a light and a dark preview on `PREVIEW_SURFACE`, the two `--card` values, checked by `type-icon.test.ts`)
- Own item and shell components (ds.4) are presentational: every string and every icon comes in as a prop (no i18n, no router), and links take a `linkComponent` prop (`LinkComponent`, default `'a'`) so the app injects its router link. Names and props match `packages/ui-native`; intended differences are in the parity table (`docs/architecture/design-system-plan.md`, Components). `AppShell`: skip link first, sidebar from `xl`, icon rail with tooltips from `md`, `tabs` bottom bar below `md`, `search` and `actions` in the top bar, `aside` right column from `xl`. `Sheet` is a Radix dialog with `side` `left`, `right`, `bottom` or `responsive` (default: bottom on phones, right from `md`). `ColorPicker` needs a `value` and a required `labels` prop (a name per colour and the two preview captions); `IconPicker` takes a required `labels` prop (every string, including one name per icon; search matches that name accent-insensitively and the lucide name) and also moves a row up or down with the arrow keys
- `Illustration` (`name`, `icon`, `color`, `size`) draws `@alacarte/tokens/illustrations.json` as an inline SVG on `var(--token)` (the `type` paint is `currentColor`, set by `TYPE_COLOR_CLASS` or terracotta) and `TypeIcon` in the drawing's slot; always `aria-hidden`. `StatePanel` takes `illustration`, `typeIcon`, `typeColor` (or a small `icon`), `title`, `body`, `action`, `error`. `LogoMark` (`size`) is the placeholder brand mark (`à` on a sage tile; the favicon files are `apps/web/public/favicon.svg` and `apps/admin/public/favicon.svg`). Web and native parity table: `docs/architecture/design-system-plan.md` (Components)
- Motion: `styles.css` has one global `prefers-reduced-motion` rule that cuts animations and transitions, so components need no `motion-reduce:` utilities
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

- `pnpm turbo typecheck lint test --filter=@alacarte/ui` from the repo root (`vitest`: registry against `icons.json`, preview surfaces against `theme.css`, unknown-icon fallback, `IconPicker` search and translated labels, `ColorPicker` translated labels, `AppShell` landmarks and skip link, `ItemCard` link)
- Stories of new or changed components go in `packages/storybook` (see its AGENTS.md)
- Accessibility, as CI runs it (axe on every story, light and dark): once `pnpm --filter @alacarte/storybook exec playwright install --with-deps --only-shell chromium`, then `pnpm turbo test --filter=@alacarte/storybook`
- Consumption check: a workspace Vite app with `@tailwindcss/vite` importing `styles.css` and a component builds, and its CSS has the component's utilities and the `.dark` tokens

## Child DOX Index

No children. Tokens: `packages/tokens/AGENTS.md`; stories: `packages/storybook/AGENTS.md`.
