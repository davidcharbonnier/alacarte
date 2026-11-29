use axum::{body::Body, http::Request};
use sqlx::PgPool;
use tower::ServiceExt;

#[tokio::test]
async fn health_is_200() {
    // lazy pool: /health must not touch the DB
    let pool = PgPool::connect_lazy("postgres://localhost/none").unwrap();
    let res = api::router(pool)
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
}
