# packages/tokens — Design tokens

## Purpose

`@alacarte/tokens`: the platform-neutral source of the brand (plan: `docs/architecture/design-system-plan.md`). Consumed by `packages/ui` (web, admin, Storybook), by `packages/ui-native` and `apps/mobile` through Uniwind (the app's CSS entry imports it; `metro.config.js` derives the Uniwind dark form) and by `packages/storybook-native` as is.

## Ownership

- Code: `packages/tokens/`
- The only place colors, radius and font names are defined. the Android adaptive icon `backgroundColor` in `apps/mobile/app.config.ts` is the one hand-typed copy (Node reads it at build time and cannot import the CSS), a comment there points to `theme.css`

## Local Contracts

- `theme.css`: `:root` (light), `.dark`, `@theme inline` (Tailwind v4 names `--color-*`, radius, `--font-sans` Figtree, `--font-serif` Fraunces). Semantic names follow shadcn. No Tailwind import and no font files, so Uniwind reads it as is (`:root` = light; mobile derives the Uniwind form of the `.dark` block from it in `apps/mobile/metro.config.js`, so keep `.dark { … }` a flat block with no nested braces). Accent is terracotta (never errors or warnings); sage is the only action colour
- `fonts.css`: self-hosted `@fontsource-variable/fraunces` (`opsz` axis) and `@fontsource-variable/figtree`; web only (mobile bundles static TTFs of `@expo-google-fonts/*` through the `expo-font` plugin in `apps/mobile/app.config.ts`, registered under the family names `Figtree Variable` and `Fraunces Variable` that `theme.css` uses). `packages/ui/src/styles.css` imports both CSS files
- `type-colors.json`: item-type colour names with a `light` and a `dark` strong value (4.5:1 on background and card). A schema stores the name, never a hex
- `icons.json`: allowlist of lucide icon names (kebab-case) for item types
- `illustrations.json` (ds.10): the six generic drawings (`plate`, `glass`, `notebook`, `search`, `offline`, `error`) as data, viewBox `[240, 160]`: `shapes` (`e` = `circle`, `ellipse` or `path`, SVG geometry attributes, `fill`, `stroke`, `sw`) and an icon `slot` (`x`, `y`, `size`). A paint is a theme token name or `type` (the item type's colour). Rendered by `Illustration` in `packages/ui` and `packages/ui-native`; the API does not read it. `illustrations.test.mjs` checks the tokens exist in `theme.css` and the slots fit the picture
- The API embeds both files at compile time (`include_str!` in `apps/api/src/schemas/rules.rs`, it rejects other names), so the JSON is the only list; `apps/api/Dockerfile` copies them and CI runs the api checks on any change here. Adding or removing a name: edit the JSON; the pre-commit hook adds `apps/api/tokens.lock` to the same commit, which releases the API (CI requires `feat`, `fix`, `perf`, `revert` or a breaking commit). Without hooks or on a failed check: `docs/operations/ci-cd-setup.md` (API and design tokens)
- A token added to `:root` is added to `.dark` and `@theme inline` in the same change

## Work Guidance

- Edit values in `theme.css` only; then run the test. Add the new pair to `contrast.test.mjs` if a new foreground/background combination appears
- Adding an icon: use the lucide name, the test fails on an unknown one; the API picks it up on its next build (`cargo test -p api`: names must stay unique kebab-case, colour names at most 7 characters for the `varchar(7)` column). Same for a colour name. A new icon also needs `admin.icon.<name>`, and a new colour `admin.color.<name>`, in both catalogs of `packages/i18n` (its test fails without them)

## Verification

- `pnpm turbo test --filter=@alacarte/tokens` (`node --test`): WCAG 2.2 AA in both themes (text 4.5:1, input outline and ring 3:1, type colours, destructive tint), same token set in both themes, every allowlisted icon exists in `lucide-react`

## Child DOX Index

No children.
