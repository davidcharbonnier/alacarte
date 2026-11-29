# packages/tsconfig — Shared TypeScript configs

## Purpose

`@alacarte/tsconfig`: strict base TS options shared by every TS package and app.

## Ownership

- Code: `packages/tsconfig/`
- Consumers extend it: `"extends": "@alacarte/tsconfig/react.json"` and declare `"@alacarte/tsconfig": "workspace:*"` in `devDependencies`

## Local Contracts

- `base.json`: strict, `noEmit`, bundler resolution, ES2022
- `react.json`: `base.json` + `jsx: react-jsx`
- Per-project options (`include`, `paths`, `baseUrl`) stay in the consumer's `tsconfig.json`

## Verification

- `pnpm turbo typecheck` from the repo root

## Child DOX Index

No children.
