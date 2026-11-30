//! All SQL of the item endpoints. The dynamic statements come from `query.rs` (constant text
//! plus `$n` placeholders, values bound here); the rest is static. An item is its `items` row
//! (with the values as JSON in `field_values`) plus one `item_field_values` row per field
//! with a value, written in the same transaction: Go filters and sorts on those rows, and a
//! rollback to the Go API must keep finding them. Soft-deleted rows (`deleted_at`) are
//! invisible, like GORM.

use serde_json::{Map, Value};
use sqlx::{
    Arguments, AssertSqlSafe, FromRow, PgConnection, PgExecutor, PgPool, postgres::PgArguments,
};

use super::{
    query::{self, Bind, Built, ITEM_COLS},
    rules::{self, ItemRow, ValueRow},
};
use crate::schemas::registry::Schema;

/// Why a write did not happen.
pub enum Error {
    NotFound,
    /// The item belongs to someone else.
    Forbidden,
    /// Another item has the same unique fields.
    Duplicate,
    Db(sqlx::Error),
}

impl From<sqlx::Error> for Error {
    fn from(e: sqlx::Error) -> Self {
        Self::Db(e)
    }
}

// The statements below were built by `query.rs` from constants and `$n` placeholders only.
fn args(b: &Built) -> PgArguments {
    let mut a = PgArguments::default();
    for bind in &b.binds {
        match bind {
            Bind::Int(i) => a.add(*i),
            Bind::Text(t) => a.add(t.clone()),
        }
        .expect("bind a value");
    }
    a
}

async fn scalar(db: impl PgExecutor<'_>, b: &Built) -> sqlx::Result<i64> {
    sqlx::query_scalar_with(AssertSqlSafe(b.sql.clone()), args(b))
        .fetch_one(db)
        .await
}

async fn rows<O>(db: impl PgExecutor<'_>, b: &Built) -> sqlx::Result<Vec<O>>
where
    O: for<'r> FromRow<'r, sqlx::postgres::PgRow> + Send + Unpin,
{
    sqlx::query_as_with(AssertSqlSafe(b.sql.clone()), args(b))
        .fetch_all(db)
        .await
}

/// The value rows of these items, in id order.
pub async fn values_of(db: impl PgExecutor<'_>, ids: &[i64]) -> sqlx::Result<Vec<ValueRow>> {
    sqlx::query_as(
        "SELECT item_id, field_id, value FROM item_field_values \
         WHERE item_id = ANY($1) AND deleted_at IS NULL ORDER BY id",
    )
    .bind(ids)
    .fetch_all(db)
    .await
}

/// A page of items with their value rows, and how many items match in all.
pub async fn list(
    pool: &PgPool,
    schema_id: i64,
    p: &query::List,
) -> sqlx::Result<(Vec<ItemRow>, Vec<ValueRow>, i64)> {
    let (page, count) = query::list(schema_id, p);
    let total = scalar(pool, &count).await?;
    let items: Vec<ItemRow> = rows(pool, &page).await?;
    let ids: Vec<i64> = items.iter().map(|i| i.id).collect();
    let values = values_of(pool, &ids).await?;
    Ok((items, values, total))
}

pub async fn get(
    db: &PgPool,
    schema_id: i64,
    id: i64,
) -> sqlx::Result<Option<(ItemRow, Vec<ValueRow>)>> {
    let item: Option<ItemRow> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {ITEM_COLS} FROM items i \
         WHERE i.id = $1 AND i.schema_id = $2 AND i.deleted_at IS NULL"
    )))
    .bind(id)
    .bind(schema_id)
    .fetch_optional(db)
    .await?;
    let Some(item) = item else { return Ok(None) };
    let values = values_of(db, &[item.id]).await?;
    Ok(Some((item, values)))
}

/// How many items match every condition (the duplicate check of a seed).
pub async fn count_matching(
    db: &PgPool,
    schema_id: i64,
    conds: &[query::Cond],
) -> sqlx::Result<i64> {
    scalar(db, &query::count_matching(schema_id, None, conds)).await
}

/// Writes of one schema run one at a time, so two requests cannot both pass the duplicate
/// check (the baseline has no unique index for it). Released with the transaction.
async fn lock(conn: &mut PgConnection, schema_id: i64) -> sqlx::Result<()> {
    sqlx::query("SELECT pg_advisory_xact_lock($1)")
        .bind(schema_id)
        .execute(conn)
        .await?;
    Ok(())
}

async fn is_duplicate(
    conn: &mut PgConnection,
    schema: &Schema,
    exclude: Option<i64>,
    fields: &Map<String, Value>,
) -> sqlx::Result<bool> {
    let conds = rules::unique_conds(schema, fields);
    if conds.is_empty() {
        return Ok(false);
    }
    let check = query::count_matching(schema.id, exclude, &conds);
    Ok(scalar(conn, &check).await? > 0)
}

async fn put_value(
    conn: &mut PgConnection,
    item_id: i64,
    field_id: i64,
    text: &str,
) -> sqlx::Result<()> {
    // A soft-deleted row (Go clears a value that way) keeps the unique index: revive it.
    sqlx::query(
        "INSERT INTO item_field_values (created_at, updated_at, item_id, field_id, value) \
         VALUES (now(), now(), $1, $2, $3) \
         ON CONFLICT (item_id, field_id) DO UPDATE \
         SET value = EXCLUDED.value, updated_at = now(), deleted_at = NULL",
    )
    .bind(item_id)
    .bind(field_id)
    .bind(text)
    .execute(conn)
    .await?;
    Ok(())
}

/// Inserts the item and its value rows; returns its id. `image_url` is never written here:
/// it is set by the image endpoints only.
pub async fn create(
    pool: &PgPool,
    schema: &Schema,
    version_id: Option<i64>,
    user_id: i64,
    fields: &Map<String, Value>,
) -> Result<i64, Error> {
    let mut tx = pool.begin().await?;
    lock(&mut tx, schema.id).await?;
    if is_duplicate(&mut tx, schema, None, fields).await? {
        return Err(Error::Duplicate);
    }
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO items (created_at, updated_at, name, schema_id, field_values, user_id, \
         schema_version_id) VALUES (now(), now(), $1, $2, $3::jsonb, $4, $5) RETURNING id",
    )
    .bind(rules::name_of(fields).unwrap_or_default())
    .bind(schema.id)
    .bind(Value::Object(fields.clone()).to_string())
    .bind(user_id)
    .bind(version_id)
    .fetch_one(&mut *tx)
    .await?;
    for f in &schema.fields {
        if let Some(text) = fields.get(&f.key).and_then(rules::stored_text) {
            put_value(&mut tx, id, f.id, &text).await?;
        }
    }
    tx.commit().await?;
    Ok(id)
}

/// Applies the provided fields (`null` clears one), then rebuilds `field_values` from the
/// value rows like Go does. Only the owner may update.
pub async fn update(
    pool: &PgPool,
    schema: &Schema,
    id: i64,
    user_id: i64,
    fields: &Map<String, Value>,
) -> Result<(), Error> {
    let mut tx = pool.begin().await?;
    lock(&mut tx, schema.id).await?;
    let owner: Option<i64> = sqlx::query_scalar(
        "SELECT user_id FROM items WHERE id = $1 AND schema_id = $2 AND deleted_at IS NULL",
    )
    .bind(id)
    .bind(schema.id)
    .fetch_optional(&mut *tx)
    .await?;
    match owner {
        None => return Err(Error::NotFound),
        Some(owner) if owner != user_id => return Err(Error::Forbidden),
        Some(_) => {}
    }
    if is_duplicate(&mut tx, schema, Some(id), fields).await? {
        return Err(Error::Duplicate);
    }
    for f in &schema.fields {
        let Some(value) = fields.get(&f.key) else {
            continue;
        };
        match rules::stored_text(value) {
            Some(text) => put_value(&mut tx, id, f.id, &text).await?,
            None => {
                sqlx::query("DELETE FROM item_field_values WHERE item_id = $1 AND field_id = $2")
                    .bind(id)
                    .bind(f.id)
                    .execute(&mut *tx)
                    .await?;
            }
        }
    }
    let values = values_of(&mut *tx, &[id]).await?;
    sqlx::query(
        "UPDATE items SET name = COALESCE($2, name), field_values = $3::jsonb, updated_at = now() \
         WHERE id = $1",
    )
    .bind(id)
    .bind(rules::name_of(fields))
    .bind(rules::rebuild_field_values(&values, schema))
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Soft-deletes the item and its value rows (ratings stay, like Go). Owner or admin.
pub async fn delete(
    pool: &PgPool,
    schema_id: i64,
    id: i64,
    user_id: i64,
    is_admin: bool,
) -> Result<(), Error> {
    let mut tx = pool.begin().await?;
    let owner: Option<i64> = sqlx::query_scalar(
        "SELECT user_id FROM items WHERE id = $1 AND schema_id = $2 AND deleted_at IS NULL \
         FOR UPDATE",
    )
    .bind(id)
    .bind(schema_id)
    .fetch_optional(&mut *tx)
    .await?;
    match owner {
        None => return Err(Error::NotFound),
        Some(owner) if !is_admin && owner != user_id => return Err(Error::Forbidden),
        Some(_) => {}
    }
    sqlx::query(
        "UPDATE item_field_values SET deleted_at = now() WHERE item_id = $1 AND deleted_at IS NULL",
    )
    .bind(id)
    .execute(&mut *tx)
    .await?;
    sqlx::query("UPDATE items SET deleted_at = now() WHERE id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

pub async fn exists(db: &PgPool, schema_id: i64, id: i64) -> sqlx::Result<bool> {
    sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM items WHERE id = $1 AND schema_id = $2 AND deleted_at IS NULL)",
    )
    .bind(id)
    .bind(schema_id)
    .fetch_one(db)
    .await
}

/// One user's live ratings of an item.
#[derive(FromRow)]
pub struct Rater {
    pub user_id: Option<i64>,
    pub display_name: String,
    pub ratings: i64,
}

/// The raters of an item, by user id, and how many sharings its live ratings have.
pub async fn impact(db: &PgPool, id: i64) -> sqlx::Result<(Vec<Rater>, i64)> {
    // The user is joined whether or not it is deleted: its ratings still count.
    let raters = sqlx::query_as(
        "SELECT r.user_id, COALESCE(u.display_name, '') AS display_name, count(*) AS ratings \
         FROM ratings r LEFT JOIN users u ON u.id = r.user_id \
         WHERE r.item_id = $1 AND r.deleted_at IS NULL \
         GROUP BY r.user_id, u.display_name ORDER BY r.user_id",
    )
    .bind(id)
    .fetch_all(db)
    .await?;
    let sharings = sqlx::query_scalar(
        "SELECT count(*) FROM rating_viewers v JOIN ratings r ON r.id = v.rating_id \
         WHERE r.item_id = $1 AND r.deleted_at IS NULL",
    )
    .bind(id)
    .fetch_one(db)
    .await?;
    Ok((raters, sharings))
}

/// Items of a schema, and how many of them the user rated.
pub async fn stats(db: &PgPool, schema_id: i64, user_id: i64) -> sqlx::Result<(i64, i64)> {
    let total = sqlx::query_scalar(
        "SELECT count(*) FROM items WHERE schema_id = $1 AND deleted_at IS NULL",
    )
    .bind(schema_id)
    .fetch_one(db)
    .await?;
    let rated = sqlx::query_scalar(
        "SELECT count(DISTINCT r.item_id) FROM ratings r JOIN items i ON i.id = r.item_id \
         WHERE i.schema_id = $1 AND i.deleted_at IS NULL AND r.user_id = $2 \
         AND r.deleted_at IS NULL",
    )
    .bind(schema_id)
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok((total, rated))
}
