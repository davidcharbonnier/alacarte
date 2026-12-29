//! What a write leaves in the database (issue #338), against a real Postgres (`DATABASE_URL`;
//! `#[sqlx::test]` gives each test its own migrated database).

mod common;

use common::{seed, send};
use serde_json::json;
use sqlx::PgPool;

/// The `name` column and the `name` of `field_values`.
async fn names(pool: &PgPool) -> (String, String) {
    sqlx::query_as("SELECT name, field_values->>'name' FROM items")
        .fetch_one(pool)
        .await
        .unwrap()
}

#[sqlx::test(migrations = "./migrations")]
async fn a_numeric_name_is_written_to_the_column(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;

    let body = json!({"name": 12345});
    let (status, out) = send(&pool, &token, "POST", "/api/items/s", body)
        .await
        .unwrap();
    assert!(status.is_success(), "{out}");
    assert_eq!(names(&pool).await, ("12345".into(), "12345".into()));

    let id: i64 = sqlx::query_scalar("SELECT id FROM items")
        .fetch_one(&pool)
        .await
        .unwrap();
    let path = format!("/api/items/s/{id}");
    let (status, out) = send(&pool, &token, "PUT", &path, json!({"name": 1234567}))
        .await
        .unwrap();
    assert!(status.is_success(), "{out}");
    assert_eq!(names(&pool).await, ("1234567".into(), "1234567".into()));
}
