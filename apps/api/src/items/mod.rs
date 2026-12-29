//! Dynamic items: `/api/items/:type`, `/api/stats/type/:type` and the admin seed, validate and
//! delete-impact routes. Same routes, payloads, status codes and messages as the Go API
//! (`api-v3.0.0:apps/api/controllers/dynamicItemController.go`, `services/query_builder.go`). Pure
//! rules and SQL building live in `rules.rs` and `query.rs`, the SQL in `db.rs`, the seed URL
//! fetch in `fetch.rs`; handlers only glue them to HTTP. The image routes are in `images`.

pub mod db;
pub mod fetch;
pub mod query;
pub mod rules;

use axum::{
    Extension, Json,
    body::Bytes,
    extract::{Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use serde_json::{Map, Value};
use sqlx::{PgExecutor, Postgres, Transaction};
use utoipa::ToSchema;

use crate::{
    AppState,
    auth::CurrentUser,
    error::{ApiError, ErrorBody, Failure, parse_json},
    images::rules::parse_item_id,
    schemas::{
        self,
        engine::{ValidationError, validate_create, validate_update},
        registry::{Schema, active_version},
    },
    users::Message,
};
use rules::{ItemOut, ItemPage, Source, ValidateReport};

/// A plain `{"error": ...}`, or the `validation_failed` body with every problem.
pub enum Fail {
    Plain(Failure),
    Invalid(Vec<ValidationError>),
}

impl From<Failure> for Fail {
    fn from(f: Failure) -> Self {
        Self::Plain(f)
    }
}

impl From<ApiError> for Fail {
    fn from(e: ApiError) -> Self {
        Self::Plain(e.into())
    }
}

/// Body of a 400 from create or update when the values break the schema.
#[derive(Serialize, ToSchema)]
pub struct ValidationFailed {
    pub error: &'static str,
    pub errors: Vec<ValidationError>,
}

impl IntoResponse for Fail {
    fn into_response(self) -> Response {
        match self {
            Self::Plain(f) => f.into_response(),
            Self::Invalid(errors) => (
                StatusCode::BAD_REQUEST,
                Json(ValidationFailed {
                    error: "validation_failed",
                    errors,
                }),
            )
                .into_response(),
        }
    }
}

fn fail(status: StatusCode, message: impl Into<String>) -> Fail {
    Failure(status, message.into()).into()
}

const BAD_REQUEST: StatusCode = StatusCode::BAD_REQUEST;

/// A write the database refuses for its value (too long for a column, constraint: SQLSTATE
/// classes 22 and 23) is the client's 400, like Go; anything else (failover, timeout...) is ours.
fn write_failed(message: &'static str) -> impl FnOnce(sqlx::Error) -> Fail {
    move |e| {
        tracing::error!(error = %e, "{message}");
        let refused = e
            .as_database_error()
            .and_then(|d| d.code())
            .is_some_and(|c| c.starts_with("22") || c.starts_with("23"));
        let status = if refused {
            BAD_REQUEST
        } else {
            StatusCode::INTERNAL_SERVER_ERROR
        };
        fail(status, message)
    }
}

fn item_error(e: db::Error, forbidden: &'static str, failed: &'static str) -> Fail {
    match e {
        db::Error::NotFound => fail(BAD_REQUEST, "item not found"),
        db::Error::Forbidden => fail(StatusCode::FORBIDDEN, forbidden),
        db::Error::Duplicate => fail(BAD_REQUEST, "duplicate item"),
        db::Error::Db(e) => write_failed(failed)(e),
    }
}

async fn load(s: &AppState, name: &str) -> Result<Option<Schema>, Fail> {
    Ok(schemas::db::find(&s.pool, name)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?)
}

/// The live, active schema: an inactive one is as good as unknown (Go `GetActiveSchema`).
async fn active(s: &AppState, name: &str) -> Result<Option<Schema>, Fail> {
    Ok(load(s, name).await?.filter(|s| s.is_active))
}

/// 404 `Schema not found`, the controller's answer.
async fn schema_or_404(s: &AppState, name: &str) -> Result<Schema, Fail> {
    active(s, name)
        .await?
        .ok_or_else(|| fail(StatusCode::NOT_FOUND, "Schema not found"))
}

/// The query builder's answer for an unknown schema.
fn unknown_schema(status: StatusCode, name: &str) -> Fail {
    fail(status, format!("schema '{name}' not found"))
}

fn item_id(id: &str) -> Result<i64, Fail> {
    parse_item_id(id)
        .map(i64::from)
        .ok_or_else(|| fail(BAD_REQUEST, "Invalid item ID"))
}

fn body_fields(body: &Bytes) -> Result<Map<String, Value>, Fail> {
    parse_json::<Value>(body)
        .and_then(rules::fields_from_body)
        .ok_or_else(|| fail(BAD_REQUEST, "Invalid request body"))
}

/// The item as the API shows it, read back after a write.
async fn read_item(s: &AppState, schema: &Schema, id: i64) -> Result<Json<ItemOut>, Fail> {
    let row = db::get(&s.pool, schema.id, id)
        .await
        .map_err(ApiError::internal("Failed to load item"))?
        .ok_or_else(|| fail(StatusCode::NOT_FOUND, "item not found"))?;
    Ok(Json(rules::item_out(row, schema)))
}

/// Opens a write of one schema: takes the schema lock, then reads the schema under it, so the
/// write sees what a schema update that held the lock before it committed. `known_id` is the
/// schema's id when the caller already has it (seed), else it is looked up. `None`: no such
/// schema. The transaction keeps the lock until the write commits or is dropped.
async fn begin_write(
    s: &AppState,
    name: &str,
    known_id: Option<i64>,
) -> Result<Option<(Transaction<'static, Postgres>, Schema)>, Fail> {
    let id = match known_id {
        Some(id) => id,
        None => match load(s, name).await? {
            Some(known) => known.id,
            None => return Ok(None),
        },
    };
    let locked = async {
        let mut tx = s.pool.begin().await?;
        schemas::db::lock(&mut tx, id).await?;
        let schema = schemas::db::find_on(&mut tx, name).await?;
        Ok(schema.map(|schema| (tx, schema)))
    };
    Ok(locked
        .await
        .map_err(ApiError::internal("Failed to load schema"))?)
}

/// `begin_write` of the active schema, 404 `Schema not found` otherwise.
async fn write_or_404(
    s: &AppState,
    name: &str,
    known_id: Option<i64>,
) -> Result<(Transaction<'static, Postgres>, Schema), Fail> {
    begin_write(s, name, known_id)
        .await?
        .filter(|(_, schema)| schema.is_active)
        .ok_or_else(|| fail(StatusCode::NOT_FOUND, "Schema not found"))
}

async fn current_version(db: impl PgExecutor<'_>, schema: &Schema) -> Result<Option<i64>, Fail> {
    let versions = schemas::db::versions(db, schema.id)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    Ok(active_version(&versions).map(|v| v.id))
}

// --- Items ---

/// `filter[<field key>]=value` (exact match on the value read as the field's type, several are ANDed) and
/// `filter[has_image]=true|false` restrict the list. Unknown filters are ignored.
#[utoipa::path(get, path = "/api/items/{type}", security(("bearer" = [])),
    params(
        ("type" = String, Path, description = "Schema name"),
        ("page" = Option<i64>, Query, description = "From 1; invalid or lower values mean 1"),
        ("per_page" = Option<i64>, Query, description = "Default 20, at most 100; invalid or lower values mean 20"),
        ("sort" = Option<String>, Query, description = "`name` (default), `created_at`, `updated_at` or a field key, `-` prefix for descending; a field sorts by its jsonb value (numbers numeric)"),
        ("search" = Option<String>, Query, description = "Case-insensitive match on the values of `text` and `textarea` fields"),
        ("rated" = Option<bool>, Query, description = "`true`: only items the caller rated or was shared"),
        ("filter[has_image]" = Option<bool>, Query, description = "`true`: only items with an image, `false`: only items without"),
    ),
    responses((status = 200, body = ItemPage), (status = 401, body = ErrorBody),
              (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown or inactive schema", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn list_items(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path(schema_type): Path<String>,
    Query(params): Query<Vec<(String, String)>>,
) -> Result<Json<ItemPage>, Fail> {
    let schema = schema_or_404(&s, &schema_type).await?;
    let p = rules::list_params(&params, &schema, user.id);
    let (rows, total) = db::list(&s.pool, schema.id, &p)
        .await
        .map_err(ApiError::internal("Failed to query items"))?;
    Ok(Json(ItemPage {
        items: rows
            .into_iter()
            .map(|r| rules::item_out(r, &schema))
            .collect(),
        total,
        page: p.page,
        per_page: p.per_page,
        total_pages: rules::total_pages(total, p.per_page),
    }))
}

#[utoipa::path(get, path = "/api/items/{type}/{id}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    responses((status = 200, body = ItemOut), (status = 400, description = "Bad id", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown schema or item", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn get_item(
    State(s): State<AppState>,
    Path((schema_type, id)): Path<(String, String)>,
) -> Result<Json<ItemOut>, Fail> {
    let id = item_id(&id)?;
    let schema = active(&s, &schema_type)
        .await?
        .ok_or_else(|| unknown_schema(StatusCode::NOT_FOUND, &schema_type))?;
    read_item(&s, &schema, id).await
}

/// Documentation only: the values of an item, flat or under `field_values`.
#[derive(ToSchema)]
#[schema(value_type = HashMap<String, Value>)]
#[allow(dead_code)]
pub struct ItemBody(Map<String, Value>);

#[utoipa::path(post, path = "/api/items/{type}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    request_body(content = ItemBody, description = "Field values by key, flat or under `field_values` (a top-level non-empty `name` wins). `image_url` is not a value: use the image routes"),
    responses((status = 200, body = ItemOut),
              (status = 400, description = "Bad body, values that break the schema (`validation_failed`) or a duplicate on the unique fields", body = ValidationFailed),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown or inactive schema", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn create_item(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path(schema_type): Path<String>,
    body: Bytes,
) -> Result<Json<ItemOut>, Fail> {
    let (mut tx, schema) = write_or_404(&s, &schema_type, None).await?;
    let fields = body_fields(&body)?;
    invalid_if_any(validate_create(&schema_type, Some(&schema), &fields))?;
    let version = current_version(&mut *tx, &schema).await?;
    let id = db::create(tx, &schema, version, user.id, &fields)
        .await
        .map_err(|e| item_error(e, "", "failed to create item"))?;
    read_item(&s, &schema, id).await
}

fn invalid_if_any(errors: Vec<ValidationError>) -> Result<(), Fail> {
    if errors.is_empty() {
        Ok(())
    } else {
        Err(Fail::Invalid(errors))
    }
}

#[utoipa::path(put, path = "/api/items/{type}/{id}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    request_body(content = ItemBody, description = "The fields to change by key; `null` clears one, the others stay"),
    responses((status = 200, body = ItemOut),
              (status = 400, description = "Bad id or body, values that break the schema (`validation_failed`), unknown item or a duplicate on the unique fields", body = ValidationFailed),
              (status = 401, body = ErrorBody),
              (status = 403, description = "Not the item owner (admins get no bypass)", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn update_item(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path((schema_type, id)): Path<(String, String)>,
    body: Bytes,
) -> Result<Json<ItemOut>, Fail> {
    let id = item_id(&id)?;
    let fields = body_fields(&body)?;
    let found = begin_write(&s, &schema_type, None).await?;
    invalid_if_any(validate_update(
        &schema_type,
        found.as_ref().map(|(_, schema)| schema),
        &fields,
    ))?;
    // The engine rejects a missing or inactive schema, so this holds.
    let (tx, schema) = found.ok_or_else(|| unknown_schema(BAD_REQUEST, &schema_type))?;
    db::update(tx, &schema, id, user.id, &fields)
        .await
        .map_err(|e| {
            item_error(
                e,
                "You can only update your own items",
                "failed to update item",
            )
        })?;
    read_item(&s, &schema, id).await
}

#[utoipa::path(delete, path = "/api/items/{type}/{id}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    responses((status = 200, description = "Soft-deletes the item; its ratings stay", body = Message),
              (status = 400, description = "Bad id, unknown schema or item", body = ErrorBody),
              (status = 401, body = ErrorBody),
              (status = 403, description = "Not the item owner or an admin", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn delete_item(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path((schema_type, id)): Path<(String, String)>,
) -> Result<Json<Message>, Fail> {
    let id = item_id(&id)?;
    let schema = active(&s, &schema_type)
        .await?
        .ok_or_else(|| unknown_schema(BAD_REQUEST, &schema_type))?;
    let admin =
        crate::users::rules::is_admin(user.is_admin, &user.email, &s.auth.initial_admin_email);
    db::delete(&s.pool, schema.id, id, user.id, admin)
        .await
        .map_err(|e| {
            item_error(
                e,
                "You can only delete your own items",
                "failed to delete item",
            )
        })?;
    Ok(Json(Message {
        message: "Item deleted successfully",
    }))
}

// --- Stats ---

#[derive(Serialize, ToSchema)]
pub struct TypeStats {
    pub total_items: i64,
    /// Distinct items of the type the caller rated.
    pub user_rated_count: i64,
}

#[utoipa::path(get, path = "/api/stats/type/{type}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = TypeStats), (status = 401, body = ErrorBody),
              (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown or inactive schema", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn type_stats(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path(schema_type): Path<String>,
) -> Result<Json<TypeStats>, Fail> {
    let schema = schema_or_404(&s, &schema_type).await?;
    let (total_items, user_rated_count) = db::stats(&s.pool, schema.id, user.id)
        .await
        .map_err(ApiError::internal("Failed to load stats"))?;
    Ok(Json(TypeStats {
        total_items,
        user_rated_count,
    }))
}

// --- Admin ---

#[derive(Serialize, ToSchema)]
pub struct AffectedUser {
    pub id: i64,
    pub display_name: String,
    pub ratings_count: i64,
}

#[derive(Serialize, ToSchema)]
pub struct Impact {
    pub ratings_count: i64,
    pub users_affected: usize,
    pub sharings_count: i64,
    /// By user id.
    pub affected_users: Vec<AffectedUser>,
}

#[derive(Serialize, ToSchema)]
pub struct DeleteImpact {
    pub can_delete: bool,
    pub warnings: [&'static str; 2],
    pub impact: Impact,
}

#[utoipa::path(get, path = "/admin/items/{type}/{id}/delete-impact", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("id" = u32, Path, description = "Item id")),
    responses((status = 200, body = DeleteImpact), (status = 400, description = "Bad id", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown schema or item", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn item_delete_impact(
    State(s): State<AppState>,
    Path((schema_type, id)): Path<(String, String)>,
) -> Result<Json<DeleteImpact>, Fail> {
    let id = item_id(&id)?;
    let schema = active(&s, &schema_type)
        .await?
        .ok_or_else(|| unknown_schema(StatusCode::NOT_FOUND, &schema_type))?;
    let internal = ApiError::internal("Failed to load item");
    if !db::exists(&s.pool, schema.id, id).await.map_err(internal)? {
        return Err(fail(StatusCode::NOT_FOUND, "item not found"));
    }
    let (raters, sharings_count) = db::impact(&s.pool, id)
        .await
        .map_err(ApiError::internal("Failed to load item"))?;
    Ok(Json(DeleteImpact {
        can_delete: true,
        warnings: [
            "This will permanently delete all ratings for this item",
            "Users who rated this item will lose their ratings",
        ],
        impact: Impact {
            ratings_count: raters.iter().map(|r| r.ratings).sum(),
            users_affected: raters.len(),
            sharings_count,
            affected_users: raters
                .into_iter()
                .map(|r| AffectedUser {
                    id: r.user_id.unwrap_or_default(),
                    display_name: r.display_name,
                    ratings_count: r.ratings,
                })
                .collect(),
        },
    }))
}

/// Documentation only: seed and validate take the items inline or by URL.
#[derive(ToSchema)]
#[allow(dead_code)]
pub struct SeedBody {
    /// `{"items": [{...}]}`; wins over `url`.
    #[schema(value_type = Option<HashMap<String, Value>>)]
    data: Option<Value>,
    /// A public `http(s)` URL of such a document (max 5 MiB, no redirects).
    url: Option<String>,
}

/// The items of a seed or validate request, from `data` or fetched from `url`.
async fn seed_input(body: &Bytes) -> Result<Vec<Map<String, Value>>, Fail> {
    let request = parse_json::<Value>(body).ok_or_else(|| {
        fail(
            BAD_REQUEST,
            "invalid request format: the body must be a JSON object",
        )
    })?;
    let data = match rules::seed_source(&request).map_err(|e| fail(BAD_REQUEST, e))? {
        Source::Data(data) => data,
        Source::Url(url) => {
            let url = rules::check_seed_url(&url).map_err(|e| fail(BAD_REQUEST, e))?;
            let bytes = fetch::fetch(url).await.map_err(|e| fail(BAD_REQUEST, e))?;
            serde_json::from_slice(&bytes)
                .map_err(|e| fail(BAD_REQUEST, format!("Invalid JSON format: {e}")))?
        }
    };
    rules::seed_items(&data).map_err(|e| fail(BAD_REQUEST, e))
}

#[derive(Serialize, ToSchema)]
pub struct Seeded {
    pub added: i64,
    /// Items whose unique fields already exist.
    pub skipped: i64,
    pub errors: Vec<String>,
}

#[utoipa::path(post, path = "/admin/items/{type}/seed", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    request_body = SeedBody,
    responses((status = 200, description = "Items are added one by one: invalid ones are listed in `errors`", body = Seeded),
              (status = 400, description = "Bad body, no items or unreadable `url`", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown or inactive schema", body = ErrorBody),
              (status = 500, body = ErrorBody)))]
pub async fn seed_items(
    State(s): State<AppState>,
    Extension(CurrentUser(user)): Extension<CurrentUser>,
    Path(schema_type): Path<String>,
    body: Bytes,
) -> Result<Json<Seeded>, Fail> {
    let schema_id = schema_or_404(&s, &schema_type).await?.id;
    let items = seed_input(&body).await?;
    if items.is_empty() {
        return Err(fail(BAD_REQUEST, "No items to seed"));
    }
    let mut out = Seeded {
        added: 0,
        skipped: 0,
        errors: Vec::new(),
    };
    for item in items {
        // Each item is written under the schema lock, against the schema read under it, and the
        // duplicate check runs there too.
        let name = rules::name_of(&item).unwrap_or_else(|| "unknown".into());
        let (mut tx, schema) = match write_or_404(&s, &schema_type, Some(schema_id)).await {
            Ok(w) => w,
            Err(_) => {
                out.errors
                    .push(format!("Failed to create {name}: failed to load schema"));
                continue;
            }
        };
        let conds = rules::seed_conds(&schema, &item);
        if !conds.is_empty() {
            match db::count_matching(&mut *tx, schema.id, &conds).await {
                Ok(0) => {}
                Ok(_) => {
                    out.skipped += 1;
                    continue;
                }
                Err(e) => {
                    tracing::error!(error = %e, "failed to check duplicates");
                    out.errors.push("Failed to check duplicates".into());
                    continue;
                }
            }
        }
        let invalid = validate_create(&schema_type, Some(&schema), &item);
        if !invalid.is_empty() {
            out.errors.push(rules::validation_summary(&invalid));
            continue;
        }
        let Ok(version) = current_version(&mut *tx, &schema).await else {
            out.errors
                .push(format!("Failed to create {name}: failed to load schema"));
            continue;
        };
        match db::create(tx, &schema, version, user.id, &item).await {
            Ok(_) => out.added += 1,
            Err(e) => {
                let reason = match e {
                    db::Error::Duplicate => "duplicate item",
                    _ => "failed to create item",
                };
                if let db::Error::Db(e) = e {
                    tracing::error!(error = %e, "failed to create seeded item");
                }
                out.errors
                    .push(format!("Failed to create {name}: {reason}"));
            }
        }
    }
    Ok(Json(out))
}

#[utoipa::path(post, path = "/admin/items/{type}/validate", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    request_body = SeedBody,
    responses((status = 200, description = "Nothing is written", body = ValidateReport),
              (status = 400, description = "Bad body or unreadable `url`", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown or inactive schema", body = ErrorBody)))]
pub async fn validate_items(
    State(s): State<AppState>,
    Path(schema_type): Path<String>,
    body: Bytes,
) -> Result<Json<ValidateReport>, Fail> {
    let schema = schema_or_404(&s, &schema_type).await?;
    let items = seed_input(&body).await?;
    Ok(Json(rules::validate_items(&schema_type, &schema, &items)))
}
