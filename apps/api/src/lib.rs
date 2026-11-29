pub mod config;

use axum::{Router, http::StatusCode, routing::get};
use sqlx::PgPool;

pub fn router(pool: PgPool) -> Router {
    Router::new().route("/health", get(health)).with_state(pool)
}

// Liveness only, like the Go API: 200, empty body, no DB round trip.
async fn health() -> StatusCode {
    StatusCode::OK
}
