# API Documentation

Complete REST API documentation for the À la carte platform.

## 🎯 Purpose of This Documentation

This documentation serves as the **primary reference for API developers** working with the À la carte backend. For cross-app feature documentation, see the [Features documentation](/docs/features/).

## 📚 Documentation Structure

### Quick Start & Reference
- **[API Quick Start](/legacy/api-go/README.md)** - Getting started with the API
- **[API Endpoints Reference](endpoints.md)** - Complete endpoint documentation
- **[Rust API](rust-api.md)** - Rust replacement skeleton (`apps/api`): config, Docker, baseline migration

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
- **[API Implementation Details](/legacy/api-go/README.md)** - Detailed API setup and usage
- **[Mobile](/docs/mobile/README.md)** and **[Web](/docs/web/README.md)** - client documentation
- **[Admin Documentation](/docs/admin/)** - Admin SPA documentation

## 🚀 Quick Links

**Common Tasks:**
- [Running migrations](/legacy/api-go/README.md#running-migrations) - Automatic on startup
- [Seeding data](/legacy/api-go/README.md#seeding-data) - Development data setup
- [Testing endpoints](/legacy/api-go/README.md#testing-endpoints) - API testing examples

**API Reference:**
- [Authentication endpoints](endpoints.md#-authentication)
- [User management](endpoints.md#-user-management)
- [Item endpoints](endpoints.md#-dynamic-item-endpoints)
- [Rating endpoints](endpoints.md#-rating-endpoints)
- [Admin endpoints](endpoints.md#-admin-schema-endpoints)

## 📦 Technology Stack

- **Language:** Go 1.25+
- **Framework:** Gin
- **Database:** Postgres 16+ with GORM
- **Authentication:** Google OAuth + JWT
- **Deployment:** Docker + Google Cloud Run
