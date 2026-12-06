# Privacy Model Documentation - Backend

> **Concepts first:** the cross-app privacy model (visibility tiers, audience, sharing behavior, cascade rules, privacy guarantees) lives in [docs/features/privacy-model.md](/docs/features/privacy-model.md). This document covers only the backend implementation.

---
**Last Updated:** November 2026  
**Related Documentation:**
- [Privacy Model (canonical)](/docs/features/privacy-model.md)
- [Authentication System](authentication-system.md)
---

## Data Schema

### Privacy-Focused User Model

`users` table (`apps/api/migrations/0001_baseline.sql`):

- Authentication: `google_id` and `email` (unique), `full_name`, `avatar`
- Privacy: `display_name` (unique), `discoverable` (default `true`), `profile_completed` (default `false`), `is_admin` (default `false`)
- `last_login_at`

### Rating Model with Viewers

`ratings` table: `grade`, `note`, `item_id` (cascades when the item is deleted) and `user_id`, soft delete through `deleted_at`. `rating_viewers` (`rating_id`, `user_id`) lists the users who can see a rating.

A rating is visible to its author, and to the users in its viewers list; nobody else (`ratings/rules.rs`).

## API Endpoints

All privacy routes use the `require_full` guard. Registration in `apps/api/src/lib.rs`:

```text
# User account (display_name + discoverable updates)
GET    /api/user/me
PATCH  /api/user/me
DELETE /api/user/me

# Rating privacy
POST /api/rating/new
PUT  /api/rating/:id/share                 # batch share with user list
PUT  /api/rating/:id/hide                  # hide (make private)
GET  /api/rating/viewer/:id                # user's own + shared ratings

# Bulk privacy operations
PUT  /api/rating/bulk/private              # clear viewers on all ratings
PUT  /api/rating/bulk/unshare/:userId      # remove one user from all shares

# User discovery for sharing dialogs
GET  /api/users/shareable                  # previous_connections + discoverable
```

### Implementation Notes

- **`PATCH /api/user/me`** — partial update; writes only whitelisted fields (`display_name`, `discoverable`). A changed display name is validated like `/profile/complete` (2–50 chars, uniqueness → 409).
- **Bulk operations** (`/bulk/private`, `/bulk/unshare/:userId`) run per rating and return `ratings_affected` (plus `removed_user` display name for unshare).
- **`/users/shareable`** — returns `previous_connections` (users who have shared with the current user, via `rating_viewers` join) and `discoverable` users, excluding the requester and previous connections so previous connections appear first.
- **Ownership check** — all rating-mutation endpoints verify the rating's `user_id` matches the token user (403 otherwise).

## Security & Performance

### Database Indexes

One live rating per user per item: partial unique index `idx_ratings_user_item` on `(user_id, item_id)` where `deleted_at IS NULL`, plus `idx_ratings_item` on `item_id`.

---

**This privacy model backend implementation provides a secure, scalable foundation for user-controlled rating sharing while maintaining strong privacy protections and efficient query performance.**
