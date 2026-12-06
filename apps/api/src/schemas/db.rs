//! SQL for `item_type_schemas`, `item_type_fields`, `schema_versions` (runtime queries, the
//! baseline columns are nullable). Soft-deleted rows (`deleted_at`) are invisible, like GORM,
//! and deleting a schema soft-deletes its fields and versions too. Reads take any executor, so
//! they run on the pool or inside a handler's transaction.

use std::collections::HashMap;

use chrono::{DateTime, Utc};
use sqlx::{AssertSqlSafe, FromRow, PgConnection, PgExecutor, PgPool};

use crate::items::rules::{stored_text, typed};

use super::{
    registry::{Field, Schema, Version},
    rules::{Changes, NewField},
};

// Dynamic SQL below only splices these constants into the statements.
const SCHEMA_COLS: &str = "id, name, display_name, plural_name, icon, color, \
    COALESCE(is_active, false) AS is_active, COALESCE(unique_fields::text, '') AS unique_fields";
const FIELD_COLS: &str = "id, key, label, field_type, COALESCE(required, false) AS required, \
    \"order\", \"group\", validation::text AS validation, display::text AS display, \
    options::text AS options";
const VERSION_COLS: &str = "id, schema_id, version, fields::text AS fields, \
    COALESCE(is_active, false) AS is_active, \
    COALESCE(created_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS created_at, \
    COALESCE(updated_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS updated_at";

#[derive(FromRow)]
struct SchemaRow {
    id: i64,
    name: String,
    display_name: String,
    plural_name: String,
    icon: String,
    color: String,
    is_active: bool,
    unique_fields: String,
}

#[derive(FromRow)]
struct FieldRow {
    schema_id: i64,
    #[sqlx(flatten)]
    field: Field,
}

impl SchemaRow {
    fn into_schema(self, fields: Vec<Field>) -> Schema {
        Schema {
            id: self.id,
            name: self.name,
            display_name: self.display_name,
            plural_name: self.plural_name,
            icon: self.icon,
            color: self.color,
            is_active: self.is_active,
            unique_fields: self.unique_fields,
            fields,
        }
    }
}

pub fn is_unique_violation(e: &sqlx::Error) -> bool {
    e.as_database_error()
        .is_some_and(|d| d.is_unique_violation())
}

/// Writes of one schema (item create/update, schema update) run one at a time: each takes this
/// lock first and reads the schema under it, so a write never uses a schema a concurrent update
/// is changing (a stripped key written back, a re-typed value written in the old type), and two
/// requests cannot both pass the duplicate check (no unique index backs it). Released with the
/// transaction.
pub async fn lock(conn: &mut PgConnection, schema_id: i64) -> sqlx::Result<()> {
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(schema_id)
        .execute(conn)
        .await?;
    Ok(())
}

pub async fn find(db: &PgPool, name: &str) -> sqlx::Result<Option<Schema>> {
    find_on(&mut *db.acquire().await?, name).await
}

pub async fn find_on(conn: &mut PgConnection, name: &str) -> sqlx::Result<Option<Schema>> {
    let row: Option<SchemaRow> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {SCHEMA_COLS} FROM item_type_schemas WHERE name = $1 AND deleted_at IS NULL"
    )))
    .bind(name)
    .fetch_optional(&mut *conn)
    .await?;
    let Some(row) = row else { return Ok(None) };
    let fields = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {FIELD_COLS} FROM item_type_fields \
         WHERE schema_id = $1 AND deleted_at IS NULL ORDER BY \"order\", id"
    )))
    .bind(row.id)
    .fetch_all(&mut *conn)
    .await?;
    Ok(Some(row.into_schema(fields)))
}

/// Every schema with its fields, ordered by name (byte order, like Go's sort).
pub async fn list(db: &PgPool) -> sqlx::Result<Vec<Schema>> {
    let rows: Vec<SchemaRow> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {SCHEMA_COLS} FROM item_type_schemas WHERE deleted_at IS NULL \
         ORDER BY name COLLATE \"C\""
    )))
    .fetch_all(db)
    .await?;
    let fields: Vec<FieldRow> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT schema_id, {FIELD_COLS} FROM item_type_fields WHERE deleted_at IS NULL \
         ORDER BY schema_id, \"order\", id"
    )))
    .fetch_all(db)
    .await?;
    let mut by_schema: HashMap<i64, Vec<Field>> = HashMap::new();
    for f in fields {
        by_schema.entry(f.schema_id).or_default().push(f.field);
    }
    Ok(rows
        .into_iter()
        .map(|r| {
            let fields = by_schema.remove(&r.id).unwrap_or_default();
            r.into_schema(fields)
        })
        .collect())
}

pub async fn item_count(db: impl PgExecutor<'_>, schema_id: i64) -> sqlx::Result<i64> {
    sqlx::query_scalar("SELECT count(*) FROM items WHERE schema_id = $1 AND deleted_at IS NULL")
        .bind(schema_id)
        .fetch_one(db)
        .await
}

pub async fn item_counts(db: impl PgExecutor<'_>) -> sqlx::Result<HashMap<i64, i64>> {
    let rows: Vec<(i64, i64)> = sqlx::query_as(
        "SELECT schema_id, count(*) FROM items WHERE deleted_at IS NULL GROUP BY schema_id",
    )
    .fetch_all(db)
    .await?;
    Ok(rows.into_iter().collect())
}

/// Versions of a schema, oldest first.
pub async fn versions(db: impl PgExecutor<'_>, schema_id: i64) -> sqlx::Result<Vec<Version>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {VERSION_COLS} FROM schema_versions \
         WHERE schema_id = $1 AND deleted_at IS NULL ORDER BY version"
    )))
    .bind(schema_id)
    .fetch_all(db)
    .await
}

pub async fn find_version(
    db: impl PgExecutor<'_>,
    schema_id: i64,
    version: i64,
) -> sqlx::Result<Option<Version>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {VERSION_COLS} FROM schema_versions \
         WHERE schema_id = $1 AND version = $2 AND deleted_at IS NULL"
    )))
    .bind(schema_id)
    .bind(version)
    .fetch_optional(db)
    .await
}

/// Live schemas only: a soft-deleted one still holds the unique name (insert then fails).
pub async fn name_taken(db: impl PgExecutor<'_>, name: &str) -> sqlx::Result<bool> {
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM item_type_schemas WHERE name = $1 AND deleted_at IS NULL)",
    )
    .bind(name)
    .fetch_one(db)
    .await
}

/// The new row's id and timestamps.
pub async fn insert_schema(
    conn: &mut PgConnection,
    s: &Schema,
) -> sqlx::Result<(i64, DateTime<Utc>, DateTime<Utc>)> {
    sqlx::query_as(
        "INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, \
         icon, color, is_active, unique_fields) \
         VALUES (now(), now(), $1, $2, $3, $4, $5, true, $6::jsonb) \
         RETURNING id, created_at, updated_at",
    )
    .bind(&s.name)
    .bind(&s.display_name)
    .bind(&s.plural_name)
    .bind(&s.icon)
    .bind(&s.color)
    .bind(&s.unique_fields)
    .fetch_one(conn)
    .await
}

/// Only the changed columns are written.
pub async fn update_metadata(conn: &mut PgConnection, id: i64, c: &Changes) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE item_type_schemas SET display_name = COALESCE($2, display_name), \
         plural_name = COALESCE($3, plural_name), icon = COALESCE($4, icon), \
         color = COALESCE($5, color), is_active = COALESCE($6, is_active), \
         unique_fields = COALESCE($7::jsonb, unique_fields), updated_at = now() WHERE id = $1",
    )
    .bind(id)
    .bind(&c.display_name)
    .bind(&c.plural_name)
    .bind(&c.icon)
    .bind(&c.color)
    .bind(c.is_active)
    .bind(&c.unique_fields)
    .execute(conn)
    .await?;
    Ok(())
}

pub async fn insert_field(
    conn: &mut PgConnection,
    schema_id: i64,
    f: &NewField,
) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO item_type_fields (created_at, updated_at, schema_id, key, label, field_type, \
         required, \"order\", \"group\", validation, display, options) \
         VALUES (now(), now(), $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb)",
    )
    .bind(schema_id)
    .bind(&f.key)
    .bind(&f.label)
    .bind(&f.field_type)
    .bind(f.required)
    .bind(f.order)
    .bind(&f.group)
    .bind(&f.validation)
    .bind(&f.display)
    .bind(&f.options)
    .execute(conn)
    .await?;
    Ok(())
}

/// Rewrites the live field with this key (every column, so omitted ones become NULL), or
/// inserts it.
pub async fn upsert_field(
    conn: &mut PgConnection,
    schema_id: i64,
    f: &NewField,
) -> sqlx::Result<()> {
    let updated = sqlx::query(
        "UPDATE item_type_fields SET label = $3, field_type = $4, required = $5, \"order\" = $6, \
         \"group\" = $7, validation = $8::jsonb, display = $9::jsonb, options = $10::jsonb, \
         updated_at = now() \
         WHERE id = (SELECT id FROM item_type_fields \
                     WHERE schema_id = $1 AND key = $2 AND deleted_at IS NULL ORDER BY id LIMIT 1)",
    )
    .bind(schema_id)
    .bind(&f.key)
    .bind(&f.label)
    .bind(&f.field_type)
    .bind(f.required)
    .bind(f.order)
    .bind(&f.group)
    .bind(&f.validation)
    .bind(&f.display)
    .bind(&f.options)
    .execute(&mut *conn)
    .await?;
    if updated.rows_affected() == 0 {
        insert_field(conn, schema_id, f).await?;
    }
    Ok(())
}

/// Soft-deletes the live fields whose key is not in `keep` (all of them for an empty list) and
/// strips their keys from every item of the schema, so a field added again starts empty.
pub async fn retire_fields_except(
    conn: &mut PgConnection,
    schema_id: i64,
    keep: &[String],
) -> sqlx::Result<()> {
    let retired: Vec<String> = sqlx::query_scalar(
        "UPDATE item_type_fields SET deleted_at = now() \
         WHERE schema_id = $1 AND deleted_at IS NULL AND NOT (key = ANY($2)) RETURNING key",
    )
    .bind(schema_id)
    .bind(keep)
    .fetch_all(&mut *conn)
    .await?;
    if retired.is_empty() {
        return Ok(());
    }
    sqlx::query("UPDATE items SET field_values = field_values - $2::text[] WHERE schema_id = $1")
        .bind(schema_id)
        .bind(retired)
        .execute(conn)
        .await?;
    Ok(())
}

/// Re-types the stored value of `key` on every item of the schema after its field type
/// changed. A value that does not convert stays a string.
pub async fn retype_values(
    conn: &mut PgConnection,
    schema_id: i64,
    key: &str,
    field_type: &str,
) -> sqlx::Result<()> {
    let rows: Vec<(i64, String)> = sqlx::query_as(
        "SELECT id, (field_values->$2)::text FROM items \
         WHERE schema_id = $1 AND field_values->$2 IS NOT NULL",
    )
    .bind(schema_id)
    .bind(key)
    .fetch_all(&mut *conn)
    .await?;
    for (id, json) in rows {
        // the same text as a value written through the API (`stored_text`), not Postgres' `->>`
        let Some(text) = serde_json::from_str(&json)
            .ok()
            .and_then(|v| stored_text(&v))
        else {
            continue;
        };
        sqlx::query(
            "UPDATE items SET field_values = jsonb_set(field_values, ARRAY[$2], $3::jsonb) \
             WHERE id = $1",
        )
        .bind(id)
        .bind(key)
        .bind(typed(field_type, &text).to_string())
        .execute(&mut *conn)
        .await?;
    }
    Ok(())
}

/// Number of the next version, and the active one becomes inactive.
pub async fn next_version(conn: &mut PgConnection, schema_id: i64) -> sqlx::Result<i64> {
    let current: i64 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(version), 0) FROM schema_versions \
         WHERE schema_id = $1 AND deleted_at IS NULL",
    )
    .bind(schema_id)
    .fetch_one(&mut *conn)
    .await?;
    sqlx::query(
        "UPDATE schema_versions SET is_active = false, updated_at = now() \
         WHERE schema_id = $1 AND deleted_at IS NULL",
    )
    .bind(schema_id)
    .execute(conn)
    .await?;
    Ok(current + 1)
}

pub async fn insert_version(
    conn: &mut PgConnection,
    schema_id: i64,
    version: i64,
    fields: &str,
) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO schema_versions (created_at, updated_at, schema_id, version, fields, is_active) \
         VALUES (now(), now(), $1, $2, $3::jsonb, true)",
    )
    .bind(schema_id)
    .bind(version)
    .bind(fields)
    .execute(conn)
    .await?;
    Ok(())
}

/// Soft-deletes the schema, its fields and its versions.
pub async fn soft_delete(conn: &mut PgConnection, id: i64) -> sqlx::Result<()> {
    for table in ["item_type_fields", "schema_versions"] {
        sqlx::query(AssertSqlSafe(format!(
            "UPDATE {table} SET deleted_at = now() WHERE schema_id = $1 AND deleted_at IS NULL"
        )))
        .bind(id)
        .execute(&mut *conn)
        .await?;
    }
    sqlx::query(
        "UPDATE item_type_schemas SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .execute(conn)
    .await?;
    Ok(())
}
