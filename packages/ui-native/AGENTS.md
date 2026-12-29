# packages/ui-native — React Native components

## Purpose

`@alacarte/ui-native`: React Native Reusables components on Uniwind (Tailwind v4 for RN) over `@alacarte/tokens`, for `apps/mobile`. The mobile counterpart of `packages/ui`: same component names and props where the platforms allow (plan: `docs/architecture/design-system-plan.md`). Its Storybook is `packages/storybook-native`.

## Ownership

- Code: `packages/ui-native/`
- Consumers declare `"@alacarte/ui-native": "workspace:*"` in `dependencies` (today only `apps/mobile`, every screen since ds.9 #268)
- React Native only: no DOM (except `src/lib/web-overlay-name.tsx`, behind `Platform.OS === 'web'`, for the Storybook rendering), no `react-dom`. The web apps use `packages/ui`

## Local Contracts

- Source-only, no build step: exports `@alacarte/ui-native/components/<name>` (one file per component in `src/components/`) and `@alacarte/ui-native/lib/utils` (`cn`). Components import `cn` by relative path
- Components: `alert`, `alert-dialog`, `avatar`, `badge`, `button`, `card`, `checkbox`, `dialog`, `dropdown-menu`, `icon`, `input`, `label`, `popover`, `radio-group`, `select`, `separator`, `sheet`, `skeleton`, `switch`, `tabs`, `text`, `textarea` (+ `native-only-animated-view`), and our own (ds.9): `bottom-tab-bar`, `chip`, `filter-bar`, `filter-chip`, `illustration`, `item-card`, `item-thumb`, `logo-mark`, `page-header`, `rating-badge`, `share-sheet`, `star-input`, `star-rating`, `state-panel`, `toast`, `type-badge`, `type-icon`. `TypeIcon` registers the 30 icons of `packages/tokens/icons.json` (a test keeps them in sync) and takes colours from `type-colors.json`; unknown names fall back to a help icon. Web only, by platform: `ImageLightbox` (the app has its own pinch-zoom viewer), `AppShell` (`BottomTabBar` is its phone part), the `ItemCard` grid. `StarInput` needs a `GestureHandlerRootView` at the app root and is 44 dp high by default; `ShareSheet` is stateless, like web's. `Illustration` (`name`, `icon`, `color`, `size`) draws `@alacarte/tokens/illustrations.json` with `react-native-svg`: each shape's paint goes through a literal `text-*` class (`COLOR_CLASS`, a test keeps it equal to the JSON's tokens; Uniwind ignores the class when the prop is set, so never pass both) and the type colour is the hex of `typeColor`; the type icon sits in the slot; hidden from screen readers. `StatePanel` takes `illustration`, `typeIcon`, `typeColor` (or a small `icon`), `title`, `body`, `action`, `error`; `FilterBar` has `leading` and `trailing` slots like web. Parity table: `docs/architecture/design-system-plan.md` (Components)
- Copied from the Reusables `uniwind` registry (`https://reactnativereusables.com/r/uniwind/<name>.json`) and adapted to our palette; keep the adaptations when re-adding a component: hover, press and focus states use `secondary` (`accent` is terracotta, never a state colour); the destructive text is `text-destructive-foreground`; dialog surfaces are `bg-popover`; `border-input` for control outlines; no `dark:bg-input/NN` tints (our `input` is a solid outline colour, not a translucent fill); fonts: every component that renders its own text sets the font (`font-sans`, headings and dialog titles `font-serif`), because React Native has no inherited body font; no `sm:h-*` size shrinks (tablets must keep 44 px); text inputs use Uniwind's `placeholderTextColorClassName` (not `placeholderClassName`); `Alert` has the `warning` variant and `DialogContent` the `closeLabel` prop, like web
- Names: `PopoverContent` and `SelectContent` have no accessible name of their own; pass `aria-label` or `aria-labelledby` (not with `asChild` on the web, where the name then stays on your child). `DropdownMenuContent` is named by its trigger on the web only (Radix); the native `@rn-primitives` menu sets no label, so pass one there too. What TalkBack reads for any of these is not checked
- Open overlays on the web (Storybook only; native props are unchanged): `@rn-primitives` needs these adaptations, keep them when re-adding a component. `lib/web-overlay-name.tsx` copies the name onto Radix's `dialog` / `listbox`; `DropdownMenuContent` and `DropdownMenuSubContent` put a `View` (`asChild`) in place of the focusable `Pressable` inside `menu`; `DropdownMenuCheckboxItem` restores `menuitemcheckbox`; `DropdownMenuTrigger` and `SelectTrigger` take `tabIndex={-1}` while open. That last one covers the trigger only: Radix's modal layer `aria-hidden`s the whole page, so axe `aria-hidden-focus` would still report other focusable content behind an open menu or list
- Touch targets 44 px: `Button` default `h-11`, `lg` `h-12`, `icon` `size-11`, `sm` `h-9` with a 4 px `hitSlop`; `Input` and `Select` trigger `h-11` (no `size` prop, like web); Select and dropdown rows `py-3`; `Checkbox`, `RadioGroupItem`, `Switch`, `TabsTrigger` and the dialog close button add `hitSlop` up to 44 px
- Reduce-motion: every Reanimated animation passes `ReduceMotion.System` (enter/exit fades, `Skeleton` pulse); keep it on new ones
- Icons: `lucide-react-native`, imported one icon at a time (`import X from 'lucide-react-native/icons/x'`), never from the barrel: Metro does not tree-shake it, and the barrel added about 2.3 MB to the Android bundle (Button + Dialog: 4.18 MB with per-icon imports, 6.50 MB with the barrel, `expo export --no-bytecode`). Type-only imports (`LucideIcon`) from the package root are fine. `Icon` applies only size and color classes: `absolute`, `left-*`, margins and `shrink-0` are dropped silently, so position or space an icon through a wrapper `View` (see `alert.tsx`, `filter-bar.tsx`)
- Classes: Tailwind sees only literal class names. The consumer's CSS entry must `@source` this package (`apps/mobile/src/global.css`, `packages/storybook-native/.storybook/global.css`)
- Peers come from the consumer (`react-native`, `react`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-screens`, `react-native-svg`, `lucide-react-native`, `uniwind`, `tailwindcss`); they are also `devDependencies` pinned to the app's exact versions so `tsc` and the tests resolve the same copies as the app (a different `@types/react` here would give pnpm a second `react-native` copy and TypeScript would not see Uniwind's `className`). Keep `@types/react` equal to `apps/mobile`'s resolved version
- `src/uniwind-types.d.ts` is generated (by the `uniwind/vite` plugin of `packages/storybook-native`, same content as Metro's in `apps/mobile`), committed and excluded from Biome: `tsc` needs it for `className`
- `Dialog`, `Sheet`, `Select`, `Popover`, `DropdownMenu` and `AlertDialog` render through `@rn-primitives/portal`: the app root needs a `<PortalHost />` (`apps/mobile/src/app/_layout.tsx`, the Storybook preview)

## Work Guidance

- Add a component: fetch it from the registry URL above, rewrite the `@/registry/uniwind/...` imports to relative paths, apply the contracts above, add a story in `packages/storybook-native`, run `pnpm biome check --write packages/ui-native`
- Colours only through the tokens (`packages/tokens/theme.css`); no hex or palette classes
- A component added to `packages/ui` gets its native twin here with the same props, and the other way round

## Verification

- `pnpm turbo lint typecheck test --filter=@alacarte/ui-native` (Jest + jest-expo: class contracts of `Button`, the `TypeIcon` registry, `gradeAt` of `StarInput`, native props untouched by `withWebOverlayName`). Jest needs the `uniwind` transform and a mapper from `lucide-react-native/icons/*` to its CommonJS build (`jest.config.js`)
- Accessibility, as CI runs it (axe on every story, light and dark): `pnpm turbo test --filter=@alacarte/storybook-native` (Chromium install: `packages/storybook/AGENTS.md`)
- Visual: `pnpm --filter @alacarte/storybook-native dev`, each story in light and dark with the a11y panel. Not covered by Storybook (web rendering): native shadows, ripple, gestures, Reanimated on the native driver, font rendering. Check these on a device (`apps/mobile`, release APK)

## Child DOX Index

No children. Tokens: `packages/tokens/AGENTS.md`; stories: `packages/storybook-native/AGENTS.md`.
