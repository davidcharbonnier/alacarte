# Filtering System

> **See also:** [API endpoints reference](/docs/api/endpoints.md) · [Schema management](/docs/admin/schema-management.md)

**Last Updated:** December 2026  
**Status:** Production Ready

Schema-driven filters and full-text search run **server-side** against the EAV database. The clients (`apps/mobile`, `apps/web`) build their filter UI from the item type's dynamic schema, never from hardcoded options: a `select`/`enum` field with a non-empty `options` list becomes a filter chip, so adding one in the admin needs no client release.

Clients send only parameters the Rust API declares: `search`, `rated=true` (My list tab), `filter[<field key>]` and `filter[has_image]=true`. The rating-context chips (my ratings, recommendations, rated/unrated) are left out until the API has a parameter for them (D-17). Search text and filters are kept per item type for the session. Client details: [mobile](/docs/mobile/README.md#item-list), [web](/docs/web/README.md).

---

## Server-Side Filtering

### Endpoint

`GET /api/items/:type` (`legacy/api-go/controllers/dynamicItemController.go`, `DynamicItemList`) — the dynamic item list endpoint registered under the `/api/items` group in `legacy/api-go/main.go`.

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | 1 | Page number |
| `per_page` | integer | 20 | Items per page (max 100) |
| `sort` | string | `name ASC` | Sort field; prefix `-` for descending |
| `search` | string | - | Full-text search across searchable fields |
| `filter[field_key]` | string | - | Exact-match filter on an EAV field value |
| `filter[has_image]` | boolean | - | `true` = items with image, `false` = items without |
| `rated` | boolean | false | Restrict to items the current user rated or that are shared with them |

Full reference: [docs/api/endpoints.md — Query Parameters](/docs/api/endpoints.md).

### How It Works

`parseFilterParams` scans the query string for keys of the form `filter[...]` and collects them into a map. `filter[has_image]` is handled separately and mapped to a boolean `HasImage` flag.

`EAVQueryBuilder.BuildListQuery` (`legacy/api-go/services/query_builder.go`) composes the SQL:

1. **Base scope** — items of the schema resolved by `:type` (schema resolved from the in-memory registry, refreshed on demand).
2. **Search** — if `search` is non-empty (lowercased), it matches items where the serialized `field_values` JSON contains the term, **or** where the item has any EAV value in a field flagged `"searchable": true`. Known gap: that EAV subquery does not compare the search term, so such items match every search.
3. **Field filters** — for each `filter[key]=value`, the field is resolved via the schema registry; unknown keys are silently skipped. String values match exactly (`value = ?`), arrays match with `IN (?)`.
4. **Has image** — `filter[has_image]=true` filters `image_url IS NOT NULL AND image_url != ''` (inverted for `false`).
5. **Sort** — `name`, `created_at`, `updated_at` sort directly on the items table; any other sortable field joins `item_field_values` on the matching schema field and sorts on the EAV value. `sort=-field` reverses direction.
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
- **Searchable field:** the search matches the serialized `field_values` JSON; see the known gap above before relying on `"searchable": true`.
- **New server-side filter:** extend `parseFilterParams` / `QueryParams` in the API and the matching branch in `EAVQueryBuilder.BuildListQuery`; document it in [endpoints.md](/docs/api/endpoints.md).

## Related Documents

- [docs/api/endpoints.md](/docs/api/endpoints.md) — query parameter reference and response envelope
- [docs/admin/schema-management.md](/docs/admin/schema-management.md) — defining the fields that drive filters
- [docs/features/privacy-model.md](privacy-model.md) — visibility rules behind recommendations
- [docs/features/rating-system.md](rating-system.md) — rating data model
