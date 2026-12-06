# Postgres JSON plan

Use Postgres `jsonb` for dynamic item values now that the Go API (and its MySQL-era EAV contract) is gone. Decisions and PR roadmap.

## Precondition

Plan PR 4.2 ([#76](https://github.com/davidcharbonnier/alacarte/issues/76)) has landed: `legacy/api-go` and the Go contract target are deleted. Nothing below has to stay readable by Go.

## Current state

- Item values are written twice in one transaction: `items.field_values` (`jsonb`) and `item_field_values` (EAV, `value text`, one row per field). The EAV rows were kept only so a rollback to Go could filter and sort.
- Reads build the response `fields` from the EAV rows (by `field_id`, coerced by the current `field_type` with `typed()`); the raw `field_values` is echoed too (admin and web read it).
- Filters, field sort and the duplicate check query EAV. Field sort compares text (`10` before `9`, a Go quirk). Search runs `strpos(lower(field_values::text), term)`: no index, and it matches JSON key names.
- `json` (not `jsonb`): `item_type_fields.display`, `item_type_fields.options`, `schema_versions.fields`. No GIN or expression index on any JSON column.
- A field's identity is its `key`: re-adding a retired key creates a new field id, so its old EAV values vanish.

## Decisions

| Topic | Decision | Why |
|---|---|---|
| Goal | Delete the EAV dual-write first, then better queries, then speed | Removing code beats speed at this scale |
| Source of truth | `items.field_values` only; `item_field_values` is dropped | One write, one read query per list/get |
| Reconcile | The migration rebuilds `field_values` from the live EAV rows of live fields before dropping the table | Reads trust EAV today; `field_values` may have drifted. Run a read-only drift count on a Neon branch first |
| Column constraints | `field_values` `NOT NULL DEFAULT '{}'` with `CHECK (jsonb_typeof(field_values) = 'object')`; NULL and non-object rows backfilled to `'{}'` | Removes the "object or null" handling in `item_out` |
| Other JSON columns | `display`, `options`, `schema_versions.fields` become `jsonb` | One type everywhere. `jsonb` normalizes key order, so every schema ETag (`version_hash` over `fields::text`) changes once: clients refetch once |
| Validation | Stays in the app engine; the DB checks only that `field_values` is an object | The engine is pinned by a fixture shared with TS; SQL checks would be another copy |
| Index | One `GIN (field_values jsonb_path_ops)`, no per-field indexes | Fewer than 10k items expected; supports `@>` |
| API shape | Unchanged: `fields` built from `field_values`, filtered to live schema keys and coerced by `typed()`; `field_values` echoed | No client change |
| Retired field | Schema update strips the key from every item of the schema (`field_values - key`) in the same transaction | Keeps today's behavior: a re-added key starts empty |
| Field type change | Schema update re-types that key on every item of the schema to `typed(field_type, stored_text(v))` in the same transaction; values that do not convert stay strings | Same values reads show today; sort and `@>` never see mixed types |
| Field sort | `ORDER BY i.field_values->$key` (jsonb order: numbers numeric, strings by collation), `i.id` tie-break kept | Drops the `10`-before-`9` quirk |
| Filter | URL value coerced by the field type (`"5"` to `5`, `"true"` to `true`), then `field_values @> jsonb_build_object($key, $value)` | Exact match as before, uses the GIN index |
| Search | Values of `text`/`textarea` fields only (`name` included when it is such a field): `EXISTS (SELECT 1 FROM jsonb_each_text(i.field_values) e WHERE e.key = ANY($keys) AND strpos(lower(e.value), $term) > 0)` | Key names no longer match; enough without an index at this scale |
| Duplicate check | Advisory lock kept; the query uses the same `@>` containment | No generic unique index can cover per-schema keys |
| Writes vs schema update (json.3, #237) | Item create/update/seed and schema update take the same per-schema advisory lock and read the schema under it | The strip/re-type touches every item of the schema; without the lock a concurrent item write restored a retired key or kept a value of the old type |
| Item JSON assembly | Stays in Rust (`items/rules.rs`), not `jsonb_build_object` in SQL | Pure and unit-tested; values are already in the row |
| Rollback | Restore a Neon branch created right before the prod deploy; no two-phase migration | The migration is destructive and runs at startup; a previous image reads EAV and breaks. Two phases would keep the dual-write a whole release |

## PR roadmap

### PR A: storage swap, no visible behavior change

- Migration `0003`: reconcile `field_values` from EAV, backfill and constrain `field_values`, drop `item_field_values`, `json` to `jsonb` for the three columns, add the GIN index.
- Items code reads and writes only `field_values`: the per-field upsert/delete loop, `values_of`, `ValueRow` and `rebuild_field_values` go away. `fields` is built from `field_values`.
- Sort by a field uses `field_values->>key` text (same order as today), a filter uses `field_values->>key = value` text equality, search is unchanged.
- Schema update strips retired keys and re-types changed keys (same transaction).
- Duplicate check reads `field_values` under the same advisory lock.
- `docs/operations/api-rollback.md`: create a Neon branch before the prod deploy of this release; restoring it is the rollback.
- Done when: the contract suite passes unchanged; docs and `apps/api/AGENTS.md` describe the single store.

### PR B: query behavior changes (done: json.2, #218)

- Field sort by `field_values->key` (jsonb order).
- Typed filter with `@>` (GIN).
- Search on `text`/`textarea` field values only.
- Done when: contract tests pin the new sort, filter and search; `docs/api/rust-api.md` and `apps/api/AGENTS.md` drop the matching Go quirks.

Depends on PR A.

## Out of scope (follow-ups)

- Range filters (`min`/`max`, dates)
- `pg_trgm` or `tsvector` search
- Baseline cleanups: nullable `created_at`/`updated_at`/`deleted_at`, `varchar` lengths, partial `WHERE deleted_at IS NULL` indexes, range check on `ratings.grade`
- Compile-time checked `query!` with a committed `.sqlx/` cache (blocked by the nullable columns)
