//! The app, an admin and a small schema for the HTTP tests that need a real Postgres.

use std::sync::Arc;

use api::{
    AppState,
    auth::{Auth, google::GoogleVerifier, jwt},
};
use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::Value;
use sqlx::PgPool;
use tokio::task::JoinHandle;
use tower::ServiceExt;

const SECRET: &str = "test-secret";

/// An admin, a schema `s` with the text fields `name` and `brand`, and the admin's token.
pub async fn seed(pool: &PgPool) -> (i64, i64, String) {
    let user: i64 = sqlx::query_scalar(
        "INSERT INTO users (created_at, updated_at, google_id, email, display_name, discoverable, \
         profile_completed, is_admin, last_login_at) \
         VALUES (now(), now(), 'u', 'u', 'u', true, true, true, now()) RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    let schema: i64 = sqlx::query_scalar(
        "INSERT INTO item_type_schemas (created_at, updated_at, name, display_name, plural_name, \
         icon, color, is_active) VALUES (now(), now(), 's', jsonb_build_object('fr', 'S', 'en', 'S'), jsonb_build_object('fr', 'Ss', 'en', 'Ss'), 'i', '#000000', true) \
         RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    for key in ["name", "brand"] {
        sqlx::query(
            "INSERT INTO item_type_fields (created_at, updated_at, schema_id, key, label, \
             field_type) VALUES (now(), now(), $1, $2, jsonb_build_object('fr', $2::text, 'en', $2::text), 'text')",
        )
        .bind(schema)
        .bind(key)
        .execute(pool)
        .await
        .unwrap();
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;
    (
        user,
        schema,
        jwt::issue(SECRET, user, "u", "u", now).unwrap(),
    )
}

pub fn send(
    pool: &PgPool,
    token: &str,
    method: &str,
    path: &str,
    body: Value,
) -> JoinHandle<(StatusCode, Value)> {
    let app = api::router(AppState {
        pool: pool.clone(),
        auth: Arc::new(Auth {
            jwt_secret: SECRET.into(),
            initial_admin_email: String::new(),
            google: GoogleVerifier::with_certs_url("client".into(), "http://127.0.0.1:1/".into()),
        }),
        images: api::images::Images::with_store(
            Arc::new(object_store::memory::InMemory::new()),
            "http://storage/bucket".into(),
        ),
    });
    let req = Request::builder()
        .method(method)
        .uri(path)
        .header("authorization", format!("Bearer {token}"))
        .body(Body::from(body.to_string()))
        .unwrap();
    tokio::spawn(async move {
        let res = app.oneshot(req).await.unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        (
            status,
            serde_json::from_slice(&bytes).unwrap_or(Value::Null),
        )
    })
}
