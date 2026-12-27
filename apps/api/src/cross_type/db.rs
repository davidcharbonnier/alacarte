//! SQL of the cross-type lists. `schema_ids` are the visible types (`visible_types`); every value
//! is bound.

use chrono::{DateTime, Utc};
use sqlx::{AssertSqlSafe, FromRow, PgPool};

use crate::items::{query::ITEM_COLS, rules::ItemRow};

#[derive(FromRow)]
pub struct RatedRow {
    #[sqlx(flatten)]
    pub item: ItemRow,
    pub schema_id: i64,
    pub rating_id: i64,
    pub grade: f32,
    pub note: String,
    pub rated_at: DateTime<Utc>,
    pub rating_updated_at: DateTime<Utc>,
}

/// The live items with a live rating by `user`.
const RATED: &str = "FROM ratings r JOIN items i ON i.id = r.item_id \
    WHERE r.user_id = $1 AND r.deleted_at IS NULL \
    AND i.schema_id = ANY($2) AND i.deleted_at IS NULL";

/// A page of the items `user` rated, latest rating change first, and how many there are.
pub async fn rated(
    pool: &PgPool,
    user: i64,
    schema_ids: &[i64],
    page: i64,
    per_page: i64,
) -> sqlx::Result<(Vec<RatedRow>, i64)> {
    let total = sqlx::query_scalar(AssertSqlSafe(format!("SELECT count(*) {RATED}")))
        .bind(user)
        .bind(schema_ids)
        .fetch_one(pool)
        .await?;
    let rows = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {ITEM_COLS}, i.schema_id, r.id AS rating_id, \
         COALESCE(r.grade, 0)::float4 AS grade, COALESCE(r.note, '') AS note, \
         COALESCE(r.created_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS rated_at, \
         COALESCE(r.updated_at, TIMESTAMPTZ '0001-01-01 00:00:00+00') AS rating_updated_at \
         {RATED} ORDER BY r.updated_at DESC NULLS LAST, r.id DESC LIMIT $3 OFFSET $4"
    )))
    .bind(user)
    .bind(schema_ids)
    .bind(per_page)
    .bind((page - 1).saturating_mul(per_page))
    .fetch_all(pool)
    .await?;
    Ok((rows, total))
}
