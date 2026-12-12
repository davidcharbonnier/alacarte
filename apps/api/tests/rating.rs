//! Rating create/delete against a real Postgres (`DATABASE_URL`; `#[sqlx::test]` gives each test
//! its own migrated database). Issue #179: a deleted rating must free its (user, item) slot.

use std::sync::Arc;

use api::{
    AppState,
    auth::{Auth, google::GoogleVerifier, jwt},
};
use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

const SECRET: &str = "test-secret";

async fn user(pool: &PgPool, n: i32) -> (i64, String) {
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (created_at, updated_at, google_id, email, display_name, discoverable, \
         profile_completed, is_admin, last_login_at) VALUES (now(), now(), $1, $1, $1, true, true, false, now()) RETURNING id",
    )
    .bind(format!("u{n}"))
    .fetch_one(pool)
    .await
    .unwrap();
    let token = jwt::issue(SECRET, id, &format!("u{n}"), &format!("u{n}"), now()).unwrap();
    (id, token)
}

fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64
}

async fn item(pool: &PgPool, owner: i64) -> i64 {
    let schema: i64 = sqlx::query_scalar(
        "INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, icon, color) \
         VALUES (now(), now(), 's', jsonb_build_object('fr', 'S', 'en', 'S'), jsonb_build_object('fr', 'Ss', 'en', 'Ss'), 'i', '#000000') RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    sqlx::query_scalar(
        "INSERT INTO items (created_at, updated_at, name, schema_id, user_id, field_values) \
         VALUES (now(), now(), 'item', $1, $2, '{}') RETURNING id",
    )
    .bind(schema)
    .bind(owner)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn send(
    pool: &PgPool,
    method: &str,
    path: &str,
    token: &str,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let auth = Auth {
        jwt_secret: SECRET.into(),
        initial_admin_email: String::new(),
        google: GoogleVerifier::with_certs_url("client".into(), "http://127.0.0.1:1/".into()),
    };
    let app = api::router(AppState {
        pool: pool.clone(),
        auth: Arc::new(auth),
        images: api::images::Images::with_store(
            Arc::new(object_store::memory::InMemory::new()),
            "http://storage/bucket".into(),
        ),
    });
    let req = Request::builder()
        .method(method)
        .uri(path)
        .header("authorization", format!("Bearer {token}"))
        .body(Body::from(body.map(|b| b.to_string()).unwrap_or_default()))
        .unwrap();
    let res = app.oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

async fn rate(pool: &PgPool, token: &str, item: i64) -> (StatusCode, Value) {
    let body = json!({ "grade": 4, "note": "n", "item_id": item });
    send(pool, "POST", "/api/rating/new", token, Some(body)).await
}

#[sqlx::test(migrations = "./migrations")]
async fn rating_an_item_again_after_deleting_the_rating_works(pool: PgPool) {
    let (me, token) = user(&pool, 1).await;
    let (other, other_token) = user(&pool, 2).await;
    let item = item(&pool, me).await;

    let (status, first) = rate(&pool, &token, item).await;
    assert_eq!(status, StatusCode::OK, "{first}");
    let first_id = first["ID"].as_i64().unwrap();
    let share = json!({ "user_ids": [other] });
    let path = format!("/api/rating/{first_id}/share");
    let (status, _) = send(&pool, "PUT", &path, &token, Some(share)).await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = send(
        &pool,
        "DELETE",
        &format!("/api/rating/{first_id}"),
        &token,
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, second) = rate(&pool, &token, item).await;
    assert_eq!(status, StatusCode::OK, "{second}");
    assert_ne!(second["ID"].as_i64().unwrap(), first_id);

    // the new rating is the only live one and nobody inherits the deleted one's shares
    let (_, mine) = send(
        &pool,
        "GET",
        &format!("/api/rating/author/{me}"),
        &token,
        None,
    )
    .await;
    assert_eq!(mine.as_array().unwrap().len(), 1);
    assert!(mine[0]["viewers"].as_array().is_none_or(|v| v.is_empty()));
    let (_, theirs) = send(
        &pool,
        "GET",
        &format!("/api/rating/viewer/{other}"),
        &other_token,
        None,
    )
    .await;
    assert!(theirs.as_array().unwrap().is_empty());

    // the new rating is a normal live rating: editable, deletable, and again re-ratable
    let id = second["ID"].as_i64().unwrap();
    let edit = json!({ "grade": 2, "note": "", "item_id": item });
    let (status, _) = send(
        &pool,
        "PUT",
        &format!("/api/rating/{id}"),
        &token,
        Some(edit),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    send(&pool, "DELETE", &format!("/api/rating/{id}"), &token, None).await;
    assert_eq!(rate(&pool, &token, item).await.0, StatusCode::OK);
}

#[sqlx::test(migrations = "./migrations")]
async fn a_second_live_rating_is_a_clean_400(pool: PgPool) {
    let (me, token) = user(&pool, 1).await;
    let item = item(&pool, me).await;
    assert_eq!(rate(&pool, &token, item).await.0, StatusCode::OK);

    let (status, body) = rate(&pool, &token, item).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let text = body["error"].as_str().unwrap();
    assert_eq!(text, "You have already rated this item");
    assert!(!text.contains("SQLSTATE") && !text.contains("idx_ratings_user_item"));
}
