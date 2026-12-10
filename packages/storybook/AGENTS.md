# packages/storybook — Storybook

## Purpose

`@alacarte/storybook`: the component and token catalogue of `packages/ui` (`@storybook/react-vite`, axe add-on). A package of its own so that `apps/web` and `apps/admin` never build Storybook through `^build`.

## Ownership

- Code: `packages/storybook/`; stories import components from `@alacarte/ui/components/*`, never from relative paths
- Deploy: Cloudflare Pages project `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`, by `.github/workflows/storybook-preview.yml` (PR previews `pr-<number>`, production branch on a push to `master`); setup in `docs/operations/deployment-setup.md`

## Local Contracts

- `.storybook/preview.tsx` imports `@alacarte/ui/styles.css` and toggles `.dark` on `<html>` from the toolbar; axe runs on every story (violations show in the a11y panel); no story test runner yet, so CI does not fail on them
- `stories/**/*.stories.tsx`, one file per component family; `Foundations/Tokens` shows the palette and type
- Output `dist/` (turbo `build` output); telemetry is off
- `packages/ui-native` (epic #259, ds.8) will compose a second Storybook here later

## Work Guidance

- A new or changed `packages/ui` component gets a story in both themes (toolbar), with real, plain copy
- Tailwind sees only literal class names: no string-built classes

## Verification

- `pnpm turbo lint typecheck build --filter=@alacarte/storybook`; open `pnpm --filter @alacarte/storybook dev` and check each story with the a11y panel in light and dark

## Child DOX Index

No children.
