//! All SQL of the item endpoints. The dynamic statements come from `query.rs` (constant text
//! plus `$n` placeholders, values bound here); the rest is static. An item is one `items` row,
//! its values are the JSON in `field_values`. Soft-deleted rows (`deleted_at`) are invisible,
//! like GORM.

use serde_json::{Map, Value};
use sqlx::{
    Arguments, AssertSqlSafe, FromRow, PgConnection, PgExecutor, PgPool, Postgres, Transaction,
    postgres::PgArguments,
};

use super::{
    query::{self, Bind, Built, ITEM_COLS},
    rules::{self, ItemRow},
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
            Bind::TextArray(t) => a.add(t.clone()),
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

/// A page of items, and how many items match in all.
pub async fn list(
    pool: &PgPool,
    schema_id: i64,
    p: &query::List,
) -> sqlx::Result<(Vec<ItemRow>, i64)> {
    let (page, count) = query::list(schema_id, p);
    let total = scalar(pool, &count).await?;
    let items = rows(pool, &page).await?;
    Ok((items, total))
}

pub async fn get(db: &PgPool, schema_id: i64, id: i64) -> sqlx::Result<Option<ItemRow>> {
    sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {ITEM_COLS} FROM items i \
         WHERE i.id = $1 AND i.schema_id = $2 AND i.deleted_at IS NULL"
    )))
    .bind(id)
    .bind(schema_id)
    .fetch_optional(db)
    .await
}

/// How many items match every condition (the duplicate check of a seed).
pub async fn count_matching(
    db: impl PgExecutor<'_>,
    schema_id: i64,
    conds: &[query::Cond],
) -> sqlx::Result<i64> {
    scalar(db, &query::count_matching(schema_id, None, conds)).await
}

/// Whether another item matches all of `conds` (none: nothing to check).
async fn is_duplicate(
    conn: &mut PgConnection,
    schema: &Schema,
    exclude: Option<i64>,
    conds: &[query::Cond],
) -> sqlx::Result<bool> {
    if conds.is_empty() {
        return Ok(false);
    }
    let check = query::count_matching(schema.id, exclude, conds);
    Ok(scalar(conn, &check).await? > 0)
}

/// Inserts the item (values typed by their field, `null`s dropped, like an update); returns its
/// id. `image_url` is never written here: it is set by the image endpoints only. The caller's
/// transaction holds the schema lock (`schemas::db::lock`) and `schema` was read under it.
pub async fn create(
    mut tx: Transaction<'_, Postgres>,
    schema: &Schema,
    version_id: Option<i64>,
    user_id: i64,
    fields: &Map<String, Value>,
) -> Result<i64, Error> {
    if is_duplicate(&mut tx, schema, None, &rules::unique_conds(schema, fields)).await? {
        return Err(Error::Duplicate);
    }
    let (values, _) = rules::split_update(schema, fields);
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO items (created_at, updated_at, name, schema_id, field_values, user_id, \
         schema_version_id) VALUES (now(), now(), $1, $2, $3::jsonb, $4, $5) RETURNING id",
    )
    .bind(
        values
            .as_object()
            .and_then(rules::name_of)
            .unwrap_or_default(),
    )
    .bind(schema.id)
    .bind(values.to_string())
    .bind(user_id)
    .bind(version_id)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(id)
}

/// Merges the provided fields into `field_values` (`null` clears one). Only the owner may
/// update. The caller's transaction holds the schema lock, like `create`.
pub async fn update(
    mut tx: Transaction<'_, Postgres>,
    schema: &Schema,
    id: i64,
    user_id: i64,
    fields: &Map<String, Value>,
) -> Result<(), Error> {
    let item: Option<(i64, String, String)> = sqlx::query_as(
        "SELECT user_id, COALESCE(name, ''), field_values::text FROM items \
         WHERE id = $1 AND schema_id = $2 AND deleted_at IS NULL",
    )
    .bind(id)
    .bind(schema.id)
    .fetch_optional(&mut *tx)
    .await?;
    let Some((owner, name, stored)) = item else {
        return Err(Error::NotFound);
    };
    if owner != user_id {
        return Err(Error::Forbidden);
    }
    let stored = serde_json::from_str(&stored).unwrap_or_default();
    let conds = rules::update_conds(schema, &name, stored, fields);
    if is_duplicate(&mut tx, schema, Some(id), &conds).await? {
        return Err(Error::Duplicate);
    }
    let (set, clear) = rules::split_update(schema, fields);
    sqlx::query(
        "UPDATE items SET name = COALESCE($2, name), \
         field_values = (field_values || $3::jsonb) - $4::text[], updated_at = now() \
         WHERE id = $1",
    )
    .bind(id)
    .bind(set.as_object().and_then(rules::name_of))
    .bind(set.to_string())
    .bind(clear)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(())
}

/// Soft-deletes the item (ratings stay, like Go). Owner or admin.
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
