# Rating System

> **See also:** API rating endpoints are documented in [/docs/api/endpoints.md](/docs/api/endpoints.md). Client behavior per screen: [mobile](/docs/mobile/README.md#rating), [web](/docs/web/README.md); parity record: [feature inventory](/docs/architecture/flutter-feature-inventory.md).

**Last Updated**: December 2026  
**Status**: Production-Ready

Users create, edit, share and delete ratings for items of any type. The result is a personal reference list, enhanced by recommendations other users share (see [Sharing System](/docs/features/sharing-system.md)).

## Behavior

- **Create:** from the item detail screen (*Rate [ItemName]*). Star rating in half-star steps (0.5 to 5); 0 cannot be submitted (the API rejects a zero grade); optional notes. One rating per user and item: a duplicate is an API error.
- **Edit:** the form is pre-filled; submit is enabled only when a value changed. Only the author can edit.
- **Share / unshare:** a dialog lists shareable users (`GET /api/users/shareable`) with the current viewers pre-selected; saving sends one batch call per action type. *Make private* clears all viewers. Details: [Sharing System](/docs/features/sharing-system.md).
- **Delete:** confirmation warns about the sharing impact. Deletion is a soft delete on the backend: the viewer rows stay but the rating is no longer returned.
- **Display:** the item detail shows the user's own rating (stars, notes, edit/share/delete actions), the community statistics (anonymous average and count) and the recommendations (ratings shared with the user, author display name from `rating.authorName`, localized "Anonymous User" fallback).
- **List badges:** personal (sage on web, purple on mobile), recommendations (terracotta on web, green on mobile), community (ochre on web, orange on mobile) keep one colour identity across list, detail and actions.
- **Home metrics:** count unique rated items, not ratings.

## API used

- `POST /api/rating/new` - create
- `PUT /api/rating/:id` - update
- `PUT /api/rating/:id/share` - share with users (batch: `user_ids`)
- `PUT /api/rating/:id/hide` - unshare from users (batch: `user_ids`; legacy `user_id` still accepted)
- `PUT /api/rating/bulk/private` - remove all viewers from all ratings
- `PUT /api/rating/bulk/unshare/:userId` - remove one user from all shares
- `GET /api/rating/viewer/:id` - the user's complete list (personal + shared)
- `GET /api/stats/community/:id` - community stats for one item (`total_ratings`, `average_rating`, `item_id`)

## Edge cases

- Rating range 0.5-5.0, author-only edit/share, at least one user to share with.
- After every rating operation the affected lists and stats are refreshed; merged lists must not contain duplicates.
- Offline: the app shows its server-unavailable screen, no offline writes.
- Localization: all rating strings exist in EN and FR (`packages/i18n`).
