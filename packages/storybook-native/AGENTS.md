# packages/storybook-native — Storybook for React Native components

## Purpose

`@alacarte/storybook-native`: the catalogue of `packages/ui-native` (`@storybook/react-native-web-vite` + the `uniwind/vite` plugin + axe add-on): the components render through `react-native-web` in the browser. It is built on its own and composed into the `packages/storybook` site (section `Native`).

## Ownership

- Code: `packages/storybook-native/`; stories import components from `@alacarte/ui-native/components/*`, never from relative paths
- Deploy: not on its own. `packages/storybook`'s `build` copies this package's `dist/` to `packages/storybook/dist/native`, so the Pages project `CLOUDFLARE_PAGES_PROJECT_STORYBOOK` (see `packages/storybook/AGENTS.md`) serves both; `pnpm turbo build --filter=@alacarte/storybook` builds this one first (`devDependency`)

## Local Contracts

- `.storybook/global.css` is the Uniwind CSS entry: `tailwindcss`, `uniwind`, then `@alacarte/tokens/theme.css` as is (on the web the `.dark` block works; the Metro-only rewrite of `apps/mobile` is not needed and would lose to the unlayered `:root`), `@source` for `ui-native` and the stories. `main.ts` writes `ui-native/src/uniwind-types.d.ts` through the plugin's `dtsFile`
- `.storybook/preview.tsx` imports `@alacarte/tokens/fonts.css` (the web copy of the fonts; mobile bundles TTFs with `expo-font`), toggles Uniwind's theme from the toolbar (`Uniwind.setTheme`) and mounts a `PortalHost` for dialogs and menus; axe runs on every story; `test` fails on a violation in light or dark (same setup as `packages/storybook/AGENTS.md`). It checks the `react-native-web` rendering, not the Android one, and only what is on screen after the story's `play`: the Popover, DropdownMenu (and its choices and submenu) and Select stories open their overlay in `play` (`storybook/test`, with an assertion that the content showed); the content of a closed overlay is not checked. `PopoverRenamedStory` (tag `!dev`: tested, not listed in the sidebar) checks that the web dialog's name follows the props
- `stories/*.stories.tsx`: Button, Forms, Display, Overlays, App (the own components: type icons, ratings, item cards, filters, states and toasts, `StarInput`, `ShareSheet` open, `Illustrations` (the six drawings with and without a type icon and colour), navigation, sheet), real plain copy
- Output `dist/` (turbo `build` output); telemetry is off; dev port 6007

## Work Guidance

- A new or changed `packages/ui-native` component gets a story in both themes (toolbar)
- Tailwind sees only literal class names: no string-built classes
- Pin `@types/react` to the exact version of `apps/mobile` (see `packages/ui-native/AGENTS.md`); `storybook` and the framework stay on the same version as `packages/storybook`. The registry's release-age policy rejects a Storybook release younger than a day: use the previous patch

## Verification

- `pnpm turbo lint typecheck test build --filter=@alacarte/storybook-native` (Chromium install: see `packages/storybook/AGENTS.md`)
- `pnpm --filter @alacarte/storybook-native dev` and each story with the a11y panel in light and dark
- The composed site: `pnpm turbo build --filter=@alacarte/storybook`, serve `packages/storybook/dist` and open `Native` in the sidebar

## Child DOX Index

No children.
