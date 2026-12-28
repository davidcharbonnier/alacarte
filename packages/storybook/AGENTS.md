# packages/storybook — Storybook

## Purpose

`@alacarte/storybook`: the component and token catalogue of `packages/ui` (and, composed in, of `packages/ui-native`) (`@storybook/react-vite`, axe add-on). A package of its own so that `apps/web` and `apps/admin` never build Storybook through `^build`.

## Ownership

- Code: `packages/storybook/`; stories import components from `@alacarte/ui/components/*`, never from relative paths
- Deploy: Cloudflare Pages project `CLOUDFLARE_PAGES_PROJECT_STORYBOOK`, by `.github/workflows/storybook-preview.yml` (PR previews `pr-<number>`, production branch on a push to `master`); setup in `docs/operations/deployment-setup.md`

## Local Contracts

- `.storybook/preview.tsx` imports `@alacarte/ui/styles.css` and toggles `.dark` on `<html>` from the toolbar; axe runs on every story (violations show in the a11y panel; the page-level rules `landmark-one-main`, `page-has-heading-one` and `region` are off, as a story is a fragment)
- Story tests: `test` (`vitest.config.ts`, `@storybook/addon-vitest` in headless Chromium) runs every story once per theme (projects `light` and `dark`, through `import.meta.env.STORYBOOK_THEME`) and fails on any axe violation; CI runs it in the `js` job. A story must not pin the `theme` global. `packages/storybook-native` has the same setup. `turbo.json` makes both `test` tasks depend on the dependencies' `typecheck`, so a component change is not answered from the cache
- A story is checked as it renders: an overlay that stays closed (the native Dialog, AlertDialog, Popover, DropdownMenu and Select stories) has only its trigger checked
- A violation is fixed in the component or the story; disabling a rule for one story needs a comment saying why
- `stories/**/*.stories.tsx`, one file per component family; `Foundations/Tokens` shows the palette and type; `Components/App shell` has the three layouts at their own viewports (`sidebar`, `rail`, `phone` in the toolbar), `Components/Items` (item components, `States`, the six `Illustrations` with and without a type icon and colour, the `Logo`) and `Components/Filters and sharing` the other item components
- Output `dist/` (turbo `build` output); telemetry is off
- The React Native Storybook (`packages/storybook-native`, a `devDependency`) is composed in: `build` copies its `dist` to `dist/native` and `main.ts` lists it under `refs` (`./native`, production builds only; `pnpm dev` shows the web catalogue alone, run `pnpm --filter @alacarte/storybook-native dev` for the native one). One static site, one Pages project

## Work Guidance

- A new or changed `packages/ui` component gets a story in both themes (toolbar), with real, plain copy
- Tailwind sees only literal class names: no string-built classes

## Verification

- `pnpm turbo lint typecheck test build --filter=@alacarte/storybook`
- Story tests need Chromium once: `pnpm --filter @alacarte/storybook exec playwright install --with-deps --only-shell chromium`. Both catalogues: `pnpm turbo test --filter='@alacarte/storybook*'`. One story file or theme: `pnpm --filter @alacarte/storybook test --project dark tokens` (the filter matches story file names)
- To inspect a failure, open the story in `pnpm --filter @alacarte/storybook dev` with the a11y panel, in the failing theme

## Child DOX Index

No children.
