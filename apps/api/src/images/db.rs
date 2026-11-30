//! All SQL of the image endpoints.

use sqlx::{FromRow, PgPool};

#[derive(FromRow)]
pub struct ItemRef {
    pub user_id: i64,
    pub image_url: Option<String>,
}

/// The live item `id` of schema `schema_type` (Go: `GetDynamicItem`; a deleted schema row
/// still matches there too).
pub async fn find_item(
    pool: &PgPool,
    schema_type: &str,
    id: i64,
) -> Result<Option<ItemRef>, sqlx::Error> {
    sqlx::query_as(
        "SELECT i.user_id, i.image_url FROM items i
         JOIN item_type_schemas s ON s.id = i.schema_id
         WHERE i.id = $1 AND s.name = $2 AND i.deleted_at IS NULL",
    )
    .bind(id)
    .bind(schema_type)
    .fetch_optional(pool)
    .await
}

pub async fn set_image_url(pool: &PgPool, id: i64, url: Option<&str>) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE items SET image_url = $2, updated_at = now() WHERE id = $1")
        .bind(id)
        .bind(url)
        .execute(pool)
        .await?;
    Ok(())
}
