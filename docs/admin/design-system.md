# Admin Panel Design System

**Last Updated:** November 2026  
**Status:** Complete ✅

## Overview

Palette, fonts and tokens package follow the [Design System Plan](/docs/architecture/design-system-plan.md); layout and components are still the old ones until the admin pilot.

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

- Item-type accent colors tint icons/indicators only (inline `style={{ color }}`); never a page background.
- No border-left stripes and no hex-opacity tinted boxes, except the schema editor's icon preview tile, which tints the tile with the chosen color.

## Components

Built from `@alacarte/ui`: `Alert`, `Avatar`, `Badge`, `Button`, `Card`, `Checkbox`, `Dialog`, `DropdownMenu`, `Input`, `Label`, `Select`, `Skeleton`, `Table`, `Tabs`.

- Link buttons: `<Button asChild><Link to=… params=…>…</Link></Button>` (typed TanStack routes, never template-string `to`).
- Loading: `Spinner` / `PageSpinner` in `src/components/shared/spinner.tsx`; placeholders with `Skeleton`.
- Item tables use `Table` with server-side sort and pagination (`GenericItemTable`); there is no data-grid library.
- Layout with Tailwind utilities (`flex`, `grid`, `gap-*`, `p-*`).

## Item-Type Accents & Icons

Item types are **config-driven at runtime** — the backend schema registry supplies `schema.color` and `schema.icon` per type. Since API migration `0004` (ds.2) these are token names (a lucide icon name, a colour token name), no longer Material names and hex; the registry below still maps Material names and is rewritten in the admin pilot (ds.3), until then it shows the fallback icon and an unthemed colour (a token name is not a CSS colour), and saving a new icon or colour from the editor fails with 400. There is no hardcoded per-type color list in the frontend.

### Icon registry (`src/lib/icons/icon-registry.ts`)

Curated registry of [lucide](https://lucide.dev) icons — no namespace import:

- `ICON_OPTIONS` — name/label list for schema editors
- `ICON_MAP` — stored name → lucide component. Stored names are the legacy Material icon names (e.g. `LocalPizza`) because they live in the backend; do not rename them
- `resolveIcon(name?)` — returns the component or `FALLBACK_ICON` (`CircleHelp`)
- `getAccentColor(hex?)` — schema color or the grey fallback `FALLBACK_ACCENT` (`#79747E`)

**Adding an icon:** extend `ICON_OPTIONS` and `ICON_MAP` together.

```tsx
const Icon = resolveIcon(schema.icon);

<div className="flex size-14 items-center justify-center rounded-2xl bg-muted" style={{ color: getAccentColor(schema.color) }}>
  <Icon className="size-7" />
</div>
```

### Dark mode

Never hardcode light-only colors. Semantic tokens resolve per mode through `.dark`.

## Conventions (from `apps/admin/AGENTS.md`)

- Tokens live only in `packages/tokens/theme.css`; components use token classes. Headings (`h1`–`h3`) are Fraunces (`font-serif`), the rest Figtree (`font-sans`); use `tabular-nums` for grades and counts
- Item types have no frontend color list: read `schema.color` / `schema.icon` at render with `getAccentColor` / `resolveIcon`
- Verify with `pnpm turbo build typecheck --filter=@alacarte/admin` (`build` is Vite only and does not type-check)

## Related Documentation

- [Adding New Item Types](/docs/guides/adding-new-item-types.md)
- [Backend Requirements](/docs/admin/backend-requirements.md)
