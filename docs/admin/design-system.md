# Admin Panel Design System

**Last Updated:** November 2026  
**Status:** Complete ✅

## Overview

Palette, fonts, tokens, the sidebar shell and the type pickers follow the [Design System Plan](/docs/architecture/design-system-plan.md) (admin pilot, ds.3).

The admin panel is built on **Tailwind CSS v4 and shadcn/ui components from the shared `@alacarte/ui` package** (`packages/ui`). Colors come from the semantic tokens (`--background`, `--primary`, …) defined once in `packages/tokens/theme.css` (imported by `packages/ui/src/styles.css`); the palette is **Sage & Terracotta** with **Fraunces** headings and **Figtree** body text, self-hosted. Dark mode is a `.dark` class on `<html>`.

**Related Documentation:**

- [Admin Authentication System](/docs/admin/authentication-system.md)
- [Admin Deployment](/docs/admin/deployment.md)
- [Backend Requirements](/docs/admin/backend-requirements.md)
- [Adding New Item Types](/docs/guides/adding-new-item-types.md)

---

## Setup

- `apps/admin` depends on `@alacarte/ui` (`workspace:*`), `tailwindcss` and `@tailwindcss/vite` (plugin in `vite.config.ts`).
- `src/main.css` imports `@alacarte/ui/styles.css` once; the entry imports `main.css`. Tailwind scans `apps/admin/src` automatically and `packages/ui` through the `@source` rule in `styles.css`.
- Components are imported one file per component: `import { Button } from '@alacarte/ui/components/button'`, `import { cn } from '@alacarte/ui/lib/utils'`.
- Needed component missing? Add it to `packages/ui` (see `packages/ui/AGENTS.md`), never inside the admin app.

## Theme Mode

`src/theme-context.tsx` provides `useThemeMode()` → `{ mode, toggle, setMode }`. The mode is persisted in `localStorage` under `theme` and applied as a `dark`/`light` class on `document.documentElement`. `index.html` sets the initial class before React mounts (saved value, else `prefers-color-scheme`).

## Color System

Use semantic token classes only (`bg-background`, `bg-card`, `bg-muted`, `bg-secondary`, `bg-accent`, `text-foreground`, `text-muted-foreground`, `text-primary`, `text-destructive`, `border-border`, …). No hex values and no palette classes (`bg-red-500`) in components. Change colors in `packages/tokens/theme.css`; `pnpm --filter @alacarte/tokens test` checks AA contrast of every pair in both themes.

| Token | Use |
|-------|-----|
| `background` / `foreground` | Page |
| `card` | Cards, sidebar |
| `popover` | Header, dialogs, menus |
| `muted` / `muted-foreground` | Tinted blocks, secondary text |
| `secondary` | Active nav item, icon tiles, hover and focus of menu items and ghost buttons |
| `accent` / `accent-soft` | Terracotta accent (share, highlights); never errors or warnings |
| `primary` | Sage: main actions, focus ring |
| `destructive` | Errors, delete actions (crimson, always with an icon) |
| `success` / `warning` / `info` | Solid fills with `-foreground`: toasts, `Alert variant="warning"` |
| `personal` / `recommendation` / `community` | Rating badges |

**Rules:**

- Item-type colours tint icons and indicators only (`TypeIcon`, its tile tint is `color-mix` of the icon colour); never a page background.
- No border-left stripes. The `ColorPicker` preview panes use the two `--card` values as literals (`PREVIEW_SURFACE`, test-checked) because a dark pane must show on a light page and the reverse.

## Components

Built from `@alacarte/ui`: `Alert`, `Avatar`, `Badge`, `Button`, `Card`, `Checkbox`, `Chip`, `ColorPicker`, `Dialog`, `DropdownMenu`, `IconPicker`, `Input`, `Label`, `Select`, `Skeleton`, `Table`, `Tabs`, `Tooltip`, `TypeIcon`.

- Shape: buttons, chips and badges are pills; `Button size="sm"` (h-9) is the compact size for tables and forms.
- Shell (`src/components/layout/app-shell.tsx`): one sidebar on `bg-card`. Below 1280 px it is a 64 px icon rail (names in tooltips), from 1280 px a 240 px sidebar with labels. Order: brand (Fraunces `à` on a sage tile), Dashboard, item types, Users, Schemas, account menu, theme toggle. The active link is a `secondary` pill with `aria-current="page"`; "Skip to content" is the first tab stop. Below 768 px the sidebar is a left drawer (`Sheet`) opened from a top bar menu button.

- Link buttons: `<Button asChild><Link to=… params=…>…</Link></Button>` (typed TanStack routes, never template-string `to`).
- Loading: `Spinner` / `PageSpinner` in `src/components/shared/spinner.tsx`; placeholders with `Skeleton`.
- Item tables use `Table` with server-side sort and pagination (`GenericItemTable`); there is no data-grid library.
- Layout with Tailwind utilities (`flex`, `grid`, `gap-*`, `p-*`).

## Item-Type Accents & Icons

Item types are **config-driven at runtime**: the backend schema registry supplies `schema.color` and `schema.icon` per type. Since API migration `0004` (ds.2) these are token names, a lucide icon name from `packages/tokens/icons.json` and a colour name from `packages/tokens/type-colors.json`; the API answers 400 to anything else. There is no hardcoded per-type colour list in the frontend.

### Shared registry (`@alacarte/ui/components/type-icon`)

- `TypeIcon` draws the icon in the type colour: `<TypeIcon icon={schema.icon} color={schema.color} size={20} tile />`. `tile` adds the tinted square (twice the icon size). Unknown icon → help icon, unknown colour → muted foreground.
- The colour has a light and a dark strong value (4.5:1 on background and card); `TypeIcon` follows the `.dark` class, nothing to pass.
- `TYPE_ICONS` is the only icon map (web uses it too). **Adding an icon:** JSON + `apps/api/src/schemas/rules.rs` (`packages/tokens/AGENTS.md`), then `TYPE_ICONS`; `pnpm turbo test --filter=@alacarte/ui` fails when they differ.

### Pickers (schema editor and create dialog)

- `IconPicker`: a button showing the chosen icon opens a popover with a search box and the 30 allowed icons. Type to filter (`wine`, `chef`); ArrowDown goes into the grid, arrows move and select, Enter or Escape closes. Its texts and icon names are translated (`admin.iconPicker.*`, `admin.icon.<name>`); the search matches the translated name, ignoring accents, or the lucide name.
- `ColorPicker`: ten swatches (arrows move and select) and, under them, the chosen icon and colour name on a light surface and on a dark surface, whatever the current theme. Its colour names and captions are translated (`admin.color.<name>`, `admin.colorPicker.*`).

### Dark mode

Never hardcode light-only colors. Semantic tokens resolve per mode through `.dark`.

## Conventions (from `apps/admin/AGENTS.md`)

- Tokens live only in `packages/tokens/theme.css`; components use token classes. Headings (`h1`–`h3`) are Fraunces (`font-serif`), the rest Figtree (`font-sans`); use `tabular-nums` for grades and counts
- Item types have no frontend colour list: render `schema.icon` / `schema.color` with `TypeIcon`
- Verify with `pnpm turbo build typecheck --filter=@alacarte/admin` (`build` is Vite only and does not type-check)

## Related Documentation

- [Adding New Item Types](/docs/guides/adding-new-item-types.md)
- [Backend Requirements](/docs/admin/backend-requirements.md)
