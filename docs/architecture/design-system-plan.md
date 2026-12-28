# Design System Reference

One visual identity and one component vocabulary for `apps/web`, `apps/admin` and `apps/mobile`. This file is the design-system reference: the decisions (identity, tokens, item types, wording, illustrations, navigation, accessibility), the component parity between web and mobile, and the record of how each piece shipped (epic #259, ds.1 to ds.10). The file keeps its `design-system-plan.md` name so links stay valid. Contracts of the code live next to it: `packages/tokens/AGENTS.md`, `packages/ui/AGENTS.md`, `packages/ui-native/AGENTS.md`; the admin view is [Admin Design System](/docs/admin/design-system.md).

Contents: [Goals](#goals) · [Decisions](#decisions) (identity, tokens, item types, wording, illustrations, navigation) · [Accessibility](#accessibility) · [Stack](#stack) · [Components and parity](#components) · [Rollout](#rollout).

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
| Logo | Placeholder until a logo design: wordmark "À la carte" in Fraunces; mark = lowercase "à" in Fraunces, cream on a sage tile. One drawing, four places: `LogoMark` (`packages/ui` and `packages/ui-native`, same `size` prop), the favicon (`apps/web/public/favicon.svg` and `apps/admin/public/favicon.svg`: the glyph of Fraunces 700 as a path, so no font loads), the app icon and the Android adaptive icon (`apps/mobile/assets`) |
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

- **Icon**: a schema stores a **lucide icon name** (kebab-case, e.g. `wine`, `martini`) from a curated allowlist; the admin picks it from an icon picker. Replaces the legacy Material names and the duplicated maps in `apps/admin/src/lib/icons/icon-registry.ts` and `apps/web/src/lib/icons.ts` (both deleted in ds.3: one registry, `TypeIcon` in `packages/ui`). `@expo/vector-icons` is dropped; mobile uses `lucide-react-native`.
- **Validation**: the API rejects colour and icon names outside the lists. The lists live in `packages/tokens` as JSON, read by the API validation (fixture) and both UI packages.
- **Cutover**: one API release migrates stored values (legacy Material name to lucide name, hex to the nearest colour token, else `slate`) and accepts only the new values from then on; no dual format. Installed old mobile builds degrade (unknown icon = `help-outline`, unparsable colour = grey), they do not crash. Ship the new mobile release close to the API release.

### Wording

- Navigation and actions use plain words: Home, Browse, My list, Profile, Rate, Share.
- Brand copy (landing, empty states, headings) may use language true for any consumable: *taste*, *notes*, *tasting notes*, *notebook*.
- Never words tied to one type (cellar, pour, brew, vintage). Type-specific wording comes only from the schema labels set in admin.
- All copy in `@alacarte/i18n` (FR and EN); layouts allow French to run about 30 % longer.

### Illustrations

Six generic drawings, `plate`, `glass`, `notebook`, `search` (nothing found), `offline` and `error`, all on the theme tokens, so they follow light and dark and need no per-theme file. They are decorative and hidden from assistive technology: the title and text of the panel carry the meaning.

- **One source**: `packages/tokens/illustrations.json` holds the shapes (viewBox 240 × 160; `circle`, `ellipse`, `path`; 2 px round strokes, `sw` to override) and the icon slot of each drawing. A shape paints with a theme token name (`card`, `primary`, `secondary`, `border`, `accent`, `accent-soft`, `destructive`, `destructive-foreground`) or with `type`, the colour slot. Web and mobile only render the JSON (`Illustration` in `packages/ui`: inline SVG with `var(--token)`; in `packages/ui-native`: `react-native-svg` with Uniwind classes). A test checks that every token exists in `theme.css` and every slot lies inside the picture.
- **Type icon and colour slot**: `<Illustration name="plate" icon="wine" color="claret" />`. `color` is a colour token name and tints the `type` shapes (glass content, bookmark, crumbs) and the icon; without it they are terracotta. `icon` is a lucide name of the allowlist, drawn in the slot on a neutral fill (never on the `type` colour, so it stays visible); without it the slot stays empty. An admin-created type is illustrated by passing its own `icon` and `color`.
- **Use**: `StatePanel` takes `illustration`, `typeIcon` and `typeColor` (the small `icon` stays for compact panels in dialogs). Mapping: load failure and server unavailable → `error`; no results and not found → `search`; empty list, coming soon, no shared ratings → `notebook`; no items in a type → `plate`; no connection → `offline`. The landing hero shows `plate` and `glass`.
- **Not done**: paper-grain texture exists only on the landing (`.paper`); no animation on the illustrations.

### Navigation and layout

Same information architecture on web and mobile:

| Width | Layout |
|---|---|
| ≥ 1280 px | Left sidebar (Home, the active types, Profile) · main column · right rail |
| 768–1279 px | Sidebar collapsed to an icon rail · main column |
| < 768 px (web) and the app | Three bottom tabs: Home, Browse, Profile |

- Profile is the one account screen on both apps (sidebar footer or bottom tab): identity and display-name edit, Privacy, theme and language, About, Sign out, Delete account. No avatar menu and no separate settings screen.
- A type page keeps its two tabs: **All** and **My list** (`GET /api/items/{type}?rated=true`: items the user rated or received a shared rating for).
- Rating is an action on an item, never a tab. A cross-type "My list" tab can come later on `GET /api/me/items`.
- Top bar search (desktop) searches the current type (the API searches one type); on Home it asks for a type first. Cross-type search is `GET /api/search`; no screen uses it yet.
- Catalog: grid of photo cards on desktop (photo first, type icon and colour as fallback), list on phones, no toggle.

### Home

- Main column: greeting; a primary "rate something new" button (to Browse); type tiles (icon, colour, "12 rated of 340" and a progress bar in the type colour, same on web and mobile, from `GET /api/stats/type/{type}`), each opening the type's My list (All while nothing is rated), while Browse tiles open All; recent activity: my latest ratings and ratings shared with me, newest first, about ten, from `GET /api/rating/viewer/{id}` (`CreatedAt`, `UpdatedAt`, `item`, `user`, `viewers`), "see all" to the type's My list.
- Right rail (desktop): privacy summary (ratings shared, recipients). Reserved slot for a future feed.
- Phones stack the same blocks (the privacy summary last).

### Landing

`/` of `apps/web` when signed out (signed in, `/` goes to Home), pre-rendered to static HTML at build time for SEO and link previews; no move to TanStack Start.

1. Hero: Fraunces headline, plate and glass illustration, one "Continue with Google" button (sign-up and sign-in are the same flow; only this button changes if the [Stytch plan](/docs/architecture/stytch-auth-plan.md) ships)
2. Three value points: rate, keep tasting notes, share privately
3. Privacy promise: nothing public, you choose who sees what
4. How it works in three steps
5. Get the app: latest `mobile-v*` GitHub Release APK (store badges later)
6. Footer: privacy policy, FR/EN switch

### Accessibility

WCAG 2.2 AA in both themes, checked in three places: the token pairs (`pnpm --filter @alacarte/tokens test`: text 4.5:1, control outline and focus ring 3:1, type colours 4.5:1), axe on every Storybook story (web and native; CI fails on a violation), and by hand on the apps.

- **Contrast**: text and icons through the token pairs only; no hex or palette class in components. Decorative drawings carry no information, so they have no contrast requirement; the empty star outline is `text-input` (3:1).
- **Decorative vs informative**: an illustration, the `LogoMark`, a `TypeIcon` and the icon beside a label are decorative (`aria-hidden`, or hidden from the native accessibility tree); the text beside them says the same thing. An icon that is the only content of a control gets an accessible name on the control (`aria-label`, `accessibilityLabel`).
- **Colour is never the only signal**: errors keep an icon or title with the crimson, ratings keep their star and number, types keep their icon beside the colour.
- **Keyboard and focus (web)**: visible focus ring on every control, skip link first, Radix primitives for menus, dialogs and tabs, arrow keys in the pickers and the star input.
- **Touch (mobile and web phone layout)**: 44 px minimum targets (`hitSlop` where the drawing is smaller).
- **Motion**: 150 to 250 ms, one global `prefers-reduced-motion` rule on web, `ReduceMotion.System` on every Reanimated animation.
- **Language**: copy and labels from `@alacarte/i18n` (EN, FR); layouts allow French about 30 % longer.

### Stack

| Concern | Web + admin | Mobile |
|---|---|---|
| Components | shadcn/ui on Radix (`packages/ui`) | React Native Reusables (`packages/ui-native`) |
| Styling | Tailwind v4 | Uniwind (Tailwind v4 for RN), chosen by the ds.7 trial (NativeWind not needed) |
| Icons | `lucide-react` | `lucide-react-native` |
| Tokens | `packages/tokens/theme.css` | same file through Uniwind (its `.dark` block is rewritten at Metro start-up, see the trial result); raw values at runtime through Uniwind's CSS variable hooks |

- Two implementations, one system: no react-native-web app; Expo is for mobile only. Both packages expose the same component names and props where the platforms allow.
- `packages/tokens` (new): `theme.css` (`:root`, `.dark`, `@theme`), type colour list, icon allowlist. It replaced the hand-synced copy in `apps/mobile/src/theme.ts` (deleted in ds.9). The only value typed by hand elsewhere is the Android adaptive icon `backgroundColor` in `apps/mobile/app.config.ts` (read by Node at build time), with a comment pointing to `theme.css`.
- Expo SDK 57 / RN 0.86 + Uniwind + Reusables has no official support statement; ds.7 (#266) ran the go/no-go trial, see below.

#### Mobile trial result (ds.7): GO, Uniwind

Engine: **Uniwind 1.14.1** (Tailwind 4.3) with the **Reusables `uniwind` registry** (Button, Dialog, Text, Icon, `@rn-primitives/*`, `lucide-react-native`). NativeWind is not needed. Trial code (`apps/mobile/src/components/ui/`, the unguarded route `/trial` with its light/dark/system switch) was moved into `packages/ui-native` and deleted by ds.8, see below.

Checked on Expo SDK 57 / RN 0.86.3 / Reanimated 4.5.1 / New Architecture: `expo export`, `expo prebuild` + `gradlew assembleRelease` (R8 and resource shrinking on, x86_64 only) and the release APK run on an Android 16 x86_64 emulator, in light and dark: sage tokens on the Button variants, the Dialog open with its Reanimated enter animation, the switch re-theming the whole screen. Not checked: ARM devices (`pr-snapshot.yml` builds the arm64-v8a APK), iOS, the all-ABI APK (built by `release.yml`).

What worked:

- Uniwind reads the token file: `@theme inline` colours and radii become classes (`bg-primary`, `text-muted-foreground`, `rounded-lg`) and `:root` is the light theme as it is.
- Metro: `withUniwindConfig` must be the outermost wrapper; the existing singleton `resolveRequest` (`react`, `@tanstack/react-query`) keeps working inside it.
- Theme switch: `Uniwind.setTheme('light' | 'dark' | 'system')` (`system` follows the device), `useUniwind()` reads it.

Issues found, for ds.8 and ds.9:

- **`.dark { … }` is not read as dark values.** Uniwind accepts dark variable values only as `@variant dark` inside `@layer theme { :root { … } }`; with `theme.css` as is, `dark:` classes switch but `bg-background`, `bg-primary` and the rest stay light. Fix, in `apps/mobile/metro.config.js`: at start-up the `.dark` block is rewritten into that form and written to the git-ignored `src/theme.generated.css`, which `src/global.css` imports. `theme.css` stays the single source (an edit to its `.dark` shape that no longer matches makes Metro throw). ds.8 keeps this step or moves it into `packages/ui-native`.
- **Two theme systems**: `src/theme.ts` (`ThemeProvider`, saved preference) and Uniwind each hold a light/dark state. ds.9 made `ThemeProvider` (`apps/mobile/src/lib/theme.tsx`) call `Uniwind.setTheme` and deleted `theme.ts`.
- **Reusables classes assume shadcn's stock palette**: the Dialog close icon uses `text-accent-foreground` (white on terracotta here, so invisible on the light surface and dark brown on the dark one), the `destructive` Button text is `text-white` over `dark:bg-destructive/60` (our dark destructive is a light pink), and the Dialog surface is `bg-background` instead of `bg-popover`. ds.8 fixes these in `packages/ui-native` (`text-muted-foreground`, `text-destructive-foreground`, `bg-popover`) and checks every variant in both themes.
- **Touch targets**: Reusables sizes are `h-10` (40 px) by default and `h-11` (44 px) for `lg`; the plan's 44 px minimum means ds.8 makes `lg` the default. Sizes also shrink by 4 px at `sm:` (screens 640 px or wider, tablets), so ds.8 removes the `sm:h-*` overrides.
- **Fonts**: `theme.css` names `Figtree Variable` and `Fraunces Variable`; React Native only finds a font that `expo-font` loaded under that exact name, so `font-sans` and `font-serif` render the system font until ds.8 bundles the files.
- **Jest**: `@rn-primitives/*` ships untranspiled JSX (added to `transformIgnorePatterns`) and Jest cannot parse `global.css` (`moduleNameMapper` stub); both in `apps/mobile/jest.config.js`.
- **Generated types**: Metro writes `src/uniwind-types.d.ts` (`tsc` needs it for `className`); it is committed and excluded from Biome.
- **Version risk**: `@rn-primitives/*` declare `*` peer ranges and `uniwind` an open `>=0.81.0`; nothing ties them to RN 0.86. Uniwind is pinned exactly; read its changelog before each Expo SDK bump.
- **Bundle size**: `lucide-react-native` import size was unmeasured; ds.8 measured it, see below.
- **Local APK builds**: `EXPO_PUBLIC_*` values are cached by Metro and by Gradle's bundle task; to change them for a rebuild, delete `/tmp/metro-cache` and `android/app/build/generated/assets/react`.

#### Mobile components (ds.8): `packages/ui-native`

`packages/ui-native` holds the Reusables components (alert, alert-dialog, avatar, badge, button, card, checkbox, dialog, dropdown-menu, input, label, popover, radio-group, select, separator, skeleton, switch, tabs, text, textarea, icon), adapted as the trial asked, and `/trial` is deleted. Its contracts are in `packages/ui-native/AGENTS.md`. Results:

- **Palette fixes**: hover, press and focus states use `secondary` (as web; `accent` is terracotta); the Dialog close icon is `text-muted-foreground` at full opacity; the destructive Button and Badge text is `text-destructive-foreground` (and the `dark:bg-destructive/60` tint is gone); Dialog and AlertDialog use `bg-popover`; outline Button, inputs and selects use `border-input` and no `dark:bg-input/NN` tint (our `input` is the solid 3:1 outline colour, not shadcn's translucent dark fill; in the web Storybook the tinted outline Button came out as a solid mid-grey with weak text contrast). Checked in both themes in the Storybook.
- **44 px**: Button default `h-11`, `lg` `h-12`, `icon` `size-11`, `sm` `h-9` with a `hitSlop`; inputs and select triggers `h-11`; small controls get `hitSlop`; the `sm:h-*` shrinks are removed everywhere.
- **Icons**: `lucide-react-native` is imported one icon at a time (`lucide-react-native/icons/<name>`). The barrel is bundled whole by Metro: Button + Dialog gave a 6.50 MB Android JS bundle with the barrel and 4.18 MB with per-icon imports (baseline without the components: 4.00 MB; `expo export --no-bytecode`, minified), so the barrel costs about 2.3 MB. `@expo/vector-icons` was removed in ds.9.
- **Fonts**: the `expo-font` config plugin (`apps/mobile/app.config.ts`) embeds static TTFs of `@expo-google-fonts/figtree` (400, 500, 600, 700) and `fraunces` (600, 700) as Android XML font families named `Figtree Variable` and `Fraunces Variable`, so `font-sans`, `font-serif` and the weight classes resolve to real files (Metro cuts the fallback list from the two font variables in the native copy of `theme.css`, since Android wants one exact name; `Text`, `Input` and `Textarea` apply `font-sans`, headings `font-serif`; variable TTFs would render one weight on Android). Fraunces has no `opsz` axis in the static files. iOS is not set up (family names come from the font files). Not checked on a device.
- **Storybook**: `packages/storybook-native` (`@storybook/react-native-web-vite` + `uniwind/vite` + axe) is built into `packages/storybook/dist/native` and composed into the same Pages site as a `refs` entry (section `Native`). The tokens are imported as is there; the Metro rewrite of `.dark` stays in `apps/mobile/metro.config.js` (web's unlayered `:root` would beat the rewritten form).
- **Left for ds.9**: done, see [ds.9 result](#mobile-rebuild-result-ds9).

### Mobile rebuild result (ds.9)

- **Screens**: every screen of `apps/mobile` is on `packages/ui-native` and token classes; `src/theme.ts`, `@expo/vector-icons`, the Material icon map and `schemaColor` are deleted. `ThemeProvider` calls `Uniwind.setTheme`. `metro.config.js` also emits `@variant light` so Uniwind finds every variable in both themes.
- **Navigation**: three bottom tabs (Home, Browse, Profile) through Expo Router `Tabs` and `BottomTabBar`; item, rating and privacy screens stay root Stack screens (the bar hides there); each screen draws a `PageHeader`. Browse is a type chooser (tiles open the list on All); Profile is the one account screen (identity, Privacy, preferences, About, Sign out, Delete account); the avatar menu and the settings screen are gone. Home: greeting, a primary button to Browse, type tiles with rated/total and a progress bar (open My list), ten latest ratings (own and shared), privacy summary last.
- **New ui-native components**: `Sheet`, `Toast`, `TypeIcon`, `TypeBadge`, `StarRating`, `RatingBadge`, `ItemThumb`, `ItemCard`, `Chip` (web's name for what this plan calls `FilterChip`), `FilterBar`, `StatePanel`, `PageHeader`, `BottomTabBar`, `LogoMark`. Each has a story in `packages/storybook-native`. `StarInput` and the share dialog stayed in the app until #293, the image viewer still does; `Illustration` and `LogoMark` shipped with ds.10 (see [Illustrations](#illustrations)); the ds.4 web shell mirrors the names and props.
- **Schemas**: an unknown icon name (an old Material name from a stale cache) falls back to a help icon on a muted tile, an unknown colour to the muted colour.
- **Placeholder icon**: lowercase "à" in Fraunces on the sage tile (`apps/mobile/assets`), until a logo exists.
- **Not done / not verifiable here**: no Android emulator or device run (see the PR); iOS fonts are embedded but the theme's family aliases do not match the file names, so iOS uses the system font until mapped; release APK in both themes with reduce-motion and the real-device checks are manual.

### Web rebuild result (ds.5)

- **Screens**: Home (greeting, type tiles with `n rated of m` and a progress bar, recent activity of ten ratings, right rail), Browse (`/browse`, new), type pages, item detail (photo left, details right from 1024 px), item and rating forms, settings, privacy, setup and sign-in are on the shell and the shared components; Fraunces headings and token cards throughout.
- **Home right column**: privacy summary and *Rate something new* (to Browse); `HomeRail` is the shell `aside` from 1280 px and stacks under the main column below.
- **Type page**: tabs are named **All** and **My list**; from 768 px the tabs, the filter toggle and the refresh button share one row (`FilterBar` `leading` / `trailing` slots; native has the same slots since ds.10 but no screen uses them).
- **Not built**: the "see all" link of recent activity (the cross-type My list endpoint, `GET /api/me/items`, exists; the screens do not use it yet). Visual check against a mock API at 390, 1000 and 1280 px in both themes; no real-device or Google sign-in run.

#### Web components (ds.4): shell and item components

`packages/ui` gained the own components of the list below (`StarRating`, `StarInput`, `RatingBadge`, `TypeBadge`, `ItemThumb`, `ItemCard`, `FilterBar`, `FilterChip`, `StatePanel`, `ShareSheet`, `ImageLightbox`, `PageHeader`, `AppShell`) and `Sheet`, with stories checked with axe in both themes; `apps/web` keeps thin adapters for i18n and the router (`apps/web/AGENTS.md`). Results:

- **Shell**: `AppShell` is a labelled sidebar from 1280 px, an icon rail with tooltips from 768 px, three bottom tabs (Home, Browse, Profile) below. There is no user menu: Profile (sidebar footer, bottom tab) holds sign-out, so the avatar rules BAR-04/05 no longer apply on web. The top bar search is scoped to the current type (a type picker elsewhere); the cross-type search endpoint (`GET /api/search`) exists and the bar does not use it yet.
- **Reduced motion**: one global rule in `packages/ui/src/styles.css`.
- **Admin**: below 768 px the sidebar is a left `Sheet` drawer.
- **ds.3 leftovers done**: IconPicker up/down arrows, ColorPicker cleanups, `typeColorVars` computed once in `home.tsx`, unknown-icon test. **Left**: `PREVIEW_SURFACE` as a `.light` scope in `theme.css` (a `.light` block nested in `.dark` still matches the `dark:` variant, so the variant must change too, and the Uniwind side cannot be checked from web).
- **Done in ds.5**: right-column content (privacy summary, rate shortcut), the Browse page and the filter toggle row, see [ds.5 result](#web-rebuild-result-ds5). `StatePanel` illustrations came with ds.10.

#### Landing result (ds.6)

`apps/web` pre-renders `/` into `dist/index.html` at build time with a small Vite plugin (`apps/web/vite.landing.ts`: a throwaway SSR server renders the same component the app uses); the rest stays an SPA. The APK link comes from the GitHub releases API at build time and falls back to the mobile releases page. Details, the SPA hand-over and what is left out (`og:image`, `canonical`, French pre-render): [docs/web/README.md](/docs/web/README.md#landing-ds6). ds.10 replaced its inline drawing with the shared illustrations.

### Components

From shadcn (web) and Reusables (mobile), same names: Button, Input, Textarea, Select, Checkbox, RadioGroup, Switch, Dialog, AlertDialog, Sheet (bottom sheet on phones, side sheet on desktop), DropdownMenu, Popover, Tabs, Avatar, Badge, Card, Skeleton, Separator, Alert. Web only: Tooltip, Table, Command (admin pickers), `sonner` (toasts; native has its own `Toast` component).

Own components, written once per platform: `StarRating`, `StarInput`, `RatingBadge` (variants `personal`, `recommendation`, `community`), `TypeIcon`, `TypeBadge` (icon and colour names), `ItemThumb` (photo or type fallback), `ItemCard` (list and grid), `FilterBar`, `FilterChip`, `StatePanel`, `Illustration`, `LogoMark`, `ShareSheet`, `ImageLightbox`, `AppShell` (sidebar, rail, bottom tabs), `PageHeader`. Admin only: `IconPicker`, `ColorPicker`.

#### Web and native parity (checked against the code, #293)

Same name and same props unless a row says otherwise. Web = `packages/ui`, native = `packages/ui-native`; `className`, `style` and the element's own props (`onClick` on web, `onPress` and `accessibilityLabel` on native) are left out. Every remaining difference is intended and comes from the platform. The shadcn and Reusables primitives follow the API of their own library (Radix on web, `@rn-primitives` and React Native on mobile), as their registries ship them; the ones that change what a caller passes are at the end of the table.

| Component | Props on both | Status |
|---|---|---|
| `StatePanel` | `illustration`, `typeIcon`, `typeColor`, `icon`, `title`, `body`, `action`, `error` | Equal |
| `Illustration` | `name`, `icon`, `color`, `size` | Equal; the same JSON drawings |
| `LogoMark` | `size` | Equal |
| `PageHeader` | `title`, `onBack`, `backLabel`, `actions` | Equal |
| `TypeIcon` | `icon`, `color`, `size`, `tile` | Web only: `theme` (forces one theme in previews; native follows Uniwind's) |
| `TypeBadge` | `icon`, `color`, `label` | Equal |
| `ItemThumb` | `src`, `icon`, `color`, `size` (omit to fill the parent) | Equal |
| `StarRating` | `grade`, `variant` (`primary` default, `personal`, `recommendation`, `community`), `size`, `label` (default `4.5/5`) | Equal |
| `StarInput` | `value`, `onChange`, `label`, `valueText`, `disabled`, `size` | Equal; web takes a pointer and keys (default 40 px), native a gesture and screen-reader actions (default 44 dp, the touch target) |
| `RatingBadge` | `variant`, `value`, `label`, `empty` | Equal; `label` is also a tooltip on web (no hover on a phone) |
| `FilterBar` | `search`, `onSearchChange`, `searchLabel`, `clearSearchLabel`, `toggleLabel`, `count`, `expanded`, `onExpandedChange`, `clearAllLabel`, `onClearAll`, `leading`, `trailing`, `children` | Web only: `searchClassName` (hides the box where the desktop top bar has the search) |
| `Chip` | `pressed`, `children` | Equal; web also takes nodes as `children`, native text only |
| `FilterChip` | `label`, `value`, `pressed` | Equal |
| `ItemCard` | `name`, `badge`, `subtitle`, `image`, `icon`, `color`, `aside` | Web only: `variant` (`grid` is the desktop catalogue; phones show the list, with no toggle) and `href` / `linkComponent` (native navigates through `onPress`) |
| `ShareSheet` | `open`, `onOpenChange`, `trigger`, `title`, `description`, `closeLabel`, `users`, `error`, `errorBody`, `onRetry`, `selected`, `onToggle`, `pending`, `changed`, `onSave`, `onCancel`, `saveLabel`, `cancelLabel`, `makePrivate` (`label`, `onSelect`, `disabled`), `labels` | Native only: `bottomInset` (safe-area inset under the sheet) |
| `Sheet` | `closeLabel` | Web only: `side`. Native only: `bottomInset` (safe-area inset; a browser needs none) and `portalHost`. The app is phone only, so the native sheet is always the bottom one (web's `responsive` on phones) |
| `ImageLightbox` | none | Web only. The app's viewer (`apps/mobile/src/components/image-viewer.tsx`) is a full-screen Android `Modal` with pinch-zoom and pan over the app's disk-cached image, not the zoom buttons of a pointer screen |
| `Toast` | success, error, warning, info and loading kinds, same fills | Different mechanism: web calls `sonner`'s `toast()` with one `Toaster`; React Native has no `sonner`, so native has a presentational `Toast` (`kind`, `message`, `dismissLabel`, `onDismiss`) and the app owns the queue and timing |
| `AppShell` / `BottomTabBar` | none | Web: sidebar, rail and tabs by width. Native is the phone layout only: `BottomTabBar` (`tabs`, `bottomInset`), with Expo Router owning the screens |
| `Alert` | `variant` (`default`, `destructive`, `warning`) | Native takes `icon` as a prop (and `iconClassName`): React Native has no child selector to place and tint an `<svg>` child as web does |
| `Select`, `SelectItem` | `value`, `onValueChange`; `SelectItem` `value` | The root `value` is a string on Radix, a `{ value, label }` option on `@rn-primitives`; the item text is `children` on web and the `label` prop on native |
| `DropdownMenu` parts | `Trigger`, `Content`, `Item`, `Label`, `Separator` | Native `Item` adds `variant` (`default`, `destructive`) and `inset`, and `Label` adds `inset`, as the Reusables registry ships them; the sub-menu, checkbox, radio, shortcut, group and portal parts are native only and unused |
| `SelectValue` | `placeholder` | Required on `@rn-primitives`, optional on Radix |
| `Avatar` | the image and fallback parts | `@rn-primitives` requires `alt` on the root and its image takes React Native's `source`; Radix's image takes `src` and `alt` |
| `Button`, `Badge` | `variant`, `size` (`Button`) | `asChild` is on web `Button` (links) and on native `Badge`, as each registry ships it; native `Button` text is a `Text` child |
| `RadioGroup`, `Tabs`, `Checkbox`, `Switch` | `value` / `checked` and its change handler | Controlled only on `@rn-primitives` (both required); Radix also takes `defaultValue` / `defaultChecked` |
| `Popover`, `AlertDialog`, `Dialog`, `Select` parts | | Web only: `PopoverAnchor`. Native only: the `Overlay`, `Portal`, group, label, separator and scroll parts the Reusables files export |
| `Popover`, `DropdownMenu`, `Select` | `onOpenChange` | Open state is internal on `@rn-primitives`; Radix also takes `open` / `defaultOpen` |
| `Dialog` | `closeLabel` on `DialogContent` | Equal (`AlertDialog`, `Popover`, `DropdownMenu` and `Select` have no close button) |
| `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select` content | | Native only: `portalHost`, as there is no DOM to portal into |

### Catalogue and design source

- Code is the source of truth. Figma Starter (free) is optional for sketches only: 3 design files, about 3 pages each, no Dev Mode, no team libraries.
- Storybook, two builds composed into one static site on Cloudflare Pages (own Pages project, PR previews like admin and web): `packages/ui` with `@storybook/react-vite` (the build lives in its own workspace package `packages/storybook`, so web and admin builds never run it), `packages/ui-native` with `@storybook/react-native-web-vite` plus the `uniwind/vite` plugin. The web rendering of native components does not show native shadows, ripple, gestures or font rendering: check those on a device.

## Rollout

One epic, `Epic: UI/UX overhaul and design system` (#259), ten sub-issues, all shipped (ds.1 to ds.9 merged, ds.10 with this reference), in this order:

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

Later, outside the epic: web and mobile adoption of the cross-type search (`GET /api/search`) and My list (`GET /api/me/items`), logo design.
