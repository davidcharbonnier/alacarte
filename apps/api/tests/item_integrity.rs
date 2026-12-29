//! What a write leaves in the database (issues #338, #339), against a real Postgres (`DATABASE_URL`;
//! `#[sqlx::test]` gives each test its own migrated database).

mod common;

use axum::http::StatusCode;
use common::{seed, send};
use serde_json::{Value, json};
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

/// Makes `name` + `brand` unique and saves two items of the same name.
async fn two_items(pool: &PgPool, token: &str, brands: [Option<&str>; 2]) {
    sqlx::query("UPDATE item_type_schemas SET unique_fields = '[\"name\", \"brand\"]'")
        .execute(pool)
        .await
        .unwrap();
    for brand in brands {
        let mut body = json!({"name": "X"});
        if let Some(brand) = brand {
            body["brand"] = brand.into();
        }
        let (status, out) = send(pool, token, "POST", "/api/items/s", body)
            .await
            .unwrap();
        assert!(status.is_success(), "{out}");
    }
}

/// The `fields` of a schema update: `name` and `brand`.
fn fields(brand_type: &str, brand_required: bool) -> Value {
    let label = |key: &str| json!({"fr": key, "en": key});
    json!([
        {"key": "name", "label": label("name"), "field_type": "text"},
        {"key": "brand", "label": label("brand"), "field_type": brand_type,
         "required": brand_required},
    ])
}

/// Everything a schema update writes.
async fn snapshot(pool: &PgPool) -> String {
    sqlx::query_scalar(
        "SELECT concat_ws('|', \
         (SELECT string_agg(concat_ws(',', name, field_values::text, updated_at::text), ';' ORDER BY id) FROM items), \
         (SELECT string_agg(concat_ws(',', key, field_type, required::text, updated_at::text), ';' ORDER BY id) FROM item_type_fields WHERE deleted_at IS NULL), \
         (SELECT unique_fields::text FROM item_type_schemas), \
         (SELECT count(*)::text FROM schema_versions))",
    )
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn assert_refused(pool: &PgPool, token: &str, body: Value) {
    let before = snapshot(pool).await;
    let (status, out) = send(pool, token, "PUT", "/admin/schemas/s", body)
        .await
        .unwrap();
    assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
    let error = out["error"].as_str().unwrap();
    assert!(error.contains("duplicate"), "{error}");
    assert_eq!(error.matches("\"X\"").count(), 2, "{error}");
    assert_eq!(snapshot(pool).await, before);
}

#[sqlx::test(migrations = "./migrations")]
async fn a_default_that_makes_items_equal_is_refused(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    two_items(&pool, &token, [None, None]).await;

    let body = json!({"fields": fields("text", true), "defaults": {"brand": "b"}});
    assert_refused(&pool, &token, body).await;
}

#[sqlx::test(migrations = "./migrations")]
async fn a_type_change_that_makes_values_equal_is_refused(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    two_items(&pool, &token, [Some("4"), Some("4.0")]).await;

    assert_refused(&pool, &token, json!({"fields": fields("number", false)})).await;
}

#[sqlx::test(migrations = "./migrations")]
async fn a_narrower_unique_fields_list_is_refused(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    two_items(&pool, &token, [Some("a"), Some("b")]).await;

    assert_refused(&pool, &token, json!({"unique_fields": ["name"]})).await;
}

#[sqlx::test(migrations = "./migrations")]
async fn an_option_replacement_that_makes_items_equal_is_refused(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    sqlx::query(
        "UPDATE item_type_fields SET field_type = 'select', options = \
         '[{\"value\": \"red\", \"label\": {\"fr\": \"red\", \"en\": \"red\"}}, \
           {\"value\": \"rose\", \"label\": {\"fr\": \"rose\", \"en\": \"rose\"}}]' \
         WHERE key = 'brand'",
    )
    .execute(&pool)
    .await
    .unwrap();
    two_items(&pool, &token, [Some("red"), Some("rose")]).await;

    let mut fields = fields("select", false);
    fields[1]["options"] = json!([{"value": "red", "label": {"fr": "red", "en": "red"}}]);
    let body = json!({"fields": fields, "replacements": {"brand": {"rose": "red"}}});
    assert_refused(&pool, &token, body).await;
}

#[sqlx::test(migrations = "./migrations")]
async fn existing_duplicates_do_not_block_an_unrelated_change(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    two_items(&pool, &token, [Some("a"), Some("b")]).await;
    sqlx::query("UPDATE items SET field_values = field_values || '{\"brand\": \"a\"}'")
        .execute(&pool)
        .await
        .unwrap();

    let mut fields = fields("text", false);
    fields[1]["label"]["en"] = "Maker".into();
    let (status, out) = send(
        &pool,
        &token,
        "PUT",
        "/admin/schemas/s",
        json!({"fields": fields}),
    )
    .await
    .unwrap();
    assert!(status.is_success(), "{out}");
}

#[sqlx::test(migrations = "./migrations")]
async fn a_default_for_the_name_fills_the_column(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    let (status, out) = send(&pool, &token, "POST", "/api/items/s", json!({"brand": "b"}))
        .await
        .unwrap();
    assert!(status.is_success(), "{out}");

    let mut fields = fields("text", false);
    fields[0]["required"] = true.into();
    let body = json!({"fields": fields, "defaults": {"name": "Y"}});
    let (status, out) = send(&pool, &token, "PUT", "/admin/schemas/s", body)
        .await
        .unwrap();
    assert!(status.is_success(), "{out}");
    assert_eq!(names(&pool).await, ("Y".into(), "Y".into()));
}

#[sqlx::test(migrations = "./migrations")]
async fn a_name_field_added_back_keeps_the_names(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    two_items(&pool, &token, [Some("a"), Some("b")]).await;
    let mut without_name = fields("text", false);
    without_name.as_array_mut().unwrap().remove(0);
    let mut with_name = fields("text", false);
    with_name[0]["required"] = true.into();

    for body in [
        json!({"fields": without_name}),
        json!({"fields": with_name, "defaults": {"name": "Unknown"}}),
    ] {
        let (status, out) = send(&pool, &token, "PUT", "/admin/schemas/s", body)
            .await
            .unwrap();
        assert!(status.is_success(), "{out}");
    }
    let names: Vec<(String, String)> =
        sqlx::query_as("SELECT name, field_values->>'name' FROM items")
            .fetch_all(&pool)
            .await
            .unwrap();
    assert_eq!(names, vec![("X".to_string(), "X".to_string()); 2]);
}

#[sqlx::test(migrations = "./migrations")]
async fn a_name_default_too_long_for_the_column_is_refused(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    let (status, out) = send(&pool, &token, "POST", "/api/items/s", json!({"brand": "b"}))
        .await
        .unwrap();
    assert!(status.is_success(), "{out}");

    let mut fields = fields("text", false);
    fields[0]["required"] = true.into();
    let body = json!({"fields": fields, "defaults": {"name": "y".repeat(256)}});
    let before = snapshot(&pool).await;
    let (status, out) = send(&pool, &token, "PUT", "/admin/schemas/s", body)
        .await
        .unwrap();
    assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
    assert_eq!(snapshot(&pool).await, before);
}

/// The `name` column is written before the check: a refusal must undo it.
#[sqlx::test(migrations = "./migrations")]
async fn a_refused_name_default_leaves_the_column(pool: PgPool) {
    let (_, _, token) = seed(&pool).await;
    sqlx::query("UPDATE item_type_schemas SET unique_fields = '[\"name\"]'")
        .execute(&pool)
        .await
        .unwrap();
    for brand in ["a", "b"] {
        let (status, out) = send(
            &pool,
            &token,
            "POST",
            "/api/items/s",
            json!({"brand": brand}),
        )
        .await
        .unwrap();
        assert!(status.is_success(), "{out}");
    }

    let mut fields = fields("text", false);
    fields[0]["required"] = true.into();
    let body = json!({"fields": fields, "defaults": {"name": "X"}});
    assert_refused(&pool, &token, body).await;
}
