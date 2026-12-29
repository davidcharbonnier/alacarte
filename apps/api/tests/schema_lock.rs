//! Item writes, schema updates, schema deletes and seeds take the same per-schema advisory lock
//! (issues #237, #246), against a real Postgres (`DATABASE_URL`; `#[sqlx::test]` gives each test
//! its own migrated database). The test holds the lock in a transaction, as a running write
//! would, starts a request and checks it waits for the lock and then works on what the write
//! committed.

use std::time::Duration;

use axum::http::StatusCode;
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::{task::JoinHandle, time::timeout};

mod common;
use common::{seed, send};

/// A schema update in flight: holds the lock and retires `brand`, uncommitted.
async fn running_update(pool: &PgPool, schema: i64) -> sqlx::Transaction<'static, sqlx::Postgres> {
    let mut tx = pool.begin().await.unwrap();
    api::schemas::db::lock(&mut tx, schema).await.unwrap();
    sqlx::query(
        "UPDATE item_type_fields SET deleted_at = now() WHERE schema_id = $1 AND key = 'brand'",
    )
    .bind(schema)
    .execute(&mut *tx)
    .await
    .unwrap();
    tx
}

/// The request has not answered while the lock is held.
async fn waits(request: &mut JoinHandle<(StatusCode, Value)>) {
    assert!(
        timeout(Duration::from_millis(300), request).await.is_err(),
        "the request must wait for the schema lock"
    );
}

#[sqlx::test(migrations = "./migrations")]
async fn create_waits_and_is_checked_against_the_updated_schema(pool: PgPool) {
    let (_, schema, token) = seed(&pool).await;
    let tx = running_update(&pool, schema).await;

    let body = json!({"name": "Brie", "brand": "Bel"});
    let mut create = send(&pool, &token, "POST", "/api/items/s", body);
    waits(&mut create).await;
    tx.commit().await.unwrap();

    let (status, out) = create.await.unwrap();
    assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
    assert_eq!(out["errors"][0]["code"], "unknown_field");
    let items: i64 = sqlx::query_scalar("SELECT count(*) FROM items")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(items, 0, "the retired key must not be written back");
}

#[sqlx::test(migrations = "./migrations")]
async fn update_waits_and_is_checked_against_the_updated_schema(pool: PgPool) {
    let (user, schema, token) = seed(&pool).await;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values) \
         VALUES (now(), now(), 'Brie', $1, $2, '{\"name\": \"Brie\"}') RETURNING id",
    )
    .bind(schema)
    .bind(user)
    .fetch_one(&pool)
    .await
    .unwrap();
    let tx = running_update(&pool, schema).await;

    let mut update = send(
        &pool,
        &token,
        "PUT",
        &format!("/api/items/s/{id}"),
        json!({"brand": "Bel"}),
    );
    waits(&mut update).await;
    tx.commit().await.unwrap();

    let (status, out) = update.await.unwrap();
    assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
    assert_eq!(out["errors"][0]["code"], "unknown_field");
    let stored: Value = sqlx::query_scalar("SELECT field_values FROM items WHERE id = $1")
        .bind(id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stored, json!({"name": "Brie"}));
}

#[sqlx::test(migrations = "./migrations")]
async fn schema_update_waits_for_a_running_item_write(pool: PgPool) {
    let (_, schema, token) = seed(&pool).await;
    // An item write in flight holds the lock.
    let mut tx = pool.begin().await.unwrap();
    api::schemas::db::lock(&mut tx, schema).await.unwrap();

    let mut update = send(
        &pool,
        &token,
        "PUT",
        "/admin/schemas/s",
        json!({"display_name": {"fr": "Nouveau", "en": "New"}}),
    );
    waits(&mut update).await;
    tx.commit().await.unwrap();

    let (status, out) = update.await.unwrap();
    assert_eq!(status, StatusCode::OK, "{out}");
}

/// An item write in flight: holds the lock and has inserted `Brie`, uncommitted.
async fn running_item_write(
    pool: &PgPool,
    user: i64,
    schema: i64,
) -> sqlx::Transaction<'static, sqlx::Postgres> {
    let mut tx = pool.begin().await.unwrap();
    api::schemas::db::lock(&mut tx, schema).await.unwrap();
    sqlx::query(
        "INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values) \
         VALUES (now(), now(), 'Brie', $1, $2, '{\"name\": \"Brie\"}')",
    )
    .bind(schema)
    .bind(user)
    .execute(&mut *tx)
    .await
    .unwrap();
    tx
}

#[sqlx::test(migrations = "./migrations")]
async fn schema_delete_waits_and_counts_the_committed_item(pool: PgPool) {
    let (user, schema, token) = seed(&pool).await;
    let tx = running_item_write(&pool, user, schema).await;

    let mut delete = send(&pool, &token, "DELETE", "/admin/schemas/s", json!({}));
    waits(&mut delete).await;
    tx.commit().await.unwrap();

    let (status, out) = delete.await.unwrap();
    assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
    let deleted: Option<chrono::DateTime<chrono::Utc>> =
        sqlx::query_scalar("SELECT deleted_at FROM item_type_schemas WHERE id = $1")
            .bind(schema)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert!(deleted.is_none(), "a schema with an item must stay");
}

#[sqlx::test(migrations = "./migrations")]
async fn seed_checks_duplicates_under_the_lock(pool: PgPool) {
    let (user, schema, token) = seed(&pool).await;
    sqlx::query("UPDATE item_type_schemas SET unique_fields = '[\"name\"]' WHERE id = $1")
        .bind(schema)
        .execute(&pool)
        .await
        .unwrap();
    let tx = running_item_write(&pool, user, schema).await;

    let mut seeding = send(
        &pool,
        &token,
        "POST",
        "/admin/items/s/seed",
        json!({"data": {"items": [{"name": "Brie"}]}}),
    );
    waits(&mut seeding).await;
    tx.commit().await.unwrap();

    let (status, out) = seeding.await.unwrap();
    assert_eq!(status, StatusCode::OK, "{out}");
    assert_eq!(out["skipped"], 1, "{out}");
    assert_eq!(out["added"], 0, "{out}");
    assert_eq!(out["errors"], json!([]), "{out}");
}
