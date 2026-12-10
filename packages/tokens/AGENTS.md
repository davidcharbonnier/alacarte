# packages/tokens — Design tokens

## Purpose

`@alacarte/tokens`: the platform-neutral source of the brand (plan: `docs/architecture/design-system-plan.md`). Consumed by `packages/ui` (web, admin, Storybook) and, as a trial (ds.7), by `apps/mobile` through Uniwind.

## Ownership

- Code: `packages/tokens/`
- The only place colors, radius and font names are defined. `apps/mobile/src/theme.ts` is the temporary exception until the mobile epic work (#259, ds.7-ds.9)

## Local Contracts

- `theme.css`: `:root` (light), `.dark`, `@theme inline` (Tailwind v4 names `--color-*`, radius, `--font-sans` Figtree, `--font-serif` Fraunces). Semantic names follow shadcn. No Tailwind import and no font files, so Uniwind reads it as is (`:root` = light; mobile derives the Uniwind form of the `.dark` block from it in `apps/mobile/metro.config.js`, so keep `.dark { … }` a flat block with no nested braces). Accent is terracotta (never errors or warnings); sage is the only action colour
- `fonts.css`: self-hosted `@fontsource-variable/fraunces` (`opsz` axis) and `@fontsource-variable/figtree`; web only (mobile bundles the files with `expo-font`). `packages/ui/src/styles.css` imports both CSS files
- `type-colors.json`: item-type colour names with a `light` and a `dark` strong value (4.5:1 on background and card). A schema stores the name, never a hex
- `icons.json`: allowlist of lucide icon names (kebab-case) for item types
- The API embeds both files at compile time (`include_str!` in `apps/api/src/schemas/rules.rs`, it rejects other names), so the JSON is the only list; `apps/api/Dockerfile` copies them and CI runs the api checks on any change here. Adding or removing a name: edit the JSON only
- A token added to `:root` is added to `.dark` and `@theme inline` in the same change

## Work Guidance

- Edit values in `theme.css` only; then run the test. Add the new pair to `contrast.test.mjs` if a new foreground/background combination appears
- Adding an icon: use the lucide name, the test fails on an unknown one; the API picks it up on its next build (`cargo test -p api`: names must stay unique kebab-case, colour names at most 7 characters for the `varchar(7)` column). Same for a colour name

## Verification

- `pnpm turbo test --filter=@alacarte/tokens` (`node --test`): WCAG 2.2 AA in both themes (text 4.5:1, input outline and ring 3:1, type colours, destructive tint), same token set in both themes, every allowlisted icon exists in `lucide-react`

## Child DOX Index

No children.
