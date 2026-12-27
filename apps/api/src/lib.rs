pub mod auth;
pub mod config;
pub mod cors;
pub mod cross_type;
pub mod error;
pub mod images;
pub mod items;
pub mod ratings;
pub mod schemas;
pub mod users;

use std::sync::Arc;

use axum::{
    Router,
    extract::DefaultBodyLimit,
    http::StatusCode,
    middleware::from_fn_with_state,
    routing::{get, patch, post, put},
};
use sqlx::PgPool;
use utoipa::{
    Modify, OpenApi,
    openapi::security::{HttpAuthScheme, HttpBuilder, SecurityScheme},
};

use auth::{Auth, google::GoogleVerifier};
use config::Config;
use images::Images;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub auth: Arc<Auth>,
    pub images: Images,
}

impl AppState {
    pub fn new(pool: PgPool, config: &Config) -> Result<Self, object_store::Error> {
        let auth = Auth {
            jwt_secret: config.jwt_secret_key.clone(),
            initial_admin_email: config.initial_admin_email.clone(),
            google: GoogleVerifier::new(config.google_client_id.clone()),
        };
        Ok(Self {
            pool,
            auth: Arc::new(auth),
            images: Images::new(&config.storage)?,
        })
    }
}

/// Source of `packages/api-client/openapi.json` (written by the `openapi` binary).
#[derive(OpenApi)]
#[openapi(
    info(title = "À la carte API"),
    paths(
        health,
        auth::google_login,
        auth::complete_profile,
        auth::check_display_name,
        auth::check_admin,
        users::me,
        users::update_me,
        users::delete_me,
        users::shareable,
        users::admin_list,
        users::admin_get,
        users::admin_delete_impact,
        users::admin_delete,
        users::admin_promote,
        users::admin_demote,
        schemas::list,
        schemas::detail,
        schemas::create,
        schemas::update,
        schemas::delete,
        schemas::version,
        images::upload_image,
        images::delete_image,
        items::list_items,
        items::get_item,
        items::create_item,
        items::update_item,
        items::delete_item,
        items::type_stats,
        items::item_delete_impact,
        items::seed_items,
        items::validate_items,
        ratings::create,
        ratings::by_author,
        ratings::by_viewer,
        ratings::by_item,
        ratings::edit,
        ratings::remove,
        ratings::share,
        ratings::hide,
        ratings::bulk_private,
        ratings::bulk_unshare,
        ratings::community_stats,
        cross_type::my_items,
        cross_type::search,
    ),
    modifiers(&BearerAuth)
)]
pub struct ApiDoc;

/// `Authorization: Bearer <session JWT>` (see `auth::jwt`).
struct BearerAuth;

impl Modify for BearerAuth {
    fn modify(&self, openapi: &mut utoipa::openapi::OpenApi) {
        let bearer = HttpBuilder::new()
            .scheme(HttpAuthScheme::Bearer)
            .bearer_format("JWT")
            .build();
        openapi
            .components
            .get_or_insert_default()
            .add_security_scheme("bearer", SecurityScheme::Http(bearer));
    }
}

pub fn router(state: AppState) -> Router {
    // /profile: token only. /api and /admin: token + completed profile (+ admin flag).
    let profile = Router::new()
        .route("/profile/complete", post(auth::complete_profile))
        .route("/profile/check-display-name", get(auth::check_display_name))
        .route_layer(from_fn_with_state(state.clone(), auth::require_partial));

    let api = Router::new()
        .route("/api/auth/check-admin", get(auth::check_admin))
        .route(
            "/api/user/me",
            get(users::me)
                .patch(users::update_me)
                .delete(users::delete_me),
        )
        .route("/api/users/shareable", get(users::shareable))
        .route("/api/me/items", get(cross_type::my_items))
        .route("/api/search", get(cross_type::search))
        .route(
            "/api/items/{type}",
            get(items::list_items).post(items::create_item),
        )
        .route(
            "/api/items/{type}/{id}",
            get(items::get_item)
                .put(items::update_item)
                .delete(items::delete_item),
        )
        .route("/api/stats/type/{type}", get(items::type_stats))
        .route("/api/stats/community/{id}", get(ratings::community_stats))
        .route("/api/rating/new", post(ratings::create))
        .route("/api/rating/author/{id}", get(ratings::by_author))
        .route("/api/rating/viewer/{id}", get(ratings::by_viewer))
        .route(
            "/api/rating/{id}",
            get(ratings::by_item)
                .put(ratings::edit)
                .delete(ratings::remove),
        )
        .route("/api/rating/{id}/share", put(ratings::share))
        .route("/api/rating/{id}/hide", put(ratings::hide))
        .route("/api/rating/bulk/private", put(ratings::bulk_private))
        .route(
            "/api/rating/bulk/unshare/{user_id}",
            put(ratings::bulk_unshare),
        )
        .route(
            "/api/items/{type}/{id}/image",
            post(images::upload_image)
                .layer(DefaultBodyLimit::max(images::MAX_REQUEST))
                .delete(images::delete_image),
        )
        .route_layer(from_fn_with_state(state.clone(), auth::require_full));

    let admin = Router::new()
        .route("/admin/users/all", get(users::admin_list))
        .route(
            "/admin/user/{id}",
            get(users::admin_get).delete(users::admin_delete),
        )
        .route(
            "/admin/user/{id}/delete-impact",
            get(users::admin_delete_impact),
        )
        .route("/admin/user/{id}/promote", patch(users::admin_promote))
        .route("/admin/user/{id}/demote", patch(users::admin_demote))
        .route("/admin/schemas", post(schemas::create))
        .route(
            "/admin/schemas/{type}",
            put(schemas::update).delete(schemas::delete),
        )
        .route(
            "/admin/schemas/{type}/versions/{version}",
            get(schemas::version),
        )
        .route(
            "/admin/items/{type}/{id}/delete-impact",
            get(items::item_delete_impact),
        )
        .route("/admin/items/{type}/seed", post(items::seed_items))
        .route("/admin/items/{type}/validate", post(items::validate_items))
        .route_layer(from_fn_with_state(state.clone(), auth::require_admin))
        .route_layer(from_fn_with_state(state.clone(), auth::require_full));

    // Schemas are public to read: clients fetch them before sign-in.
    let public = Router::new()
        .route("/api/schemas", get(schemas::list))
        .route("/api/schemas/{type}", get(schemas::detail));

    Router::new()
        .route("/health", get(health))
        .route("/auth/google", post(auth::google_login))
        .merge(profile)
        .merge(api)
        .merge(admin)
        .merge(public)
        .with_state(state)
}

// Liveness only, like the Go API: 200, empty body, no DB round trip.
#[utoipa::path(get, path = "/health", responses((status = 200, description = "Alive")))]
async fn health() -> StatusCode {
    StatusCode::OK
}
