# API Endpoints Reference

Complete REST API endpoint documentation for the À la carte platform.

**Base URL:** `http://localhost:8080` (development)

---

## 🔐 Authentication

All protected endpoints require a JWT token in the `Authorization` header:

```bash
Authorization: Bearer YOUR_JWT_TOKEN
```

### Health Check

```http
GET /health
```

Returns `200 OK` indicating the service is healthy.

## 👤 Profile Management

### Complete Profile

```http
POST /profile/complete
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "display_name": "John",
  "discoverable": true
}
```

### Check Display Name Availability

```http
GET /profile/check-display-name?display_name=John
Authorization: Bearer JWT_TOKEN
```

---

## 🔐 Authentication

### Check Admin Status

```http
GET /api/auth/check-admin
Authorization: Bearer JWT_TOKEN
```

#### Exchange Google Token for Backend JWT

```http
POST /auth/google
Content-Type: application/json

{
  "id_token": "google-id-token",
  "access_token": "google-access-token"
}
```

**Response:**
```json
{
  "token": "backend-jwt-token",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "display_name": "John",
    "is_admin": false
  }
}
```

---

## 👤 User Management

### Get Current User

```http
GET /api/user/me
Authorization: Bearer JWT_TOKEN
```

### Update Current User

```http
PATCH /api/user/me
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "display_name": "New Name",
  "discoverable": true
}
```

### Delete Current User

```http
DELETE /api/user/me
Authorization: Bearer JWT_TOKEN
```

### Get Shareable Users

```http
GET /api/users/shareable
Authorization: Bearer JWT_TOKEN
```

Returns two arrays: `previous_connections` (users who have shared with the current user, profile completed) first, then `discoverable` users (excluding the requester and previous connections).

---

## 📸 Image Endpoints

Upload or delete images for any item type via dynamic endpoints. Item-owner only — any other user gets `403`.

```http
POST /api/items/:type/:id/image
Authorization: Bearer JWT_TOKEN
Content-Type: multipart/form-data

image=@file.jpg
```

**Constraints:**
- Max size: 5MB
- Formats: JPEG, PNG, WebP
- Min dimensions: 100x100px
- Max dimensions: 8000x8000px

**Processing:**
- Resized to max 1200x1200px
- Converted to JPEG (85% quality)
- Sharpened to compensate for resize

**Response:**
```json
{
  "message": "Image uploaded successfully",
  "image_url": "http://localhost:9000/alacarte-images/wine_550e8400-e29b-41d4-a716-446655440000.jpg"
}
```

### Delete Image

```http
DELETE /api/items/:type/:id/image
Authorization: Bearer JWT_TOKEN
```

**Response:**
```json
{
  "message": "Image deleted successfully"
}
```

---

## ⭐ Rating Endpoints

### Create Rating

```http
POST /api/rating/new
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "item_id": 1,
  "grade": 8.5,
  "note": "Excellent wine!"
}
```

### Get Ratings by Author

```http
GET /api/rating/author/:userId
Authorization: Bearer JWT_TOKEN
```

### Get Ratings by Viewer

```http
GET /api/rating/viewer/:userId
Authorization: Bearer JWT_TOKEN
```

Returns ratings shared with the specified user.

### Get Ratings by Item

```http
GET /api/rating/:id
Authorization: Bearer JWT_TOKEN
```

**Example:** `GET /api/rating/1`

Returns only ratings for this item that are visible to the current user (shared with them via `rating_viewers`).

### Update Rating

```http
PUT /api/rating/:id
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "item_id": 1,
  "grade": 9.0,
  "note": "Updated review"
}
```

### Update Rating

```http
PUT /api/rating/:id
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "grade": 9.0,
  "note": "Updated review"
}
```

### Delete Rating

```http
DELETE /api/rating/:id
Authorization: Bearer JWT_TOKEN
```

### Share Rating

```http
PUT /api/rating/:id/share
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "user_ids": [2, 3, 4]
}
```

### Unshare Rating

```http
PUT /api/rating/:id/hide
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "user_ids": [2, 3]
}
```

Also accepts a legacy singular `user_id` for backward compatibility.

### Bulk Make Ratings Private

```http
PUT /api/rating/bulk/private
Authorization: Bearer JWT_TOKEN
```

Removes all viewers from all of the user's ratings.

### Bulk Remove User from Shares

```http
PUT /api/rating/bulk/unshare/:userId
Authorization: Bearer JWT_TOKEN
```

Removes specified user from all of the author's shared ratings.

---

## 📊 Statistics Endpoints

### Get Community Stats

```http
GET /api/stats/community/:id
Authorization: Bearer JWT_TOKEN
```

**Example:** `GET /api/stats/community/1`

**Response:**
```json
{
  "total_ratings": 15,
  "average_rating": 8.2,
  "item_id": 1
}
```

Returns anonymous aggregate statistics for one item (no individual attribution).

### Get Type Stats

```http
GET /api/stats/type/:type
Authorization: Bearer JWT_TOKEN
```

**Example:** `GET /api/stats/type/cheese`

**Response:**
```json
{
  "total_items": 150,
  "user_rated_count": 42
}
```

Returns the total item count for a schema and how many of them the current user has rated (distinct items).

---

## 📐 Schema Endpoints

Dynamic schema discovery and management endpoints. Schemas define the structure of item types (fields, validation, display hints).

**Localized texts.** `display_name`, `plural_name`, a field's `label`, a group's `label` and an option's `label` are `{ "fr": "...", "en": "..." }` maps on every read and write. A write must carry every language with a non-blank text (400 `... must be an object with a non-blank text for each of: fr, en`); the old plain-string shape is a 400. Options are `{ "value": "slug", "label": {...} }`: `value` is a slug (`[a-z0-9_]+`, unique in the field) derived from the English label when a write omits it. Items store the slug. Groups are a schema-level list `groups: [{ "key": "slug", "label": {...} }]`; a field's `group` is one of the keys.

### List All Schemas

```http
GET /api/schemas?include_counts=true&include_inactive=false
```

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `include_counts` | boolean | false | Include item count per schema |
| `include_inactive` | boolean | false | Include deactivated schemas |

**Response:**
```json
{
  "schemas": [
    {
      "id": 1,
      "name": "cheese",
      "display_name": { "fr": "Fromage", "en": "Cheese" },
      "plural_name": { "fr": "Fromages", "en": "Cheeses" },
      "groups": [{ "key": "origin_info", "label": { "fr": "Origine", "en": "Origin" } }],
      "icon": "pizza",
      "color": "butter",
      "is_active": true,
      "unique_fields": ["name", "origin"],
      "item_count": 42,
      "fields": [
        {
          "key": "name",
          "label": { "fr": "Nom", "en": "Name" },
          "field_type": "text",
          "required": true,
          "order": 0,
          "options": [],
          "validation": { "minLength": 1, "maxLength": 100 },
          "display": { "badge": true }
        }
      ]
    }
  ]
}
```

### Get Schema Details

```http
GET /api/schemas/:type
```

Returns detailed schema information with ETag caching headers (`Cache-Control: public, max-age=300`).

**Response:**
```json
{
  "name": "cheese",
  "display_name": { "fr": "Fromage", "en": "Cheese" },
  "plural_name": { "fr": "Fromages", "en": "Cheeses" },
  "groups": [],
  "icon": "pizza",
  "color": "butter",
  "is_active": true,
  "unique_fields": ["name", "origin"],
  "version": 1,
  "version_hash": "abc123...",
  "item_count": 42,
  "fields": [ ... ]
}
```

---

## 🧩 Dynamic Item Endpoints

Item endpoints that adapt to any schema-defined item type. Replace `:type` with any active schema name (e.g., `cheese`, `gin`, `wine`).

### List Items

```http
GET /api/items/:type?page=1&per_page=20&sort=name&search=query&filter[field_key]=value&filter[has_image]=true
```

**Query Parameters:**
| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | 1 | Page number |
| `per_page` | integer | 20 | Items per page (max 100) |
| `sort` | string | - | Sort field (prefix with `-` for descending) |
| `search` | string | - | Case-insensitive search in `text`/`textarea` field values |
| `filter[field_key]` | string | - | Filter by field value, read as the field type (exact match) |
| `filter[has_image]` | boolean | - | Filter items with/without images |

**Response:**
```json
{
  "items": [
    {
      "id": 1,
      "name": "Cheddar",
      "image_url": "http://localhost:9000/alacarte-images/cheese_550e8400-e29b-41d4-a716-446655440000.jpg",
      "field_values": {
        "origin": "Quebec",
        "milk_type": "Cow",
        "age_months": 12
      },
      "user_id": 1,
      "schema_type": "cheese",
      "created_at": "2025-01-15T10:00:00Z",
      "updated_at": "2025-01-15T10:00:00Z"
    }
  ],
  "total": 42,
  "page": 1,
  "per_page": 20,
  "total_pages": 3
}
```

### Get Item by ID

```http
GET /api/items/:type/:id
Authorization: Bearer JWT_TOKEN
```

### Create Item

```http
POST /api/items/:type
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "name": "Item Name",
  "field_values": {
    "origin": "Quebec",
    "milk_type": "Cow",
    "age_months": 12
  }
}
```

**Notes:**
- `name` is stored as a first-class column (fast queries)
- Field values are validated against the schema's validation rules
- Values live in one `jsonb` column (`field_values`), typed by their field; filters and the duplicate check use containment, field sorts the jsonb value
- Uniqueness is enforced based on schema's `unique_fields` configuration

**Validation Error Response (400):** — `errors` is an array of structured validation errors:
```json
{
  "error": "validation_failed",
  "errors": [
    {
      "field": "abv",
      "label": "ABV",
      "code": "min_value",
      "message": "ABV must be at least 0",
      "details": { "min": 0, "actual": -1 }
    }
  ]
}
```

**Error codes:** `required`, `min_value`, `max_value`, `min_length`, `max_length`, `pattern`, `type_mismatch`, `invalid_option`, `unknown_field`; a request-level `unknown_schema` error (no `field`) is returned when the schema does not exist. `details` carries the failing constraint values when applicable. Note: an unknown `field_type` in a schema definition is rejected with `400` at schema create/update time.

### Update Item

```http
PUT /api/items/:type/:id
Authorization: Bearer JWT_TOKEN
Content-Type: application/json

{
  "name": "Updated Name",
  "field_values": {
    "origin": "France"
  }
}
```

**Notes:**
- Only the item owner can update (no admin override; admins have a separate delete bypass)
- Partial updates supported (omitted fields keep existing values)
- A change that duplicates another item on the unique fields is a 400 `duplicate item`, partial updates included ([Rust API](/docs/api/rust-api.md))

### Delete Item

```http
DELETE /api/items/:type/:id
Authorization: Bearer JWT_TOKEN
```

**Notes:**
- Only the item owner can delete (admins can override)
- Soft delete: the item row and its field values are soft-deleted; its ratings and shares are not removed

### Upload Image

```http
POST /api/items/:type/:id/image
Authorization: Bearer JWT_TOKEN
Content-Type: multipart/form-data

image=@file.jpg
```

### Delete Image

```http
DELETE /api/items/:type/:id/image
Authorization: Bearer JWT_TOKEN
```

---

## 🗂️ Cross-Type Endpoints

Lists that span every item type. Entries of both have the same shape and the same page envelope:

- `type`: `name`, `display_name` and `plural_name` (`{fr, en}` maps), `icon` and `color` (design-system names). Field labels and display hints come from `GET /api/schemas`
- `item`: the item exactly as `GET /api/items/:type` returns it
- Only live items of live, active types are listed
- `page` (from 1) and `per_page` (default 20, at most 100); invalid or lower values fall back, like the per-type list

### My List

```http
GET /api/me/items?page=1&per_page=20
Authorization: Bearer JWT_TOKEN
```

The items the caller rated, the most recently changed rating first (`rating.updated_at`, which an edit or a share moves). Each entry adds `rating`, the caller's own. Ratings other users shared with the caller are not listed, unlike `?rated=true` on a type's item list, which also keeps items shared with them.

```json
{
  "items": [
    {
      "type": {
        "name": "cheese",
        "display_name": { "fr": "Fromage", "en": "Cheese" },
        "plural_name": { "fr": "Fromages", "en": "Cheeses" },
        "icon": "pizza",
        "color": "butter"
      },
      "item": {
        "id": 1,
        "name": "Cheddar",
        "schema_type": "cheese",
        "image_url": null,
        "user_id": 2,
        "created_at": "2025-01-15T10:00:00Z",
        "updated_at": "2025-01-15T10:00:00Z",
        "field_values": { "origin": "Quebec" },
        "origin": "Quebec"
      },
      "rating": {
        "id": 7,
        "grade": 4.5,
        "note": "Sharp",
        "created_at": "2025-02-01T18:00:00Z",
        "updated_at": "2025-02-01T18:00:00Z"
      }
    }
  ],
  "total": 1,
  "page": 1,
  "per_page": 20,
  "total_pages": 1
}
```

### Search

```http
GET /api/search?q=cheddar&page=1&per_page=20
Authorization: Bearer JWT_TOKEN
```

Searches every active type at once. Entries are `{ type, item }` (no `rating`; the envelope is the one above), ordered by item name.

- `q` is required; surrounding blanks are ignored. A missing or blank `q` is a 400 `Query parameter q is required`
- A match is a case-insensitive substring of the item name or of a `text` or `textarea` value, as for a type's `search` parameter. `%` and `_` are literal
- Not matched: number, select, enum and checkbox values, field keys, and schema texts (type, field and option labels)

**French and English.** There is no language parameter and `Accept-Language` is ignored: the same `q` finds the same items in both apps. Item names and text values are what users typed, in any language, and are matched as written. Matching ignores case (`é` finds `É`) but not accents (`creme` does not find `crème`). Schema texts in the response (`type.display_name`, `type.plural_name`) are `{fr, en}` maps the client picks from; since they are not searched, `q=cheese` does not list every cheese.

---

## 🔧 Admin Schema Endpoints

All admin endpoints require admin status per `IsUserAdmin`: the `is_admin` flag **or** an email matching `INITIAL_ADMIN_EMAIL`.

### Create Schema

```http
POST /admin/schemas
Authorization: Bearer ADMIN_JWT
Content-Type: application/json

{
  "name": "beer",
  "display_name": { "fr": "Bière", "en": "Beer" },
  "plural_name": { "fr": "Bières", "en": "Beers" },
  "groups": [{ "label": { "fr": "Brasserie", "en": "Brewery" } }],
  "icon": "beer",
  "color": "malt",
  "unique_fields": ["name", "brewery"],
  "fields": [
    {
      "key": "name",
      "label": { "fr": "Nom", "en": "Name" },
      "field_type": "text",
      "required": true,
      "validation": { "minLength": 1, "maxLength": 100 },
      "display": { "badge": true }
    },
    {
      "key": "brewery",
      "label": { "fr": "Brasserie", "en": "Brewery" },
      "field_type": "text",
      "required": true,
      "group": "brewery"
    },
    {
      "key": "style",
      "label": { "fr": "Style", "en": "Style" },
      "field_type": "select",
      "required": true,
      "options": [
        { "label": { "fr": "IPA", "en": "IPA" } },
        { "label": { "fr": "Stout", "en": "Stout" } },
        { "value": "wheat", "label": { "fr": "Blanche", "en": "Wheat" } }
      ],
      "display": { "primary": true }
    },
    {
      "key": "abv",
      "label": { "fr": "ABV (%)", "en": "ABV (%)" },
      "field_type": "number",
      "required": false,
      "validation": { "min": 0, "max": 20 }
    },
    {
      "key": "organic",
      "label": { "fr": "Bio", "en": "Organic" },
      "field_type": "checkbox",
      "required": false,
      "display": { "secondary": true }
    }
  ]
}
```

**Field Types:** `text`, `textarea`, `number`, `select`, `checkbox`, `enum`

**Field Properties:**
- `group`: optional key of one of the schema's `groups` — groups fields in forms and detail views; an unknown key is a 400 `Unknown group 'g' for field 'k'`
- `options` (`select`/`enum`): objects `{ "value"?: slug, "label": {fr, en} }`; without `value` the API derives the slug from the English label (`creme_fraiche`, `creme_fraiche_2` on a clash). A sent `value` must match `[a-z0-9_]+` and be unique in the field. Plain-string options are a 400 `Invalid option in field 'k'`

**Groups:** `groups: [{ "key"?: slug, "temp_key"?: string, "label": {fr, en} }]`; keys are derived like option slugs; a field's `group` may name the `temp_key` of a group of the same request, which the API swaps for the derived key (`temp_key` is never stored); a group a field still uses cannot be removed (400 `Group 'g' is still used by field 'k'`)

**Validation Rules:**
- `required`: boolean
- `minLength` / `maxLength`: string length (text/textarea)
- `min` / `max`: numeric range (number)
- `pattern`: regex pattern (text)

**Display Hints:**
- `badge`: boolean - shows as pill on item cards
- `primary`: boolean - primary subtitle field
- `secondary`: boolean - secondary subtitle field
- `searchable`: boolean - informational: `search=` reads every `text`/`textarea` field regardless

**Constraints:**
- `name` must be unique; kebab-case is convention, not enforced (e.g., `chili-sauce`)
- `unique_fields`: with `fields`, every key must be one of them, else 400 `Nothing was saved: unique_fields names keys that are not fields: nmae`. Without `fields`, keys may name fields added later (the update that adds them drops the ones still unknown)
- Creates initial schema version automatically (version 1)

### Update Schema

```http
PUT /admin/schemas/:type
Authorization: Bearer ADMIN_JWT
Content-Type: application/json

{
  "display_name": { "fr": "Bière artisanale", "en": "Craft Beer" },
  "is_active": true,
  "fields": [ ... ],
  "replacements": { "style": { "wheat": "ipa" } },
  "defaults": { "country": "France" }
}
```

**Notes:**
- A change of `display_name`, `plural_name`, `groups` or the fields (`fields: []` included) adds a schema version, so a translation edit moves the `ETag`; `icon` and `color` move the `ETag` without adding a version
- `replacements: {fieldKey: {removedSlug: newSlug | null}}`: required when the update removes an option that items use. The new slug must be an option the field keeps; `null` clears the value and is refused when the field is required (400 `Option 'x' of field 'k' is used by items: send a replacement option[ or null]`). The affected items' `field_values` are rewritten in the same transaction
- `renames: {fieldKey: {oldSlug: newSlug}}`: renames options in place. The sent `options` carry the option under `newSlug`; `oldSlug` must be a saved option of the field and absent from the sent options, `newSlug` must be new to the field, and no two renames may share a target (400 `Invalid rename 'a' to 'b' for field 'k'`). The items of the field are rewritten in the same transaction, before `replacements` apply. Renames only apply together with `fields` (without a field change they are ignored)
- `defaults: {fieldKey: value}`: required when a field becomes required (added as required or switched) and some items have no value (400 `Field 'k' becomes required: send a default value for the items without one`). The default must pass the field's own rules (400 `Invalid default for field 'k': ...`) and is written to those items in the same transaction
- An update that would turn items into duplicates on the unique fields (through `replacements`, `defaults`, a `field_type` change, a deleted unique field or a new `unique_fields` list) is refused with 400 `Nothing was saved: ...`, which names the colliding items; nothing is written. See [rust-api.md](/docs/api/rust-api.md)
- `unique_fields`: an update of the fields or of this list drops keys that are not fields of the schema, so a deleted field leaves it. 400 `Nothing was saved: no unique field would be left, ...` when a non-empty list would end up empty (send `unique_fields: []` for none). A schema with no fields keeps its list, and ignores `[]` sent without `fields`
- Items are always validated against the latest active schema; their creation version is stored for reference only
- Setting `is_active: false` hides the type from clients

### Delete Schema

```http
DELETE /admin/schemas/:type
Authorization: Bearer ADMIN_JWT
```

**Constraints:**
- Cannot delete schema with existing items
- Deactivate instead (`is_active: false`) to hide without data loss

### Get Schema Version History

```http
GET /admin/schemas/:type/versions/:version
Authorization: Bearer ADMIN_JWT
```

**Response:**
```json
{
  "version": 1,
  "display_name": { "fr": "Fromage", "en": "Cheese" },
  "plural_name": { "fr": "Fromages", "en": "Cheeses" },
  "groups": [],
  "fields": [{ "key": "name", "label": { "fr": "Nom", "en": "Name" }, "field_type": "text" }],
  "is_active": true,
  "created_at": "2025-01-15T10:00:00Z"
}
```

---

## 🔧 Admin Dynamic Item Endpoints

### Get Delete Impact

```http
GET /admin/items/:type/:id/delete-impact
Authorization: Bearer ADMIN_JWT
```

Returns impact assessment before deletion (ratings count, affected users, sharing relationships).

### Seed Items

```http
POST /admin/items/:type/seed
Authorization: Bearer ADMIN_JWT
Content-Type: application/json

{
  "url": "https://example.com/beers.json"
}
```

Bulk import from a JSON `url`, or inline JSON in `data` (`data` wins if both are sent). Uses `unique_fields` for deduplication.

### Validate Seed Data

```http
POST /admin/items/:type/validate
Authorization: Bearer ADMIN_JWT
Content-Type: application/json

{
  "url": "https://example.com/beers.json"
}
```

Validates JSON without importing. Checks validation rules and unique field presence.

---

All admin endpoints require admin status per `IsUserAdmin` (the `is_admin` flag or `INITIAL_ADMIN_EMAIL`). There is no admin item delete route — admins delete via `DELETE /api/items/:type/:id` (owner-or-admin bypass).

### User Management

#### Get All Users

```http
GET /admin/users/all
Authorization: Bearer ADMIN_JWT
```

#### Get User Details

```http
GET /admin/user/:id
Authorization: Bearer ADMIN_JWT
```

#### Get User Delete Impact

```http
GET /admin/user/:id/delete-impact
Authorization: Bearer ADMIN_JWT
```

#### Delete User

```http
DELETE /admin/user/:id
Authorization: Bearer ADMIN_JWT
```

Intended as a cascading delete (removes the user's viewer rows, ratings and the user). **Known gap:** the handler also runs `DELETE FROM sharing_relationships`, a table that no model creates; on Postgres that statement fails and aborts the transaction, so the delete is expected to return 500 (read from code, not run). Self-delete (`DELETE /api/user/me`) only soft-deletes the user row.

#### Promote User to Admin

```http
PATCH /admin/user/:id/promote
Authorization: Bearer ADMIN_JWT
```

#### Demote User from Admin

```http
PATCH /admin/user/:id/demote
Authorization: Bearer ADMIN_JWT
```

**Note:** Initial admin cannot be demoted.

---

## 📋 Response Formats

### Success Response

Most endpoints return the resource directly (no `{data, message}` envelope); a few add a `message` field alongside the payload (e.g. bulk privacy operations).

### Error Response

```json
{
  "error": "Error message"
}
```

Validation failures return `error: "validation_failed"` with a structured `errors` array (see [Create Item](#create-item)).

### HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | Success (all creates return 200, not 201) |
| 400 | Bad Request (validation error) |
| 401 | Unauthorized (missing/invalid token) |
| 403 | Forbidden (insufficient permissions) |
| 404 | Not Found |
| 500 | Internal Server Error |

---

## 🔍 Query Parameters

### Dynamic Item List Parameters

| Parameter | Type | Example | Description |
|-----------|------|---------|-------------|
| `page` | integer | `1` | Page number for pagination |
| `per_page` | integer | `20` | Items per page (default: 20, max: 100) |
| `sort` | string | `name` or `-created_at` | Sort field. Prefix with `-` for descending |
| `search` | string | `mountain` | Case-insensitive search in `text`/`textarea` field values |
| `filter[field_key]` | string | `filter[origin]=Quebec` | Filter by field value, read as the field type (exact match) |
| `filter[has_image]` | boolean | `true` | Filter items with images only |
| `rated` | boolean | `true` | "My List" — only items the current user has rated. The user is always derived from the JWT token; a client-provided user ID is never trusted |

### Cross-Type List Parameters

`GET /api/me/items` takes `page` and `per_page`; `GET /api/search` takes those and a required `q`. See [Cross-Type Endpoints](#️-cross-type-endpoints).

### Schema List Parameters

| Parameter | Type | Example | Description |
|-----------|------|---------|-------------|
| `include_counts` | boolean | `true` | Include item count per schema |
| `include_inactive` | boolean | `true` | Include deactivated schemas |

---

## 📝 Notes

### Dynamic Item Type Pattern

All item types are now dynamically defined by schemas. The API automatically supports any active schema without code changes.

**Dynamic endpoints:**
- `GET /api/items/:type` - List items for any schema type
- `GET /api/items/:type/:id` - Get single item
- `POST /api/items/:type` - Create item (validated against schema)
- `PUT /api/items/:type/:id` - Update item
- `DELETE /api/items/:type/:id` - Delete item

**Schema discovery:**
- `GET /api/schemas` - List all active schemas
- `GET /api/schemas/:type` - Get schema details (cached with ETag)

**Supported field types:** `text`, `textarea`, `number`, `select`, `checkbox`, `enum`

**Validation:** Server-side validation enforces schema rules (required, length, range, pattern, enum values). Validation errors return `400` with field-level details.

### Image Endpoints

Image upload/delete endpoints work for all item types via dynamic endpoints:
- `POST /api/items/:type/:id/image` - Upload
- `DELETE /api/items/:type/:id/image` - Delete

Only the item owner can upload/delete its image (others get 403).

### Privacy Model

Ratings are private by default:
- Only visible to author
- Can be shared with specific users
- Community stats are anonymous aggregates

See [Privacy Model](/docs/features/privacy-model.md) for details.

### Schema Versioning

Each update that changes the fields, groups, display name or plural name creates a new immutable version. Items store their creation `schema_version_id` for reference, but create and update validation always uses the latest active schema.

---

## 🚀 Related Documentation

- [API Overview](/docs/api/README.md) - Getting started
- [Authentication System](/docs/features/authentication.md) - OAuth and JWT
- [Image Upload System](/docs/features/image-upload.md) - Image handling
- [Privacy Model](/docs/features/privacy-model.md) - Privacy architecture
- [Schema Management Guide](/docs/admin/schema-management.md) - Admin schema UI guide
- [Adding New Item Types](/docs/guides/adding-new-item-types.md) - Developer guide for new types
