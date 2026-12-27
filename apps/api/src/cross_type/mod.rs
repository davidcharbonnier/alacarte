//! Lists that span item types: the caller's rated items (`/api/me/items`) and search
//! (`/api/search`). Every entry is a `CrossTypeItem` and every page a `Page`. Only live items of
//! live, active types are listed, the ones the per-type item routes show; ratings in an entry are
//! the caller's own. Pure rules live in `rules.rs`, the SQL in `db.rs`; handlers only glue them
//! to HTTP.

pub mod db;
pub mod rules;

use axum::{
    Extension, Json,
    extract::{Query, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde::Serialize;
use serde_json::Value;
use utoipa::ToSchema;

use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ErrorBody, Failure},
    items::rules::{ItemOut, page_params},
    schemas::{self, registry::Schema, rules::LocalizedText},
};

/// What a card needs to show which type an item is of. Field definitions (labels, options,
/// display hints) stay in `GET /api/schemas`.
#[derive(Serialize, ToSchema)]
pub struct TypeInfo {
    pub name: String,
    #[schema(value_type = LocalizedText)]
    pub display_name: Value,
    #[schema(value_type = LocalizedText)]
    pub plural_name: Value,
    /// Design-system icon name.
    pub icon: String,
    /// Design-system colour name.
    pub color: String,
}

/// An item of any type: its type and the item as `GET /api/items/:type` returns it.
#[derive(Serialize, ToSchema)]
pub struct CrossTypeItem {
    #[serde(rename = "type")]
    pub item_type: TypeInfo,
    pub item: ItemOut,
}

#[derive(Serialize, ToSchema)]
pub struct MyRating {
    pub id: i64,
    pub grade: f32,
    pub note: String,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
pub struct RatedItem {
    #[serde(flatten)]
    pub entry: CrossTypeItem,
    /// The caller's own rating of the item.
    pub rating: MyRating,
}

/// A page of a cross-type list.
#[derive(Serialize, ToSchema)]
pub struct Page<T> {
    pub items: Vec<T>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
    pub total_pages: i64,
}

/// The types whose items are visible: live and active.
async fn visible_types(s: &AppState) -> Result<Vec<Schema>, Failure> {
    let schemas = schemas::db::list(&s.pool)
        .await
        .map_err(ApiError::internal("Failed to load schemas"))?;
    Ok(schemas.into_iter().filter(|s| s.is_active).collect())
}

/// The items the caller rated, whatever their type, the most recently changed rating first.
#[utoipa::path(get, path = "/api/me/items", security(("bearer" = [])),
    params(
        ("page" = Option<i64>, Query, description = "From 1; invalid or lower values mean 1"),
        ("per_page" = Option<i64>, Query, description = "Default 20, at most 100; invalid or lower values mean 20"),
    ),
    responses((status = 200, body = Page<RatedItem>), (status = 401, body = ErrorBody),
              (status = 403, body = ErrorBody), (status = 500, body = ErrorBody)))]
pub async fn my_items(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Query(params): Query<Vec<(String, String)>>,
) -> Result<Json<Page<RatedItem>>, Failure> {
    let (page, per_page) = page_params(&params);
    let types = visible_types(&s).await?;
    let (rows, total) = db::rated(&s.pool, user.id, &rules::ids(&types), page, per_page)
        .await
        .map_err(ApiError::internal("Failed to query items"))?;
    Ok(Json(rules::page(
        rules::rated_items(rows, &types),
        total,
        page,
        per_page,
    )))
}

/// Case-insensitive search of every type at once: item names and the values of `text` and
/// `textarea` fields, ordered by item name.
#[utoipa::path(get, path = "/api/search", security(("bearer" = [])),
    params(
        ("q" = String, Query, description = "Text to find, taken literally; surrounding blanks are ignored"),
        ("page" = Option<i64>, Query, description = "From 1; invalid or lower values mean 1"),
        ("per_page" = Option<i64>, Query, description = "Default 20, at most 100; invalid or lower values mean 20"),
    ),
    responses((status = 200, body = Page<CrossTypeItem>),
              (status = 400, description = "Missing or blank `q`", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn search(
    State(s): State<AppState>,
    Query(params): Query<Vec<(String, String)>>,
) -> Result<Json<Page<CrossTypeItem>>, Failure> {
    let term = rules::search_term(&params).ok_or(ApiError(
        StatusCode::BAD_REQUEST,
        "Query parameter q is required",
    ))?;
    let (page, per_page) = page_params(&params);
    let types = visible_types(&s).await?;
    let (rows, total) = db::search(&s.pool, &term, &rules::ids(&types), page, per_page)
        .await
        .map_err(ApiError::internal("Failed to query items"))?;
    Ok(Json(rules::page(
        rules::found_items(rows, &types),
        total,
        page,
        per_page,
    )))
}
