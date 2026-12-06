# Sharing System

> **See also:** Privacy architecture in [Privacy Model](/docs/features/privacy-model.md) · API endpoints in [/docs/api/endpoints.md](/docs/api/endpoints.md) · Backend privacy details in [/docs/api/privacy-model.md](/docs/api/privacy-model.md)

**Last Updated:** November 2026  
**Status:** Production Ready

The À la carte sharing system lets users share their ratings with specific other users. A shared rating appears in the recipient's item detail screen as a **Recommendation**. Sharing is always per-user and explicit: ratings are private by default, and unsharing a user (or making a rating private) removes their access immediately.

---

## 🎯 Sharing Model

### Per-User Shares

- Sharing is a many-to-many relationship between ratings and users, stored in the `rating_viewers` table (`rating_id`, `user_id`).
- The author is **not** stored as a viewer — ownership is implicit through `ratings.user_id`.
- A shared rating stays visible to the author and to every user in its viewer list; no one else can see it.
- Sharing never makes a rating public. There is no public visibility tier for individual ratings; community data is anonymous aggregates only (see [Privacy Model](/docs/features/privacy-model.md) — Community tier).

### Hide = Unshare

- "Hiding" a rating is the backend term for **unsharing** it from users. There is no separate hidden state: hiding removes viewer rows, so hidden users simply lose access.
- **Making a rating private** = unsharing it from everyone (empty viewer list). There is no "private" flag on the rating — private means zero viewers.
- Deleting a rating is a soft delete (`deleted_at`); soft-deleted ratings are no longer returned. The Rust API removes its `rating_viewers` rows (the retired Go API left them behind).

### Discoverability

- The share dialog lists only **discoverable** users plus **previous connections** (users who have shared with you before).
- Users can turn off discoverability in their privacy settings; existing shares keep working, but they disappear from other users' sharing dialogs.
- Only users with completed profiles (`profile_completed = true`) appear in sharing dialogs.
- The Rust API enforces this on `PUT /api/rating/:id/share`: ids outside that list (hidden users who never shared with you, incomplete profiles, yourself) are skipped silently, as unknown ids are. The retired Go API shared with any id.

---

## 📡 API Endpoints

| Method | Endpoint | Purpose | Body |
|---|---|---|---|
| `PUT` | `/api/rating/:id/share` | Share rating with users (batch) | `{"user_ids": [2, 3]}` |
| `PUT` | `/api/rating/:id/hide` | Unshare rating from users (batch or legacy single) | `{"user_ids": [2]}` or `{"user_id": 2}` |
| `PUT` | `/api/rating/bulk/private` | Make all the current user's ratings private | — |
| `PUT` | `/api/rating/bulk/unshare/:userId` | Remove one user from all the current user's shares | — |
| `GET` | `/api/users/shareable` | Users available for sharing | — |
| `GET` | `/api/rating/author/:id` | Current user's own ratings (with viewers) | — |
| `GET` | `/api/rating/viewer/:id` | The current user's own ratings plus ratings shared with them (`:id` must be their own user id) | — |
| `GET` | `/api/rating/:id` | Ratings **shared with** the current user for one item (`:id` is the item id; their own are not included) | — |

**Behavior details:**

- `PUT /api/rating/:id/share` requires `user_ids` (batch array). It appends viewers; duplicates are ignored. Only the author can share. Returns the updated rating with its viewer list.
- `PUT /api/rating/:id/hide` accepts `user_ids` (batch) or the legacy singular `user_id`; at least one is required. Only the author can unshare. Returns the updated rating.
- `PUT /api/rating/bulk/private` clears the viewer list of every rating owned by the current user and returns `{"message", "ratings_affected"}`.
- `PUT /api/rating/bulk/unshare/:userId` removes the target user from every rating the current user has shared with them and returns `{"message", "ratings_affected", "removed_user"}` (display name).
- Known gap: `previous_connections` comes from raw SQL that ignores `deleted_at`, so soft-deleted users (after `DELETE /api/user/me`) can still appear.
- `GET /api/users/shareable` returns `{"previous_connections": [...], "discoverable": [...]}` — previous connections are users who already share with the current user; discoverable users exclude the current user and previous connections. Both lists include only completed profiles.

---

## 📱 Client Behavior

The share dialog (mobile and web) opens pre-checked with the rating's current viewers and loads `GET /api/users/shareable` (previous connections and discoverable users, sorted alphabetically by display name; each with checkbox, display name, avatar or initials).

- Confirm is disabled until the selection differs from the initial one.
- **Make Private** (shown only when the rating is shared) clears the selection so one save unshares from everyone.
- Saving computes two diffs and issues **one API call per action type**: newly selected users → `PUT /api/rating/:id/share`; deselected users → `PUT /api/rating/:id/hide` with `user_ids`.
- Feedback depends on the action: unshare only → `ratingUnsharedFromUsers(count)`, share only → `shareRatingSuccess`, both → `sharingPreferencesUpdated`.
- States: loading (`loadingUsers`), load error with retry (`tryAgain`), no users (`noUsersAvailable`).

### Recipient Experience — "Recommendations"

- **Item detail:** each shared rating is a recommendation card with the author's avatar, display name (`rating.authorName`, localized `anonymousUser` fallback) and star grade. Empty state: `noSharedRatings` / `noSharedRatingsMessage(itemName)`.
- **Item list:** a "Recommendations" filter separates items recommended by others from the user's own.
- Shared ratings come from `GET /api/rating/viewer/:id` (author or viewer) and `GET /api/rating/:id` (per-item visibility via the `rating_viewers` subquery).

### Delete Warning

Deleting a shared rating warns about the impact first:
- With viewers: `deleteRatingWithSharing` — "This will also remove it from {count} people who have access to your recommendation."
- Without viewer count: `deleteRatingGenericSharing` — "If this rating has been shared, it will also be removed from other users' recommendations."

### Bulk Privacy Actions

On the privacy settings screen:

- **Make All Ratings Private** (`makeAllRatingsPrivate` / `makeAllRatingsPrivateDescription`) — confirmation with impact preview, then `PUT /api/rating/bulk/private`.
- **Remove User from Shares** (`removeUserFromShares` with `removeUserWarning`) — `PUT /api/rating/bulk/unshare/:userId`; that user no longer sees any of the user's recommendations.

---

## 🌍 Localization Keys

All sharing strings are localized in `packages/i18n` (`en.json`, `fr.json`).

| Key | EN | FR |
|---|---|---|
| `shareRating` | Share Rating | Partager l'Évaluation |
| `shareWith` | Share with... | Partager avec... |
| `shareRatingWith` | Share Rating With | Partager l'Évaluation Avec |
| `selectUsersToShare` | Select users to share this rating with | Sélectionnez les utilisateurs avec qui partager cette évaluation |
| `shareRatingSuccess` | Rating shared successfully! | Évaluation partagée avec succès ! |
| `shareRatingError` | Could not share rating. Please try again. | (FR equivalent) |
| `sharedWith` / `sharedWithCount` | Shared with {count} person(s) | Partagé avec {count} personne(s) |
| `sharedRatings` | Shared Ratings | Évaluations Partagées |
| `sharedRatingsCount` | {count} shared rating(s) | {count} évaluation(s) partagée(s) |
| `noSharedRatings` | No Recommendations | Aucune Recommandation |
| `noSharedRatingsMessage` | No one has shared their recommendations for {itemName} with you yet | (FR equivalent) |
| `recommendations` | Recommendations | Recommandations |
| `recommendationsFromFriends_one` / `_other` | {count} recommendation(s) from friends | {count} recommandation(s) d'ami(s) |
| `makePrivate` | Make Private | Rendre Privé |
| `saveChanges` / `noChanges` | Save Changes / No Changes | Enregistrer les Modifications / Aucun Changement |
| `loadingUsers` | Loading users... | Chargement des utilisateurs... |
| `noUsersAvailable` | No users available to share with | Aucun utilisateur disponible pour le partage |
| `tryAgain` | Try Again | Réessayer |
| `ratingUnsharedFromUsers` | Rating unshared from {count} user(s) | Évaluation non partagée avec {count} personne(s) |
| `sharingPreferencesUpdated` | Sharing preferences updated successfully | Préférences de partage mises à jour avec succès |
| `bulkPrivacyActions` | Bulk Privacy Actions | Actions de Confidentialité en Lot |
| `makeAllRatingsPrivate` | Make All Ratings Private | Rendre Toutes les Évaluations Privées |
| `removeUserFromShares` | Remove User from Shares | Retirer l'Utilisateur des Partages |
| `removeUserWarning` | This will remove {userName} from all your shared ratings... | (FR equivalent) |
| `deleteRatingWithSharing` | This will also remove it from {count} people... | Cela la supprimera également de {count} personne(s)... |
| `deleteRatingGenericSharing` | If this rating has been shared, it will also be removed... | Si cette évaluation a été partagée... |
| `discoverabilityDisabledWithExplanation` | You are no longer discoverable. Existing shared ratings remain accessible. | Vous n'êtes plus découvrable. Les évaluations partagées existantes restent accessibles. |

---

## 🧪 Behavior Scenarios

1. **Share**: User A shares a rating with User B → B sees it in "Recommendations"; User C does not.
2. **Unshare**: A hides the rating from B (batch `user_ids`) → B immediately loses access.
3. **Make Private**: A clicks "Make Private" in the dialog → all viewers removed in one save.
4. **Bulk private**: A uses "Make All Ratings Private" in privacy settings → every rating's viewer list is cleared.
5. **Bulk unshare user**: A removes User B from all shares → B loses access to all of A's shared ratings at once.
6. **Discoverability off**: User B sets discoverable = false → B disappears from new sharing dialogs; existing shares keep working.
7. **Delete rating**: A deletes a shared rating → it is soft-deleted, so recipients no longer receive it (viewer rows are not physically removed).
8. **Delete user**: A deletes their account (`DELETE /api/user/me`) → only the user row is soft-deleted; their ratings and shares remain.

---

## 📚 Related Documentation

- [Privacy Model](/docs/features/privacy-model.md) — visibility tiers, privacy principles, bulk actions
- [Rating System](/docs/features/rating-system.md) — rating CRUD and user flows
- [API Privacy Model](/docs/api/privacy-model.md) — backend privacy implementation
- [API Endpoints](/docs/api/endpoints.md) — full endpoint reference

---

**Sharing is explicit and per-user: nothing is visible to anyone until the author shares it, and removing a share removes access immediately.**
