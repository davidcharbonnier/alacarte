# Flutter Feature Inventory — Acceptance Checklist

Acceptance checklist for the Expo mobile (phase 7) and web (phase 8) rewrites of the Flutter client. The Flutter client was deleted in PR 9.1 (#88); this file stays as the parity record, and the code it cites is at tag `client-v2.2.1` (the paths below are relative to `legacy/client-flutter/lib` there). Delivered by PR 7.0 of the [overhaul plan](overhaul-plan.md). Feature PRs (7.2, 8.2) tick the items they implement; the first `mobile-v*` release (7.3) requires every mobile item ticked, dropped or covered by a decision in [section 22](#22-legacy-quirks-and-open-decisions). Every decision in section 22 is recorded (owner decisions and overrulable defaults), so no slice waits on an open question.

## How to use this checklist

- Derived from the Flutter code under `legacy/client-flutter/lib` (tag `client-v2.2.1`), not from the feature docs. Where code and docs disagree, the code won. Paths in backticks are relative to `legacy/client-flutter/lib` unless they start with another top-level directory.
- Item IDs (`AUTH-03`) are stable. Cite them in PR descriptions.
- Platform tags: untagged = mobile and web. `[M]` = mobile (Expo) only. `[W]` = web only.
- Ticks are per client, so the mobile (#84) and web (#87) tracks do not share a box. An untagged item has two boxes, `M[ ] W[ ]`: the mobile PR ticks `M`, the web PR ticks `W` (`M[x] W[ ]` = done on mobile only). A tagged item keeps one `- [ ]` box. `[-]`, `M[-]` or `W[-]` = dropped by a decision, nothing to build for that client. Tick in the PR that ships the item for that client. A box left open names its owner on the item: an open issue (#85 mobile release, #151 web release) when the check is manual (device, real browser, real Google account, staging), otherwise a follow-up issue (#197 mobile, #198 web).
- Values quoted in an item (thresholds, durations, endpoint paths, field names) are the Flutter behavior to match unless a decision in section 22 says otherwise.
- Items marked **(decision D-nn)** cannot be copied blindly: Flutter has a defect or gap there. The behavior to build is the `Decision` line of that entry in section 22; it overrides the item text where they differ. Decisions with no D-nn sit inline on their item (`Decision` line or `decision` marker).
- Flutter has no meaningful automated tests (`test/widget_test.dart` is a placeholder), so every item is verified by manual walkthrough or, where cheap, by a test in the new app. Do not assume Flutter behavior is covered by an existing test.
- Parity target for platforms: Flutter ships on Android only (sign-in works on Android only; web and Linux are UI-only builds). Web sign-in is therefore new work in phase 8, not parity.

## 1. App shell and build

Source: `main.dart`, `config/`, `providers/app_provider.dart`, `utils/constants.dart`, `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`.

- M[x] W[x] APP-01 Required runtime config: `API_BASE_URL`, `APP_VERSION`, `GOOGLE_CLIENT_ID`. The app fails fast with a clear error when one is missing (Flutter throws on first access). Mobile: no `APP_VERSION`, the native version comes from `apps/mobile/package.json`. Web: `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID` (no `APP_VERSION`), `apps/web/src/lib/config.ts` throws at import.
- M[x] W[x] APP-02 App title `À la carte`; Material-style light and dark themes seeded from deep purple.
- M[x] W[x] APP-03 Content is centered with a 600 px maximum width on all screens except full-bleed lists.
- [x] APP-04 [M] Connectivity monitoring starts before the first frame; the app is gated by connectivity state (see section 16). Web has only the lighter server-unavailable gate (OFF-08, **decision D-W1**).
- [x] APP-05 [M] Android application ID `com.alacarte.alc_client` (so the new APK installs over the Flutter one), `minSdk` 24, permissions `INTERNET` and `ACCESS_NETWORK_STATE`; the new client adds `CAMERA` for the item photo (#131, no microphone).
- [x] APP-06 [M] Debug build uses the `.debug` ID suffix and label `À la carte (Debug)`; release label `À la carte`.
- [x] APP-07 [M] Release builds sign with the keystore from `key.properties`; without it they fall back to the debug keystore (CI without secrets still builds).
- [x] APP-08 [M] Release builds are minified and resource-shrunk.
- M[ ] W[ ] APP-09 Google OAuth client IDs are configured per platform (Android client bound to the signing certificates; web client ID used as the server client ID). Setup is documented in [`docs/mobile/oauth-setup.md`](../mobile/oauth-setup.md). Open: the clients exist only in the Google Console, so this needs real credentials. Owners: #85 (mobile, [manual checks](../mobile/README.md#manual-checks-before-the-first-release-cannot-run-in-ci)) and #151 (web, [manual checks](../web/README.md#manual-checks-need-real-credentials-cannot-run-in-ci)).
- M[x] W[x] APP-10 Shared in-memory state (auth, ratings, item lists, schemas) is cleared on sign-out and account deletion (Flutter resets auth state; rating state resets when the user changes).

## 2. Routing and navigation

Source: `routes/app_router.dart`, `routes/route_names.dart`, `utils/safe_navigation.dart`.

- M[x] W[x] NAV-01 Route table. Keep these paths so web URLs and any stored links stay stable: **Decision (owner):** the web skeleton uses `/login` and `/`; the first web feature PR renames them to `/auth` and `/home` to match this table (mobile paths already follow it).

| Path | Screen | Section |
|---|---|---|
| `/initialization` (initial) | Startup loading | 3 |
| `/auth` | Sign-in | 4 |
| `/setup` | Display-name setup | 5 |
| `/home` | Item type hub | 6 |
| `/items/:itemType` | Item list (All / My list tabs) | 8 |
| `/items/:itemType/create` | Create item | 11 |
| `/items/:itemType/edit/:itemId` | Edit item | 11 |
| `/items/:itemType/:itemId` | Item detail | 10 |
| `/rating/create/:itemType/:itemId` | Create rating | 13 |
| `/rating/edit/:ratingId` | Edit rating | 13 |
| `/settings` | Settings | 15 |
| `/privacy` | Privacy settings | 14 |
| `/404` | Not found | NAV-05 |

- M[x] W[x] NAV-02 Redirect rules, evaluated on every navigation except `/initialization`: not authenticated → `/auth`; authenticated with incomplete profile → `/setup`; authenticated and complete but on `/auth` or `/setup` → `/home`.
- M[x] W[x] NAV-03 `create` and `edit` routes are matched before the item detail route so `create` is never read as an item ID.
- M[x] W[x] NAV-04 Non-numeric `itemId` or `ratingId` shows an error screen, not a crash.
- M[x] W[x] NAV-05 Unknown routes show an error screen with the error text. Flutter shows a developer placeholder here; the rewrite needs a real user-facing not-found screen (**decision D-12**).
- M[x] W[x] NAV-06 Back behavior: pop when the stack allows, otherwise go to a fixed parent. Parents: item list → hub; item detail → item list; create/edit item → pop; rating create/edit/delete → item detail (fallback item list); settings → hub; privacy → hub (Settings opens it with `go`, so there is nothing to pop; the rewrite may choose Settings). Mobile: back pops, else the fallback is the parent above: item detail not-found → item list, rating create/edit → item detail (hub when the rating is unknown), item form → item list; privacy → Settings (Settings opens it with `push`).
- M[x] W[x] NAV-07 Item list → create item and item detail → edit item use push (back returns to the previous screen); every other transition replaces. **Decision (default):** both pushes as specified; every other forward move that back must return from (list → detail, detail → rating, profile → privacy) pushes too, and back pops the stack (NAV-06), so it lands where Flutter's fixed parents did. Hub → list replaces on both clients.
- M[x] W[x] NAV-08 Tab choice on the item list (All / My list) is remembered per item type for the session.

## 3. Startup

Source: `screens/initialization/app_initialization_screen.dart`, `screens/common/loading_screen.dart`.

- M[x] W[x] START-01 Startup screen shows a loading indicator and a status line. Default message, then `settingUpPreferenceHub` after 2 s, `verifyingAccount` after 4 s. **Decision (default):** not ported literally: show the loading indicator and one status line that follows the real phase (restoring session, then the outcome is the redirect, START-04); no 2 s / 4 s timers. Mobile: `initialization` shows the spinner and `restoringSession`.
- M[x] W[x] START-02 Polls every 500 ms for auth to finish loading, up to 20 attempts (10 s), then proceeds with whatever auth state exists. **Decision (default):** not ported literally: no 500 ms polling or 10 s attempt cap; proceed as soon as session restore resolves (bounded by the request timeout, CACHE-05).
- [x] START-03 [M] While offline the startup screen is covered by the offline panel (OFF-05), so `checkingConnection` is never visible; Flutter's 10 s attempt counter keeps running underneath (not ported, see START-02).
- M[x] W[x] START-04 Outcome after a 300 ms confirmation message: authenticated + profile incomplete → `/setup` (`profileSetupRequired`); authenticated → `/home` (`readyWelcomeBack`); otherwise → `/auth` (`signInRequired`). **Decision (default):** no 300 ms confirmation message; the outcome is the route redirect (NAV-02) after the pending screen (web) or the `initialization` redirect (mobile).
- M[x] W[x] START-05 Messages are localized (EN/FR).

## 4. Authentication

Source: `providers/auth_provider.dart`, `services/auth_service.dart`, `services/token_storage.dart`, `screens/auth/auth_screen.dart`, `utils/appbar_helper.dart`, `models/user.dart`. Cross-app behavior: [`docs/features/authentication.md`](../features/authentication.md).

- M[x] W[x] AUTH-01 Sign-in screen: restaurant icon, `Welcome to À la carte`, tagline, one `Continue with Google` button, and a `Privacy First` note (`Your ratings are private by default…`). All copy localized (**D-08**). The Google logo asset never loads in Flutter (**D-14**).
- M[x] W[x] AUTH-02 Button shows a spinner and `Signing in...` while busy and is disabled.
- M[x] W[x] AUTH-03 Google flow requests an ID token and an access token (scopes `email`, `profile`, server client ID = web client ID) and exchanges both: `POST /auth/google {id_token, access_token}` → `{user, token}`. Web: the Google button gives an ID token only, so it sends `{id_token}` (the API ignores `access_token`).
- M[x] W[ ] AUTH-04 User cancelling the Google dialog is not an error (no banner). Web open: needs a real browser (Google popup dismissed), owner #151.
- M[x] W[x] AUTH-05 Errors show in a banner above the button: missing ID token (`Failed to get Google ID token`), missing authorization, backend error message (see D-19), generic failure. Banner clears when sign-in is retried.
- M[x] W[x] AUTH-06 The JWT is stored in platform secure storage (encrypted preferences on Android, Keychain with first-unlock accessibility on iOS; mobile ticks Android only); never in plain preferences. Flutter also purges a legacy plain-preferences copy once (`secure_storage_cleanup_done`); not needed in a fresh app. [W] web storage choice is a decision (**D-06**).
- M[x] W[x] AUTH-07 The token is sent as `Authorization: Bearer <token>` on every request and removed on sign-out.
- M[x] W[x] AUTH-08 Startup restore: read token; if present and not expired → set header; online → validate with `GET /api/user/me`; offline → treat as signed in without user data (profile check deferred until online). **(decision D-02: Flutter never checks the real JWT `exp`.)** The offline branch is mobile only (**decision D-W1**).
- M[x] W[x] AUTH-09 Any non-success result from `/api/user/me` clears the session, including timeouts and connection errors (the API layer turns them into ordinary error results; the "keep the session on network errors" branch is reached only on thrown exceptions) **(decision D-15)**. Web: a 401 signs out (`api.ts`), any other failure keeps the session and shows the error screen (D-15).
- M[x] W[-] AUTH-10 When connectivity returns to online while signed in, the user is re-validated the same way (mobile only: web has no connectivity states, **decision D-W1**).
- M[x] W[x] AUTH-11 `User` fields consumed: `ID`, `google_id`, `email`, `full_name`, `display_name`, `avatar`, `discoverable` (default true), `profile_completed` (default false), `last_login_at`, `CreatedAt`, `UpdatedAt`. The rewrite uses the new API contract, but must expose the same information to the UI (id, names, avatar, discoverable, profile completed).
- M[x] W[x] AUTH-12 Sign out (from the Profile screen; superseded: no avatar menu): confirmation dialog `signOut` / `signOutConfirmation`; on confirm clear token, sign out of Google, clear state, go to `/auth`. A failing Google sign-out is ignored.
- M[x] W[x] AUTH-13 Session ends with the same cleanup on account deletion (section 15).
- M[x] W[x] AUTH-14 A 401/expired-token response from the API forces sign-out and a return to `/auth` **(decision D-02: Flutter has the handler but never calls it)**.
- [ ] AUTH-15 [M] Google sign-in works on Android. Open: needs a device and the Android OAuth client, owner #85 (manual check 2).
- [ ] AUTH-16 [W] Web Google sign-in is new work (Flutter does not support it). Open: needs a real browser and the web OAuth client on staging, owner #151 (manual checks).

## 5. Profile setup (display name)

Source: `screens/auth/display_name_setup_screen.dart`.

- M[x] W[x] PROF-01 Shown to authenticated users with `profile_completed = false`; cannot be left (no back button); other routes redirect here (NAV-02).
- M[x] W[x] PROF-02 Header `completeYourProfile`, welcome text, greeting with the user's first name (`hiUserSetupProfile`).
- M[x] W[x] PROF-03 Display name is prefilled from the Google full name: `First L.` (first name + last initial) when there are two or more words, else the single word. The prefill is availability-checked immediately.
- M[x] W[x] PROF-04 Validation: required, minimum 2, maximum 50 characters (trimmed), localized messages.
- M[x] W[x] PROF-05 Availability check: `GET /profile/check-display-name?display_name=…` → `{available}`, 1 s after the last keystroke, only when the trimmed value has 2+ characters. Typing clears the previous result. Stale responses (value changed meanwhile) are ignored.
- M[x] W[x] PROF-06 Field suffix shows spinner while checking, green check when available, red error icon when taken; text below says available / taken / `couldNotCheckAvailability` (request failed). Flutter's provider returns `false` on any request error, so a failed check shows as taken and `couldNotCheckAvailability` is effectively unreachable **(decision D-16)**.
- M[x] W[x] PROF-07 The submit button (`completeProfile`, `settingUpProfile` while busy) is enabled only when the name is 2+ characters, confirmed available, and no check is pending.
- M[x] W[x] PROF-08 `Discoverable by others` switch, default on, with helper text, inside a privacy card.
- M[x] W[x] PROF-09 Submit: `POST /profile/complete {display_name, discoverable}`; success marks the profile complete and navigates to `/home`; errors show in a banner.
- M[x] W[x] PROF-10 `yourPrivacyMatters` explanation card at the bottom.

## 6. Home hub

Source: `screens/home/home_screen.dart`, `providers/schema_provider.dart`, `utils/schema_icon_utils.dart`.

- M[x] W[x] HOME-01 App bar title is the hard-coded `À la carte`; body heading `yourPreferenceLists`; one card per **active** schema (`is_active`), in API order.
- M[x] W[x] HOME-02 Card: schema icon and color (see DSN-03), schema `display_name` as the API sends it (Flutter does not localize it; **decision D-20**), `itemsAvailable(total_items)`, `inYourList(user_rated_count)` in the schema color, chevron. Tap → `/items/:schemaName`. Web and mobile (ds.9, later): `ratedOfTotal` ("3 rated of 12") in the type colour with a progress bar, lucide `TypeIcon` tile; `itemsAvailable` is no longer used (key removed). The tile opens the type's My list (All while nothing is rated).
- M[x] W[x] HOME-03 Counts come from `GET /api/stats/type/:type` (`total_items`, `user_rated_count`), loaded per schema after schemas load on every hub visit (the hub is entered with `go`) and again on pull-to-refresh; missing stats show 0.
- M[x] W[x] HOME-04 Schemas load from `GET /api/schemas` on first visit; spinner while loading with no data.
- M[x] W[x] HOME-05 Load error with nothing to show: error icon, `Failed to load item types`, Retry (localize, **D-08**).
- M[x] W[x] HOME-06 No active schemas (and not loading): disabled `moreCategoriesTitle` / `moreCategoriesSubtitle` card with a lock icon.
- M[x] W[x] HOME-07 Pull-to-refresh: force-refresh schemas, reload type stats, refresh ratings. Mobile: the refresh also invalidates `VIEWER_RATINGS_KEY`. Web: the refresh button also refetches `useViewerRatings` (`home.tsx`, test `home.dom.test.tsx`).
- M[x] W[x] HOME-08 App bar with title and the avatar menu (section 7).
- M[x] W[x] HOME-09 Item types are fully schema-driven: a new schema from the API appears with no client release. (The type switcher on the item list is not schema-driven in Flutter, see LIST-02.)

## 7. App bar and user menu

**Superseded on both apps:** there is no avatar menu; the Profile screen holds sign-out (see the design-system plan). The rows below keep the Flutter behaviour for reference.

Source: `utils/appbar_helper.dart`.

- M[x] W[x] BAR-01 Authenticated screens show a circular avatar: the Google picture, falling back to initials (first letter of first and last word of display name, else full name). A broken picture leaves an empty tinted circle (no initials).
- M[x] W[x] BAR-02 Tapping the avatar opens a 280 px popover aligned under the button, clamped to the screen edges, dismissed by tapping outside or the avatar again.
- M[x] W[x] BAR-03 Popover content: avatar, display name (email if empty), email (when a display name exists), divider, `Settings` (→ `/settings`), `Sign out` (destructive style, AUTH-12).
- M[x] W[x] BAR-04 Avatar hidden on: sign-in, profile setup, item create/edit, rating create/edit, settings, privacy, item detail while loading. Web: rating create/edit pass no `avatar`, item detail passes it only once it is past the spinner (`rating.dom.test.tsx`, `item-detail.test.tsx`).
- M[x] W[x] BAR-05 Profile (avatar, name, Settings, Privacy, Sign out) lives in the Profile tab; there is no avatar header (ds.9).

## 8. Item list

Source: `screens/items/item_type_screen.dart`, `widgets/items/item_image.dart`, `models/dynamic_item.dart`, `providers/dynamic_item_provider.dart`.

- M[x] W[x] LIST-01 App bar: back arrow (`backToHub`) to `/home`; title is a type switcher with the type icon, localized name and a dropdown arrow; avatar menu; two tabs `allItemsTab` (list icon) and `myItemsTab` (bookmark icon).
- M[x] W[x] LIST-02 Type switcher offers cheese, gin, wine, coffee, chili-sauce with per-type icon, highlighting the current one; selecting another replaces the route. **(decision D-04: build it from active schemas, not a fixed list.)**
- M[x] W[x] LIST-03 Inactive or unknown schema shows a `comingSoon` panel instead of the list. Adding an item for an unsupported schema returns to the hub. Mobile: the comingSoon panel; returning to the hub from create for an unsupported schema is #130.
- M[x] W[x] LIST-04 Search and filter card above both tabs (section 9).
- M[x] W[x] LIST-05 Floating add button on the All tab only, tooltip `addItem(<type>)`, pushes the create form (section 11).
- M[x] W[x] LIST-06 **All tab.** Items from `GET /api/items/:type`, 20 per page, in server order. Infinite scroll: load the next page when within 200 px of the end; spinner row while loading; `All items loaded` footer at the end (localize, D-08). Bottom padding of 96 px so the add button never covers the last card.
- M[x] W[x] LIST-07 **My list tab.** Items from `GET /api/items/:type?rated=true`, 20 per page, same infinite scroll. Loaded on first switch to the tab, and again when the tab is revisited while the list is empty or has more pages. Shows items the user rated first, then items only shared with the user (ordered personal first, then shared-only). It does not reload after a new rating once loaded with no more pages (the item shows after pull-to-refresh), and opening the screen with My list as the remembered tab loads nothing until the tab is changed. **Decision (default, mobile):** load My list when it is the remembered tab at open; Flutter's empty start is a defect.
- M[x] W[x] LIST-08 Item card: image (60 px) or type icon placeholder; bold title; optional badge (the schema field flagged `display.badge`); subtitle (field flagged `display.secondary`, else `display.primary` when it is not `name`). Tap → item detail.
- M[x] W[x] LIST-09 All-tab card right side: community badge `avg (count)` in orange (one decimal), `0` in grey when nobody rated, loading or failed (Flutter never shows `--` here). Web: `--community` (ochre). Stats are fetched for the visible item IDs only (see CACHE-03).
- M[x] W[x] LIST-10 My-list card right side: personal rating badge (person icon, grade to one decimal, deep purple) when the user rated; recommendation badge (count of ratings from others visible to the user, green) when applicable. Web: `--personal` (sage), `--recommendation` (terracotta).
- M[x] W[x] LIST-11 Empty All tab: `noItemsAvailable(type)`, `addFirstItem`, button `addFirstItemButton(type)` → create form.
- M[x] W[x] LIST-12 Empty My list: `yourListEmpty(type)`, `rateItemsToBuild`, button `exploreItems(type)` → switches to the All tab.
- M[x] W[x] LIST-13 Pull-to-refresh on the All tab clears the stats and ratings caches, refreshes the schema, reloads page 1, refreshes ratings. On My list it refreshes the schema, resets and reloads the rated list, refreshes ratings.
- M[x] W[x] LIST-14 Ratings are refreshed when the screen opens (served from the 5-minute cache when fresh, D-28).
- M[x] W[x] LIST-15 No sorting controls: order is whatever the API returns. (If the new API changes default order, record it as a change.)
- M[x] W[x] LIST-16 The ratings used to build the badges come from the signed-in user's viewer ratings; Flutter's ratings carry only an item ID, so it must guess the type **(decision D-05: solved in the API by #116, each rating carries its item `id`, `name`, `schema_id` and `user_id`; match by `schema_id` mapped to the type through the schemas. Needs #116 merged. Both clients match by `item_id` instead: item ids are global, so no type guess is needed.)**

## 9. Search and filters

Source: `widgets/common/item_search_filter.dart`, `utils/item_filter_helper.dart`, `services/dynamic_item_service.dart`, `providers/dynamic_item_provider.dart`, [`docs/features/filtering-system.md`](../features/filtering-system.md).

- M[x] W[x] FIL-01 Search box with search icon, hint `searchItemsByName(<type>)`, clear button. Typing is debounced by 300 ms and triggers a server-side search: query param `search` on page 1; results replace the list.
- M[x] W[x] FIL-02 Filter toggle button (filter icon, tooltip `showFilters` / `hideFilters`) collapses and expands the chip row. The row starts expanded when any filter is active. A badge on the toggle shows the active filter count.
- M[x] W[x] FIL-03 Clear-all button (`clearAllFilters`) appears when search or filters are active and resets search plus every filter.
- M[x] W[x] FIL-04 Category chips are generated from the schema: one chip per field of type `select` or `enum` with non-empty options. Options are sorted ignoring case and diacritics. Chip label via the category-label map (DSN-04), falling back to the field key **(decision D-11: map, then the schema `label`, then the key)**. *Superseded by localized schemas (#230): the label is the schema's `{fr, en}` field label in the active language, no map.*
- M[x] W[x] FIL-05 Tapping a category chip opens a single-choice dialog (`filterBy(<category>)`) with an `allFilterOption` row to clear that category. The chip shows as selected while a value is set.
- M[x] W[x] FIL-06 Category filters are sent to the API as `filter[<key>]=<value>`; changing one reloads page 1.
- M[x] W[x] FIL-07 `withPictureFilter` chip on both tabs. Sent as `filter[has_image]=true` (client key `has_picture`).
- [-] FIL-08 All tab extra chips `ratedFilter` and `unratedFilter` (`rating_status`). Left out until the API has a parameter for them; do not build client-side filtering and do not send the key (**decision D-17**).
- [-] FIL-09 My list extra chips `myRatingsFilter` and `recommendationsFilter` (`rating_source`). Left out until the API has a parameter for them (**decision D-17**); do not build client-side filtering and do not send the key.
- M[x] W[x] FIL-10 Switching tabs keeps search, category and picture filters (there are no tab-specific filters while D-17 holds).
- M[x] W[x] FIL-11 Results summary `showingResults(filtered, total)` shown while any search/filter is active; the totals reflect the active tab.
- M[x] W[x] FIL-12 No-results state when filters hide everything: search-off icon, `noResultsFound`, `adjustSearchFilters`, `clearAllFilters` button. In Flutter it shows on the All tab only when the client-side rating chips hide the loaded items; server-side search or filters that return nothing show the empty-type screen (LIST-11) instead **(decision D-29: show no-results whenever search or filters are active)**. On My list it shows for category filters.
- M[x] W[x] FIL-13 Search text and filters persist per item type while the app runs (kept when leaving and returning to a type).
- M[x] W[x] FIL-14 On My list, search and category/picture filters apply to the visible list **(decision D-01: Flutter ignores them unless a rating-source chip is active.)**
- M[x] W[x] FIL-15 Search is server-side (query param `search`). Intended scope: name, description and text field values, case-insensitive. The Go query builder does not implement this reliably (it matches any item with a value in a searchable field regardless of the text, and searches raw JSON so field names match) **(decision D-18)**.

## 10. Item detail

Source: `screens/items/item_detail_screen.dart`, `widgets/items/*`, `models/dynamic_item.dart`.

- M[x] W[x] DET-01 Loads the item from `GET /api/items/:type/:id` and the user's viewer ratings filtered to this item. Spinner while loading (app bar title `loading`). Not found → `itemNotFound` with `goBack`.
- M[x] W[x] DET-02 Pull-to-refresh: evict the cached image, invalidate and reload the item and ratings.
- M[x] W[x] DET-03 Header card: item name, optional badge, edit button (pencil, tooltip `editItemTooltip`) → edit form (button shown to every signed-in user; the Go API rejects non-owners with 403 and the form then shows the generic error; **decision D-09**).
- M[x] W[x] DET-04 Field rows follow schema order, skip empty values, `name`, `description` and the badge field. Each row has a label, value and an icon by field type (text, number, list, checkbox). Checkbox values are stored as booleans but render as raw `true`/`false` text; the check/empty-circle icon only appears when the text is literally `Yes`/`No`/`Oui`/`Non` (**decision D-25**).
- M[x] W[x] DET-05 Description renders last, under its own labeled divider.
- M[x] W[x] DET-06 Image (when present) below the fields, max height 250 px, contained. Tap opens a full-screen black viewer with pinch-zoom (0.5×–4×) and an animated transition; no image → the detail view shows nothing (the typed placeholder appears only in lists and on the form). Web decision: zoom 0.5×–4× by buttons (no pinch on desktop) and no transition animation.
- M[x] W[x] DET-07 Community ratings card: average (one decimal) with stars, `ratingsCount(n)`, `averageRating(x)`; no ratings → `noRatingsYet` / `beFirstToRate(name)`; loading spinner. A failed stats request is dropped and shows `noRatingsYet`; the `Unable to load community statistics` text is unreachable in practice (D-08).
- M[x] W[x] DET-08 My rating card: stars and grade chip, edit / share / delete icon buttons (tooltips `editRating`, `shareRating`, `deleteRating`), the note or `noNotesAdded` in italics. Not rated → `haventRatedYet(name)`, `addRatingToBuild`, button `rateThisItem(<type>)` → rating create. Mobile: edit, share (dialog, SHARE-02..09) and delete (confirm dialog) are wired. Web: edit, share (dialog, SHARE-02..09) and delete (alert dialog) are wired.
- M[x] W[x] DET-09 Recommendations card (`recommendations`): ratings by other users that are visible to the user, each with avatar initial, author display name (`anonymousUser` when unknown), stars, grade, note. Empty → `noSharedRatings` / `noSharedRatingsMessage(name)`.
- M[x] W[x] DET-10 After sharing changes the screen reloads its data (see D-24: Flutter often skips it).
- M[x] W[x] DET-11 Item detail for an inactive or unsupported schema never leaves the loading spinner (Flutter returns before clearing the loading flag). The rewrite shows `comingSoon` or not-found instead **(decision D-05, D-24)**.

## 11. Item create and edit

Source: `screens/items/dynamic_item_form_screen.dart`, `widgets/forms/dynamic_form.dart`, `models/schema_field.dart`, `models/validation_rule.dart`.

- M[x] W[x] FORM-01 One screen for create and edit, driven by the schema. Title `Create <type>` / `Edit <type>` with the schema icon and color and a subtitle (`Fill in the details below` / `Update information below`). Localize (**D-08**).
- M[x] W[x] FORM-02 Edit mode loads the item first (spinner, then error state with `Go Back` on failure).
- M[x] W[x] FORM-03 Fields render in `order`. Field types: `text` (single line), `textarea` (4 lines), `number` (decimal keyboard, stored as a number, `Please enter a valid number` on bad input), `select` and `enum` (dropdown of `options`; value outside the options shows empty), `checkbox` (defaults to false). Unknown types fall back to text.
- M[x] W[x] FORM-04 Options can arrive as strings or as objects with `value`/`label` (value preferred); both must parse.
- M[x] W[x] FORM-05 Validation: required fields (`<label> is required`), then the field's rule: `minLength`, `maxLength`, `min`, `max`, `pattern` (regex, `Invalid format`), `options` membership. Errors show inline as the user edits. Submit only runs each field's own validator: number `min`/`max` and a required checkbox are not enforced on submit, so such values save and the API then rejects them with the generic error **(decision D-26)**. `pattern` is an unanchored partial match.
- M[x] W[x] FORM-06 `name` and `description` are handled as ordinary schema fields; on save `name` is sent as the item name and every other field goes into `field_values`.
- M[-] W[-] FORM-07 If the schema is unavailable the form degrades to Name (required) and Description (3 lines). **Decision (default, #130, #144):** dropped, no Name/Description fallback. A missing, unknown or inactive schema shows the not-found screen, because the schema is the source of the fields and of the validation the API enforces (D-26).
- M[x] W[x] FORM-08 Image section under the fields (section 12).
- M[x] W[x] FORM-09 Footer bar with `Cancel` (→ item list) and `create` / `saveChanges`. While saving, Flutter replaces the whole screen with a spinner page (the in-form overlay never shows). Mobile: Cancel and a successful save both pop to the previous screen (list on create, detail on edit); the button shows the spinner while saving, the form stays mounted.
- M[x] W[x] FORM-10 Create: `POST /api/items/:type`; edit: `PUT /api/items/:type/:id`. On error a banner shows the message and the user stays on the screen, but the form is rebuilt from the original item (empty on create), so typed input is lost **(decision D-21)**. Success: green `Item created successfully!` / `Item updated successfully!` snackbar and pop. Mobile: a field-level API error shows under its field, any other message in a banner above the footer, and the typed input stays (D-21).
- M[x] W[x] FORM-11 Update replaces the item in the cached list in place. Create only resets the page counters and does not reload the list, so the new item shows after pull-to-refresh and hub counts stay stale **(decision D-27)**. Mobile: create and update invalidate every cached list, the item and the hub type counts, so lists refetch instead of patching one row (D-27).
- M[x] W[x] FORM-12 Schema `unique_fields` and other cross-field rules are enforced by the API; the client only surfaces the returned message (see D-19 for which message reaches the user).
- M[x] W[x] FORM-13 There is no UI to delete an item (the Flutter service method exists but nothing calls it).
- M[x] W[x] FORM-14 Schema groups (`group`) are parsed by Flutter but not rendered; fields appear in a single flat list.

## 12. Images

Source: `widgets/items/item_image_picker.dart`, `widgets/items/item_image.dart`, `services/image_service.dart`, [`docs/features/image-upload.md`](../features/image-upload.md).

- M[x] W[x] IMG-01 Image field on the item form labeled `imageLabel` with an `optional` tag and a 200 px square preview (existing image, newly chosen image, or typed placeholder tinted with the type color).
- M[x] W[x] IMG-02 `addImage` / `changeImage` button opens a source dialog (`selectImageSource`): `gallery` or `camera`. [M] both. [W] file picker, camera optional.
- M[x] W[x] IMG-03 Picked images are downscaled to at most 1920×1920 with JPEG quality 85 before upload.
- M[x] W[x] IMG-04 `removeImage` (only when an image exists) asks `removeImageConfirmation`; confirming clears the preview. The deletion is applied on save, not immediately.
- M[x] W[x] IMG-05 Save order in Flutter: (1) edit mode with the image removed → `DELETE /api/items/:type/:id/image` before the item is saved (result ignored, success is status 200 exactly); (2) create or update the item; (3) upload a chosen image via `POST /api/items/:type/:id/image` as multipart field `image` (success is status 200 exactly), response `{image_url}`. If the item save then fails, the old image is already gone **(decision D-22)**. Mobile and web: item first, then the upload or `DELETE`; an image failure is reported (D-22).
- M[x] W[x] IMG-06 Upload failure after a successful item save keeps the item and shows an orange `Item saved, but image upload failed` snackbar (the user is not blocked). Mobile: a warning toast, the form then closes; retry from edit. Web: a warning toast, the form then closes; retry from edit.
- M[x] W[x] IMG-07 After a successful upload or removal the local image cache entry for the old URL is evicted and the item is reloaded. Mobile: no eviction; each upload gets a new UUID URL and `ITEM_KEY` and the lists are invalidated after the image step.
- M[x] W[x] IMG-08 List images use a disk-cached network image with a loading placeholder and fall back to the typed icon on error. Detail view caches up to 1200 px high. Web: the browser cache; the typed icon sits under the lazy image and stays when it fails (list card).
- M[x] W[x] IMG-09 Images are served from `image_url` on the item; the new API/storage (S3-compatible) can change the URL shape, but the client must treat the URL as opaque.
- [x] IMG-10 [W] The Flutter picker uses a file path API that does not work on web **(decision D-07)**.
- M[ ] W[ ] IMG-11 EXIF orientation handling and server-side resize are API responsibilities in the new stack (plan 3.5); the client must display uploaded images upright. Open: the API half is proven (`apps/api/src/images/process.rs` applies the EXIF orientation, contract fixture `packages/contract-tests/src/jpeg.ts`); the clients re-encode picked photos before upload and show `image_url` as is, so an upright result from a real phone photo is a manual check: #85 (device) and #151 (browser).

## 13. Ratings

Source: `screens/rating/*`, `widgets/forms/star_rating_input.dart`, `widgets/common/star_rating_display.dart`, `providers/rating_provider.dart`, `services/rating_service.dart`, `models/rating.dart`, [`docs/features/rating-system.md`](../features/rating-system.md).

- M[x] W[x] RATE-01 Grade scale 0–5 in 0.5 steps; rendering shows full, half and empty stars in deep purple; input shows `x.x/5`. Web: sage (`text-primary`). Mobile: `StarRating` renders, `StarInput` edits (`packages/ui-native`).
- M[x] W[x] RATE-02 Star input: tap or drag across the star row; position maps to the nearest 0.5. Mobile: `StarInput` (gesture-handler pan, `gradeAt` in `packages/ui-native`) maps the position to the 0.5 step of the half-star under the finger (a touch on the first half-star gives 0.5, a drag past the left edge 0), plus one adjustable accessibility control (+/- 0.5). Web: `StarInput` (`components/star-input.tsx`, `gradeAt` in `src/lib/ratings.ts`): pointer press and drag (pointer capture) map the position as on mobile, and the row is one `slider` for the keyboard (arrows ±0.5, Page keys ±1, Home/End, `gradeForKey`) and screen readers (value text `4.5 / 5`).
- M[x] W[x] RATE-03 Create (`/rating/create/:itemType/:itemId`): title `rateItemName(name)`, context card (type icon, item name, subtitle), star input labeled `yourRating` with helper `selectRating`, optional notes (`addNotes`, 4 lines, `notesHelper`), buttons `Cancel` and `saveRating`. Web: `RatingCreatePage` (`src/pages/rating-create.tsx`), title in the app bar, `RatingForm` / `RatingContext` in `components/rating-form.tsx`.
- M[x] W[x] RATE-04 Create is enabled only when the grade is above 0 and the item loaded. Client-side validation also requires a valid author and item ID and a note of at most 1000 characters; all errors are shown joined by commas. Mobile: grade and note rules are `ratingErrors`; the author and item id checks are implied (signed-in user, numeric route id, item loaded).
- M[x] W[x] RATE-05 Create: `POST /api/rating/new {grade, note, item_id}` (note trimmed). Success: green `ratingCreated`, 500 ms pause, back to the item detail. Failure: orange error with the server message (see D-19) or `couldNotSaveRating`. Mobile: no 500 ms pause, the toast shows over the detail screen; the server message is not shown (the API sends raw SQL text, D-19), the generic key is. A duplicate-key 400 (re-rate after delete, see API finding in #132) shows `ratingAlreadyExists`. Web: as mobile (no pause, no server message, `ratingAlreadyExists` on the duplicate 400 with the form kept open, issue #179), and the same request-error rule (CACHE-06: a 4xx keeps `couldNotSaveRating`, a 5xx, a timeout or no connection show the mapped message).
- M[x] W[x] RATE-06 Item load failure on create shows `itemNotFound` and `goBack`.
- M[x] W[x] RATE-07 Edit (`/rating/edit/:ratingId`): loads the rating from the user's ratings; missing → `ratingNotFoundOrNoPermission`; author mismatch → `noPermissionToEdit`. Web: `RatingEditPage` (`src/pages/rating-edit.tsx`).
- M[x] W[x] RATE-08 Edit shows `editingRatingFor` with the item name (or `Item #id` fallback), the original grade (`originalRating`), prefilled stars and note. Save (`saveChanges`) is enabled only when the grade or trimmed note changed; an `unsavedChanges` banner shows while there are changes.
- M[x] W[x] RATE-09 Edit: `PUT /api/rating/:id {grade, note, item_id}`. Success: green `ratingUpdated`, 500 ms pause, back to the item detail. Failure: orange `couldNotUpdateRating` or server message. The screen reads the item (id, name, `schema_id`) from the rating payload, so the route needs no item type **(decision D-05, API #116)**. Mobile: no 500 ms pause; the server message is not shown (D-19), only `couldNotUpdateRating`. Web: same as mobile (the same CACHE-06 rule); the rating's `item` (with `schema_id` mapped through `/api/schemas`) gives the name, the type and the back parent.
- M[x] W[x] RATE-10 Delete: from the item detail; dialog with `deleteRatingConfirmation`, `deleteRatingWarning` and a sharing notice (`deleteRatingGenericSharing`), buttons `cancel` / `delete`. `DELETE /api/rating/:id`; success green `ratingDeleted`, 500 ms pause, back to item detail; failure orange provider error or `couldNotDeleteRating`. In Flutter the toast, list refresh and navigation after delete are usually skipped (**decision D-24**). Mobile: no 500 ms pause (already on the detail screen); the server message is not shown (D-19), only `couldNotDeleteRating`; the toast, refresh and result always run (D-24); the sharing notice uses `deleteRatingWithSharing(n)` when the rating has viewers. Web: `AlertDialog` on the item detail card, the confirm button stays busy until the request settles, then the dialog closes; `ratingDeleted` / `couldNotDeleteRating` (or the CACHE-06 message of a 5xx, timeout or no connection) always show (D-24).
- M[x] W[x] RATE-11 Only the author may edit, delete or share a rating (UI checks `author == current user`; API must enforce).
- M[x] W[x] RATE-12 A user has at most one rating per item in the UI (the first rating authored by the user is "my rating"). Re-rating goes through edit.
- M[x] W[x] RATE-13 The user's rating list (`GET /api/rating/viewer/:userId`) returns own ratings and ratings shared with the user; it loads after sign-in (once the profile is complete), on item list open, and is patched locally after create, update and delete (cache cleared); the unshare and bulk-privacy paths ask for a refetch but get the 5-minute cache back, so they often show stale data **(decision D-28)**. Mobile: create, update and delete invalidate `VIEWER_RATINGS_KEY` (`invalidateRatings`), D-28. Web: create, update and delete invalidate the `VIEWER_RATINGS_KEY` prefix (`invalidateRatings`, D-28).
- M[x] W[x] RATE-14 Rating objects expose `grade`, `note`, `user_id` (author), `item_id`, the author object (`display_name`) and `viewers` (users it is shared with, each with `ID`/`id`, `display_name`, `avatar`). Unknown author → `anonymousUser`.
- M[x] W[x] RATE-15 Community stats: `GET /api/stats/community/:itemId` → `{item_id, total_ratings, average_rating}`, anonymous aggregate. Cache cleared for an item after the user creates, edits or deletes a rating on it. Mobile: the item's `COMMUNITY_KEY` entry is invalidated by `invalidateRatings`. Web: `invalidateRatings` also marks the item's `COMMUNITY_KEY` entry, the `ITEMS_KEY` lists and the `STATS_KEY` type counts (D-27/D-28); the item detail query stays (no rating fields).

## 14. Sharing and privacy

Source: `widgets/rating/share_rating_dialog.dart`, `widgets/items/my_rating_section.dart`, `screens/settings/privacy_settings_screen.dart`, `widgets/settings/*`, [`docs/features/sharing-system.md`](../features/sharing-system.md), [`docs/features/privacy-model.md`](../features/privacy-model.md).

- M[x] W[x] SHARE-01 Ratings are private by default; only the author, and the users listed in `viewers`, can see a rating.
- M[x] W[x] SHARE-02 Share dialog (500×600 max): title `shareRatingWith`, helper `selectUsersToShare`, user list, footer buttons.
- M[x] W[x] SHARE-03 Users load from `GET /api/users/shareable` → `{previous_connections, discoverable}`; both lists merge (previous connections first, then discoverable), then sort by display name (full name fallback) case-insensitively.
- M[x] W[x] SHARE-04 Each user row is a checkbox card with avatar (picture or initial) and display name; users without an ID are skipped. Currently shared users (excluding the author) are pre-selected.
- M[x] W[x] SHARE-05 `makePrivate` button (visible only when the rating is currently shared) deselects everyone.
- M[x] W[x] SHARE-06 Footer: `cancel`; `saveChanges` enabled only when the selection differs from the original, otherwise labeled `noChanges`.
- M[x] W[x] SHARE-07 States: `loadingUsers` spinner, error message with `tryAgain`, `noUsersAvailable`.
- M[x] W[x] SHARE-08 Saving computes a diff: users added → `PUT /api/rating/:id/share {user_ids}`; users removed → `PUT /api/rating/:id/hide {user_ids}`. The share call is made first. The privacy screen aborts on a share failure; the item-detail dialog still runs the hide call after a failed share and a partial failure can show a success toast **(decision D-23)**.
- M[x] W[x] SHARE-09 Result toasts: shared only → `shareRatingSuccess`; removed only → `ratingUnsharedFromUsers(n)`; both → `sharingPreferencesUpdated`; failure → `shareRatingError` (a 5xx, timeout or no connection shows the CACHE-06 message instead, both clients). The rating list is refreshed afterward. From the item detail Flutter usually skips the toast and refresh because the dialog's context is unmounted before the call returns (**decision D-24**).
- M[x] W[x] SHARE-10 Sharing is allowed only for the user's own ratings and requires at least one recipient.
- M[x] W[x] PRIV-01 Privacy screen (`/privacy`, reached from Settings): back arrow, no avatar menu, `privacyOverview` card. Web: `/privacy` (`PrivacyPage`), back to `/settings`, no avatar.
- M[x] W[x] PRIV-02 Sharing summary tile: `sharedRatingsCount(n)` and `recipientsCount(unique recipients)`, computed over the user's own ratings that have viewers other than the author. Flutter counts unique recipients by display name, so two users with the same name count once. **Decision (default):** count by user id. Mobile: `privacySummary` of `@alacarte/domain` over the viewer ratings, by user id.
- M[x] W[x] PRIV-03 Discovery section: `discoverableForSharing` switch bound to the user's `discoverable`; `PATCH /api/user/me {discoverable}`; success toast `discoverabilityEnabled` or `discoverabilityDisabledWithExplanation`; failure `errorUpdatingSettings`. Mobile: the switch is bound to the cached `/api/user/me` and moves only after the `PATCH` succeeds (disabled while it runs); the response replaces the cached user. Web: same, a Radix `Switch` bound to the cached user; a failure shows `errorUpdatingSettings` (CACHE-06 message for a 5xx, timeout or no connection).
- M[x] W[x] PRIV-04 Bulk actions appear only when at least one rating is shared.
- M[x] W[x] PRIV-05 `makeAllRatingsPrivate`: confirmation (`makeAllPrivateWarning(n)`, `makeAllPrivateConsequences`) → `PUT /api/rating/bulk/private`; shows a loading toast (`makingRatingsPrivate`), then `allRatingsMadePrivate`; failure `errorMakingRatingsPrivate` (CACHE-06 message for a 5xx, timeout or no connection). Web: an `AlertDialog`; the loading toast is replaced by the result toast.
- M[x] W[x] PRIV-06 `removePersonFromAllShares`: lists unique recipients (name, avatar, `sharedRatingsWithUser(n)`), sorted by name; empty → `noRecipientsToRemove` (intended; unreachable in Flutter because the bulk section only shows when shares exist). Choosing one asks `removeUserWarning(name)`, then `PUT /api/rating/bulk/unshare/:userId` with a loading toast (`removingUserFromShares`) and a result toast `userRemovedFromShares(name, ratings_affected)`; failure `errorRemovingUserFromShares` (CACHE-06 message for a 5xx, timeout or no connection). Mobile: recipients come from `sharedRecipients` of `@alacarte/domain`, i.e. from the viewers of the user's own ratings, not from `/api/users/shareable`, so a recipient who is not discoverable is listed and removable. A recipient without a display name shows `anonymousUser`. Web: a `Dialog` lists the recipients (from `sharedRecipients`), an `AlertDialog` confirms; the bulk rows stay buttons (`disabled`, `aria-busy`) while a call runs.
- M[x] W[x] PRIV-07 `manageIndividualShares`: filter chips: intended `allFilterOption (n)` plus one per item type with counts; Flutter only ever shows `allFilterOption (n)`; list sorted by item title. Card shows grade chip, item title (intended: item name; Flutter always shows `Item #id`, see D-05), type badge, `sharedWithCount(n)`, manage button → share dialog (SHARE-02…09). Mobile: item name and `schema_id` come from the rating's `item` (D-05, #116), the type name from `/api/schemas`; the type chips (`allFilterOption (n)` plus one per type, counts of shared ratings) show only when at least two types are shared; the manage button is a share icon (accessible name `manageSharingForRating`) that opens `ShareDialog`. A current viewer who is absent from `/api/users/shareable` is still listed (and removable) in `ShareDialog` (carry-over of #133, applies to the item detail dialog too). Web: same data; the manage button is a share icon (accessible name `manageSharingForRating: <item>`) opening the web share dialog, which also lists a current viewer absent from `/api/users/shareable` (#148).
- M[x] W[x] PRIV-08 Intended: item titles and types for shared ratings are resolved and shown (loading banner `loadingItemDetails` while loading). Flutter's lazy loader needs a known type, which is never discovered on this screen, so titles never load and the banner never shows **(decision D-05: titles and types come with the rating, so there is nothing to load lazily and no banner)**.
- M[x] W[x] PRIV-09 Empty state `noSharedRatingsYet` / `noSharedRatingsExplanation` (intended; never shown in Flutter: with no shares the screen shows only the summary and discovery sections). Mobile: shown in place of the bulk and per-rating sections.
- M[x] W[x] PRIV-10 After every privacy mutation Flutter asks for a ratings refresh, which is served from the cache and can leave old shares on screen for up to 5 minutes (**D-28**). Mobile: the two bulk calls end with `invalidatePrivacy` (`VIEWER_RATINGS_KEY`, `COMMUNITY_KEY`, `ITEMS_KEY`, `STATS_KEY`, shareable users) and the per-rating share dialog with `invalidateSharing`, so the screen shows the new shares at once; the discoverable switch writes the returned user into the cache. Web: same (`invalidatePrivacy`, `invalidateSharing` incl. shareable users).

## 15. Settings and account

Source: `screens/settings/user_settings_screen.dart`, `widgets/settings/*`, `providers/app_provider.dart`, `providers/locale_provider.dart`, `docs/client/features/settings-system.md` (removed in 9.1, see git history).

- M[x] W[x] SET-01 Settings screen. **Superseded:** it is the Profile screen (mobile tab, web `/settings`), no back arrow, no avatar menu. Sections: App preferences, Profile and account, About.
- M[x] W[x] SET-02 Theme row (`darkMode`): `system`, `light` or `dark`, default `system`; persisted and restored at launch. **Decision (owner):** replaces Flutter's dark mode switch (`dark_mode`, always light by default); the choice follows the OS until the user picks one.
- M[x] W[x] SET-03 Language row opens a radio dialog: automatic (shows detected language: `automaticLanguage(<lang>)`, helper `followsDeviceLanguage`), `french`, `english`; persisted (`user_locale_preference`: `auto|french|english`); applied immediately.
- M[x] W[x] SET-04 Profile row (signed-in): avatar or initials, display name (email prefix if empty), email, pencil to edit.
- M[x] W[x] SET-05 Inline display-name edit: text field (max 50, autofocus), save (disabled while empty or busy) and cancel; no change → silently closes; success `displayNameUpdated`; errors map to `invalidDisplayName`, `featureNotImplementedOnServer` or else `errorUpdatingDisplayName`; the mapping searches the error text for "400"/"404", not the status code, so the generic message usually shows (web: the HTTP status maps them, and other 4xx show `errorUpdatingDisplayName`; a 5xx, timeout or no connection show the CACHE-06 message, on both clients). `PATCH /api/user/me {display_name}`. Flutter does not run the availability check here (**D-13**).
- M[x] W[x] SET-06 `privacySettings` row → `/privacy`.
- M[x] W[x] SET-07 `deleteAccount` row (destructive) opens a non-dismissible dialog: warning, consequences box, `typeDisplayNameToConfirm(name)`, text field; the confirm button enables only when the typed text equals the display name exactly (after trim); `thisActionCannotBeUndone`.
- M[x] W[x] SET-08 Deletion: blocking progress dialog (`deletingAccount`, `deletionMayTakeTime`), `DELETE /api/user/me`, then sign-out cleanup (AUTH-13) and green `accountDeleted`. Failure closes the progress dialog and shows a 5 s snackbar `errorDeletingAccount: <error>` with a `retry` action (web: the dialog stays open and an error toast shows `errorDeletingAccount`, or the CACHE-06 message for a 5xx, timeout or no connection).
- M[x] W[x] SET-09 About: `appVersion` (from `APP_VERSION`), `privacyPolicy` row opening a scrollable dialog with the localized `privacyPolicyContent`.
- M[x] W[x] SET-10 Sign out. **Superseded:** the Profile screen has the Sign out row (with the AUTH-12 confirmation); there is no avatar menu.

## 16. Connectivity and offline

Source: `services/api_service.dart` (connectivity section), `providers/connectivity_provider.dart`, `screens/common/fullscreen_offline_screen.dart`, `main.dart`, `docs/features/offline-handling.md` (removed in 9.1, see git history).

- [x] OFF-01 [M] Three states: `online`, `networkOffline` (no network interface), `serverOffline` (network present, API unreachable).
- [x] OFF-02 [M] Detection: network changes are debounced 500 ms; when a network exists, the API is probed with `GET <API_BASE_URL>/health` (3 s timeout); HTTP 200 → online, anything else or error → serverOffline; no network → networkOffline.
- [x] OFF-03 [M] While server-offline the probe repeats every 30 s until online; it stops when online or network-offline.
- [x] OFF-04 [M] Any API timeout or connection error triggers an immediate re-check.
- [x] OFF-05 [M] When not online, a full-screen blocking panel replaces the whole app (every route): an illustration per state (`offline`, `error`; the Flutter icons were wifi-off/red and cloud-off/orange), title and description (`noInternetConnectionTitle/Description`, `serverUnavailableTitle/Description`), and a `retry` button that re-runs the check. A restored connection brings the app back where it was.
- [x] OFF-06 [M] Offline there is no read or write capability: whenever the state is not `online` the blocking panel (OFF-05) covers every route. **Decision D-03 (owner):** strict parity. The persisted Query cache (plan 7.1, MMKV) only speeds up startup (screens render at once when the first check reports `online`); its data is never shown or used while offline or server-unreachable.
- [x] OFF-07 [M] While offline the rating list is cleared and not requested; auth restore uses the token without validation (AUTH-08). Mobile: met by the panel and Query paused while blocked; the rating list slice (7.2) must not render while blocked.
- [x] OFF-08 [W] Server-unavailable panel (**decision D-W1**, lighter than mobile): `navigator.onLine` plus `GET <API_BASE_URL>/health` (3 s timeout), checked at startup, on the browser `online`/`offline` events and when a request fails with a network error, then re-probed every 30 s while down. A full-page blocking panel with a `retry` button covers every route, `/auth` included. No connectivity states, no debounce, no offline auth restore.

## 17. Caching and data freshness

Source: `services/schema_service.dart`, `services/rating_service.dart`, `services/api_service.dart`, `providers/dynamic_item_provider.dart`, `docs/client/cache-management.md` (removed in 9.1, see git history).

**Decision (default), CACHE-01..04:** the TanStack Query cache replaces these in-memory caches. Keep the visible behavior (freshness window, invalidation on mutation) but do not port the quirks (single load-once flag, stale refetches).

- M[x] W[x] CACHE-01 Schemas: in-memory 5-minute cache; pull-to-refresh and item-list refresh bypass it. Mobile: `home.tsx` and the item feed refresh (`item-list.test.tsx`, `home.test.tsx`); web: `useSchemas`, hub refresh button and list refresh.
- M[x] W[x] CACHE-02 User ratings (viewer list): in-memory 5-minute cache, cleared after create, update and delete. Tests: `apps/mobile/src/lib/ratings.test.ts`, `apps/web/src/lib/ratings.test.ts` (`invalidateRatings`).
- M[x] W[x] CACHE-03 Community stats: one request per item ID, issued in parallel for the visible items, cached 5 minutes per item, cleared per item on rating mutation and fully on list pull-to-refresh. A failed request leaves that item without stats. (The new API may offer a batch endpoint; the visible behavior stays the same.) Mobile: per-item clear on rating mutation is #131 (`COMMUNITY_KEY`).
- M[x] W[x] CACHE-04 Item lists, pagination state, search and filters are kept per type in memory for the session; the load-once flag is a single boolean for all types, so after the first type loads, opening another type loads nothing until pull-to-refresh **(decision D-27)**. Mobile: lists and pagination per type via the Query key; search and filters per type are #128.
- M[x] W[x] CACHE-05 Request timeout 30 s (connect, send, receive). Default page size 20.
- M[x] W[x] CACHE-06 Error mapping to user messages: timeouts → timeout message, connection errors and unknown transport errors → network message, HTTP errors → the response `message` field or `Server error occurred`; the Go API mostly answers with `error`, so the generic text usually shows **(decision D-19)**. Both clients: `failureKey(e, fallback)` of `@alacarte/domain` (`packages/domain/src/request-error.ts`, plain `name` / `status` input, no framework): timeout/abort → `requestTimeout`, a fetch with no response → `connectionFailedCheckNetwork`, a 5xx → `serverError`; a 4xx (or anything unknown) keeps the action's own generic key (`serverError` says "try later"); the server text is never shown (the item-form banner still shows a 4xx API message, FORM-12). Duplicate rating and the display-name 400/404 keep their own messages. Queries and mutations reject with the bare error body, so `statusMiddleware` (`@alacarte/api-client/status`, registered on both clients) adds the HTTP `status` to it and the cause line of a mobile load-error panel is right for a 4xx (none) and a 5xx (`serverError`). Used by the action toasts, the item-form banner and the cause line of the mobile load-error panels. Mobile image upload/remove failures go through the mapper too (own key `imageUploadFailed` / `imageRemoveFailed` for a 4xx, which says the item is saved, D-22; a timeout, no connection or a 5xx appends the mapped message). Web keeps its own warning toast for image failures. Tests: `request-error.test.ts` (domain), `request-error.test.ts` (mobile cause line of a failed query), `status.test.ts` (api-client), `rating.dom.test.tsx`, `settings.dom.test.tsx`.
- M[x] W[x] CACHE-07 The ETag from the schema list is stored but never sent back (no conditional requests). Not required for parity. No `If-None-Match` or ETag handling in either app.

## 18. Internationalization

Source: `l10n/app_en.arb`, `l10n/app_fr.arb`, `providers/locale_provider.dart`, `utils/localization_utils.dart`, [`docs/features/internationalization.md`](../features/internationalization.md). Migration to `packages/i18n` is plan 5.2.

- M[x] W[x] I18N-01 Two locales, English and French, with identical key sets (513 keys in each ARB at the time of writing, including 10 ICU plural keys such as `ratingsCount` and `sharedWithCount`). No key may exist in one language only. Test: `packages/i18n/src/index.test.ts` (same keys and placeholders). 583 keys now, including keys that exist only in the new clients.
- M[x] W[x] I18N-02 Plural messages keep correct singular/plural forms in both languages. Test: `packages/i18n/src/index.test.ts` (`ratingsCount`, `validationMinLength`, `validationMaxLength`, EN and FR).
- M[x] W[x] I18N-03 Locale resolution: saved preference, else device language when French or English, else English. The initial locale before preferences load is French. [W] Flutter web always starts in English; the rewrite should follow the browser language **(decision D-10)**.
- M[x] W[x] I18N-04 Switching the language updates all visible text immediately and persists (SET-03).
- M[x] W[x] I18N-05 Item type names are localized for cheese, gin, wine, coffee, chili-sauce; the localized name is used in the item list title, add-button tooltip, empty states, search hint, the detail `rateThisItem` button, the rating-edit fallback title and the privacy screen; the home hub shows the raw API `display_name`. Other types fall back to the capitalized key **(D-20)**. **Decision D-20:** keep the map for these five types in all places including the hub; other types fall back to the schema `display_name`. Web: `typeName` in `apps/web/src/lib/schemas.ts`, test `home.test.tsx`; rating edit has no `Type #id` fallback (it loads the item, else not-found). Mobile: `typeName` of `@alacarte/domain` (shared with web) in the hub, list title, type switcher, search hint, empty states, detail title and `rateThisItem`, form titles/toasts, rating context and privacy chips. *Superseded by localized schemas (#230): `typeName` is gone; every screen shows `localized(display_name, lng)` of the schema's `{fr, en}` map, the five built-in names come from migration `0005`.*
- M[x] W[x] I18N-06 Category filter labels are localized for these keys: `type`, `origin`, `producer`, `profile`, `color`, `country`, `region`, `roaster`, `processing_method`, `roast_level`; any other key is shown as-is (**decision D-11**). **Decision D-11:** keep the map for these ten keys; any other key falls back to the schema field `label`, then the key. `CATEGORY_LABEL_KEYS` and `filterChips` in `packages/domain/src/client.ts`, test `client.test.ts`; both filter bars use them. *Superseded by localized schemas (#230): `CATEGORY_LABEL_KEYS` and its catalog keys are removed; the ten labels are stored FR/EN in the database by migration `0005`.*
- M[x] W[x] I18N-07 Schema-provided strings (display names, field labels, option values) come from the API untranslated.
- M[x] W[x] I18N-08 Hard-coded English strings in Flutter (inventory in D-08) are localized. Every string of D-08 has a catalog key or no longer exists; no user-facing literal in the `src` trees (grep) and `index.test.ts` keeps EN and FR in step. Web uses Google's own localized button (D-14).
- M[x] W[x] I18N-09 Numbers use `.` as the decimal separator in Flutter even in French (grades, averages); keep or localize deliberately. **Decision (default):** format with the active locale and one decimal (`4.5` in English, `4,5` in French) through a shared helper (localized `toFixed`). Helper: `formatGrade` per app (`apps/web/src/lib/ratings.ts`, `apps/mobile/src/lib/ratings.ts`), not one shared function.

## 19. Notifications and feedback

Source: `utils/notification_helper.dart`, `docs/client/features/notification-system.md` (removed in 9.1, see git history).

- M[x] W[x] FEED-01 Success toast: green, check icon, 2 s, floating. Web: `notify.success` (`src/lib/toast.ts`), `--success` fill from the `Toaster` of `@alacarte/ui`, sonner check icon, 2 s.
- M[x] W[x] FEED-02 Error toast: orange, 3 s, `Dismiss` action. Web: `notify.error` (`--destructive` fill, crimson) and `notify.warning` (`--warning` fill, amber), 3 s, `Dismiss` action (`dismiss`). Mobile: the same fills, `toast.error` (crimson) and `toast.warning` (amber), with `Dismiss`.
- M[x] W[x] FEED-03 Loading toast: blue with spinner, stays until replaced or cleared (30 s cap). Web: `notify.loading` returns an id, `--info` fill and sonner spinner, dismissed after 40 s (longer than the 30 s request timeout, so an abort at 30 s still finds the toast to replace) unless a result with that id replaces it (`toast.dom.test.ts`).
- M[x] W[x] FEED-04 Destructive confirmations use modal dialogs with `cancel` + action (sign-out, delete rating, delete account, make all private, remove person, remove image). Web: `AlertDialog` for each (`item-detail.tsx`, `settings.tsx` (sign-out and delete), `privacy.tsx`, `item-image-field.tsx`); tests `privacy.dom.test.tsx`, `item-image-field.dom.test.tsx`.
- M[x] W[x] FEED-05 Every failing network action shows a user-readable message; none fail silently except where noted (Google sign-out, community stats, avatar images, image delete, item-detail share/delete (D-24), token validation errors at startup that sign the user out, D-15). Each action has its own localized message (timeout, network and server messages through `failureKey` of `@alacarte/domain`, CACHE-06); load errors have retry panels, including a failed next page.

## 20. Design tokens and presentation

Source: `utils/constants.dart`, `utils/schema_icon_utils.dart`, `models/rateable_item.dart`.

- M[x] W[x] DSN-01 Semantic colors: personal rating = deep purple, recommendation = green, community = orange, error = red, success = green, warning = orange. Web: `--personal`, `--recommendation`, `--community`, `--destructive` plus `--success`, `--warning`, `--info` (light and dark, with `-foreground`) in `packages/tokens/theme.css` (Sage & Terracotta; mobile reads the same tokens through Uniwind since ds.9).
- M[x] W[x] DSN-02 Spacing scale 4 / 8 / 16 / 24 / 32 / 48, radii 2 / 4 / 8 / 12 / 16, content max width 600. (Visual values may be translated to the shared `packages/ui` tokens; the hierarchy must stay.) Web: Tailwind spacing scale, `--radius` tokens of `packages/ui`, 600 px column in `components/screen.tsx`.
- M[x] W[x] DSN-03 Schema icon and color: `icon` is a Material-style name from the API (about 60 supported names, e.g. `LocalPizza`, `LocalBar`, `WineBar`, `LocalCafe`, `Whatshot`; unknown → default help icon); `color` is a hex string, falling back to grey when unparsable. Per-type icons/colors from the type helper are used (not the schema's) on the item list title and switcher, list empty state, rating-create context card, image placeholders and the image picker; only home cards and the form header use the schema's icon and color, so a new schema looks like the default in lists (D-04, HOME-09). Per-type values: cheese pizza/orange, gin bar/teal, wine wine-bar/purple, beer/amber, coffee/brown, chili-sauce fire/red, default category/grey. The Expo and web apps need an icon-name mapping table covering at least the names used by the seeded schemas. **Decision (default):** both clients use the schema icon and color on every surface (HOME-09), no per-type helper. Mobile: `materialIconName` (`lib/icons.ts`, every Flutter name resolves, `icons.test.ts`) and `schemaColor` (`schemas.test.ts`). Mobile (ds.9): schemas carry a lucide `icon` name and a `type-N` colour token (ds.2); `TypeIcon` of `packages/ui-native` maps the 30 names of `packages/tokens/icons.json`, anything else (an old Material name) shows a help icon on a muted tile; `materialIconName` and `schemaColor` are deleted.
- M[x] W[x] DSN-04 Category label map: see I18N-06.
- M[x] W[x] DSN-05 Light and dark variants for every screen. Every screen reads colors from the `packages/tokens` theme (mobile through Uniwind classes, web through `packages/ui`); the only fixed colors are the dialog scrim, the viewer backdrop and the web lightbox. The visual pass in both schemes is a release manual check (#85, #151).
- M[x] W[x] DSN-06 Responsive: single-column phone layout; wide screens center the 600 px column; dialogs cap at 500 px. Web: **Decision (default):** dialogs cap at `sm:max-w-lg` (512 px), the `packages/ui` default, visually equal to 500 px.
- M[x] W[x] DSN-07 Pull-to-refresh on home, item list tabs and item detail. Web: a refresh button on the hub, the item list and the item detail (no pull gesture).
- M[x] W[x] DSN-08 Accessibility is not specified by Flutter beyond tooltips on icon buttons (`backToHub`, `editItemTooltip`, `showFilters`, …); keep those as accessible labels. `backToHub`, `editItemTooltip`, `showFilters` are `accessibilityLabel` (mobile) or `aria-label` (web).
- [x] DSN-09 [M] UI kit: `packages/ui-native` (Reusables on Uniwind) and thin wrappers in `src/components/`, on the `packages/tokens` theme (**decision, owner**; replaced the hand-rolled primitives in ds.9). No `react-native-paper` or other component library.

## 21. API calls the client makes

For the contract tests and the new `packages/api-client`. Paths below are the Go API shape the Flutter app calls today; the Rust API may change shapes via the contract (plan phases 1 and 3), but each capability must remain.

| Capability | Call |
|---|---|
| Health probe (no auth) | `GET /health` |
| Google sign-in | `POST /auth/google {id_token, access_token}` |
| Profile completion | `POST /profile/complete`, `GET /profile/check-display-name?display_name=` |
| Current user | `GET /api/user/me`, `PATCH /api/user/me`, `DELETE /api/user/me` |
| Shareable users | `GET /api/users/shareable` |
| Schemas | `GET /api/schemas`, `GET /api/schemas/:type` |
| Items | `GET /api/items/:type` (`page`, `per_page`, `rated`, `search`, `filter[key]`), `GET/PUT /api/items/:type/:id`, `POST /api/items/:type` |
| Item images | `POST /api/items/:type/:id/image` (multipart `image`), `DELETE /api/items/:type/:id/image` |
| Type counters | `GET /api/stats/type/:type` |
| Community stats | `GET /api/stats/community/:itemId` |
| Ratings | `POST /api/rating/new`, `PUT /api/rating/:id`, `DELETE /api/rating/:id`, `GET /api/rating/viewer/:userId` |
| Sharing | `PUT /api/rating/:id/share`, `PUT /api/rating/:id/hide` |
| Bulk privacy | `PUT /api/rating/bulk/private`, `PUT /api/rating/bulk/unshare/:userId` |

- M[x] W[x] API-01 Every capability above has a working equivalent in the new app. `GET /api/schemas/:type` is not called: the list already carries the fields.
- M[x] W[x] API-02 Not used by any Flutter screen and therefore not required: `/api/cheese/*`, `/user/*` (legacy user selection), `GET /api/rating/author/:id`, `GET /api/rating/:itemId`, `DELETE /api/items/:type/:id` (no UI). They were reachable from provider code with no UI caller. **Decision (default):** confirmed, not ported and not needed in `packages/api-client`. `packages/api-client` is generated from the whole OpenAPI, so the types of those routes exist; no app calls them (grep).

## 22. Legacy quirks and open decisions

Defects and gaps found in the Flutter code. For each, the rewrite must pick a behavior. The recommended default is the safer behavior. Each entry ends with a `Decision` line: **owner** = decided by the owner, **default** = the recommended default taken as the working answer. Entries that depend on an API change (D-05 needs #116) cannot ship before it. Overrule a default by editing its line in the same PR that changes the behavior.

- **D-01 My list filters.** Search, category and picture filters are ignored on the My list tab unless a rating-source chip is active. Default: apply them (FIL-14).
  **Decision (default):** apply search, category and picture filters on My list (FIL-14).
- **D-02 Token expiry and 401s.** Flutter never reads the real JWT `exp` (only a mock-token format and a 3-part shape check) and never reacts to a 401 (`handleAuthError` has no caller). A server-expired session keeps failing until the app is restarted and revalidated. Default: decode `exp` on restore and sign out on any 401.
  **Decision (default):** decode `exp` on restore and sign out on any 401 (web already does).
- **D-03 Offline.** Flutter blocks the whole app when offline and keeps no data. Plan 7.1 introduces MMKV-backed query persistence. Default: parity first (OFF-05); add read-only cached content only as a separate, explicit feature.
  **Decision (owner):** strict parity. Block the whole app when offline or when the server is unreachable (OFF-05). The persisted Query cache only speeds up startup; no offline reads or writes.
- **D-04 Hard-coded type switcher.** The item list type dropdown lists five fixed types; other active schemas are reachable only from the hub. Default: build it from active schemas.
  **Decision (default):** build the type switcher from active schemas (LIST-02).
- **D-05 Ratings have no item type.** `GET /api/rating/viewer/:id` returns `item_id` only, so Flutter guesses the type by scanning loaded item lists (a hard-coded list of five types in rating edit, loaded lists in privacy) and falls back to `unknown` or `Item #id`. The privacy screen never discovers any type (so shared-rating titles and type chips never work), and rating edit sends unresolved types to `/items/unknown/<id>`, where the item detail spins forever (DET-11). Default: include the item type (or item summary) in the rating payload in the new API, and add the type to the edit-rating route or resolve it server-side.
  **Decision (owner):** solved in the API by #116, rating responses carry the real item (`id`, `name`, `schema_id`, `user_id`; empty `name` and `user_id` 0 for a soft-deleted item). Clients map `schema_id` through `GET /schemas` and use it; no route-parameter workaround, no type guessing.
- **D-06 Web token storage.** Secure storage has no web equivalent. Default: in-memory token plus short-lived refresh strategy decided in phase 8.1 (sessionStorage like the admin app is the minimum). 8.1 ships sessionStorage (admin parity) with the JWT `exp` check; a refresh strategy needs an API refresh endpoint and stays open.
  **Decision (default):** web keeps `sessionStorage` plus the `exp` check (shipped in 8.1). A refresh strategy waits for an API refresh endpoint.
- **D-07 Web image upload.** The picker uses file paths. Default: use the browser `File`/`Blob` API and keep the 1920 px / quality 85 downscale.
  **Decision (default):** browser `File`/`Blob` API, keep the 1920 px / quality 85 downscale.
- **D-08 Hard-coded English strings.** Not localized in Flutter: sign-in screen copy; `Failed to load item types`, `Retry`; `All items loaded`; item form titles, subtitles, fallback labels, snackbars and `Name is required`; `Item saved, but image upload failed`; `Edit not yet supported for this item type`; `No authenticated user`; `Unable to load community statistics`; `Dismiss`; dynamic form messages (`… is required`, `Please enter a valid number`) and `ValidationRule` messages (`Minimum length is …`, `Invalid format`, …); `Anonymous User`/`No viewers`/`Unknown Item`/`Item` model fallbacks; form app-bar titles `Loading...`, `Create Item`, `Error`; rating validation messages and sharing error strings such as `Sharing failed: … (Status: …)`. Default: localize all (I18N-08).
  **Decision (default):** localize all (I18N-08).
- **D-09 Item edit permissions.** Every signed-in user sees the edit button, but the Go API allows only the item owner to update it, delete it, or manage its image (403 otherwise). Non-owners see a generic error, lose their input, and the image delete fails silently. Item deletion has no UI. Default: keep owner-only enforcement in the API and hide edit for non-owners.
  **Decision (default):** hide edit for non-owners (item `user_id` against the current user); the API keeps enforcing owner-only.
- **D-10 Web default language.** Flutter web always defaults to English. Default: use the browser language.
  **Decision (default):** web follows the browser language.
- **D-11 Category labels.** Ten category keys are mapped to localized labels in code; schemas added later show the raw key. Default: take labels from the schema (`label`) and localize through the schema payload.
  **Decision (default):** keep the i18n map for the ten known keys, fall back to the schema `label`, then the key (I18N-06).
- **D-12 Not-found screen.** Flutter shows a developer placeholder with route chips. Default: a real not-found screen.
  **Decision (default):** real not-found screen (NAV-05).
- **D-13 Profile edit availability.** Changing the display name in Settings skips the availability check used on setup. Default: apply the same check. **Mobile:** applied (settings reuses `useAvailability`, skipped while the name is unchanged).
  **Decision (default):** apply the setup availability check to the Settings edit (SET-05).
- **D-14 Google logo asset.** The sign-in button references `assets/images/google_logo.png`, which is not declared in `pubspec.yaml`, so Flutter always shows the fallback login icon. Default: ship a real Google mark per Google branding guidelines.
  **Decision (default):** ship a real Google mark per branding guidelines (AUTH-01).
- **D-15 Startup validation on network errors.** A timeout or connection error during `GET /api/user/me` signs the user out (AUTH-09, AUTH-10). Default: keep the session on network errors and clear it only on a 401.
  **Decision (default):** keep the session on network errors, clear it only on a 401 (AUTH-09, AUTH-10).
- **D-16 Display-name availability errors.** A failed availability request shows as "taken". Default: show `couldNotCheckAvailability`, keep the submit button disabled, and let the user retry.
  **Decision (default):** show `couldNotCheckAvailability`, keep submit disabled, allow retry (PROF-06).
- **D-17 Rating chips and pagination.** `rating_status` / `rating_source` filters are applied client-side to loaded pages only, and the key is also sent to the API, which ignores it. Default: implement the filters server-side (or load all pages) and do not send unknown keys.
  **Decision (owner):** the rated/unrated and personal/recommendation chips are left out until the API has a parameter for them (FIL-08, FIL-09 dropped). No client-side filtering, no unknown keys sent.
- **D-18 Search scope.** The Go query builder does not search item fields reliably. Default: the new API searches name, description and text fields, case-insensitive; cover it in the contract tests.
  **Decision (default):** API side. Search matches name, description and text fields, case-insensitive; covered by contract tests. No client work.
- **D-19 Error message format.** The client reads `message`; the Go API mostly returns `error`, so users see `Server error occurred`. Default: the contract defines one error shape and the client surfaces its message.
  **Decision (default):** the contract defines one error shape and the client surfaces its message.
- **D-20 Hub names.** The home hub shows the raw schema `display_name`; the list screen localizes five known types. Default: localize consistently from one source (schema labels).
  **Decision (default):** keep the i18n type-name map for the five known types everywhere (hub included); other types fall back to the schema `display_name` (I18N-05, HOME-02).
- **D-21 Form input on error.** A failed create or update clears what the user typed. Default: keep the input and show the error inline.
  **Decision (default):** keep the input and show the error inline.
- **D-22 Image save order.** The old image is deleted before the item save succeeds and delete failures are silent. Default: save the item first, then change the image, and report image failures. The save button also stays active during the image-delete request, allowing a double submit.
  **Decision (default):** save the item first, then change the image, report image failures, and disable save while a request runs.
- **D-23 Sharing from the item detail.** The hide call can run after a failed share and partial failures can show success while the dialog is still open; in practice the dialog is usually gone (D-24), so failures are silent. Default: abort on the first failure and show the error, as the privacy screen does.
  **Decision (default):** abort on the first failure and show the error.
- **D-24 Item-detail share/delete feedback.** The share and delete dialogs pass their own context to the handlers; if the dialog closes before the request returns, the toast, rating reload and post-delete navigation are skipped, so a deleted rating stays visible until pull-to-refresh. Default: always show the result, reload the ratings and navigate.
  **Decision (default):** always show the result, reload the ratings and navigate.
- **D-25 Checkbox display.** Checkbox values show as `true`/`false` instead of localized Yes/No with icons. Default: render localized Yes/No with the icon.
  **Decision (default):** render localized Yes/No with the icon.
- **D-26 Form validation on submit.** Number `min`/`max` and required checkboxes are not checked before submit. Default: block submit on every inline error and run the same rules the API enforces.
  **Decision (default):** block submit on every inline error and run the rules the API enforces.
- **D-27 Item list loading.** Lists load once per session for the first type only, and a created item is not added to the list. Default: load each type on first visit, and reload page 1 and the type stats after create.
  **Decision (default):** load each type on first visit; after create, reload page 1 and the type stats.
- **D-28 Stale ratings after sharing changes.** `refreshRatings()` returns the 5-minute cached list, so unshare, bulk make-private and remove-person (and list-open or pull-to-refresh on most screens) can show outdated shares; a share made on the privacy screen can be overwritten by the cached pre-share list. Default: invalidate the ratings cache on every sharing or privacy change, or apply the server response directly.
  **Decision (default):** invalidate the ratings cache on every sharing or privacy change.
- **D-29 Empty results with filters.** Server-side search or filters that match nothing show the empty-type screen with the add button instead of `noResultsFound`. Default: show no-results whenever search or filters are active.
  **Decision (default):** show no-results whenever search or filters are active.
- **D-W1 Web offline.** Flutter blocks the whole app when offline (section 16); a browser tab does not need the same treatment.
  **Decision (default):** web gets a lighter server-unavailable panel (OFF-08): `navigator.onLine` plus a `/health` probe drive a blocking full-page panel with retry. The three connectivity states, debounce and offline auth restore are mobile only.

## 23. Flutter code with no UI caller (do not port)

Present in the Flutter code but never reached from a screen; they are not acceptance items. **Decision (default):** none of them is ported.

- Rating min/max/text filter state and helpers (`setRatingFilter`, `RatingState.filteredRatings`, `searchRatingsByComment`, `filterRatingsByRange`, `getVisibleRatings`), `loadRatingsByAuthor`.
- `DynamicFormState.validate()`, and `DynamicItemService.uploadImage`/`deleteImage` (the form uses `ImageService`).
- `ItemFilterHelper.getSearchHint` and `getLocalizedItemTypePlural` (the real search hint is the localized `searchItemsByName`).
- Per-item rating stats computed client-side (`getItemRatingStats`, `loadCheeseRatingStats`) and the `mostCommonRating` string.
- `unshareRating` (hide from everyone) in the rating provider; the UI always uses user-id based unsharing.
- `checkLocalAuthState`, `refreshAuthState`, global error state in `AppState`, `setApiKey`/`clearApiKey` stubs.
- Item delete (`deleteItem` in provider and service), `userSelection`/`userCreate`/`userEdit` legacy routes, `/api/cheese/*` endpoints.
- Platform folders for iOS, macOS, Windows and Linux builds (iOS release is out of scope per the overhaul plan).
