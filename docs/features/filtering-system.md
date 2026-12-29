# Filtering System

> **See also:** [API endpoints reference](/docs/api/endpoints.md) · [Schema management](/docs/admin/schema-management.md)

**Last Updated:** December 2026  
**Status:** Production Ready

Schema-driven filters and full-text search run **server-side** against the `items.field_values` JSON. The clients (`apps/mobile`, `apps/web`) build their filter UI from the item type's dynamic schema, never from hardcoded options: a `select`/`enum` field with a non-empty `options` list becomes a filter chip, so adding one in the admin needs no client release.

Clients send only parameters the Rust API declares: `search`, `rated=true` (My list tab), `filter[<field key>]` and `filter[has_image]=true`. The rating-context chips (my ratings, recommendations, rated/unrated) are left out until the API has a parameter for them (D-17). Search text and filters are kept per item type for the session. When a refetched schema no longer offers a chosen option (renamed or removed option, field or choice type), both clients drop that filter (`pruneCategories` of `@alacarte/domain`): the API matches the slug exactly, so a stale one would hide every item. Nothing refetches the schema while a list stays open, so an empty result under a category filter refetches it (once per empty result); the list refresh refetches it too. Client details: [mobile](/docs/mobile/README.md#item-list), [web](/docs/web/README.md).

---

## Cross-Type Search

A type list's search box and filters cover that type only. Both clients also have a search screen over every active type (`GET /api/search`, no filters): the web top bar (or Browse on phones) and the app's Browse tab open it. It matches names and `text`/`textarea` values, ignoring case but not accents, and not type names or option labels: [endpoint](/docs/api/endpoints.md#search).

## Server-Side Filtering

### Endpoint

`GET /api/items/:type` (`items::list_items`, `apps/api/src/items/mod.rs`) — the dynamic item list endpoint under `/api/items`.

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | 1 | Page number |
| `per_page` | integer | 20 | Items per page (max 100) |
| `sort` | string | `name ASC` | Sort field; prefix `-` for descending |
| `search` | string | - | Case-insensitive search in `text`/`textarea` field values |
| `filter[field_key]` | string | - | Exact-match filter on a field value, read as the field's type (`5` is a number, `true` a boolean) |
| `filter[has_image]` | boolean | - | `true` = items with image, `false` = items without |
| `rated` | boolean | false | Restrict to items the current user rated or that are shared with them |

Full reference: [docs/api/endpoints.md — Query Parameters](/docs/api/endpoints.md).

### How It Works

The handler collects the query keys of the form `filter[...]`; `filter[has_image]` is handled separately as a boolean.

`apps/api/src/items/query.rs` composes the SQL (constant text plus `$n` placeholders, never client text as SQL):

1. **Base scope** — items of the schema resolved by `:type` (schema read from Postgres per request).
2. **Search** — if `search` is non-empty, it matches items with a `text` or `textarea` field value that contains the term, case-insensitively (`strpos`: `%` and `_` are literal; key names and other field types never match).
3. **Field filters** — for each `filter[key]=value`, the field is resolved via the schema registry; unknown keys are silently skipped. The value is read as the field's type (`"5"` is `5`, `"true"` is `true`), then matched with `field_values @> {key: value}`: numbers match by value (`4` and `4.0`).
4. **Has image** — `filter[has_image]=true` filters `image_url IS NOT NULL AND image_url != ''` (inverted for `false`).
5. **Sort** — `name`, `created_at`, `updated_at` sort directly on the items table; any other sortable field sorts on its jsonb value (`field_values->key`: numbers numeric, `9` before `10`). `sort=-field` reverses direction.
6. **Pagination** — applied last (`OFFSET`/`LIMIT`), with the total count computed before pagination so the client receives `total`, `page`, `per_page`, and `total_pages`.

The response is a paginated envelope:

```json
{
  "items": [ ... ],
  "total": 42,
  "page": 1,
  "per_page": 20,
  "total_pages": 3
}
```

Because filtering happens in SQL, filters compose with pagination correctly: every page of results honors the active search and filters.

---

---

## Extending the System

- **New filterable field:** add a `select`/`enum` field with options to the schema in the admin ([schema-management.md](/docs/admin/schema-management.md)). The clients pick it up automatically; the server filters on any known field key.
- **Searchable field:** `search` reads every `text`/`textarea` field; the `"searchable"` display flag does not change it.
- **New server-side filter:** extend `parse_filters` (`apps/api/src/items/rules.rs`) and `restrict` (`apps/api/src/items/query.rs`) in the API; document it in [endpoints.md](/docs/api/endpoints.md).

## Related Documents

- [docs/api/endpoints.md](/docs/api/endpoints.md) — query parameter reference and response envelope
- [docs/admin/schema-management.md](/docs/admin/schema-management.md) — defining the fields that drive filters
- [docs/features/privacy-model.md](privacy-model.md) — visibility rules behind recommendations
- [docs/features/rating-system.md](rating-system.md) — rating data model
