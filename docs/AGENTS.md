# docs — Centralized Documentation

## Purpose

Central documentation hub for the À la carte monorepo. Organized by purpose rather than by app. Covers cross-app features, app-specific details, architecture, operations, and contributor guides.

## Ownership

- All `docs/` markdown files
- Documentation is the source of truth for feature behavior and architecture

## Local Contracts

- Organization by purpose: `features/`, `architecture/`, `api/`, `client/`, `mobile/`, `web/`, `admin/`, `guides/`, `getting-started/`, `operations/`
- Cross-app feature docs (`features/`) describe behavior spanning all three apps
- App-specific docs (`api/`, `client/`, `mobile/`, `web/`, `admin/`) contain implementation details
- `api/`, `admin/`, `client/` have hub READMEs; `docs/README.md` indexes the rest
- Per-app quick-starts live in each app's own README (`legacy/api-go`, `legacy/client-flutter`; admin has none — see `docs/admin/deployment.md`); `getting-started/` holds the cross-app setup
- Guides (`guides/`) are task-oriented walkthroughs
- Operations (`operations/`) cover CI/CD, deployment, secrets, and the API cutover/rollback runbook (`api-rollback.md`: keep it true to `release.yml`, `deploy-api.yml` and the Rust env config)
- `architecture/flutter-feature-inventory.md` is the acceptance checklist for the Expo/web rewrites: derived from `legacy/client-flutter` code, tick items (stable IDs) in the PR that ships them, and keep it until `legacy/client-flutter` is deleted (plan 9.1). Untagged items have separate `M[ ] W[ ]` ticks (mobile and web tracks tick their own box); section 22 holds one recorded `Decision` per D-nn (owner or overrulable default): a PR that changes a behavior edits that line (decisions with no D-nn sit inline on their item); a box left open names its owner issue on the item (a release issue for manual checks, else a follow-up)

## Work Guidance

- When adding features or changing behavior, update relevant docs in `docs/`
- Cross-reference related docs; use root-absolute (`/docs/...`) or relative links, and make sure they resolve
- Keep docs concise and actionable
- Follow existing structure: purpose-first organization
- When adding new docs, update the hub README (`docs/README.md`) with a new navigation entry

## Verification

- No automated verification configured
- Manual review: doc links resolve, examples are current, structure follows conventions

## Child DOX Index

No children. Flat docs under `docs/`; subdirectories are organizational only.