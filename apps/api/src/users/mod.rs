//! User endpoints: own account, sharing discovery, admin user management.
//! Pure rules live in `rules.rs`, SQL in `db.rs`; handlers only glue them to HTTP.

pub mod db;
pub mod rules;

use axum::{
    Extension, Json,
    body::Bytes,
    extract::{Path, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use sqlx::FromRow;
use utoipa::ToSchema;

use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ErrorBody, parse_json},
};
use rules::{Impact, PatchError};

/// A user row as the Go API serializes a GORM `User` (`ID`, `CreatedAt`... then snake_case).
#[derive(Clone, Serialize, FromRow, ToSchema)]
pub struct User {
    #[serde(rename = "ID")]
    pub id: i64,
    #[serde(rename = "CreatedAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "UpdatedAt")]
    pub updated_at: DateTime<Utc>,
    #[serde(rename = "DeletedAt")]
    pub deleted_at: Option<DateTime<Utc>>,
    pub google_id: String,
    pub email: String,
    pub full_name: String,
    pub avatar: String,
    pub display_name: String,
    pub discoverable: bool,
    pub profile_completed: bool,
    pub is_admin: bool,
    pub last_login_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
pub struct UserUpdated {
    pub message: &'static str,
    pub user: User,
}

#[derive(Serialize, ToSchema)]
pub struct AccountDeleted {
    pub message: &'static str,
    pub deleted_user: String,
}

#[derive(Serialize, ToSchema)]
pub struct Shareable {
    pub previous_connections: Vec<User>,
    pub discoverable: Vec<User>,
}

#[derive(Serialize, ToSchema)]
pub struct Message {
    pub message: &'static str,
}

#[derive(Serialize, ToSchema)]
pub struct DeleteImpact {
    pub can_delete: bool,
    pub warnings: [&'static str; 2],
    pub impact: Impact,
}

#[derive(Serialize, ToSchema)]
pub struct AdminSummary {
    pub id: i64,
    pub display_name: String,
    pub email: String,
    pub is_admin: bool,
}

#[derive(Serialize, ToSchema)]
pub struct AdminChanged {
    pub message: &'static str,
    pub user: AdminSummary,
}

const NOT_FOUND: ApiError = ApiError(StatusCode::NOT_FOUND, "User not found");

#[utoipa::path(get, path = "/api/user/me", security(("bearer" = [])),
    responses((status = 200, body = User), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn me(Extension(CurrentUser(user)): Extension<CurrentUser>) -> Json<User> {
    Json(user)
}

#[utoipa::path(patch, path = "/api/user/me", security(("bearer" = [])), request_body = rules::Patch,
    responses((status = 200, body = UserUpdated), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 409, description = "Display name already taken", body = ErrorBody)))]
pub async fn update_me(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    body: Bytes,
) -> Result<Json<UserUpdated>, ApiError> {
    let invalid = ApiError(StatusCode::BAD_REQUEST, "Invalid request body");
    let value = parse_json(&body).ok_or(invalid)?;
    let patch = rules::parse_patch(&value).map_err(|e| match e {
        PatchError::Invalid => ApiError(StatusCode::BAD_REQUEST, "Invalid request body"),
        PatchError::Empty => ApiError(StatusCode::BAD_REQUEST, "No valid fields to update"),
    })?;
    let updated = db::update(&s.pool, user.id, &patch).await.map_err(|e| {
        if db::is_unique_violation(&e) {
            return ApiError(StatusCode::CONFLICT, "Display name already taken");
        }
        ApiError::internal("Failed to update user")(e)
    })?;
    let user = updated.ok_or(ApiError(
        StatusCode::INTERNAL_SERVER_ERROR,
        "Failed to get updated user",
    ))?;
    Ok(Json(UserUpdated {
        message: "User updated successfully",
        user,
    }))
}

#[utoipa::path(delete, path = "/api/user/me", security(("bearer" = [])),
    responses((status = 200, body = AccountDeleted), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn delete_me(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
) -> Result<Json<AccountDeleted>, ApiError> {
    db::soft_delete(&s.pool, user.id)
        .await
        .map_err(ApiError::internal("Failed to delete account"))?;
    Ok(Json(AccountDeleted {
        message: "Account deleted successfully",
        deleted_user: user.display_name,
    }))
}

#[utoipa::path(get, path = "/api/users/shareable", security(("bearer" = [])),
    responses((status = 200, body = Shareable), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn shareable(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
) -> Result<Json<Shareable>, ApiError> {
    let previous_connections = db::previous_connections(&s.pool, me.id)
        .await
        .map_err(ApiError::internal("Failed to get previous connections"))?;
    let ids: Vec<i64> = previous_connections.iter().map(|u| u.id).collect();
    let discoverable = db::discoverable(&s.pool, &rules::excluded_ids(me.id, &ids))
        .await
        .map_err(ApiError::internal("Failed to get discoverable users"))?;
    Ok(Json(Shareable {
        previous_connections,
        discoverable,
    }))
}

// ===== Admin =====

/// Go binds the path segment into GORM `First`: anything that is not a live user id is a 404.
async fn find_user(s: &AppState, id: &str) -> Result<User, ApiError> {
    let id: i64 = id.parse().map_err(|_| NOT_FOUND)?;
    let found = db::find(&s.pool, id)
        .await
        .map_err(ApiError::internal("Failed to get user"))?;
    found.ok_or(NOT_FOUND)
}

#[utoipa::path(get, path = "/admin/users/all", security(("bearer" = [])),
    responses((status = 200, body = Vec<User>), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_list(State(s): State<AppState>) -> Result<Json<Vec<User>>, ApiError> {
    let users = db::list_all(&s.pool)
        .await
        .map_err(ApiError::internal("Failed to get users"))?;
    Ok(Json(users))
}

#[utoipa::path(get, path = "/admin/user/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = User), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_get(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<User>, ApiError> {
    Ok(Json(find_user(&s, &id).await?))
}

#[utoipa::path(get, path = "/admin/user/{id}/delete-impact", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = DeleteImpact), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_delete_impact(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<DeleteImpact>, ApiError> {
    let user = find_user(&s, &id).await?;
    let ratings = db::ratings_count(&s.pool, user.id)
        .await
        .map_err(ApiError::internal("Failed to get delete impact"))?;
    let viewers = db::viewers(&s.pool, user.id)
        .await
        .map_err(ApiError::internal("Failed to get delete impact"))?;
    Ok(Json(DeleteImpact {
        can_delete: true,
        warnings: [
            "This will delete all of the user's ratings",
            "Other users will lose shared ratings from this user",
        ],
        impact: rules::delete_impact(ratings, viewers),
    }))
}

#[utoipa::path(delete, path = "/admin/user/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Message), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_delete(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<Message>, ApiError> {
    let user = find_user(&s, &id).await?;
    // Deleting would lock the owner out: sign-in cannot recreate a soft-deleted account.
    if rules::is_initial_admin(&user.email, &s.auth.initial_admin_email) {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Cannot delete initial admin configured in INITIAL_ADMIN_EMAIL",
        ));
    }
    db::delete_with_data(&s.pool, user.id)
        .await
        .map_err(ApiError::internal("Failed to delete user"))?;
    Ok(Json(Message {
        message: "User deleted successfully",
    }))
}

async fn set_admin(
    s: &AppState,
    user: User,
    is_admin: bool,
    message: &'static str,
) -> Result<Json<AdminChanged>, ApiError> {
    db::set_admin(&s.pool, user.id, is_admin)
        .await
        .map_err(ApiError::internal(if is_admin {
            "Failed to promote user"
        } else {
            "Failed to demote user"
        }))?;
    Ok(Json(AdminChanged {
        message,
        user: AdminSummary {
            id: user.id,
            display_name: user.display_name,
            email: user.email,
            is_admin,
        },
    }))
}

#[utoipa::path(patch, path = "/admin/user/{id}/promote", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = AdminChanged), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_promote(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<AdminChanged>, ApiError> {
    let user = find_user(&s, &id).await?;
    if user.is_admin {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "User is already an admin",
        ));
    }
    set_admin(&s, user, true, "User promoted to admin successfully").await
}

#[utoipa::path(patch, path = "/admin/user/{id}/demote", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = AdminChanged), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn admin_demote(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<AdminChanged>, ApiError> {
    let user = find_user(&s, &id).await?;
    if !user.is_admin {
        return Err(ApiError(StatusCode::BAD_REQUEST, "User is not an admin"));
    }
    if rules::is_initial_admin(&user.email, &s.auth.initial_admin_email) {
        return Err(ApiError(
            StatusCode::FORBIDDEN,
            "Cannot demote initial admin configured in INITIAL_ADMIN_EMAIL",
        ));
    }
    set_admin(&s, user, false, "User demoted from admin successfully").await
}
