# Design System Plan

One visual identity and one component vocabulary for `apps/web`, `apps/admin` and `apps/mobile`. This file records the decisions and the rollout; it becomes the design-system reference as the pieces ship. Until then the current state is described in [Admin Design System](/docs/admin/design-system.md) and `packages/ui/AGENTS.md`.

## Goals

- A real brand: warm, editorial "tasting notebook", with food and drink cues, replacing the M3 deep purple + Roboto inherited from Flutter.
- Coherence: same tokens, icons, components (names and props) and navigation on every app.
- Web is desktop first (Facebook model): a full desktop layout that still works as a phone client for users without the app; the best phone experience is the Expo app (Android now, iOS planned).

## Decisions

### Identity

| Topic | Decision |
|---|---|
| Personality | Tasting notebook: warm neutrals, serif display, one main colour, one accent |
| Palette | Sage & Terracotta (tokens below). Light and dark are equal; default follows the system |
| Main action colour | Sage only. Terracotta is an accent (share, highlights, recommendation badges, landing), never errors or warnings |
| Fonts | Headings **Fraunces** (variable, `opsz`), body and UI **Figtree** (variable; has `tnum`, use `font-variant-numeric: tabular-nums` for grades, counts and tables). Figtree's `I`/`l`/`1` are close: grades and counts always sit next to a star or a label; recheck in admin tables during the pilot |
| Font loading | Self-hosted: `@fontsource-variable/fraunces` and `@fontsource-variable/figtree` on web and admin (no Google Fonts request, GDPR); bundled files with `expo-font` on mobile |
| Shape | Cards 12 px radius, buttons and chips pill, borders over shadows (better in dark mode) |
| Spacing | One 4 px scale (Tailwind default). Admin density comes from compact component sizes (`size="sm"`, tighter table rows), not separate tokens |
| Rating mark | Stars, own drawing |
| Logo | Placeholder until a logo design: wordmark "À la carte" in Fraunces; mark = lowercase "à" in Fraunces, cream on a sage tile (app icon, favicon, Android adaptive icon) |
| Motion | 150–250 ms. Web: CSS transitions. Mobile: Reanimated (press feedback, sheets, list entry). One load animation allowed on the landing. `prefers-reduced-motion` / reduce-motion respected everywhere |
| Accessibility | WCAG 2.2 AA in both themes: text 4.5:1, controls and icons 3:1, visible focus ring, 44 px touch targets, full keyboard on web, axe add-on on every Storybook story |

### Tokens

Semantic names follow shadcn so both component libraries consume them unchanged. All text pairs below pass AA (checked: e.g. sage on white 6.2, terracotta on white 5.6, muted foreground on background 5.7).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | `#F6F5EE` | `#131814` | Page |
| `--foreground` | `#222823` | `#E9EEE9` | Text |
| `--card` / `--popover` | `#FFFFFF` | `#1B221C` | Surfaces |
| `--border` | `#DCDFD3` | `#2E3830` | Dividers, card borders |
| `--input` | `#7E8A80` | `#6E7B70` | Control outline (3:1) |
| `--muted-foreground` | `#5A6359` | `#AAB6AB` | Secondary text |
| `--primary` / `--ring` | `#3E6B4B` | `#9DCBA8` | Sage: main actions, focus |
| `--primary-foreground` | `#FFFFFF` | `#10291A` | On sage |
| `--accent` | `#B4441C` | `#E8946E` | Terracotta (solid) |
| `--accent-foreground` | `#FFFFFF` | `#3A1306` | On terracotta |
| `--accent-soft` / `--accent-soft-foreground` | `#F6D9C9` / `#7A2E10` | `#5A2A15` / `#F6D9C9` | Soft terracotta (share button, chips) |
| `--personal` | `#3E6B4B` | `#9DCBA8` | My rating |
| `--recommendation` | `#B4441C` | `#E8946E` | Ratings shared with me |
| `--community` | `#8A5E0F` | `#E0B45C` | Community stats (ochre) |
| `--info` | `#2B5C8A` | `#8FB8E0` | Info toasts |
| `--destructive` | `#9B1B30` | `#F4A3B0` | Crimson, always with an icon (kept apart from terracotta) |
| `--destructive-foreground` | `#FFFFFF` | `#4A0A16` | On crimson |

`--secondary`, `--muted`, `--success`, `--warning` and their foregrounds are derived during the tokens PR under the same AA check.

### Item types (dynamic schemas)

- **Colour**: a schema stores a **colour token name**, not a hex. The admin picks it from a swatch picker. Each name has a light and a dark "strong" value (icon and text, at least 4.5:1 on background and card in its theme); tints are `color-mix()` of the strong value, so no extra tokens.

  | Name | Light | Dark |
  |---|---|---|
  | `butter` | `#8C6A00` | `#E9C15A` |
  | `claret` | `#8C2443` | `#EE9AB2` |
  | `juniper` | `#2F6F64` | `#86CDBF` |
  | `roast` | `#6B4226` | `#D2A27F` |
  | `pepper` | `#B0281A` | `#F2917F` |
  | `malt` | `#86601C` | `#DDB670` |
  | `olive` | `#5B6B22` | `#BACB7C` |
  | `plum` | `#7E3F78` | `#DDA3D6` |
  | `ocean` | `#28618F` | `#8FBDE6` |
  | `slate` | `#56605B` | `#AAB6AB` |

- **Icon**: a schema stores a **lucide icon name** (kebab-case, e.g. `wine`, `martini`) from a curated allowlist; the admin picks it from an icon picker. Replaces the legacy Material names and the duplicated maps in `apps/admin/src/lib/icons/icon-registry.ts` and `apps/web/src/lib/icons.ts`. `@expo/vector-icons` is dropped; mobile uses `lucide-react-native`.
- **Validation**: the API rejects colour and icon names outside the lists. The lists live in `packages/tokens` as JSON, read by the API validation (fixture) and both UI packages.
- **Cutover**: one API release migrates stored values (legacy Material name to lucide name, hex to the nearest colour token, else `slate`) and accepts only the new values from then on; no dual format. Installed old mobile builds degrade (unknown icon = `help-outline`, unparsable colour = grey), they do not crash. Ship the new mobile release close to the API release.

### Wording

- Navigation and actions use plain words: Home, Browse, My list, Profile, Rate, Share.
- Brand copy (landing, empty states, headings) may use language true for any consumable: *taste*, *notes*, *tasting notes*, *notebook*.
- Never words tied to one type (cellar, pour, brew, vintage). Type-specific wording comes only from the schema labels set in admin.
- All copy in `@alacarte/i18n` (FR and EN); layouts allow French to run about 30 % longer.

### Illustrations

About six generic SVGs drawn with the theme tokens (plate, glass, notebook, empty search, offline, error), each with a slot where the type icon and colour are overlaid, so an admin-created type gets illustrated empty states for free. Paper-grain texture only on the landing.

### Navigation and layout

Same information architecture on web and mobile:

| Width | Layout |
|---|---|
| ≥ 1280 px | Left sidebar (Home, the active types, Profile) · main column · right rail |
| 768–1279 px | Sidebar collapsed to an icon rail · main column |
| < 768 px (web) and the app | Three bottom tabs: Home, Browse, Profile |

- A type page keeps its two tabs: **All** and **My list** (`GET /api/items/{type}?rated=true`: items the user rated or received a shared rating for).
- Rating is an action on an item, never a tab. A cross-type "My list" tab can come later with a new endpoint.
- Top bar search (desktop) searches the current type (the API searches one type); on Home it asks for a type first. Cross-type search is a later API issue.
- Catalog: grid of photo cards on desktop (photo first, type icon and colour as fallback), list on phones, no toggle.

### Home

- Main column: greeting; type tiles (icon, colour, "12 rated of 340" from `GET /api/stats/type/{type}`); recent activity: my latest ratings and ratings shared with me, newest first, about ten, from `GET /api/rating/viewer/{id}` (`CreatedAt`, `UpdatedAt`, `item`, `user`, `viewers`), "see all" to the type's My list.
- Right rail (desktop): privacy summary (ratings shared, recipients) and a "rate something new" shortcut. Reserved slot for a future feed.
- Phones stack the same blocks.

### Landing

`/` of `apps/web` when signed out (signed in, `/` goes to Home), pre-rendered to static HTML at build time for SEO and link previews; no move to TanStack Start.

1. Hero: Fraunces headline, plate and glass illustration, one "Continue with Google" button (sign-up and sign-in are the same flow; only this button changes if the [Stytch plan](/docs/architecture/stytch-auth-plan.md) ships)
2. Three value points: rate, keep tasting notes, share privately
3. Privacy promise: nothing public, you choose who sees what
4. How it works in three steps
5. Get the app: latest `mobile-v*` GitHub Release APK (store badges later)
6. Footer: privacy policy, FR/EN switch

### Stack

| Concern | Web + admin | Mobile |
|---|---|---|
| Components | shadcn/ui on Radix (`packages/ui`) | React Native Reusables (`packages/ui-native`, new) |
| Styling | Tailwind v4 | Uniwind (Tailwind v4 for RN); NativeWind if the trial fails |
| Icons | `lucide-react` | `lucide-react-native` |
| Tokens | `packages/tokens/theme.css` | same file through Uniwind; raw values at runtime through Uniwind's CSS variable hooks |

- Two implementations, one system: no react-native-web app; Expo is for mobile only. Both packages expose the same component names and props where the platforms allow.
- `packages/tokens` (new): `theme.css` (`:root`, `.dark`, `@theme`), type colour list, icon allowlist. It replaces the hand-synced copy in `apps/mobile/src/theme.ts`. The only value typed by hand elsewhere is the Android adaptive icon `backgroundColor` in `apps/mobile/app.config.ts` (read by Node at build time), with a comment pointing to `theme.css`.
- Expo SDK 57 / RN 0.86 + Uniwind + Reusables has no official support statement yet (community projects run it); the mobile work starts with a go/no-go trial.

### Components

From shadcn (web) and Reusables (mobile), same names: Button, Input, Textarea, Select, Checkbox, RadioGroup, Switch, Dialog, AlertDialog, Sheet (bottom sheet on phones, side sheet on desktop), DropdownMenu, Popover, Tabs, Avatar, Badge, Card, Skeleton, Separator, Toast. Web only: Tooltip, Table, Command (admin pickers).

Own components, in both packages with the same props: `StarRating`, `StarInput`, `RatingBadge` (variants `personal`, `recommendation`, `community`), `TypeIcon`, `TypeBadge` (icon and colour names), `ItemThumb` (photo or type fallback), `ItemCard` (list and grid), `FilterBar`, `FilterChip`, `StatePanel` (illustration, title, body, action), `ShareSheet`, `ImageLightbox`, `AppShell` (sidebar, rail, bottom tabs), `PageHeader`, `Illustration`. Admin only: `IconPicker`, `ColorPicker`. The list grows during implementation.

### Catalogue and design source

- Code is the source of truth. Figma Starter (free) is optional for sketches only: 3 design files, about 3 pages each, no Dev Mode, no team libraries.
- Storybook, two builds composed into one static site on Cloudflare Pages (own Pages project, PR previews like admin and web): `packages/ui` with `@storybook/react-vite` (the build lives in its own workspace package `packages/storybook`, so web and admin builds never run it), `packages/ui-native` with `@storybook/react-native-web-vite` plus the `uniwind/vite` plugin. The web rendering of native components does not show native shadows, ripple, gestures or font rendering: check those on a device.

## Rollout

One epic, `Epic: UI/UX overhaul and design system`, sub-issues in this order:

| # | Work | Blocked by |
|---|---|---|
| 1 | `packages/tokens` (theme, fonts, type colours, icon allowlist) + Storybook skeleton on Pages | — |
| 2 | API: migrate schema icons and colours, validate against the lists | 1 |
| 3 | Admin pilot: new tokens, sidebar shell, `IconPicker`, `ColorPicker` | 1, 2 |
| 4 | Web: desktop shell (`AppShell`, breakpoints) and own components | 3 |
| 5 | Web: rebuild screens (Home, type pages, detail, forms, settings, privacy) | 4 |
| 6 | Web: landing, pre-rendered | 4 |
| 7 | Mobile: Uniwind + Reusables trial (go/no-go) | 1 |
| 8 | Mobile: `packages/ui-native`, Storybook build, lucide icons | 7 |
| 9 | Mobile: rebuild screens and bottom tabs | 2, 8 |
| 10 | Illustrations + design-system reference docs | 1 |

Later, outside the epic: cross-type search endpoint, cross-type My list endpoint, logo design.
