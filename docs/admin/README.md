# Admin Documentation

Central hub for all admin‑panel documentation.

## 📚 Documentation Index


- **Authentication System** – Detailed admin authentication guide: [/docs/admin/authentication-system.md](/docs/admin/authentication-system.md)
- **Design System** – Tailwind + shadcn/ui (`@alacarte/ui`) theme and styling conventions: [/docs/admin/design-system.md](/docs/admin/design-system.md)
- **Deployment Guide** – Production deployment instructions: [/docs/admin/deployment.md](/docs/admin/deployment.md)
- **Backend Requirements** – API specifications needed by the admin panel: [/docs/admin/backend-requirements.md](/docs/admin/backend-requirements.md)
- **Schema Management Guide** – How to create and manage item type schemas: [/docs/admin/schema-management.md](/docs/admin/schema-management.md)

## 🔌 API access

The admin calls the Rust API only through [`@alacarte/api-client`](/packages/api-client/AGENTS.md) (`src/lib/api/client.ts`: `client` = openapi-fetch, `$api` = openapi-react-query), typed from the committed `openapi.json`, and renders dynamic item fields with [`@alacarte/domain`](/packages/domain/AGENTS.md). There are no hand-written calls or response types: a route missing or wrong in the spec is fixed with its `#[utoipa::path]` in `apps/api` and regenerated (`pnpm turbo run generate`). The Rust API sends no CORS headers yet, so a browser on another origin needs a proxy in front of it.

## 🔗 Cross‑App Features

For a view of how the admin panel integrates with the rest of the platform, see the feature docs:
- Authentication – [/docs/features/authentication.md](/docs/features/authentication.md)
- Internationalization – [/docs/features/internationalization.md](/docs/features/internationalization.md)
- Adding New Item Types – [/docs/guides/adding-new-item-types.md](/docs/guides/adding-new-item-types.md)

---

> **Note:** Admin has no app-level README. Setup and deployment are in [deployment.md](deployment.md) and `apps/admin/.env.example`. This document is the hub for deeper admin documentation.
