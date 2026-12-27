//! Auth guards and sign-in validation, with no database: every request here is answered
//! before any query runs (a lazy pool never connects).

use std::sync::Arc;

use api::{
    AppState,
    auth::{Auth, google::GoogleVerifier, jwt},
};
use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode},
};
use serde_json::{Value, json};
use tower::ServiceExt;

const SECRET: &str = "test-secret";

fn app() -> Router {
    let auth = Auth {
        jwt_secret: SECRET.into(),
        initial_admin_email: String::new(),
        // unreachable: sign-in must never depend on Google being up in these tests
        google: GoogleVerifier::with_certs_url("client".into(), "http://127.0.0.1:1/".into()),
    };
    api::router(AppState {
        pool: sqlx::PgPool::connect_lazy("postgres://localhost/none").unwrap(),
        auth: Arc::new(auth),
        images: api::images::Images::with_store(
            Arc::new(object_store::memory::InMemory::new()),
            "http://storage/bucket".into(),
        ),
    })
}

async fn send(req: Request<Body>) -> (StatusCode, Value) {
    let res = app().oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

fn get(path: &str, authorization: Option<&str>) -> Request<Body> {
    let mut r = Request::get(path);
    if let Some(a) = authorization {
        r = r.header("authorization", a);
    }
    r.body(Body::empty()).unwrap()
}

fn post(path: &str, body: &'static str) -> Request<Body> {
    Request::post(path).body(Body::from(body)).unwrap()
}

#[tokio::test]
async fn protected_routes_answer_401_without_a_valid_bearer_token() {
    let now = chrono::Utc::now().timestamp();
    let expired = jwt::issue(SECRET, 1, "a@b.c", "A", now - 2 * 86_400).unwrap();
    let foreign = jwt::issue("another-secret", 1, "a@b.c", "A", now).unwrap();
    let valid_but_malformed = format!(
        "Bearer {} extra",
        jwt::issue(SECRET, 1, "a@b.c", "A", now).unwrap()
    );
    let headers = [
        None,
        Some("Basic abc"),
        Some("Bearer"),
        Some("bearer abc"),
        Some("Bearer x.y.z"),
        Some(valid_but_malformed.as_str()),
        Some(&format!("Bearer {expired}")),
        Some(&format!("Bearer {foreign}")),
    ];
    for path in [
        "/api/user/me",
        "/api/auth/check-admin",
        "/api/users/shareable",
        "/profile/check-display-name",
        "/admin/users/all",
        "/admin/user/1",
    ] {
        for h in headers {
            let (status, body) = send(get(path, h)).await;
            assert_eq!(status, 401, "{path} {h:?}");
            assert_eq!(body, json!({"error": "Authentication required"}));
        }
    }
}

#[tokio::test]
async fn item_image_and_rating_routes_need_a_bearer_token() {
    for (method, uri) in [
        ("GET", "/api/items/cheese"),
        ("POST", "/api/items/cheese"),
        ("GET", "/api/items/cheese/1"),
        ("PUT", "/api/items/cheese/1"),
        ("DELETE", "/api/items/cheese/1"),
        ("POST", "/api/items/cheese/1/image"),
        ("DELETE", "/api/items/cheese/1/image"),
        ("GET", "/api/stats/type/cheese"),
        ("GET", "/api/stats/community/1"),
        ("GET", "/api/me/items"),
        ("GET", "/api/search?q=a"),
        ("POST", "/api/rating/new"),
        ("GET", "/api/rating/author/1"),
        ("GET", "/api/rating/viewer/1"),
        ("GET", "/api/rating/1"),
        ("PUT", "/api/rating/1"),
        ("DELETE", "/api/rating/1"),
        ("PUT", "/api/rating/1/share"),
        ("PUT", "/api/rating/1/hide"),
        ("PUT", "/api/rating/bulk/private"),
        ("PUT", "/api/rating/bulk/unshare/1"),
        ("GET", "/admin/items/cheese/1/delete-impact"),
        ("POST", "/admin/items/cheese/seed"),
        ("POST", "/admin/items/cheese/validate"),
    ] {
        let req = Request::builder()
            .method(method)
            .uri(uri)
            .body(Body::empty())
            .unwrap();
        let (status, body) = send(req).await;
        assert_eq!(status, 401, "{method} {uri}");
        assert_eq!(body, json!({"error": "Authentication required"}));
    }
}

#[tokio::test]
async fn google_sign_in_validates_its_input() {
    for body in [
        "",
        "{}",
        r#"{"id_token":""}"#,
        r#"{"id_token":1}"#,
        "not json",
    ] {
        let (status, json) = send(post("/auth/google", body)).await;
        assert_eq!(status, 400, "{body}");
        assert_eq!(json, json!({"error": "Google id_token required"}));
    }
    let (status, json) = send(post("/auth/google", r#"{"id_token":"not.a.token"}"#)).await;
    assert_eq!(status, 400);
    assert_eq!(
        json,
        json!({"error": "Invalid Google ID token or missing profile data"})
    );
}

// The CORS layer wraps the real router: a preflight to a protected route is answered before auth.
#[tokio::test]
async fn cors_preflight_is_answered_before_auth() {
    let req = Request::builder()
        .method("OPTIONS")
        .uri("/api/user/me")
        .header("origin", "http://localhost:3000")
        .body(Body::empty())
        .unwrap();
    let res = api::cors::apply(app(), None).oneshot(req).await.unwrap();
    assert_eq!(res.status(), StatusCode::NO_CONTENT);
    assert_eq!(
        res.headers()["access-control-allow-origin"],
        "http://localhost:3000"
    );
}
