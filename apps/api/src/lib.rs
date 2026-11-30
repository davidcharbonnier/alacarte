pub mod config;

use axum::{Router, http::StatusCode, routing::get};
use sqlx::PgPool;
use utoipa::OpenApi;

/// Source of `packages/api-client/openapi.json` (written by the `openapi` binary).
#[derive(OpenApi)]
#[openapi(info(title = "À la carte API"), paths(health))]
pub struct ApiDoc;

pub fn router(pool: PgPool) -> Router {
    Router::new().route("/health", get(health)).with_state(pool)
}

// Liveness only, like the Go API: 200, empty body, no DB round trip.
#[utoipa::path(get, path = "/health", responses((status = 200, description = "Alive")))]
async fn health() -> StatusCode {
    StatusCode::OK
}
