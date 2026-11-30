//! Authentication, kept in one module: the session JWT (`jwt`), the Google adapter (`google`),
//! the request guards and the sign-in / profile endpoints. Handlers elsewhere only read
//! `CurrentUser`.

pub mod google;
pub mod jwt;

use std::collections::HashMap;

use axum::{
    Extension, Json,
    body::Bytes,
    extract::{Query, Request, State},
    http::{HeaderMap, StatusCode, header::AUTHORIZATION},
    middleware::Next,
    response::{IntoResponse, Response},
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::{
    AppState,
    error::{ApiError, ErrorBody, parse_json},
    users::{self, User, db, rules},
};
use google::GoogleVerifier;

pub struct Auth {
    pub jwt_secret: String,
    pub initial_admin_email: String,
    pub google: GoogleVerifier,
}

/// The authenticated user, loaded from the database on every request (so deletion and admin
/// changes apply at once). Inserted by the guards.
#[derive(Clone)]
pub struct CurrentUser(pub User);

async fn authenticate(s: &AppState, headers: &HeaderMap) -> Result<User, ApiError> {
    let header = headers
        .get(AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .ok_or(ApiError::UNAUTHORIZED)?;
    let mut parts = header.split_whitespace();
    let (Some("Bearer"), Some(token), None) = (parts.next(), parts.next(), parts.next()) else {
        return Err(ApiError::UNAUTHORIZED);
    };
    let claims = jwt::verify(&s.auth.jwt_secret, token, Utc::now().timestamp())
        .ok_or(ApiError::UNAUTHORIZED)?;
    let user = db::find(&s.pool, claims.user_id)
        .await
        .map_err(ApiError::internal("Failed to authenticate"))?;
    user.ok_or(ApiError::UNAUTHORIZED)
}

async fn guard(s: AppState, mut req: Request, next: Next, full: bool) -> Response {
    let user = match authenticate(&s, req.headers()).await {
        Ok(u) => u,
        Err(e) => return e.into_response(),
    };
    if full && !rules::has_completed_setup(&user.display_name, user.profile_completed) {
        return ApiError(StatusCode::FORBIDDEN, "Profile setup required").into_response();
    }
    req.extensions_mut().insert(CurrentUser(user));
    next.run(req).await
}

/// Valid token, any profile state (`/profile/*`).
pub async fn require_partial(State(s): State<AppState>, req: Request, next: Next) -> Response {
    guard(s, req, next, false).await
}

/// Valid token and a completed profile (`/api/*`, `/admin/*`).
pub async fn require_full(State(s): State<AppState>, req: Request, next: Next) -> Response {
    guard(s, req, next, true).await
}

/// After `require_full`: admin flag or `INITIAL_ADMIN_EMAIL`.
pub async fn require_admin(State(s): State<AppState>, req: Request, next: Next) -> Response {
    let Some(CurrentUser(user)) = req.extensions().get::<CurrentUser>() else {
        return ApiError::UNAUTHORIZED.into_response();
    };
    if !rules::is_admin(user.is_admin, &user.email, &s.auth.initial_admin_email) {
        return ApiError(StatusCode::FORBIDDEN, "Admin access required").into_response();
    }
    next.run(req).await
}

#[derive(Deserialize, ToSchema)]
pub struct GoogleLogin {
    pub id_token: String,
    #[allow(dead_code)] // sent by the clients, unused (as in Go)
    pub access_token: Option<String>,
}

#[derive(Serialize, ToSchema)]
pub struct Session {
    pub token: String,
    pub user: User,
    pub message: &'static str,
}

#[utoipa::path(post, path = "/auth/google", request_body = GoogleLogin,
    responses((status = 200, description = "Session JWT (24 h) and the user", body = Session),
              (status = 400, body = ErrorBody), (status = 500, body = ErrorBody)))]
pub async fn google_login(
    State(s): State<AppState>,
    body: Bytes,
) -> Result<Json<Session>, ApiError> {
    let request: GoogleLogin = parse_json(&body)
        .filter(|r: &GoogleLogin| !r.id_token.is_empty())
        .ok_or(ApiError(
            StatusCode::BAD_REQUEST,
            "Google id_token required",
        ))?;

    let who = s.auth.google.verify(&request.id_token).await.map_err(|e| {
        tracing::error!(error = %e, "oauth validation error");
        ApiError(
            StatusCode::BAD_REQUEST,
            "Invalid Google ID token or missing profile data",
        )
    })?;

    let existing = db::find_by_google_id(&s.pool, &who.sub)
        .await
        .map_err(ApiError::internal("Failed to create user"))?;
    let user = match existing {
        Some(u) => db::touch_login(&s.pool, u.id)
            .await
            .map_err(ApiError::internal("Failed to update user"))?,
        // The initial admin skips profile setup.
        None => db::insert_google_user(
            &s.pool,
            &who,
            rules::is_initial_admin(&who.email, &s.auth.initial_admin_email),
        )
        .await
        .map_err(ApiError::internal("Failed to create user"))?,
    };
    tracing::info!(email = %user.email, "auth success");

    let token = jwt::issue(
        &s.auth.jwt_secret,
        user.id,
        &user.email,
        &user.display_name,
        Utc::now().timestamp(),
    )
    .map_err(|e| {
        tracing::error!(error = %e, "JWT generation");
        ApiError(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Failed to generate token",
        )
    })?;
    Ok(Json(Session {
        token,
        user,
        message: "Authentication successful",
    }))
}

#[derive(Deserialize, ToSchema)]
pub struct CompleteProfile {
    /// 2 to 50 characters.
    pub display_name: String,
    #[serde(default)]
    pub discoverable: bool,
}

#[utoipa::path(post, path = "/profile/complete", security(("bearer" = [])),
    request_body = CompleteProfile,
    responses((status = 200, body = users::Message), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 409, body = ErrorBody)))]
pub async fn complete_profile(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    body: Bytes,
) -> Result<Json<users::Message>, ApiError> {
    let request = parse_json::<CompleteProfile>(&body)
        .filter(|r| rules::valid_display_name(&r.display_name))
        .ok_or(ApiError(StatusCode::BAD_REQUEST, "Invalid profile data"))?;
    db::complete_profile(
        &s.pool,
        user.id,
        &request.display_name,
        request.discoverable,
    )
    .await
    .map_err(|e| {
        if db::is_unique_violation(&e) {
            return ApiError(StatusCode::CONFLICT, "Display name already taken");
        }
        ApiError::internal("Failed to update profile")(e)
    })?;
    Ok(Json(users::Message {
        message: "Profile completed successfully",
    }))
}

#[derive(Serialize, ToSchema)]
pub struct Availability {
    pub available: bool,
}

#[utoipa::path(get, path = "/profile/check-display-name", security(("bearer" = [])),
    params(("display_name" = String, Query)),
    responses((status = 200, body = Availability), (status = 400, body = ErrorBody), (status = 401, body = ErrorBody)))]
pub async fn check_display_name(
    State(s): State<AppState>,
    Query(q): Query<HashMap<String, String>>,
) -> Result<Json<Availability>, ApiError> {
    let name = q
        .get("display_name")
        .filter(|n| !n.is_empty())
        .ok_or(ApiError(StatusCode::BAD_REQUEST, "Display name required"))?;
    let taken = db::display_name_taken(&s.pool, name)
        .await
        .map_err(ApiError::internal("Failed to check display name"))?;
    Ok(Json(Availability { available: !taken }))
}

#[derive(Serialize, ToSchema)]
pub struct AdminStatus {
    pub is_admin: bool,
}

#[utoipa::path(get, path = "/api/auth/check-admin", security(("bearer" = [])),
    responses((status = 200, body = AdminStatus), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn check_admin(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
) -> Json<AdminStatus> {
    Json(AdminStatus {
        is_admin: rules::is_admin(user.is_admin, &user.email, &s.auth.initial_admin_email),
    })
}
