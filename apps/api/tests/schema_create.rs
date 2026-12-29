//! What `POST /admin/schemas` refuses before it reaches the database (issue #354). The handler is
//! called directly, past the admin guard, on a pool that cannot connect: a body that is not
//! refused fails on its first query with a 500.

use std::{sync::Arc, time::Duration};

use api::{
    AppState,
    auth::{Auth, google::GoogleVerifier},
    schemas,
};
use axum::{body::Bytes, extract::State, http::StatusCode, response::IntoResponse};
use serde_json::{Value, json};

async fn create(unique_fields: Value, fields: Value) -> (StatusCode, Value) {
    let state = AppState {
        pool: sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(100))
            .connect_lazy("postgres://127.0.0.1:1/none")
            .unwrap(),
        auth: Arc::new(Auth {
            jwt_secret: "s".into(),
            initial_admin_email: String::new(),
            google: GoogleVerifier::with_certs_url("client".into(), "http://127.0.0.1:1/".into()),
        }),
        images: api::images::Images::with_store(
            Arc::new(object_store::memory::InMemory::new()),
            "http://storage/bucket".into(),
        ),
    };
    let text = json!({"fr": "S", "en": "S"});
    let mut body = json!({"name": "s", "display_name": text, "plural_name": text,
        "icon": "wine", "color": "slate", "unique_fields": unique_fields});
    if !fields.is_null() {
        body["fields"] = fields;
    }
    let res = schemas::create(State(state), Bytes::from(body.to_string()))
        .await
        .into_response();
    let status = res.status();
    let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
        .await
        .unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

fn name_field() -> Value {
    json!([{"key": "name", "label": {"fr": "Nom", "en": "Name"}, "field_type": "text"}])
}

#[tokio::test]
async fn an_unknown_unique_field_is_refused() {
    for (unique, unknown) in [
        (json!(["nmae"]), "nmae"),
        (json!(["name", "brand", "Name"]), "brand, Name"),
    ] {
        let (status, out) = create(unique, name_field()).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{out}");
        assert_eq!(
            out["error"],
            format!("Nothing was saved: unique_fields names keys that are not fields: {unknown}")
        );
    }
}

/// These get past the check, to the database that is not there.
#[tokio::test]
async fn known_keys_and_keys_named_ahead_of_the_fields_are_accepted() {
    for (unique, fields) in [
        (json!(["name"]), name_field()),
        (json!([]), name_field()),
        (json!(["nmae"]), json!([])),
        (json!(["nmae"]), Value::Null),
    ] {
        let (status, out) = create(unique, fields).await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR, "{out}");
    }
}
