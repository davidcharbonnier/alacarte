//! Schema endpoints: the public read side and the admin write side. Pure rules live in
//! `rules.rs` and `engine.rs` (item validation, used by the item routes), the data model in
//! `registry.rs`, SQL in `db.rs`; handlers only glue them to HTTP.

pub mod db;
pub mod engine;
pub mod registry;
pub mod rules;

use axum::{
    Json,
    body::Bytes,
    extract::{Path, Query, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use utoipa::{IntoParams, ToSchema};

use crate::{
    AppState,
    error::{ApiError, ErrorBody, parse_json},
    users::Message,
};
use registry::{Schema, Version, active_version, version_hash};
use rules::{CreateBody, FieldIn, OptionOut, UpdateBody};

/// An error with a message built at run time (`Invalid field type 'x' for field 'k'`).
pub struct Fail(StatusCode, String);

impl Fail {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self(status, message.into())
    }
}

impl From<ApiError> for Fail {
    fn from(ApiError(status, message): ApiError) -> Self {
        Self::new(status, message)
    }
}

impl IntoResponse for Fail {
    fn into_response(self) -> Response {
        (self.0, Json(ErrorBody { error: self.1 })).into_response()
    }
}

/// Logs the database error and answers with the Go message.
fn fail(status: StatusCode, message: impl Into<String>) -> impl FnOnce(sqlx::Error) -> Fail {
    let message = message.into();
    move |e| {
        tracing::error!(error = %e, "{message}");
        Fail::new(status, message)
    }
}

const BAD_REQUEST: StatusCode = StatusCode::BAD_REQUEST;

fn invalid_body() -> Fail {
    Fail::new(BAD_REQUEST, "Invalid request body")
}

fn not_found() -> Fail {
    Fail::new(StatusCode::NOT_FOUND, "Schema not found")
}

async fn find_or_404(s: &AppState, name: &str) -> Result<Schema, Fail> {
    let found = db::find(&s.pool, name)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    found.ok_or_else(not_found)
}

// --- Response types ---

#[derive(Serialize, ToSchema)]
pub struct FieldOut {
    pub key: String,
    pub label: String,
    pub field_type: String,
    pub required: bool,
    pub order: i64,
    pub options: Vec<OptionOut>,
    /// The stored rules (`minLength`, `min`, `pattern`...), `[]` when none.
    #[schema(value_type = Value)]
    pub validation: Value,
    /// Display hints, `{}` when none.
    #[schema(value_type = Value)]
    pub display: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub group: Option<String>,
}

fn fields_out(schema: &Schema) -> Vec<FieldOut> {
    schema
        .fields
        .iter()
        .map(|f| FieldOut {
            key: f.key.clone(),
            label: f.label.clone(),
            field_type: f.field_type.clone(),
            required: f.required,
            order: f.order,
            options: rules::options_out(f.options.as_deref()),
            validation: rules::json_out(f.validation.as_deref(), json!([])),
            display: rules::json_out(f.display.as_deref(), json!({})),
            group: f.group.clone(),
        })
        .collect()
}

#[derive(Serialize, ToSchema)]
pub struct SchemaSummary {
    pub id: i64,
    pub name: String,
    pub display_name: String,
    pub plural_name: String,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    pub unique_fields: Vec<String>,
    pub fields: Vec<FieldOut>,
    /// Only with `include_counts=true`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub item_count: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaList {
    /// `null` when there is no schema to list.
    pub schemas: Option<Vec<SchemaSummary>>,
}

#[derive(Serialize, ToSchema)]
pub struct VersionOut {
    pub id: i64,
    pub schema_id: i64,
    pub version: i64,
    /// The field definitions as they were sent: an array, or `null` when none were.
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Value,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaDetail {
    pub name: String,
    pub display_name: String,
    pub plural_name: String,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    /// `null` when the column is empty.
    pub unique_fields: Option<Vec<String>>,
    /// Active version number, 0 when there is none.
    pub version: i64,
    /// ETag: sha256 of the active version, empty when there is none.
    pub version_hash: String,
    pub item_count: i64,
    pub fields: Vec<FieldOut>,
    pub versions: Vec<VersionOut>,
}

fn detail_of(schema: &Schema, versions: &[Version], item_count: i64) -> SchemaDetail {
    let active = active_version(versions);
    SchemaDetail {
        name: schema.name.clone(),
        display_name: schema.display_name.clone(),
        plural_name: schema.plural_name.clone(),
        icon: schema.icon.clone(),
        color: schema.color.clone(),
        is_active: schema.is_active,
        unique_fields: schema.unique_field_names(),
        version: active.map_or(0, |v| v.version),
        version_hash: active.map(|v| version_hash(schema, v)).unwrap_or_default(),
        item_count,
        fields: fields_out(schema),
        versions: versions
            .iter()
            .map(|v| VersionOut {
                id: v.id,
                schema_id: v.schema_id,
                version: v.version,
                fields: rules::version_fields_out(v),
                is_active: v.is_active,
                created_at: v.created_at,
                updated_at: v.updated_at,
            })
            .collect(),
    }
}

async fn load_detail(s: &AppState, schema: &Schema) -> Result<SchemaDetail, Fail> {
    let load = ApiError::internal("Failed to load schema");
    let versions = db::versions(&s.pool, schema.id).await.map_err(load)?;
    let count = db::item_count(&s.pool, schema.id)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    Ok(detail_of(schema, &versions, count))
}

/// The row as Go serializes the GORM struct: `gorm.Model`'s `ID`/`CreatedAt`/... first (its
/// `ID` is never filled in, so always 0), then the snake_case columns. `unique_fields` is the
/// JSON text, not an array.
#[derive(Serialize, ToSchema)]
pub struct Created {
    #[serde(rename = "ID")]
    pub model_id: i64,
    #[serde(rename = "CreatedAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "UpdatedAt")]
    pub updated_at: DateTime<Utc>,
    #[serde(rename = "DeletedAt")]
    pub deleted_at: Option<DateTime<Utc>>,
    pub id: i64,
    pub name: String,
    pub display_name: String,
    pub plural_name: String,
    pub icon: String,
    pub color: String,
    pub is_active: bool,
    pub unique_fields: String,
}

#[derive(Serialize, ToSchema)]
pub struct SchemaUpdated {
    pub message: &'static str,
    pub updated: bool,
    pub schema: SchemaDetail,
}

#[derive(Serialize, ToSchema)]
pub struct VersionDetail {
    pub version: i64,
    #[schema(value_type = Option<Vec<FieldIn>>)]
    pub fields: Value,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

// --- Public read side ---

#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
pub struct ListQuery {
    /// `true` adds `item_count` to every schema.
    include_counts: Option<String>,
    /// `true` also lists inactive schemas.
    include_inactive: Option<String>,
}

#[utoipa::path(get, path = "/api/schemas", params(ListQuery),
    responses((status = 200, body = SchemaList)))]
pub async fn list(
    State(s): State<AppState>,
    Query(q): Query<ListQuery>,
) -> Result<Json<SchemaList>, Fail> {
    let load = || ApiError::internal("Failed to list schemas");
    let counts = if q.include_counts.as_deref() == Some("true") {
        Some(db::item_counts(&s.pool).await.map_err(load())?)
    } else {
        None
    };
    let include_inactive = q.include_inactive.as_deref() == Some("true");
    let schemas: Vec<_> = db::list(&s.pool)
        .await
        .map_err(load())?
        .iter()
        .filter(|sc| include_inactive || sc.is_active)
        .map(|sc| SchemaSummary {
            id: sc.id,
            name: sc.name.clone(),
            display_name: sc.display_name.clone(),
            plural_name: sc.plural_name.clone(),
            icon: sc.icon.clone(),
            color: sc.color.clone(),
            is_active: sc.is_active,
            unique_fields: sc.unique_field_names().unwrap_or_default(),
            fields: fields_out(sc),
            item_count: counts.as_ref().map(|c| c.get(&sc.id).copied().unwrap_or(0)),
        })
        .collect();
    Ok(Json(SchemaList {
        schemas: (!schemas.is_empty()).then_some(schemas),
    }))
}

#[utoipa::path(get, path = "/api/schemas/{type}",
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = SchemaDetail, headers(("ETag" = String), ("Cache-Control" = String))),
              (status = 304, description = "`If-None-Match` equals the current `version_hash`"),
              (status = 404, body = ErrorBody)))]
pub async fn detail(
    State(s): State<AppState>,
    Path(name): Path<String>,
    headers: HeaderMap,
) -> Result<Response, Fail> {
    let schema = find_or_404(&s, &name).await?;
    let detail = load_detail(&s, &schema).await?;
    let etag = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok());
    if etag.is_some_and(|e| !e.is_empty() && e == detail.version_hash) {
        return Ok(StatusCode::NOT_MODIFIED.into_response());
    }
    let hash = HeaderValue::from_str(&detail.version_hash)
        .ok()
        .filter(|h| !h.is_empty());
    let mut res = Json(detail).into_response();
    if let Some(hash) = hash {
        res.headers_mut().insert(header::ETAG, hash);
    }
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=300"),
    );
    Ok(res)
}

// --- Admin write side ---

#[utoipa::path(post, path = "/admin/schemas", security(("bearer" = [])), request_body = CreateBody,
    responses((status = 200, body = Created),
              (status = 400, description = "Invalid body, missing names, duplicate name, icon or colour outside the token lists, or bad field type", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 409, description = "The name is held by a deleted schema", body = ErrorBody)))]
pub async fn create(State(s): State<AppState>, body: Bytes) -> Result<Json<Created>, Fail> {
    let body = parse_json::<Option<CreateBody>>(&body)
        .ok_or_else(invalid_body)?
        .unwrap_or_default();
    let text = |v: &Option<String>| v.clone().unwrap_or_default();
    let unique_fields = match body.unique_fields.as_deref() {
        Some(u) if !u.is_empty() => serde_json::to_string(u).expect("strings always serialize"),
        _ => "[]".into(),
    };
    let new = Schema {
        id: 0,
        name: text(&body.name),
        display_name: text(&body.display_name),
        plural_name: text(&body.plural_name),
        icon: text(&body.icon),
        color: text(&body.color),
        is_active: true,
        unique_fields,
        fields: vec![],
    };
    if new.name.is_empty() || new.display_name.is_empty() || new.plural_name.is_empty() {
        return Err(Fail::new(
            BAD_REQUEST,
            "name, display_name, and plural_name are required",
        ));
    }
    rules::check_tokens(&new.icon, &new.color, false).map_err(|m| Fail::new(BAD_REQUEST, m))?;
    let taken = db::name_taken(&s.pool, &new.name)
        .await
        .map_err(ApiError::internal("Failed to create schema"))?;
    if taken {
        return Err(Fail::new(
            BAD_REQUEST,
            "Schema with this name already exists",
        ));
    }

    let mut tx = s
        .pool
        .begin()
        .await
        .map_err(ApiError::internal("Failed to create schema"))?;
    let (id, created_at, updated_at) = db::insert_schema(&mut tx, &new).await.map_err(|e| {
        if db::is_unique_violation(&e) {
            return Fail::new(
                StatusCode::CONFLICT,
                "A schema with this name already exists",
            );
        }
        fail(BAD_REQUEST, "Failed to create schema")(e)
    })?;
    let sent = body.fields.as_deref().unwrap_or_default();
    for field in rules::new_fields(sent).map_err(|m| Fail::new(BAD_REQUEST, m))? {
        db::insert_field(&mut tx, id, &field).await.map_err(fail(
            BAD_REQUEST,
            format!("Failed to create field: {}", field.key),
        ))?;
    }
    db::insert_version(
        &mut tx,
        id,
        1,
        &rules::version_fields(body.fields.as_deref()),
    )
    .await
    .map_err(fail(BAD_REQUEST, "Failed to create schema version"))?;
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;

    Ok(Json(Created {
        model_id: 0,
        created_at,
        updated_at,
        deleted_at: None,
        id,
        name: new.name,
        display_name: new.display_name,
        plural_name: new.plural_name,
        icon: new.icon,
        color: new.color,
        is_active: true,
        unique_fields: new.unique_fields,
    }))
}

#[utoipa::path(put, path = "/admin/schemas/{type}", security(("bearer" = [])), request_body = UpdateBody,
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = SchemaUpdated),
              (status = 400, description = "Invalid body, icon or colour outside the token lists, or bad field type", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, body = ErrorBody)))]
pub async fn update(
    State(s): State<AppState>,
    Path(name): Path<String>,
    body: Bytes,
) -> Result<Json<SchemaUpdated>, Fail> {
    let known = find_or_404(&s, &name).await?;
    let body = parse_json::<Option<UpdateBody>>(&body)
        .ok_or_else(invalid_body)?
        .unwrap_or_default();
    let id = known.id;
    rules::check_tokens(
        body.icon.as_deref().unwrap_or_default(),
        body.color.as_deref().unwrap_or_default(),
        true,
    )
    .map_err(|m| Fail::new(BAD_REQUEST, m))?;

    let mut tx = s
        .pool
        .begin()
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    db::lock(&mut tx, id)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    // Read under the lock: the changes and the re-typed keys are worked out against the
    // schema as the writes before this one left it.
    let current = db::find_on(&mut tx, &name)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?
        .ok_or_else(not_found)?;
    let changes = rules::changes(&current, &body);
    if changes.any() {
        db::update_metadata(&mut tx, id, &changes)
            .await
            .map_err(fail(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Failed to update schema",
            ))?;
    }
    // Same fields as the active version: nothing to write. Empty list: drop every field, no
    // new version.
    let fields_changed = match body.fields.as_deref() {
        None => false,
        Some([]) => true,
        Some(sent) => {
            let versions = db::versions(&mut *tx, id)
                .await
                .map_err(ApiError::internal("Failed to load schema"))?;
            !active_version(&versions).is_some_and(|v| rules::same_fields(sent, &v.fields))
        }
    };
    if fields_changed {
        let sent = body.fields.as_deref().unwrap_or_default();
        if sent.is_empty() {
            db::retire_fields_except(&mut tx, id, &[])
                .await
                .map_err(fail(BAD_REQUEST, "Failed to delete existing fields"))?;
        } else {
            let fields = rules::new_fields(sent).map_err(|m| Fail::new(BAD_REQUEST, m))?;
            let new_version = fail(BAD_REQUEST, "Failed to create schema version");
            let version = db::next_version(&mut tx, id).await.map_err(new_version)?;
            let text = rules::version_fields(Some(sent));
            db::insert_version(&mut tx, id, version, &text)
                .await
                .map_err(fail(BAD_REQUEST, "Failed to create schema version"))?;
            for field in &fields {
                db::upsert_field(&mut tx, id, field).await.map_err(fail(
                    BAD_REQUEST,
                    format!("Failed to create field: {}", field.key),
                ))?;
                let retyped = current
                    .fields
                    .iter()
                    .any(|f| f.key == field.key && f.field_type != field.field_type);
                if retyped {
                    db::retype_values(&mut tx, id, &field.key, &field.field_type)
                        .await
                        .map_err(ApiError::internal("Failed to retype item values"))?;
                }
            }
            let keep: Vec<String> = fields.into_iter().map(|f| f.key).collect();
            db::retire_fields_except(&mut tx, id, &keep)
                .await
                .map_err(fail(BAD_REQUEST, "Failed to delete orphaned fields"))?;
        }
    }
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;

    let updated_schema = find_or_404(&s, &name).await?;
    let message = if fields_changed {
        "Schema updated successfully"
    } else if changes.any() {
        "Settings updated"
    } else {
        "No changes to save"
    };
    Ok(Json(SchemaUpdated {
        message,
        updated: fields_changed || changes.any(),
        schema: load_detail(&s, &updated_schema).await?,
    }))
}

#[utoipa::path(delete, path = "/admin/schemas/{type}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name")),
    responses((status = 200, body = Message),
              (status = 400, description = "The schema still has items", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, body = ErrorBody)))]
pub async fn delete(
    State(s): State<AppState>,
    Path(name): Path<String>,
) -> Result<Json<Message>, Fail> {
    let schema = find_or_404(&s, &name).await?;
    let mut tx = s
        .pool
        .begin()
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    // The count is read under the lock: no item create can land between it and the delete.
    db::lock(&mut tx, schema.id)
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    let items = db::item_count(&mut *tx, schema.id)
        .await
        .map_err(ApiError::internal("Failed to delete schema"))?;
    if items > 0 {
        return Err(Fail::new(
            BAD_REQUEST,
            "Cannot delete schema with existing items. Delete items first or deactivate the schema.",
        ));
    }
    db::soft_delete(&mut tx, schema.id)
        .await
        .map_err(fail(BAD_REQUEST, "Failed to delete schema"))?;
    tx.commit()
        .await
        .map_err(fail(BAD_REQUEST, "Failed to commit transaction"))?;
    Ok(Json(Message {
        message: "Schema deleted successfully",
    }))
}

#[utoipa::path(get, path = "/admin/schemas/{type}/versions/{version}", security(("bearer" = [])),
    params(("type" = String, Path, description = "Schema name"), ("version" = String, Path, description = "Version number")),
    responses((status = 200, body = VersionDetail),
              (status = 400, description = "Version is not a number", body = ErrorBody),
              (status = 401, body = ErrorBody), (status = 403, body = ErrorBody),
              (status = 404, description = "Unknown schema or version", body = ErrorBody)))]
pub async fn version(
    State(s): State<AppState>,
    Path((name, version)): Path<(String, String)>,
) -> Result<Json<VersionDetail>, Fail> {
    let number: i64 = version
        .parse()
        .map_err(|_| Fail::new(BAD_REQUEST, "Invalid version number"))?;
    let schema = find_or_404(&s, &name).await?;
    let found = db::find_version(&s.pool, schema.id, number)
        .await
        .map_err(ApiError::internal("Failed to load schema"))?;
    let v = found.ok_or_else(|| Fail::new(StatusCode::NOT_FOUND, "Schema version not found"))?;
    Ok(Json(VersionDetail {
        version: v.version,
        fields: rules::version_fields_out(&v),
        is_active: v.is_active,
        created_at: v.created_at,
    }))
}
