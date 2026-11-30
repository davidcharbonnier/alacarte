use axum::{body::Body, http::Request};
use sqlx::PgPool;
use tower::ServiceExt;

#[tokio::test]
async fn health_is_200() {
    // lazy pool: /health must not touch the DB
    let pool = PgPool::connect_lazy("postgres://localhost/none").unwrap();
    let config = api::config::Config {
        database_url: String::new(),
        port: 0,
        jwt_secret_key: "s".into(),
        google_client_id: "c".into(),
        initial_admin_email: String::new(),
        storage: api::config::StorageConfig {
            bucket: "b".into(),
            endpoint: String::new(),
            public_endpoint: String::new(),
            region: "us-east-1".into(),
            access_key: "k".into(),
            secret_key: "s".into(),
            use_ssl: true,
        },
    };
    let res = api::router(api::AppState::new(pool, &config).unwrap())
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), 200);
}
