# API Documentation

Complete REST API documentation for the À la carte platform.

## 🎯 Purpose of This Documentation

This documentation serves as the **primary reference for API developers** working with the À la carte backend. For cross-app feature documentation, see the [Features documentation](/docs/features/).

## 📚 Documentation Structure

### Quick Start & Reference
- **[Local development](/docs/getting-started/local-development.md#api-only)** - Run the API locally
- **[API Endpoints Reference](endpoints.md)** - Complete endpoint documentation
- **[Rust API](rust-api.md)** - the API (`apps/api`): config, Docker, baseline migration, routes

### Deployment & Operations
- **[Deployment](deployment.md)** - Docker, Cloud Run, env vars
- **[Security](security.md)** - Security reference: Google auth, JWT, middleware, CORS, error handling

### Implementation Guides
- **[Adding New Item Types](/docs/guides/adding-new-item-types.md#step-3-verify-in-api)** - Backend implementation guide

## 🔗 Related Documentation

### Cross-App Features
For feature documentation that spans multiple applications (API, Client, Admin):
- **[Authentication System](/docs/features/authentication.md)** - OAuth and JWT across all apps
- **[Privacy Model](/docs/features/privacy-model.md)** - Privacy-first architecture
- **[Rating System](/docs/features/rating-system.md)** - Polymorphic rating system

### App-Specific Documentation
- **[API Implementation Details](rust-api.md)** - Configuration, routes and decisions of `apps/api`
- **[Mobile](/docs/mobile/README.md)** and **[Web](/docs/web/README.md)** - client documentation
- **[Admin Documentation](/docs/admin/)** - Admin SPA documentation

## 🚀 Quick Links

**Common Tasks:**
- [Migrations](rust-api.md) - applied by the API on startup
- [Seeding data](endpoints.md) - `POST /admin/items/:type/seed`

**API Reference:**
- [Authentication endpoints](endpoints.md#-authentication)
- [User management](endpoints.md#-user-management)
- [Item endpoints](endpoints.md#-dynamic-item-endpoints)
- [Rating endpoints](endpoints.md#-rating-endpoints)
- [Admin endpoints](endpoints.md#-admin-schema-endpoints)

## 📦 Technology Stack

- **Language:** Rust
- **Framework:** axum
- **Database:** Postgres 16+ with sqlx
- **Authentication:** Google OAuth + JWT
- **Deployment:** Docker + Google Cloud Run
