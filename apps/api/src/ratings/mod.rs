//! Ratings, sharing and the privacy model: `/api/rating/*` and `/api/stats/community/:id`.
//! Same routes, payloads, status codes and messages as the Go API
//! (`api-v3.0.0:apps/api/controllers/ratingController.go`). Who may do what is decided by the pure
//! functions in `rules.rs`, the SQL is in `db.rs`; handlers only glue them to HTTP. A rating is
//! private to its author and the users in `rating_viewers`; only the author can change it.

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
    error::{ApiError, ErrorBody, Failure},
    users::User,
};
use rules::Action;

/// The `rating` columns the routes return, plus the item they point at (joined, not a second
/// query).
#[derive(FromRow)]
pub struct RatingCore {
    pub id: i64,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub grade: f32,
    pub note: String,
    pub user_id: i64,
    pub item_id: i64,
    pub item_created_at: DateTime<Utc>,
    pub item_updated_at: DateTime<Utc>,
    pub item_deleted_at: Option<DateTime<Utc>>,
    pub item_name: String,
    pub item_schema_id: i64,
    pub item_user_id: i64,
}

#[derive(FromRow)]
pub struct RatingRow {
    #[sqlx(flatten)]
    pub core: RatingCore,
    pub author_id: i64,
    pub author_name: String,
    pub author_avatar: String,
    pub author_discoverable: bool,
}

#[derive(FromRow)]
pub struct ViewerRow {
    pub rating_id: i64,
    pub id: i64,
    pub display_name: String,
    pub avatar: String,
}

/// The item a rating points at, in Go's `Item` shape. Go never loads the association, so its
/// `item` is always the zero value; the Rust API fills it (a soft-deleted item keeps only its
/// ids, `schema_id` and `DeletedAt`; `name` is empty and `user_id` 0) so a client can name the
/// item and map `schema_id` through `GET /schemas`.
#[derive(Serialize, ToSchema)]
pub struct ItemStub {
    #[serde(rename = "ID")]
    big_id: i64,
    #[serde(rename = "CreatedAt")]
    created_at: DateTime<Utc>,
    #[serde(rename = "UpdatedAt")]
    updated_at: DateTime<Utc>,
    #[serde(rename = "DeletedAt")]
    deleted_at: Option<DateTime<Utc>>,
    id: i64,
    name: String,
    schema_id: i64,
    user_id: i64,
}

/// A rating as the Go API serializes a GORM `Rating`. `user` and `viewers` carry only the
/// columns Go selects (`id`, `display_name`, `avatar`, plus `discoverable` for the author);
/// the other user fields are zero values.
#[derive(Serialize, ToSchema)]
pub struct Rating {
    #[serde(rename = "ID")]
    id: i64,
    #[serde(rename = "CreatedAt")]
    created_at: DateTime<Utc>,
    #[serde(rename = "UpdatedAt")]
    updated_at: DateTime<Utc>,
    #[serde(rename = "DeletedAt")]
    deleted_at: Option<DateTime<Utc>>,
    grade: f32,
    note: String,
    user_id: i64,
    user: User,
    item_id: i64,
    item: ItemStub,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    viewers: Vec<User>,
}

#[derive(Serialize, ToSchema)]
pub struct CommunityStats {
    average_rating: f64,
    item_id: i64,
    total_ratings: i64,
}

#[derive(Serialize, ToSchema)]
pub struct MadePrivate {
    message: &'static str,
    ratings_affected: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Unshared {
    message: &'static str,
    ratings_affected: u64,
    removed_user: String,
}

const BAD_REQUEST: StatusCode = StatusCode::BAD_REQUEST;
const NOT_FOUND: ApiError = ApiError(StatusCode::NOT_FOUND, "Rating not found");
const NO_TARGET: ApiError = ApiError(StatusCode::NOT_FOUND, "Target user not found");

fn bad(message: impl Into<String>) -> Failure {
    Failure(BAD_REQUEST, message.into())
}

fn path_id(id: &str) -> Result<i64, Failure> {
    rules::atoi(id).map_err(bad)
}

/// A write the database refuses for its value (constraint, SQLSTATE classes 22 and 23) is the
/// client's 400, with a fixed text (Go echoes `ERROR: ... (SQLSTATE ...)`: raw SQL, never sent
/// here; the cause goes to the log). A unique violation is a second create while a live rating
/// exists (or an edit onto an item the user already rated): the partial index covers live rows only.
fn write_failed(message: &'static str) -> impl FnOnce(sqlx::Error) -> Failure {
    move |e| {
        let Some(d) = e.as_database_error() else {
            return ApiError::internal(message)(e).into();
        };
        let class = d
            .code()
            .is_some_and(|c| c.starts_with("22") || c.starts_with("23"));
        let text = if d.is_unique_violation() {
            "You have already rated this item"
        } else if class {
            "Invalid rating"
        } else {
            return ApiError::internal(message)(e).into();
        };
        tracing::warn!(error = %e, "{message}");
        bad(text)
    }
}

/// Go hands the `:id` segment of edit and delete to GORM: anything that is not a live rating
/// id (text included) is a 404.
fn row_id(id: &str) -> Result<i64, Failure> {
    id.parse().map_err(|_| NOT_FOUND.into())
}

/// Passes only for the author of the live rating `id`; 404 or 403 otherwise.
async fn authorized(s: &AppState, id: i64, user: i64, action: Action) -> Result<(), Failure> {
    let owner = db::owner(&s.pool, id)
        .await
        .map_err(ApiError::internal("Failed to get rating"))?
        .ok_or(NOT_FOUND)?;
    rules::authorize_owner(owner, user, action).map_err(|m| ApiError(StatusCode::FORBIDDEN, m))?;
    Ok(())
}

fn respond(
    found: sqlx::Result<(Vec<RatingRow>, Vec<ViewerRow>)>,
    message: &'static str,
) -> Result<Json<Vec<Rating>>, Failure> {
    let (rows, viewers) = found.map_err(ApiError::internal(message))?;
    Ok(Json(rules::assemble(rows, viewers)))
}

/// The one rating, reloaded after a share change.
async fn reload(s: &AppState, id: i64) -> Result<Json<Rating>, Failure> {
    let Json(mut found) = respond(db::one(&s.pool, id).await, "Failed to reload rating")?;
    found.pop().map(Json).ok_or_else(|| NOT_FOUND.into())
}

#[utoipa::path(post, path = "/api/rating/new", security(("bearer" = [])),
    responses((status = 200, body = Rating), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn create(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    body: Bytes,
) -> Result<Json<Rating>, Failure> {
    let b = rules::parse_rating(&body).ok_or_else(|| bad("Invalid request body"))?;
    let core = db::create(
        &s.pool,
        me.id,
        b.item_id,
        b.grade,
        b.note.as_deref().unwrap_or(""),
    )
    .await
    .map_err(write_failed("Failed to create rating"))?;
    Ok(Json(Rating::bare(core)))
}

#[utoipa::path(get, path = "/api/rating/author/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Vec<Rating>), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn by_author(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
) -> Result<Json<Vec<Rating>>, Failure> {
    own_list(&id, me.id)?;
    respond(db::by_author(&s.pool, me.id).await, "Failed to get ratings")
}

#[utoipa::path(get, path = "/api/rating/viewer/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Vec<Rating>), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn by_viewer(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
) -> Result<Json<Vec<Rating>>, Failure> {
    own_list(&id, me.id)?;
    respond(db::by_viewer(&s.pool, me.id).await, "Failed to get ratings")
}

fn own_list(id: &str, user: i64) -> Result<(), Failure> {
    if rules::is_own_list(path_id(id)?, user) {
        return Ok(());
    }
    Err(ApiError(StatusCode::FORBIDDEN, "Access denied").into())
}

/// Ratings of the item (`:id` is an item id) that other users shared with the caller.
#[utoipa::path(get, path = "/api/rating/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Vec<Rating>), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn by_item(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
) -> Result<Json<Vec<Rating>>, Failure> {
    let item = path_id(&id)?;
    respond(
        db::by_item(&s.pool, me.id, item).await,
        "Failed to get ratings",
    )
}

#[utoipa::path(put, path = "/api/rating/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Rating), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn edit(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
    body: Bytes,
) -> Result<Json<Rating>, Failure> {
    let b = rules::parse_rating(&body).ok_or_else(|| bad("Invalid request body"))?;
    let id = row_id(&id)?;
    authorized(&s, id, me.id, Action::Edit).await?;
    let note = b.note.as_deref().unwrap_or("");
    let core = db::update(&s.pool, id, me.id, b.item_id, b.grade, note)
        .await
        .map_err(write_failed("Failed to update rating"))?
        .ok_or(NOT_FOUND)?;
    Ok(Json(Rating::bare(core)))
}

#[utoipa::path(delete, path = "/api/rating/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, description = "Deleted, empty body"), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn remove(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
) -> Result<StatusCode, Failure> {
    let id = row_id(&id)?;
    authorized(&s, id, me.id, Action::Delete).await?;
    db::delete(&s.pool, id, me.id)
        .await
        .map_err(ApiError::internal("Failed to delete rating"))?;
    Ok(StatusCode::OK)
}

#[utoipa::path(put, path = "/api/rating/{id}/share", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Rating), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn share(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
    body: Bytes,
) -> Result<Json<Rating>, Failure> {
    let id = path_id(&id)?;
    let ids = rules::parse_share(&body).ok_or_else(|| bad("Invalid request body"))?;
    authorized(&s, id, me.id, Action::Share).await?;
    let candidates = db::candidates(&s.pool, me.id, &ids)
        .await
        .map_err(ApiError::internal("Failed to get users"))?;
    db::share(&s.pool, id, me.id, &rules::shareable(me.id, &candidates))
        .await
        .map_err(ApiError::internal("Failed to share rating"))?;
    reload(&s, id).await
}

#[utoipa::path(put, path = "/api/rating/{id}/hide", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = Rating), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn hide(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(id): Path<String>,
    body: Bytes,
) -> Result<Json<Rating>, Failure> {
    let id = path_id(&id)?;
    let hide = rules::parse_hide(&body).ok_or_else(|| bad("Invalid request body"))?;
    authorized(&s, id, me.id, Action::Unshare).await?;
    let users = hide
        .targets()
        .ok_or_else(|| bad("Must specify user_id or user_ids"))?;
    db::hide(&s.pool, id, me.id, &users)
        .await
        .map_err(ApiError::internal("Failed to unshare rating"))?;
    reload(&s, id).await
}

#[utoipa::path(put, path = "/api/rating/bulk/private", security(("bearer" = [])),
    responses((status = 200, body = MadePrivate), (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn bulk_private(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
) -> Result<Json<MadePrivate>, Failure> {
    let ratings_affected = db::make_private(&s.pool, me.id)
        .await
        .map_err(ApiError::internal("Failed to clear rating viewers"))?;
    Ok(Json(MadePrivate {
        message: "All ratings made private successfully",
        ratings_affected,
    }))
}

#[utoipa::path(put, path = "/api/rating/bulk/unshare/{user_id}", security(("bearer" = [])), params(("user_id" = i64, Path)),
    responses((status = 200, body = Unshared), (status = 400, body = ErrorBody), (status = 404, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn bulk_unshare(
    State(s): State<AppState>,
    Extension(CurrentUser(me)): Extension<CurrentUser>,
    Path(user_id): Path<String>,
) -> Result<Json<Unshared>, Failure> {
    let target = rules::atoi(&user_id).map_err(|_| bad("Invalid user ID"))?;
    let (candidate, removed_user, recipient) = db::target(&s.pool, me.id, target)
        .await
        .map_err(ApiError::internal("Failed to get shared ratings"))?
        .ok_or(NO_TARGET)?;
    if !rules::may_name(me.id, &candidate, recipient) {
        return Err(NO_TARGET.into());
    }
    let ratings_affected = db::unshare_user(&s.pool, me.id, target)
        .await
        .map_err(ApiError::internal("Failed to remove user from rating"))?;
    Ok(Json(Unshared {
        message: "User removed from all shares successfully",
        ratings_affected,
        removed_user,
    }))
}

#[utoipa::path(get, path = "/api/stats/community/{id}", security(("bearer" = [])), params(("id" = i64, Path)),
    responses((status = 200, body = CommunityStats), (status = 400, body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody)))]
pub async fn community_stats(
    State(s): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<CommunityStats>, Failure> {
    let item_id = rules::atoi(&id).map_err(|_| bad("Invalid item ID"))?;
    let (total_ratings, average_rating) = db::community(&s.pool, item_id)
        .await
        .map_err(ApiError::internal("Failed to get community stats"))?;
    Ok(Json(CommunityStats {
        average_rating,
        item_id,
        total_ratings,
    }))
}
